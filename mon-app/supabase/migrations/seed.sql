BEGIN;

DO $$
BEGIN
    IF current_setting('server_version_num')::integer < 170000 THEN
        RAISE EXCEPTION 'PostgreSQL 17 ou superieur requis';
    END IF;
    IF to_regclass('auth.users') IS NULL OR to_regprocedure('auth.uid()') IS NULL THEN
        RAISE EXCEPTION 'Une instance Supabase initialisee est requise';
    END IF;
    IF EXISTS (
        SELECT 1 FROM pg_catalog.pg_class c
        JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public' AND c.relname::text IN ('cart_items', 'carts', 'categories', 'deposits', 'maintenance_records', 'payments', 'product_images', 'product_units', 'products', 'profiles', 'rental_extensions', 'reservation_items', 'reservations')
    ) OR EXISTS (
        SELECT 1 FROM pg_catalog.pg_namespace n
        WHERE n.nspname IN ('babygo_security', 'private')
    ) OR EXISTS (
        SELECT 1 FROM pg_catalog.pg_trigger
        WHERE tgrelid = 'auth.users'::regclass AND tgname = 'on_auth_user_created'
    ) THEN
        RAISE EXCEPTION 'Instance cible non vierge : import BabyGo annule';
    END IF;
END;
$$;

CREATE SCHEMA IF NOT EXISTS extensions;
CREATE EXTENSION IF NOT EXISTS btree_gist WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS "uuid-ossp" WITH SCHEMA extensions;

SET LOCAL statement_timeout = 0;
SET LOCAL lock_timeout = 0;
SET LOCAL idle_in_transaction_session_timeout = 0;
SET LOCAL client_encoding = 'UTF8';
SET LOCAL standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', true);
SET LOCAL check_function_bodies = false;
SET LOCAL xmloption = content;
SET LOCAL client_min_messages = warning;
SET LOCAL row_security = off;


CREATE SCHEMA IF NOT EXISTS "babygo_security";


ALTER SCHEMA "babygo_security" OWNER TO "postgres";


CREATE SCHEMA IF NOT EXISTS "private";


ALTER SCHEMA "private" OWNER TO "postgres";


CREATE SCHEMA IF NOT EXISTS "public";


ALTER SCHEMA "public" OWNER TO "pg_database_owner";


COMMENT ON SCHEMA "public" IS 'standard public schema';



CREATE OR REPLACE FUNCTION "babygo_security"."calculate_extension"("p_reservation_id" "uuid", "p_new_return_at" timestamp with time zone) RETURNS TABLE("new_rental_days" integer, "additional_days" integer, "additional_amount" numeric)
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
declare
    v_reservation public.reservations%rowtype;
    v_old_days integer;
    v_new_days integer;
    v_extra_days integer;
    v_daily_total numeric;
    v_subtotal numeric;
    v_extra_amount numeric;
    v_item_count bigint;

begin

    select *
    into v_reservation
    from public.reservations
    where id = p_reservation_id
    for update;

    if not found then
        raise exception 'Reservation introuvable';
    end if;

    if v_reservation.status not in (
        'confirmed', 'in_progress'
    ) then
        raise exception
            'Cette reservation ne peut pas etre prolongee';
    end if;

    if v_reservation.actual_return_at is not null then
        raise exception 'Le materiel a deja ete retourne';
    end if;

    if not isfinite(v_reservation.pickup_at)
        or not isfinite(v_reservation.return_at)
        or v_reservation.return_at <= clock_timestamp()
    then
        raise exception
            'La periode de location est depassee ou invalide';
    end if;

    if p_new_return_at is null
        or not isfinite(p_new_return_at)
        or p_new_return_at <= v_reservation.return_at
    then
        raise exception
            'Nouvelle date de retour invalide';
    end if;

    if extract(epoch from (
        p_new_return_at - v_reservation.return_at
    )) > 30 * 86400 then
        raise exception
            'Prolongation maximale de 30 jours';
    end if;

    if v_reservation.discount_amount <> 0
        or v_reservation.tax_amount <> 0
    then
        raise exception
            'Reservation avec remise ou taxe non prise en charge';
    end if;

    select count(*)
    into v_item_count
    from public.reservation_items ri
    where ri.reservation_id = p_reservation_id;

    if v_item_count = 0 then
        raise exception
            'Aucun article dans cette reservation';
    end if;

    perform pu.id
    from public.product_units pu
    join public.reservation_items ri
        on ri.product_unit_id = pu.id
    where ri.reservation_id = p_reservation_id
    order by pu.product_id, pu.id
    for update of pu;

    if exists (
        select 1
        from public.reservation_items ri
        join public.product_units pu
            on pu.id = ri.product_unit_id
        where ri.reservation_id = p_reservation_id
        and (
            (
                v_reservation.status = 'confirmed'
                and pu.status <> 'available'
            )
            or
            (
                v_reservation.status = 'in_progress'
                and pu.status <> 'rented'
            )
        )
    ) then
        raise exception
            'Un ou plusieurs exemplaires sont indisponibles';
    end if;

    if exists (
        select 1
        from public.reservation_items ri
        join public.reservation_items other_ri
            on other_ri.product_unit_id = ri.product_unit_id

        where ri.reservation_id = p_reservation_id

        and other_ri.reservation_id <> p_reservation_id

        and other_ri.status in (
            'pending',
            'confirmed',
            'in_progress'
        )

        and tstzrange(
            other_ri.start_at,
            other_ri.end_at,
            '[)'
        ) && tstzrange(
            v_reservation.return_at,
            p_new_return_at,
            '[)'
        )
    ) then
        raise exception
            'Prolongation impossible : conflit de reservation';
    end if;

    v_old_days := greatest(
        1,
        ceil(
            extract(epoch from (
                v_reservation.return_at
                - v_reservation.pickup_at
            )) / 86400
        )::integer
    );

    v_new_days := greatest(
        1,
        ceil(
            extract(epoch from (
                p_new_return_at
                - v_reservation.pickup_at
            )) / 86400
        )::integer
    );

    v_extra_days := v_new_days - v_old_days;

    if exists (
        select 1
        from public.reservation_items ri
        where ri.reservation_id = p_reservation_id
        and ri.rental_days <> v_old_days
    ) then
        raise exception
            'Durees de location incoherentes';
    end if;

    select
        sum(ri.unit_price_per_day),
        sum(ri.total_price)
    into
        v_daily_total,
        v_subtotal
    from public.reservation_items ri
    where ri.reservation_id = p_reservation_id;

    if v_subtotal is distinct from
        v_reservation.subtotal
    then
        raise exception
            'Montant initial de reservation incoherent';
    end if;

    v_extra_amount :=
        round(v_daily_total * v_extra_days, 2);

    if v_extra_amount < 0
        or v_subtotal + v_extra_amount > 99999999.99
    then
        raise exception
            'Montant de prolongation invalide';
    end if;

    if v_reservation.return_at <= clock_timestamp() then
        raise exception
            'La periode de location est depassee';
    end if;

    return query
    select
        v_new_days,
        v_extra_days,
        v_extra_amount;

end;
$$;


ALTER FUNCTION "babygo_security"."calculate_extension"("p_reservation_id" "uuid", "p_new_return_at" timestamp with time zone) OWNER TO "postgres";


COMMENT ON FUNCTION "babygo_security"."calculate_extension"("p_reservation_id" "uuid", "p_new_return_at" timestamp with time zone) IS 'Verification interne du stock et calcul du supplement';



CREATE OR REPLACE FUNCTION "babygo_security"."is_admin"() RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
    select exists (
        select 1
        from public.profiles
        where id = (select auth.uid())
        and role = 'admin'
    );
$$;


ALTER FUNCTION "babygo_security"."is_admin"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "private"."handle_new_user"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
begin
    insert into public.profiles (id)
    values (new.id);
    return new;
end;
$$;


ALTER FUNCTION "private"."handle_new_user"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "private"."update_product_timestamp"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
begin
    new.updated_at = now();
    return new;
end;
$$;


ALTER FUNCTION "private"."update_product_timestamp"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "private"."update_product_unit_timestamp"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
begin
    new.updated_at = now();
    return new;
end;
$$;


ALTER FUNCTION "private"."update_product_unit_timestamp"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "private"."update_profile_timestamp"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
begin
    new.updated_at = now();
    return new;
end;
$$;


ALTER FUNCTION "private"."update_profile_timestamp"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "private"."update_reservation_timestamp"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
begin
    new.updated_at = now();
    return new;
end;
$$;


ALTER FUNCTION "private"."update_reservation_timestamp"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."approve_extension"("p_extension_id" "uuid") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
    v_reservation public.reservations%rowtype;
    v_extension public.rental_extensions%rowtype;
    v_quote record;
    v_separate_payment boolean := false;
    v_net_paid numeric;

begin

    if auth.uid() is null
        or not babygo_security.is_admin()
    then
        raise exception 'Acces administrateur obligatoire'
            using errcode = '42501';
    end if;

    select r.*
    into v_reservation
    from public.reservations r
    join public.rental_extensions e
        on e.reservation_id = r.id
    where e.id = p_extension_id
    for update of r;

    if not found then
        raise exception 'Demande de prolongation introuvable';
    end if;

    select *
    into strict v_extension
    from public.rental_extensions
    where id = p_extension_id
    for update;

    if v_extension.status <> 'pending' then
        raise exception 'La demande doit etre en attente';
    end if;

    if v_reservation.return_at is distinct from
        v_extension.old_return_at
    then
        raise exception 'La date initiale de retour a change';
    end if;

    select *
    into strict v_quote
    from babygo_security.calculate_extension(
        v_reservation.id,
        v_extension.new_return_at
    );

    if v_quote.additional_days is distinct from
        v_extension.additional_days
        or v_quote.additional_amount is distinct from
        v_extension.additional_amount
    then
        raise exception 'Le prix de la prolongation a change';
    end if;

    perform id
    from public.payments
    where reservation_id = v_reservation.id
    order by id
    for update;

    if v_quote.additional_amount > 0 then

        select coalesce(
            sum(amount - refunded_amount), 0
        )
        into v_net_paid
        from public.payments
        where reservation_id = v_reservation.id
        and status in (
            'paid',
            'partially_refunded',
            'refunded'
        );

        if exists (
            select 1
            from public.payments
            where reservation_id = v_reservation.id
            and rental_extension_id is null
            and status = 'paid'
        )
        and v_net_paid = v_reservation.total_price
        then

            v_separate_payment := true;

        elsif v_reservation.status = 'confirmed'
        and not exists (
            select 1
            from public.payments
            where reservation_id = v_reservation.id
            and (
                rental_extension_id is not null
                or status in (
                    'pending',
                    'paid',
                    'partially_refunded',
                    'refunded'
                )
            )
        ) then

            v_separate_payment := false;

        else

            raise exception
                'Le paiement actuel doit etre regularise';

        end if;

    end if;

    update public.reservations
    set
        return_at = v_extension.new_return_at,
        subtotal = subtotal + v_quote.additional_amount
    where id = v_reservation.id
    returning * into v_reservation;

    update public.reservation_items
    set rental_days = v_quote.new_rental_days
    where reservation_id = v_reservation.id;

    update public.rental_extensions
    set
        status = 'approved',
        separate_payment = v_separate_payment,
        decided_by = auth.uid(),
        decided_at = clock_timestamp(),
        updated_at = clock_timestamp()
    where id = p_extension_id
    returning * into v_extension;

    return to_jsonb(v_extension)
        || jsonb_build_object(
            'reservation_total_price',
            v_reservation.total_price
        );

end;
$$;


ALTER FUNCTION "public"."approve_extension"("p_extension_id" "uuid") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."approve_extension"("p_extension_id" "uuid") IS 'Validation securisee par un administrateur';



CREATE OR REPLACE FUNCTION "public"."cancel_booking"("p_reservation_id" "uuid") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
    v_user_id uuid;
    v_reservation public.reservations%rowtype;

begin

    v_user_id := auth.uid();

    if v_user_id is null then
        raise exception 'Connexion obligatoire';
    end if;

    select *
    into v_reservation
    from public.reservations
    where id = p_reservation_id
    and user_id = v_user_id
    for update;

    if not found then
        raise exception
            'Reservation introuvable ou acces non autorise';
    end if;

    if v_reservation.status = 'cancelled' then

        return jsonb_build_object(
            'reservation_id', v_reservation.id,
            'reference', v_reservation.reference,
            'status', 'cancelled',
            'message', 'Reservation deja annulee'
        );

    end if;

    if v_reservation.status not in (
        'pending',
        'confirmed'
    ) then
        raise exception
            'Cette reservation ne peut plus etre annulee';
    end if;

    if v_reservation.actual_pickup_at is not null then
        raise exception
            'Le materiel a deja ete retire';
    end if;

    if v_reservation.pickup_at <= clock_timestamp() then
        raise exception
            'La date limite d annulation est depassee';
    end if;

    update public.reservations
    set status = 'cancelled'
    where id = v_reservation.id;

    return jsonb_build_object(
        'reservation_id', v_reservation.id,
        'reference', v_reservation.reference,
        'status', 'cancelled',
        'message', 'Reservation annulee avec succes'
    );

end;
$$;


ALTER FUNCTION "public"."cancel_booking"("p_reservation_id" "uuid") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."cancel_booking"("p_reservation_id" "uuid") IS 'Annulation securisee des reservations BabyGo';



CREATE OR REPLACE FUNCTION "public"."cancel_deposit"("p_deposit_id" "uuid") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
    v_reservation public.reservations%rowtype;
    v_deposit public.deposits%rowtype;

begin

    if auth.uid() is null
        or not babygo_security.is_admin()
    then
        raise exception 'Acces administrateur obligatoire'
            using errcode = '42501';
    end if;

    select r.*
    into v_reservation
    from public.reservations r
    join public.deposits d
        on d.reservation_id = r.id
    where d.id = p_deposit_id
    for update of r;

    if not found then
        raise exception 'Caution introuvable';
    end if;

    select *
    into strict v_deposit
    from public.deposits
    where id = p_deposit_id
    for update;

    if v_deposit.status <> 'pending' then
        raise exception
            'Seule une caution non recue peut etre annulee';
    end if;

    if v_reservation.status <> 'cancelled' then
        raise exception
            'La reservation doit etre annulee';
    end if;

    update public.deposits
    set
        status = 'cancelled',
        updated_at = clock_timestamp()
    where id = p_deposit_id
    returning * into v_deposit;

    return to_jsonb(v_deposit);

end;
$$;


ALTER FUNCTION "public"."cancel_deposit"("p_deposit_id" "uuid") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."cancel_deposit"("p_deposit_id" "uuid") IS 'Annulation d une caution non recue';



CREATE OR REPLACE FUNCTION "public"."cancel_extension"("p_extension_id" "uuid") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
    v_user_id uuid;
    v_reservation_id uuid;
    v_extension public.rental_extensions%rowtype;

begin

    v_user_id := auth.uid();

    if v_user_id is null then
        raise exception 'Connexion obligatoire'
            using errcode = '42501';
    end if;

    select r.id
    into v_reservation_id
    from public.reservations r
    join public.rental_extensions e
        on e.reservation_id = r.id
    where e.id = p_extension_id
    and r.user_id = v_user_id
    for update of r;

    if not found then
        raise exception
            'Demande introuvable ou acces non autorise';
    end if;

    select *
    into strict v_extension
    from public.rental_extensions
    where id = p_extension_id
    for update;

    if v_extension.status <> 'pending' then
        raise exception
            'La demande doit etre en attente';
    end if;

    update public.rental_extensions
    set
        status = 'cancelled',
        decided_by = v_user_id,
        decided_at = clock_timestamp(),
        updated_at = clock_timestamp()
    where id = p_extension_id
    returning * into v_extension;

    return to_jsonb(v_extension);

end;
$$;


ALTER FUNCTION "public"."cancel_extension"("p_extension_id" "uuid") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."cancel_extension"("p_extension_id" "uuid") IS 'Annulation de la demande par son proprietaire';



CREATE OR REPLACE FUNCTION "public"."checkout_cart"("p_terms_accepted" boolean, "p_customer_notes" "text" DEFAULT NULL::"text") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
    v_cart_id uuid;
    v_cart public.carts%rowtype;
    v_product_ids uuid[];
    v_booking jsonb;
    v_total_quantity bigint;

begin

    v_cart_id := public.get_or_create_cart();

    select *
    into strict v_cart
    from public.carts
    where id = v_cart_id;

    if v_cart.pickup_at is null
        or v_cart.return_at is null
    then
        raise exception
            'Les dates de location sont obligatoires';
    end if;

    if p_terms_accepted is distinct from true then
        raise exception
            'Les conditions generales doivent etre acceptees';
    end if;

    select coalesce(sum(quantity), 0)
    into v_total_quantity
    from public.cart_items
    where cart_id = v_cart_id;

    if v_total_quantity = 0 then
        raise exception 'Le panier est vide';
    end if;

    if v_total_quantity > 100 then
        raise exception 'Panier trop volumineux';
    end if;

    select array_agg(
        ci.product_id
        order by ci.product_id
    )
    into v_product_ids
    from public.cart_items ci
    cross join lateral generate_series(
        1, ci.quantity
    ) as g(n)
    where ci.cart_id = v_cart_id;

    v_booking := public.create_booking(
        v_cart.pickup_at,
        v_cart.return_at,
        v_product_ids,
        p_terms_accepted,
        p_customer_notes
    );

    if (v_booking ->> 'status')
        is distinct from 'confirmed'
        or (v_booking ->> 'reservation_id') is null
    then
        raise exception 'Reservation non confirmee';
    end if;

    perform public.clear_cart();

    return v_booking;

end;
$$;


ALTER FUNCTION "public"."checkout_cart"("p_terms_accepted" boolean, "p_customer_notes" "text") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."checkout_cart"("p_terms_accepted" boolean, "p_customer_notes" "text") IS 'Transformation securisee du panier en reservation';



CREATE OR REPLACE FUNCTION "public"."clear_cart"() RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
    v_cart_id uuid;
    v_deleted_count bigint;

begin

    v_cart_id := public.get_or_create_cart();

    delete from public.cart_items
    where cart_id = v_cart_id;

    get diagnostics v_deleted_count = row_count;

    update public.carts
    set
        pickup_at = null,
        return_at = null,
        updated_at = clock_timestamp()
    where id = v_cart_id;

    return jsonb_build_object(
        'cart_id', v_cart_id,
        'deleted_items', v_deleted_count,
        'message', 'Panier vide avec succes'
    );

end;
$$;


ALTER FUNCTION "public"."clear_cart"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."clear_cart"() IS 'Vidage et reinitialisation du panier BabyGo';



CREATE OR REPLACE FUNCTION "public"."complete_maintenance"("p_maintenance_id" "uuid", "p_resolution_notes" "text", "p_safety_check_passed" boolean, "p_cost" numeric DEFAULT NULL::numeric) RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
    v_record public.maintenance_records%rowtype;
    v_unit public.product_units%rowtype;
    v_new_status text;

begin

    if auth.uid() is null
        or not babygo_security.is_admin()
    then
        raise exception 'Acces administrateur obligatoire'
            using errcode = '42501';
    end if;

    if nullif(trim(p_resolution_notes), '') is null then
        raise exception
            'Description de intervention obligatoire';
    end if;

    if p_safety_check_passed is null then
        raise exception 'Resultat du controle obligatoire';
    end if;

    if p_cost is not null and (
        p_cost < 0
        or p_cost::text in ('NaN', 'Infinity', '-Infinity')
    ) then
        raise exception 'Cout invalide';
    end if;

    select pu.*
    into v_unit
    from public.product_units pu
    join public.maintenance_records mr
        on mr.product_unit_id = pu.id
    where mr.id = p_maintenance_id
    for update of pu;

    if not found then
        raise exception 'Intervention introuvable';
    end if;

    select *
    into strict v_record
    from public.maintenance_records
    where id = p_maintenance_id
    for update;

    if v_record.status <> 'in_progress' then
        raise exception 'Intervention non en cours';
    end if;

    if v_unit.status <> 'maintenance' then
        raise exception 'Etat du materiel incoherent';
    end if;

    if exists (
        select 1
        from public.reservation_items
        where product_unit_id = v_unit.id
        and status = 'in_progress'
    ) then
        raise exception 'Le materiel est encore en location';
    end if;

    if p_safety_check_passed then
        v_new_status := 'cleaning';
    else
        v_new_status := 'maintenance';
    end if;

    update public.maintenance_records
    set
        status = 'completed',
        resolution_notes = trim(p_resolution_notes),
        cost = p_cost,
        closed_at = clock_timestamp(),
        resolved_by = auth.uid(),
        safety_check_passed = p_safety_check_passed
    where id = p_maintenance_id;

    update public.product_units
    set status = v_new_status
    where id = v_record.product_unit_id;

    return jsonb_build_object(
        'maintenance_id', p_maintenance_id,
        'product_unit_id', v_record.product_unit_id,
        'status', 'completed',
        'stock_status', v_new_status,
        'safety_check_passed', p_safety_check_passed,
        'cost', p_cost
    );

end;
$$;


ALTER FUNCTION "public"."complete_maintenance"("p_maintenance_id" "uuid", "p_resolution_notes" "text", "p_safety_check_passed" boolean, "p_cost" numeric) OWNER TO "postgres";


COMMENT ON FUNCTION "public"."complete_maintenance"("p_maintenance_id" "uuid", "p_resolution_notes" "text", "p_safety_check_passed" boolean, "p_cost" numeric) IS 'Cloture et controle de securite apres maintenance';



CREATE OR REPLACE FUNCTION "public"."confirm_cleaning"("p_product_unit_id" "uuid", "p_is_safe" boolean, "p_condition_notes" "text" DEFAULT NULL::"text") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
    v_unit public.product_units%rowtype;
    v_new_status text;
    v_maintenance jsonb;

begin

    if auth.uid() is null
        or not babygo_security.is_admin()
    then
        raise exception 'Acces administrateur obligatoire'
            using errcode = '42501';
    end if;

    if p_is_safe is null then
        raise exception
            'Le resultat du controle est obligatoire';
    end if;

    select *
    into v_unit
    from public.product_units
    where id = p_product_unit_id
    for update;

    if not found then
        raise exception 'Exemplaire introuvable';
    end if;

    if v_unit.status <> 'cleaning' then
        raise exception
            'Le materiel doit etre en attente de nettoyage';
    end if;

    if exists (
        select 1
        from public.reservation_items
        where product_unit_id = p_product_unit_id
        and status = 'in_progress'
    ) then
        raise exception
            'Le materiel est encore en location';
    end if;

    if exists (
        select 1
        from public.maintenance_records
        where product_unit_id = p_product_unit_id
        and status in ('open', 'in_progress')
    ) then
        raise exception
            'Une intervention de maintenance est encore active';
    end if;

    if p_is_safe = true then

        v_new_status := 'available';

        update public.product_units
        set
            status = v_new_status,
            condition_notes = case
                when nullif(trim(p_condition_notes), '') is null
                    then condition_notes
                else concat_ws(
                    E'\n',
                    nullif(condition_notes, ''),
                    trim(p_condition_notes)
                )
            end
        where id = p_product_unit_id;

    else

        if nullif(trim(p_condition_notes), '') is null then
            raise exception
                'Une description du defaut est obligatoire';
        end if;

        v_maintenance := public.open_maintenance(
            p_product_unit_id,
            'corrective',
            p_condition_notes
        );

        v_new_status := 'maintenance';

    end if;

    return jsonb_build_object(
        'product_unit_id', p_product_unit_id,
        'inventory_code', v_unit.inventory_code,
        'previous_status', v_unit.status,
        'status', v_new_status,
        'is_safe', p_is_safe,
        'maintenance_id',
            v_maintenance ->> 'maintenance_id',
        'affected_bookings',
            v_maintenance -> 'affected_bookings',
        'message', case
            when p_is_safe then
                'Materiel nettoye et controle'
            else
                'Materiel place en maintenance'
        end
    );

end;
$$;


ALTER FUNCTION "public"."confirm_cleaning"("p_product_unit_id" "uuid", "p_is_safe" boolean, "p_condition_notes" "text") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."confirm_cleaning"("p_product_unit_id" "uuid", "p_is_safe" boolean, "p_condition_notes" "text") IS 'Validation du nettoyage avec creation automatique de maintenance';



CREATE OR REPLACE FUNCTION "public"."confirm_deposit_receipt"("p_deposit_id" "uuid") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
    v_reservation public.reservations%rowtype;
    v_deposit public.deposits%rowtype;

begin

    if auth.uid() is null
        or not babygo_security.is_admin()
    then
        raise exception 'Acces administrateur obligatoire'
            using errcode = '42501';
    end if;

    select r.*
    into v_reservation
    from public.reservations r
    join public.deposits d
        on d.reservation_id = r.id
    where d.id = p_deposit_id
    for update of r;

    if not found then
        raise exception 'Caution introuvable';
    end if;

    select *
    into strict v_deposit
    from public.deposits
    where id = p_deposit_id
    for update;

    if v_deposit.status <> 'pending' then
        raise exception
            'La caution doit etre en attente de reception';
    end if;

    if v_reservation.status not in (
        'confirmed', 'in_progress'
    ) then
        raise exception
            'Statut de reservation incompatible';
    end if;

    update public.deposits
    set
        status = 'held',
        received_at = clock_timestamp(),
        updated_at = clock_timestamp()
    where id = p_deposit_id
    returning * into v_deposit;

    return to_jsonb(v_deposit);

end;
$$;


ALTER FUNCTION "public"."confirm_deposit_receipt"("p_deposit_id" "uuid") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."confirm_deposit_receipt"("p_deposit_id" "uuid") IS 'Enregistrement de la reception effective de la caution';



CREATE OR REPLACE FUNCTION "public"."confirm_payment"("p_payment_id" "uuid", "p_provider_reference" "text", "p_amount" numeric, "p_currency" "text") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
    v_payment public.payments%rowtype;

begin

    select *
    into v_payment
    from public.payments
    where id = p_payment_id
    for update;

    if not found then
        raise exception 'Paiement introuvable';
    end if;

    if nullif(trim(p_provider_reference), '') is null
        or v_payment.provider_reference
            is distinct from trim(p_provider_reference)
    then
        raise exception 'Reference de paiement incorrecte';
    end if;

    if p_amount is distinct from v_payment.amount then
        raise exception 'Montant du paiement incorrect';
    end if;

    if upper(trim(p_currency))
        is distinct from v_payment.currency
    then
        raise exception 'Devise du paiement incorrecte';
    end if;

    if v_payment.status in (
        'paid',
        'partially_refunded',
        'refunded'
    ) then
        return to_jsonb(v_payment);
    end if;

    if v_payment.status <> 'pending' then
        raise exception 'Le paiement doit etre en attente';
    end if;

    if v_payment.rental_extension_id is not null
        and not exists (
            select 1
            from public.rental_extensions
            where id = v_payment.rental_extension_id
            and reservation_id = v_payment.reservation_id
            and status = 'approved'
            and separate_payment = true
            and additional_amount = v_payment.amount
        )
    then
        raise exception 'Prolongation non validee';
    end if;

    update public.payments
    set
        status = 'paid',
        paid_at = clock_timestamp(),
        updated_at = clock_timestamp()
    where id = p_payment_id
    returning * into v_payment;

    return to_jsonb(v_payment);

end;
$$;


ALTER FUNCTION "public"."confirm_payment"("p_payment_id" "uuid", "p_provider_reference" "text", "p_amount" numeric, "p_currency" "text") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."confirm_payment"("p_payment_id" "uuid", "p_provider_reference" "text", "p_amount" numeric, "p_currency" "text") IS 'Confirmation du paiement initial ou supplementaire';



CREATE OR REPLACE FUNCTION "public"."confirm_pickup"("p_reservation_id" "uuid") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
    v_reservation public.reservations%rowtype;
    v_pickup_at timestamptz;
    v_item_count bigint;

begin

    if auth.uid() is null
        or not babygo_security.is_admin()
    then
        raise exception 'Acces administrateur obligatoire'
            using errcode = '42501';
    end if;

    select *
    into v_reservation
    from public.reservations
    where id = p_reservation_id
    for update;

    if not found then
        raise exception 'Reservation introuvable';
    end if;

    if v_reservation.status <> 'confirmed' then
        raise exception
            'La reservation doit etre confirmee';
    end if;

    if v_reservation.actual_pickup_at is not null then
        raise exception
            'Le retrait a deja ete enregistre';
    end if;

    select count(*)
    into v_item_count
    from public.reservation_items
    where reservation_id = p_reservation_id;

    if v_item_count = 0 then
        raise exception
            'Aucun article dans cette reservation';
    end if;

    perform pu.id
    from public.product_units pu
    join public.reservation_items ri
        on ri.product_unit_id = pu.id
    where ri.reservation_id = p_reservation_id
    order by pu.product_id, pu.id
    for update of pu;

    if exists (
        select 1
        from public.reservation_items ri
        join public.product_units pu
            on pu.id = ri.product_unit_id
        where ri.reservation_id = p_reservation_id
        and pu.status <> 'available'
    ) then
        raise exception
            'Un ou plusieurs articles ne sont pas prets';
    end if;

    if exists (
        select 1
        from public.reservation_items ri
        join public.reservation_items other_ri
            on other_ri.product_unit_id = ri.product_unit_id
        where ri.reservation_id = p_reservation_id
        and other_ri.reservation_id <> p_reservation_id
        and other_ri.status = 'in_progress'
    ) then
        raise exception
            'Un article est encore en location';
    end if;

    v_pickup_at := clock_timestamp();

    if v_pickup_at < v_reservation.pickup_at then
        raise exception
            'La date de retrait est trop anticipee';
    end if;

    if v_pickup_at >= v_reservation.return_at then
        raise exception
            'La periode de location est depassee';
    end if;

    update public.reservations
    set
        status = 'in_progress',
        actual_pickup_at = v_pickup_at
    where id = p_reservation_id;

    update public.product_units pu
    set status = 'rented'
    where exists (
        select 1
        from public.reservation_items ri
        where ri.product_unit_id = pu.id
        and ri.reservation_id = p_reservation_id
    );

    return jsonb_build_object(
        'reservation_id', p_reservation_id,
        'reference', v_reservation.reference,
        'status', 'in_progress',
        'actual_pickup_at', v_pickup_at,
        'items_count', v_item_count,
        'message', 'Retrait confirme avec succes'
    );

end;
$$;


ALTER FUNCTION "public"."confirm_pickup"("p_reservation_id" "uuid") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."confirm_pickup"("p_reservation_id" "uuid") IS 'Confirmation securisee du retrait du materiel BabyGo';



CREATE OR REPLACE FUNCTION "public"."confirm_return"("p_reservation_id" "uuid") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
    v_reservation public.reservations%rowtype;
    v_return_at timestamptz;
    v_item_count bigint;
    v_is_late boolean;

begin

    if auth.uid() is null
        or not babygo_security.is_admin()
    then
        raise exception 'Acces administrateur obligatoire'
            using errcode = '42501';
    end if;

    select *
    into v_reservation
    from public.reservations
    where id = p_reservation_id
    for update;

    if not found then
        raise exception 'Reservation introuvable';
    end if;

    if v_reservation.status <> 'in_progress' then
        raise exception
            'La reservation doit etre en cours';
    end if;

    if v_reservation.actual_pickup_at is null then
        raise exception
            'Le retrait du materiel est introuvable';
    end if;

    if v_reservation.actual_return_at is not null then
        raise exception
            'Le retour a deja ete enregistre';
    end if;

    select count(*)
    into v_item_count
    from public.reservation_items
    where reservation_id = p_reservation_id;

    if v_item_count = 0 then
        raise exception
            'Aucun article dans cette reservation';
    end if;

    perform pu.id
    from public.product_units pu
    join public.reservation_items ri
        on ri.product_unit_id = pu.id
    where ri.reservation_id = p_reservation_id
    order by pu.product_id, pu.id
    for update of pu;

    if exists (
        select 1
        from public.reservation_items ri
        join public.product_units pu
            on pu.id = ri.product_unit_id
        where ri.reservation_id = p_reservation_id
        and pu.status <> 'rented'
    ) then
        raise exception
            'Etat incoherent des articles en location';
    end if;

    if exists (
        select 1
        from public.reservation_items ri
        join public.reservation_items other_ri
            on other_ri.product_unit_id = ri.product_unit_id
        where ri.reservation_id = p_reservation_id
        and other_ri.reservation_id <> p_reservation_id
        and other_ri.status = 'in_progress'
    ) then
        raise exception
            'Un article est associe a une autre location en cours';
    end if;

    v_return_at := clock_timestamp();

    if v_return_at < v_reservation.actual_pickup_at then
        raise exception 'Date de retour incoherente';
    end if;

    v_is_late := v_return_at > v_reservation.return_at;

    update public.reservations
    set
        status = 'completed',
        actual_return_at = v_return_at
    where id = p_reservation_id;

    update public.product_units pu
    set status = 'cleaning'
    where exists (
        select 1
        from public.reservation_items ri
        where ri.product_unit_id = pu.id
        and ri.reservation_id = p_reservation_id
    );

    return jsonb_build_object(
        'reservation_id', p_reservation_id,
        'reference', v_reservation.reference,
        'status', 'completed',
        'actual_return_at', v_return_at,
        'is_late', v_is_late,
        'items_count', v_item_count,
        'message', 'Retour confirme avec succes'
    );

end;
$$;


ALTER FUNCTION "public"."confirm_return"("p_reservation_id" "uuid") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."confirm_return"("p_reservation_id" "uuid") IS 'Confirmation securisee du retour du materiel BabyGo';



CREATE OR REPLACE FUNCTION "public"."create_booking"("p_start_at" timestamp with time zone, "p_end_at" timestamp with time zone, "p_product_ids" "uuid"[], "p_terms_accepted" boolean, "p_customer_notes" "text" DEFAULT NULL::"text") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
    v_user_id uuid;
    v_reservation_id uuid;
    v_reference text;
    v_product record;
    v_unit record;
    v_price numeric;
    v_rental_days integer;
    v_allocated integer;
    v_subtotal numeric := 0;
    v_result jsonb;

begin

    v_user_id := auth.uid();

    if v_user_id is null then
        raise exception 'Connexion obligatoire';
    end if;

    if not exists (
        select 1
        from public.profiles
        where id = v_user_id
    ) then
        raise exception 'Profil utilisateur introuvable';
    end if;

    if p_start_at is null
        or p_end_at is null
        or not isfinite(p_start_at)
        or not isfinite(p_end_at)
        or p_start_at < now()
        or p_end_at <= p_start_at
    then
        raise exception 'Dates de location invalides';
    end if;

    if p_product_ids is null
        or cardinality(p_product_ids) = 0
    then
        raise exception 'Le panier est vide';
    end if;

    if array_ndims(p_product_ids) <> 1 then
        raise exception 'Format du panier invalide';
    end if;

    if array_position(p_product_ids, null) is not null then
        raise exception 'Produit invalide';
    end if;

    if p_terms_accepted is distinct from true then
        raise exception 'Les conditions generales doivent etre acceptees';
    end if;

    v_rental_days := greatest(
        1,
        ceil(
            extract(epoch from (p_end_at - p_start_at))
            / 86400
        )::integer
    );

    perform p.id
    from public.products p
    where p.id = any(p_product_ids)
    order by p.id
    for update;

    insert into public.reservations (
        user_id,
        pickup_at,
        return_at,
        status,
        customer_notes,
        terms_accepted_at
    )
    values (
        v_user_id,
        p_start_at,
        p_end_at,
        'confirmed',
        p_customer_notes,
        now()
    )
    returning id, reference
    into v_reservation_id, v_reference;

    for v_product in

        select
            requested.product_id,
            count(*)::integer as quantity
        from unnest(p_product_ids)
            as requested(product_id)
        group by requested.product_id
        order by requested.product_id

    loop

        select p.price_per_day
        into v_price
        from public.products p
        join public.categories c
            on c.id = p.category_id
        where p.id = v_product.product_id
        and p.is_active = true
        and c.is_active = true;

        if not found then
            raise exception 'Produit inexistant ou indisponible';
        end if;

        v_allocated := 0;

        for v_unit in

            select pu.id
            from public.product_units pu
            where pu.product_id = v_product.product_id

            and (
                pu.status = 'available'

                or (
                    pu.status = 'rented'
                    and exists (
                        select 1
                        from public.reservation_items ri
                        where ri.product_unit_id = pu.id
                        and ri.status = 'in_progress'
                        and ri.end_at > now()
                        and ri.end_at <= p_start_at
                    )
                )
            )

            and not exists (
                select 1
                from public.reservation_items ri
                where ri.product_unit_id = pu.id
                and ri.status = 'in_progress'
                and ri.end_at <= now()
            )

            and not exists (
                select 1
                from public.reservation_items ri
                where ri.product_unit_id = pu.id
                and ri.status in (
                    'pending',
                    'confirmed',
                    'in_progress'
                )
                and tstzrange(
                    ri.start_at, ri.end_at, '[)'
                ) && tstzrange(
                    p_start_at, p_end_at, '[)'
                )
            )

            order by pu.id
            limit v_product.quantity
            for update of pu

        loop

            insert into public.reservation_items (
                reservation_id,
                product_unit_id,
                start_at,
                end_at,
                unit_price_per_day,
                rental_days,
                status
            )
            values (
                v_reservation_id,
                v_unit.id,
                p_start_at,
                p_end_at,
                v_price,
                v_rental_days,
                'confirmed'
            );

            v_allocated := v_allocated + 1;

            v_subtotal := v_subtotal
                + (v_price * v_rental_days);

        end loop;

        if v_allocated < v_product.quantity then
            raise exception
                'Stock insuffisant pour le produit %',
                v_product.product_id;
        end if;

    end loop;

    update public.reservations
    set subtotal = v_subtotal
    where id = v_reservation_id;

    select jsonb_build_object(
        'reservation_id', r.id,
        'reference', r.reference,
        'status', r.status,
        'rental_days', v_rental_days,
        'total_price', r.total_price
    )
    into v_result
    from public.reservations r
    where r.id = v_reservation_id;

    return v_result;

end;
$$;


ALTER FUNCTION "public"."create_booking"("p_start_at" timestamp with time zone, "p_end_at" timestamp with time zone, "p_product_ids" "uuid"[], "p_terms_accepted" boolean, "p_customer_notes" "text") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."create_booking"("p_start_at" timestamp with time zone, "p_end_at" timestamp with time zone, "p_product_ids" "uuid"[], "p_terms_accepted" boolean, "p_customer_notes" "text") IS 'Cree une reservation BabyGo avec attribution securisee du stock';



CREATE OR REPLACE FUNCTION "public"."create_deposit"("p_reservation_id" "uuid", "p_amount" numeric) RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
    v_reservation public.reservations%rowtype;
    v_deposit public.deposits%rowtype;

begin

    if auth.uid() is null
        or not babygo_security.is_admin()
    then
        raise exception 'Acces administrateur obligatoire'
            using errcode = '42501';
    end if;

    if p_amount is null
        or not (p_amount between 0.01 and 99999999.99)
        or p_amount <> round(p_amount, 2)
    then
        raise exception 'Montant de caution invalide';
    end if;

    select *
    into v_reservation
    from public.reservations
    where id = p_reservation_id
    for update;

    if not found then
        raise exception 'Reservation introuvable';
    end if;

    if v_reservation.status <> 'confirmed' then
        raise exception
            'La reservation doit etre confirmee';
    end if;

    if exists (
        select 1
        from public.deposits
        where reservation_id = p_reservation_id
    ) then
        raise exception
            'Une caution existe deja pour cette reservation';
    end if;

    insert into public.deposits (
        reservation_id,
        amount,
        currency,
        status
    )
    values (
        p_reservation_id,
        p_amount,
        'EUR',
        'pending'
    )
    returning * into v_deposit;

    return to_jsonb(v_deposit);

end;
$$;


ALTER FUNCTION "public"."create_deposit"("p_reservation_id" "uuid", "p_amount" numeric) OWNER TO "postgres";


COMMENT ON FUNCTION "public"."create_deposit"("p_reservation_id" "uuid", "p_amount" numeric) IS 'Creation securisee d une demande de caution BabyGo';



CREATE OR REPLACE FUNCTION "public"."create_extension_payment"("p_extension_id" "uuid", "p_provider" "text", "p_provider_reference" "text") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
    v_reservation public.reservations%rowtype;
    v_extension public.rental_extensions%rowtype;
    v_payment public.payments%rowtype;
    v_provider text;
    v_reference text;
    v_net_paid numeric;

begin

    v_provider := lower(trim(p_provider));
    v_reference := trim(p_provider_reference);

    if v_provider is null
        or length(v_provider) not between 1 and 100
    then
        raise exception 'Prestataire invalide';
    end if;

    if nullif(v_reference, '') is null then
        raise exception 'Reference de paiement obligatoire';
    end if;

    select r.*
    into v_reservation
    from public.reservations r
    join public.rental_extensions e
        on e.reservation_id = r.id
    where e.id = p_extension_id
    for update of r;

    if not found then
        raise exception 'Prolongation introuvable';
    end if;

    select *
    into strict v_extension
    from public.rental_extensions
    where id = p_extension_id
    for update;

    if v_extension.status <> 'approved'
        or not v_extension.separate_payment
        or v_extension.additional_amount <= 0
    then
        raise exception
            'Aucun paiement supplementaire autorise';
    end if;

    select *
    into v_payment
    from public.payments
    where provider = v_provider
    and provider_reference = v_reference;

    if found then

        if v_payment.rental_extension_id
            is distinct from p_extension_id
        then
            raise exception
                'Reference de paiement deja utilisee';
        end if;

        return to_jsonb(v_payment);

    end if;

    if v_reservation.status not in (
        'confirmed',
        'in_progress'
    ) then
        raise exception 'Reservation non eligible';
    end if;

    perform id
    from public.payments
    where reservation_id = v_reservation.id
    order by id
    for update;

    if not exists (
        select 1
        from public.payments
        where reservation_id = v_reservation.id
        and rental_extension_id is null
        and status = 'paid'
    ) then
        raise exception
            'Le paiement initial doit etre encaisse';
    end if;

    select coalesce(
        sum(amount - refunded_amount), 0
    )
    into v_net_paid
    from public.payments
    where reservation_id = v_reservation.id
    and status in (
        'paid',
        'partially_refunded',
        'refunded'
    );

    if v_net_paid is distinct from
        v_reservation.total_price
        - v_extension.additional_amount
    then
        raise exception 'Solde de reservation incoherent';
    end if;

    select *
    into v_payment
    from public.payments
    where rental_extension_id = p_extension_id
    and status in (
        'pending',
        'paid',
        'partially_refunded',
        'refunded'
    )
    for update;

    if found then

        if v_payment.status = 'pending'
            and v_payment.provider = v_provider
            and v_payment.provider_reference is null
            and v_payment.amount =
                v_extension.additional_amount
        then

            update public.payments
            set
                provider_reference = v_reference,
                updated_at = clock_timestamp()
            where id = v_payment.id
            returning * into v_payment;

            return to_jsonb(v_payment);

        end if;

        raise exception
            'Un paiement supplementaire existe deja';

    end if;

    insert into public.payments(
        reservation_id,
        rental_extension_id,
        amount,
        currency,
        provider,
        provider_reference,
        status
    )
    values (
        v_reservation.id,
        p_extension_id,
        v_extension.additional_amount,
        'EUR',
        v_provider,
        v_reference,
        'pending'
    )
    returning * into v_payment;

    return to_jsonb(v_payment);

end;
$$;


ALTER FUNCTION "public"."create_extension_payment"("p_extension_id" "uuid", "p_provider" "text", "p_provider_reference" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."create_payment"("p_reservation_id" "uuid", "p_provider" "text", "p_provider_reference" "text") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
    v_reservation public.reservations%rowtype;
    v_payment public.payments%rowtype;
    v_provider text;
    v_reference text;

begin

    v_provider := lower(trim(p_provider));
    v_reference := trim(p_provider_reference);

    if v_provider is null
        or length(v_provider) not between 1 and 100
    then
        raise exception 'Prestataire invalide';
    end if;

    if nullif(v_reference, '') is null then
        raise exception
            'Reference de paiement obligatoire';
    end if;

    select *
    into v_reservation
    from public.reservations
    where id = p_reservation_id
    for update;

    if not found then
        raise exception 'Reservation introuvable';
    end if;

    select *
    into v_payment
    from public.payments
    where provider = v_provider
    and provider_reference = v_reference;

    if found then

        if v_payment.reservation_id <> p_reservation_id
            or v_payment.rental_extension_id is not null
        then
            raise exception
                'Reference de paiement deja utilisee';
        end if;

        return to_jsonb(v_payment);

    end if;

    if v_reservation.status <> 'confirmed' then
        raise exception
            'La reservation doit etre confirmee';
    end if;

    if v_reservation.total_price is null
        or not (
            v_reservation.total_price
            between 0.01 and 99999999.99
        )
        or v_reservation.total_price <>
            round(v_reservation.total_price, 2)
    then
        raise exception
            'Montant de reservation invalide';
    end if;

    if exists (
        select 1
        from public.payments
        where reservation_id = p_reservation_id
        and rental_extension_id is null
        and status in (
            'pending',
            'paid',
            'partially_refunded',
            'refunded'
        )
    ) then
        raise exception
            'Un paiement actif ou encaisse existe deja';
    end if;

    if exists (
        select 1
        from public.payments
        where reservation_id = p_reservation_id
        and rental_extension_id is not null
    ) then
        raise exception
            'Historique des paiements incoherent';
    end if;

    insert into public.payments (
        reservation_id,
        rental_extension_id,
        amount,
        currency,
        provider,
        provider_reference,
        status
    )
    values (
        p_reservation_id,
        null,
        v_reservation.total_price,
        'EUR',
        v_provider,
        v_reference,
        'pending'
    )
    returning * into v_payment;

    return to_jsonb(v_payment);

end;
$$;


ALTER FUNCTION "public"."create_payment"("p_reservation_id" "uuid", "p_provider" "text", "p_provider_reference" "text") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."create_payment"("p_reservation_id" "uuid", "p_provider" "text", "p_provider_reference" "text") IS 'Creation du paiement initial de la location BabyGo';



CREATE OR REPLACE FUNCTION "public"."fail_payment"("p_payment_id" "uuid", "p_status" "text" DEFAULT 'failed'::"text") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
    v_payment public.payments%rowtype;

begin

    if p_status is null
        or p_status not in (
            'failed',
            'cancelled'
        )
    then
        raise exception 'Statut de paiement invalide';
    end if;

    select *
    into v_payment
    from public.payments
    where id = p_payment_id
    for update;

    if not found then
        raise exception 'Paiement introuvable';
    end if;

    if v_payment.status = p_status then
        return to_jsonb(v_payment);
    end if;

    if v_payment.status <> 'pending' then
        raise exception
            'Seul un paiement en attente peut etre annule ou refuse';
    end if;

    update public.payments
    set
        status = p_status,
        updated_at = clock_timestamp()
    where id = p_payment_id
    returning * into v_payment;

    return to_jsonb(v_payment);

end;
$$;


ALTER FUNCTION "public"."fail_payment"("p_payment_id" "uuid", "p_status" "text") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."fail_payment"("p_payment_id" "uuid", "p_status" "text") IS 'Enregistrement d un echec ou annulation de paiement';



CREATE OR REPLACE FUNCTION "public"."get_or_create_cart"() RETURNS "uuid"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
    v_user_id uuid;
    v_cart_id uuid;

begin

    v_user_id := auth.uid();

    if v_user_id is null then
        raise exception 'Connexion obligatoire'
            using errcode = '42501';
    end if;

    if not exists (
        select 1
        from public.profiles
        where id = v_user_id
    ) then
        raise exception 'Profil utilisateur introuvable';
    end if;

    insert into public.carts (user_id)
    values (v_user_id)
    on conflict (user_id) do nothing;

    select id into strict v_cart_id
    from public.carts
    where user_id = v_user_id
    for update;

    return v_cart_id;

end;
$$;


ALTER FUNCTION "public"."get_or_create_cart"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."get_or_create_cart"() IS 'Creation ou recuperation du panier client BabyGo';



CREATE OR REPLACE FUNCTION "public"."get_product_availability"("p_start_at" timestamp with time zone, "p_end_at" timestamp with time zone) RETURNS TABLE("product_id" "uuid", "available_stock" bigint)
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
begin

    if p_start_at is null
        or p_end_at is null
        or not isfinite(p_start_at)
        or not isfinite(p_end_at)
        or p_end_at <= p_start_at
        or p_start_at < now()
    then
        raise exception 'Periode de location invalide'
            using errcode = '22023';
    end if;

    return query
    select
        p.id,
        count(pu.id) as available_stock

    from public.products p

    join public.categories c
        on c.id = p.category_id

    left join public.product_units pu
        on pu.product_id = p.id

        and (
            pu.status = 'available'

            or (
                pu.status = 'rented'
                and exists (
                    select 1
                    from public.reservation_items ri
                    where ri.product_unit_id = pu.id
                    and ri.status = 'in_progress'
                    and ri.end_at > now()
                    and ri.end_at <= p_start_at
                )
            )
        )

        and not exists (
            select 1
            from public.reservation_items ri
            where ri.product_unit_id = pu.id
            and ri.status = 'in_progress'
            and ri.end_at <= now()
        )

        and not exists (
            select 1
            from public.reservation_items ri
            where ri.product_unit_id = pu.id

            and ri.status in (
                'pending',
                'confirmed',
                'in_progress'
            )

            and tstzrange(
                ri.start_at, ri.end_at, '[)'
            ) && tstzrange(
                p_start_at, p_end_at, '[)'
            )
        )

    where p.is_active = true
    and c.is_active = true

    group by p.id;

end;
$$;


ALTER FUNCTION "public"."get_product_availability"("p_start_at" timestamp with time zone, "p_end_at" timestamp with time zone) OWNER TO "postgres";


COMMENT ON FUNCTION "public"."get_product_availability"("p_start_at" timestamp with time zone, "p_end_at" timestamp with time zone) IS 'Calcule les disponibilites des produits BabyGo sur une periode';



CREATE OR REPLACE FUNCTION "public"."open_maintenance"("p_product_unit_id" "uuid", "p_intervention_type" "text", "p_issue_description" "text") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
    v_unit public.product_units%rowtype;
    v_maintenance_id uuid;
    v_affected_bookings bigint;

begin

    if auth.uid() is null
        or not babygo_security.is_admin()
    then
        raise exception 'Acces administrateur obligatoire'
            using errcode = '42501';
    end if;

    if p_intervention_type is null
        or p_intervention_type not in (
            'preventive',
            'corrective',
            'safety_check'
        )
    then
        raise exception 'Type intervention invalide';
    end if;

    if nullif(trim(p_issue_description), '') is null then
        raise exception 'Description obligatoire';
    end if;

    select *
    into v_unit
    from public.product_units
    where id = p_product_unit_id
    for update;

    if not found then
        raise exception 'Exemplaire introuvable';
    end if;

    if v_unit.status in ('rented', 'retired') then
        raise exception
            'Etat du materiel incompatible avec la maintenance';
    end if;

    if exists (
        select 1
        from public.reservation_items
        where product_unit_id = p_product_unit_id
        and status = 'in_progress'
    ) then
        raise exception 'Le materiel est encore en location';
    end if;

    if exists (
        select 1
        from public.maintenance_records
        where product_unit_id = p_product_unit_id
        and status in ('open', 'in_progress')
    ) then
        raise exception 'Une intervention existe deja';
    end if;

    insert into public.maintenance_records (
        product_unit_id,
        intervention_type,
        issue_description,
        status,
        reported_by,
        opened_at
    )
    values (
        p_product_unit_id,
        p_intervention_type,
        trim(p_issue_description),
        'open',
        auth.uid(),
        clock_timestamp()
    )
    returning id into v_maintenance_id;

    update public.product_units
    set
        status = 'maintenance',
        condition_notes = concat_ws(
            E'\n',
            nullif(condition_notes, ''),
            trim(p_issue_description)
        )
    where id = p_product_unit_id;

    select count(distinct reservation_id)
    into v_affected_bookings
    from public.reservation_items
    where product_unit_id = p_product_unit_id
    and status in ('pending', 'confirmed')
    and end_at > clock_timestamp();

    return jsonb_build_object(
        'maintenance_id', v_maintenance_id,
        'product_unit_id', p_product_unit_id,
        'status', 'open',
        'stock_status', 'maintenance',
        'affected_bookings', v_affected_bookings
    );

end;
$$;


ALTER FUNCTION "public"."open_maintenance"("p_product_unit_id" "uuid", "p_intervention_type" "text", "p_issue_description" "text") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."open_maintenance"("p_product_unit_id" "uuid", "p_intervention_type" "text", "p_issue_description" "text") IS 'Ouverture securisee d une intervention BabyGo';



CREATE OR REPLACE FUNCTION "public"."refund_payment"("p_payment_id" "uuid", "p_total_refunded" numeric) RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
    v_payment public.payments%rowtype;
    v_new_status text;

begin

    select *
    into v_payment
    from public.payments
    where id = p_payment_id
    for update;

    if not found then
        raise exception 'Paiement introuvable';
    end if;

    if v_payment.status not in (
        'paid',
        'partially_refunded',
        'refunded'
    ) then
        raise exception
            'Le paiement doit avoir ete encaisse';
    end if;

    if p_total_refunded is null
        or not (
            p_total_refunded
            between 0.01 and v_payment.amount
        )
        or p_total_refunded <>
            round(p_total_refunded, 2)
    then
        raise exception 'Montant de remboursement invalide';
    end if;

    if p_total_refunded <= v_payment.refunded_amount then
        return to_jsonb(v_payment);
    end if;

    if p_total_refunded = v_payment.amount then
        v_new_status := 'refunded';
    else
        v_new_status := 'partially_refunded';
    end if;

    update public.payments
    set
        status = v_new_status,
        refunded_amount = p_total_refunded,
        last_refund_at = clock_timestamp(),
        updated_at = clock_timestamp()
    where id = p_payment_id
    returning * into v_payment;

    return to_jsonb(v_payment);

end;
$$;


ALTER FUNCTION "public"."refund_payment"("p_payment_id" "uuid", "p_total_refunded" numeric) OWNER TO "postgres";


COMMENT ON FUNCTION "public"."refund_payment"("p_payment_id" "uuid", "p_total_refunded" numeric) IS 'Enregistrement du montant cumule rembourse';



CREATE OR REPLACE FUNCTION "public"."reject_extension"("p_extension_id" "uuid", "p_reason" "text") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
    v_extension public.rental_extensions%rowtype;
    v_reservation_id uuid;
    v_reason text;

begin

    if auth.uid() is null
        or not babygo_security.is_admin()
    then
        raise exception 'Acces administrateur obligatoire'
            using errcode = '42501';
    end if;

    v_reason := nullif(trim(p_reason), '');

    if v_reason is null then
        raise exception 'Motif de refus obligatoire';
    end if;

    select r.id
    into v_reservation_id
    from public.reservations r
    join public.rental_extensions e
        on e.reservation_id = r.id
    where e.id = p_extension_id
    for update of r;

    if not found then
        raise exception
            'Demande de prolongation introuvable';
    end if;

    select *
    into strict v_extension
    from public.rental_extensions
    where id = p_extension_id
    for update;

    if v_extension.status <> 'pending' then
        raise exception
            'La demande doit etre en attente';
    end if;

    update public.rental_extensions
    set
        status = 'rejected',
        decision_reason = v_reason,
        decided_by = auth.uid(),
        decided_at = clock_timestamp(),
        updated_at = clock_timestamp()
    where id = p_extension_id
    returning * into v_extension;

    return to_jsonb(v_extension);

end;
$$;


ALTER FUNCTION "public"."reject_extension"("p_extension_id" "uuid", "p_reason" "text") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."reject_extension"("p_extension_id" "uuid", "p_reason" "text") IS 'Refus administratif avec justification obligatoire';



CREATE OR REPLACE FUNCTION "public"."request_extension"("p_reservation_id" "uuid", "p_new_return_at" timestamp with time zone) RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
    v_user_id uuid;
    v_reservation public.reservations%rowtype;
    v_extension public.rental_extensions%rowtype;
    v_quote record;

begin

    v_user_id := auth.uid();

    if v_user_id is null then
        raise exception 'Connexion obligatoire'
            using errcode = '42501';
    end if;

    select *
    into v_reservation
    from public.reservations
    where id = p_reservation_id
    and user_id = v_user_id
    for update;

    if not found then
        raise exception
            'Reservation introuvable ou acces non autorise';
    end if;

    if exists (
        select 1
        from public.rental_extensions
        where reservation_id = p_reservation_id
        and status = 'pending'
    ) then
        raise exception
            'Une demande de prolongation est deja en attente';
    end if;

    select *
    into strict v_quote
    from babygo_security.calculate_extension(
        p_reservation_id,
        p_new_return_at
    );

    insert into public.rental_extensions (
        reservation_id,
        requested_by,
        old_return_at,
        new_return_at,
        additional_days,
        additional_amount,
        currency,
        status
    )
    values (
        p_reservation_id,
        v_user_id,
        v_reservation.return_at,
        p_new_return_at,
        v_quote.additional_days,
        v_quote.additional_amount,
        'EUR',
        'pending'
    )
    returning * into v_extension;

    return to_jsonb(v_extension);

end;
$$;


ALTER FUNCTION "public"."request_extension"("p_reservation_id" "uuid", "p_new_return_at" timestamp with time zone) OWNER TO "postgres";


COMMENT ON FUNCTION "public"."request_extension"("p_reservation_id" "uuid", "p_new_return_at" timestamp with time zone) IS 'Demande de prolongation par le proprietaire';





CREATE OR REPLACE FUNCTION "public"."set_cart_dates"("p_start_at" timestamp with time zone, "p_end_at" timestamp with time zone) RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
    v_cart_id uuid;

begin

    v_cart_id := public.get_or_create_cart();

    if p_start_at is not null
        or p_end_at is not null
    then

        if p_start_at is null
            or p_end_at is null
            or not isfinite(p_start_at)
            or not isfinite(p_end_at)
            or p_start_at < now()
            or p_end_at <= p_start_at
        then
            raise exception 'Dates de location invalides';
        end if;

        if exists (
            select 1
            from public.cart_items ci

            left join public.get_product_availability(
                p_start_at,
                p_end_at
            ) a on a.product_id = ci.product_id

            where ci.cart_id = v_cart_id
            and ci.quantity >
                coalesce(a.available_stock, 0)
        ) then
            raise exception
                'Stock insuffisant pour les nouvelles dates';
        end if;

    end if;

    update public.carts
    set
        pickup_at = p_start_at,
        return_at = p_end_at,
        updated_at = clock_timestamp()
    where id = v_cart_id;

    return jsonb_build_object(
        'cart_id', v_cart_id,
        'pickup_at', p_start_at,
        'return_at', p_end_at
    );

end;
$$;


ALTER FUNCTION "public"."set_cart_dates"("p_start_at" timestamp with time zone, "p_end_at" timestamp with time zone) OWNER TO "postgres";


COMMENT ON FUNCTION "public"."set_cart_dates"("p_start_at" timestamp with time zone, "p_end_at" timestamp with time zone) IS 'Gestion des dates de location du panier BabyGo';



CREATE OR REPLACE FUNCTION "public"."set_cart_item_quantity"("p_product_id" "uuid", "p_quantity" integer) RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
    v_cart_id uuid;
    v_cart public.carts%rowtype;
    v_available bigint;
    v_total_quantity bigint;

begin

    v_cart_id := public.get_or_create_cart();

    if p_product_id is null then
        raise exception 'Produit obligatoire';
    end if;

    if p_quantity is null
        or p_quantity < 0
        or p_quantity > 100
    then
        raise exception 'Quantite invalide';
    end if;

    if p_quantity = 0 then

        delete from public.cart_items
        where cart_id = v_cart_id
        and product_id = p_product_id;

    else

        if not exists (
            select 1
            from public.products p
            join public.categories c
                on c.id = p.category_id
            where p.id = p_product_id
            and p.is_active = true
            and c.is_active = true
        ) then
            raise exception
                'Produit inexistant ou indisponible';
        end if;

        select coalesce(sum(quantity), 0)
        into v_total_quantity
        from public.cart_items
        where cart_id = v_cart_id
        and product_id <> p_product_id;

        if v_total_quantity + p_quantity > 100 then
            raise exception
                'Nombre maximum de 100 articles depasse';
        end if;

        select *
        into strict v_cart
        from public.carts
        where id = v_cart_id;

        if v_cart.pickup_at is not null then

            select coalesce((
                select a.available_stock
                from public.get_product_availability(
                    v_cart.pickup_at,
                    v_cart.return_at
                ) a
                where a.product_id = p_product_id
            ), 0)
            into v_available;

            if p_quantity > v_available then
                raise exception
                    'Stock insuffisant pour ce produit';
            end if;

        end if;

        insert into public.cart_items (
            cart_id,
            product_id,
            quantity
        )
        values (
            v_cart_id,
            p_product_id,
            p_quantity
        )
        on conflict (cart_id, product_id)
        do update set
            quantity = excluded.quantity,
            updated_at = clock_timestamp();

    end if;

    update public.carts
    set updated_at = clock_timestamp()
    where id = v_cart_id;

    return jsonb_build_object(
        'cart_id', v_cart_id,
        'product_id', p_product_id,
        'quantity', p_quantity
    );

end;
$$;


ALTER FUNCTION "public"."set_cart_item_quantity"("p_product_id" "uuid", "p_quantity" integer) OWNER TO "postgres";


COMMENT ON FUNCTION "public"."set_cart_item_quantity"("p_product_id" "uuid", "p_quantity" integer) IS 'Gestion des produits et quantites du panier BabyGo';



CREATE OR REPLACE FUNCTION "public"."settle_deposit"("p_deposit_id" "uuid", "p_retained_amount" numeric, "p_retention_reason" "text" DEFAULT NULL::"text") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
    v_reservation public.reservations%rowtype;
    v_deposit public.deposits%rowtype;
    v_refunded_amount numeric;
    v_reason text;

begin

    if auth.uid() is null
        or not babygo_security.is_admin()
    then
        raise exception 'Acces administrateur obligatoire'
            using errcode = '42501';
    end if;

    select r.*
    into v_reservation
    from public.reservations r
    join public.deposits d
        on d.reservation_id = r.id
    where d.id = p_deposit_id
    for update of r;

    if not found then
        raise exception 'Caution introuvable';
    end if;

    select *
    into strict v_deposit
    from public.deposits
    where id = p_deposit_id
    for update;

    if v_deposit.status <> 'held' then
        raise exception
            'La caution doit avoir ete recue';
    end if;

    if v_reservation.status not in (
        'completed', 'cancelled'
    ) then
        raise exception
            'La reservation doit etre terminee ou annulee';
    end if;

    if v_reservation.status = 'completed'
        and v_reservation.actual_return_at is null
    then
        raise exception
            'Le retour du materiel doit etre enregistre';
    end if;

    if p_retained_amount is null
        or not (
            p_retained_amount between 0 and v_deposit.amount
        )
        or p_retained_amount <> round(p_retained_amount, 2)
    then
        raise exception 'Montant retenu invalide';
    end if;

    if v_reservation.status = 'cancelled'
        and p_retained_amount <> 0
    then
        raise exception
            'Une reservation annulee exige une restitution totale';
    end if;

    v_reason := nullif(trim(p_retention_reason), '');

    if p_retained_amount > 0
        and v_reason is null
    then
        raise exception
            'Une justification de la retenue est obligatoire';
    end if;

    if p_retained_amount = 0
        and v_reason is not null
    then
        raise exception
            'Aucune justification sans retenue';
    end if;

    v_refunded_amount :=
        v_deposit.amount - p_retained_amount;

    update public.deposits
    set
        status = 'settled',
        refunded_amount = v_refunded_amount,
        retained_amount = p_retained_amount,
        retention_reason = v_reason,
        settled_at = clock_timestamp(),
        updated_at = clock_timestamp()
    where id = p_deposit_id
    returning * into v_deposit;

    return to_jsonb(v_deposit);

end;
$$;


ALTER FUNCTION "public"."settle_deposit"("p_deposit_id" "uuid", "p_retained_amount" numeric, "p_retention_reason" "text") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."settle_deposit"("p_deposit_id" "uuid", "p_retained_amount" numeric, "p_retention_reason" "text") IS 'Enregistrement de la restitution et des retenues';



CREATE OR REPLACE FUNCTION "public"."start_maintenance"("p_maintenance_id" "uuid") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
    v_record public.maintenance_records%rowtype;
    v_unit public.product_units%rowtype;

begin

    if auth.uid() is null
        or not babygo_security.is_admin()
    then
        raise exception 'Acces administrateur obligatoire'
            using errcode = '42501';
    end if;

    select pu.*
    into v_unit
    from public.product_units pu
    join public.maintenance_records mr
        on mr.product_unit_id = pu.id
    where mr.id = p_maintenance_id
    for update of pu;

    if not found then
        raise exception 'Intervention introuvable';
    end if;

    select *
    into strict v_record
    from public.maintenance_records
    where id = p_maintenance_id
    for update;

    if v_record.status <> 'open' then
        raise exception
            'Intervention deja commencee ou terminee';
    end if;

    if v_unit.status <> 'maintenance' then
        raise exception 'Etat du materiel incoherent';
    end if;

    update public.maintenance_records
    set
        status = 'in_progress',
        started_at = clock_timestamp()
    where id = p_maintenance_id;

    return jsonb_build_object(
        'maintenance_id', p_maintenance_id,
        'product_unit_id', v_record.product_unit_id,
        'status', 'in_progress',
        'message', 'Intervention commencee'
    );

end;
$$;


ALTER FUNCTION "public"."start_maintenance"("p_maintenance_id" "uuid") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."start_maintenance"("p_maintenance_id" "uuid") IS 'Enregistrement du debut de maintenance BabyGo';



CREATE SEQUENCE IF NOT EXISTS "private"."reservation_reference_seq"
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE "private"."reservation_reference_seq" OWNER TO "postgres";

SET LOCAL default_tablespace = '';

SET LOCAL default_table_access_method = "heap";


CREATE TABLE IF NOT EXISTS "public"."cart_items" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "cart_id" "uuid" NOT NULL,
    "product_id" "uuid" NOT NULL,
    "quantity" integer DEFAULT 1 NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "cart_items_quantity_check" CHECK (("quantity" > 0))
);


ALTER TABLE "public"."cart_items" OWNER TO "postgres";


COMMENT ON TABLE "public"."cart_items" IS 'Produits et quantites ajoutes aux paniers BabyGo';



CREATE TABLE IF NOT EXISTS "public"."carts" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "pickup_at" timestamp with time zone,
    "return_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "valid_cart_dates" CHECK (((("pickup_at" IS NULL) AND ("return_at" IS NULL)) OR (("pickup_at" IS NOT NULL) AND ("return_at" IS NOT NULL) AND "isfinite"("pickup_at") AND "isfinite"("return_at") AND ("return_at" > "pickup_at"))))
);


ALTER TABLE "public"."carts" OWNER TO "postgres";


COMMENT ON TABLE "public"."carts" IS 'Paniers des clients BabyGo et dates de location selectionnees';



CREATE TABLE IF NOT EXISTS "public"."categories" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "name" "text" NOT NULL,
    "slug" "text" NOT NULL,
    "description" "text",
    "image_url" "text",
    "is_active" boolean DEFAULT true NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."categories" OWNER TO "postgres";


COMMENT ON TABLE "public"."categories" IS 'Catégories des articles à louer sur BabyGo';



CREATE TABLE IF NOT EXISTS "public"."deposits" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "reservation_id" "uuid" NOT NULL,
    "amount" numeric(10,2) NOT NULL,
    "currency" "text" DEFAULT 'EUR'::"text" NOT NULL,
    "status" "text" DEFAULT 'pending'::"text" NOT NULL,
    "refunded_amount" numeric(10,2) DEFAULT 0 NOT NULL,
    "retained_amount" numeric(10,2) DEFAULT 0 NOT NULL,
    "retention_reason" "text",
    "received_at" timestamp with time zone,
    "settled_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "deposits_amount_check" CHECK ((("amount" >= 0.01) AND ("amount" <= 99999999.99))),
    CONSTRAINT "deposits_currency_check" CHECK (("currency" = 'EUR'::"text")),
    CONSTRAINT "deposits_refunded_amount_check" CHECK (("refunded_amount" >= (0)::numeric)),
    CONSTRAINT "deposits_retained_amount_check" CHECK (("retained_amount" >= (0)::numeric)),
    CONSTRAINT "deposits_status_check" CHECK (("status" = ANY (ARRAY['pending'::"text", 'held'::"text", 'settled'::"text", 'cancelled'::"text"]))),
    CONSTRAINT "valid_deposit_amounts" CHECK ((("refunded_amount" + "retained_amount") <= "amount")),
    CONSTRAINT "valid_deposit_dates" CHECK (((("received_at" IS NULL) OR ("received_at" >= "created_at")) AND (("settled_at" IS NULL) OR (("received_at" IS NOT NULL) AND ("settled_at" >= "received_at"))))),
    CONSTRAINT "valid_deposit_retention" CHECK (((("retained_amount" = (0)::numeric) AND ("retention_reason" IS NULL)) OR (("retained_amount" > (0)::numeric) AND ("retention_reason" IS NOT NULL) AND ("length"(TRIM(BOTH FROM "retention_reason")) > 0)))),
    CONSTRAINT "valid_deposit_status" CHECK (((("status" = ANY (ARRAY['pending'::"text", 'cancelled'::"text"])) AND ("received_at" IS NULL) AND ("settled_at" IS NULL) AND ("refunded_amount" = (0)::numeric) AND ("retained_amount" = (0)::numeric)) OR (("status" = 'held'::"text") AND ("received_at" IS NOT NULL) AND ("settled_at" IS NULL) AND ("refunded_amount" = (0)::numeric) AND ("retained_amount" = (0)::numeric)) OR (("status" = 'settled'::"text") AND ("received_at" IS NOT NULL) AND ("settled_at" IS NOT NULL) AND (("refunded_amount" + "retained_amount") = "amount"))))
);


ALTER TABLE "public"."deposits" OWNER TO "postgres";


COMMENT ON TABLE "public"."deposits" IS 'Gestion des cautions associees aux locations BabyGo';



COMMENT ON COLUMN "public"."deposits"."amount" IS 'Montant initial de la caution demandee';



COMMENT ON COLUMN "public"."deposits"."refunded_amount" IS 'Montant restitue au client';



COMMENT ON COLUMN "public"."deposits"."retained_amount" IS 'Montant retenu sur la caution';



CREATE TABLE IF NOT EXISTS "public"."maintenance_records" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "product_unit_id" "uuid" NOT NULL,
    "intervention_type" "text" NOT NULL,
    "status" "text" DEFAULT 'open'::"text" NOT NULL,
    "issue_description" "text" NOT NULL,
    "resolution_notes" "text",
    "cost" numeric(10,2),
    "opened_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "started_at" timestamp with time zone,
    "closed_at" timestamp with time zone,
    "reported_by" "uuid" NOT NULL,
    "resolved_by" "uuid",
    "safety_check_passed" boolean,
    CONSTRAINT "maintenance_records_cost_check" CHECK (("cost" >= (0)::numeric)),
    CONSTRAINT "maintenance_records_intervention_type_check" CHECK (("intervention_type" = ANY (ARRAY['preventive'::"text", 'corrective'::"text", 'safety_check'::"text"]))),
    CONSTRAINT "maintenance_records_issue_description_check" CHECK (("length"(TRIM(BOTH FROM "issue_description")) > 0)),
    CONSTRAINT "maintenance_records_status_check" CHECK (("status" = ANY (ARRAY['open'::"text", 'in_progress'::"text", 'completed'::"text"]))),
    CONSTRAINT "valid_maintenance_dates" CHECK (((("started_at" IS NULL) OR ("started_at" >= "opened_at")) AND (("closed_at" IS NULL) OR (("started_at" IS NOT NULL) AND ("closed_at" >= "started_at"))))),
    CONSTRAINT "valid_maintenance_status" CHECK (((("status" = 'open'::"text") AND ("started_at" IS NULL) AND ("closed_at" IS NULL) AND ("resolved_by" IS NULL) AND ("safety_check_passed" IS NULL)) OR (("status" = 'in_progress'::"text") AND ("started_at" IS NOT NULL) AND ("closed_at" IS NULL) AND ("resolved_by" IS NULL) AND ("safety_check_passed" IS NULL)) OR (("status" = 'completed'::"text") AND ("started_at" IS NOT NULL) AND ("closed_at" IS NOT NULL) AND ("resolved_by" IS NOT NULL) AND ("safety_check_passed" IS NOT NULL) AND ("resolution_notes" IS NOT NULL) AND ("length"(TRIM(BOTH FROM "resolution_notes")) > 0))))
);


ALTER TABLE "public"."maintenance_records" OWNER TO "postgres";


COMMENT ON TABLE "public"."maintenance_records" IS 'Historique des interventions de maintenance du materiel BabyGo';



CREATE TABLE IF NOT EXISTS "public"."payments" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "reservation_id" "uuid" NOT NULL,
    "amount" numeric(10,2) NOT NULL,
    "currency" "text" DEFAULT 'EUR'::"text" NOT NULL,
    "provider" "text" NOT NULL,
    "provider_reference" "text",
    "status" "text" DEFAULT 'pending'::"text" NOT NULL,
    "refunded_amount" numeric(10,2) DEFAULT 0 NOT NULL,
    "paid_at" timestamp with time zone,
    "last_refund_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "rental_extension_id" "uuid",
    CONSTRAINT "payments_amount_check" CHECK ((("amount" >= 0.01) AND ("amount" <= 99999999.99))),
    CONSTRAINT "payments_currency_check" CHECK (("currency" = 'EUR'::"text")),
    CONSTRAINT "payments_provider_check" CHECK (((("length"("provider") >= 1) AND ("length"("provider") <= 100)) AND ("provider" = "lower"(TRIM(BOTH FROM "provider"))))),
    CONSTRAINT "payments_provider_reference_check" CHECK ((("provider_reference" IS NULL) OR (("length"(TRIM(BOTH FROM "provider_reference")) > 0) AND ("provider_reference" = TRIM(BOTH FROM "provider_reference"))))),
    CONSTRAINT "payments_status_check" CHECK (("status" = ANY (ARRAY['pending'::"text", 'paid'::"text", 'failed'::"text", 'cancelled'::"text", 'partially_refunded'::"text", 'refunded'::"text"]))),
    CONSTRAINT "valid_payment_amounts" CHECK ((("refunded_amount" >= (0)::numeric) AND ("refunded_amount" <= "amount"))),
    CONSTRAINT "valid_payment_dates" CHECK (((("paid_at" IS NULL) OR ("paid_at" >= "created_at")) AND (("last_refund_at" IS NULL) OR (("paid_at" IS NOT NULL) AND ("last_refund_at" >= "paid_at"))))),
    CONSTRAINT "valid_payment_status" CHECK (((("status" = ANY (ARRAY['pending'::"text", 'failed'::"text", 'cancelled'::"text"])) AND ("paid_at" IS NULL) AND ("last_refund_at" IS NULL) AND ("refunded_amount" = (0)::numeric)) OR (("status" = 'paid'::"text") AND ("provider_reference" IS NOT NULL) AND ("paid_at" IS NOT NULL) AND ("last_refund_at" IS NULL) AND ("refunded_amount" = (0)::numeric)) OR (("status" = 'partially_refunded'::"text") AND ("provider_reference" IS NOT NULL) AND ("paid_at" IS NOT NULL) AND ("last_refund_at" IS NOT NULL) AND ("refunded_amount" > (0)::numeric) AND ("refunded_amount" < "amount")) OR (("status" = 'refunded'::"text") AND ("provider_reference" IS NOT NULL) AND ("paid_at" IS NOT NULL) AND ("last_refund_at" IS NOT NULL) AND ("refunded_amount" = "amount"))))
);


ALTER TABLE "public"."payments" OWNER TO "postgres";


COMMENT ON TABLE "public"."payments" IS 'Gestion des paiements initiaux, des paiements de prolongation et des remboursements BabyGo';



COMMENT ON COLUMN "public"."payments"."provider_reference" IS 'Identifiant non secret de la transaction chez le prestataire';



COMMENT ON COLUMN "public"."payments"."refunded_amount" IS 'Montant cumule des remboursements confirmes';



COMMENT ON COLUMN "public"."payments"."paid_at" IS 'Date de confirmation du paiement dans BabyGo';



COMMENT ON COLUMN "public"."payments"."rental_extension_id" IS 'Prolongation concernee par le paiement supplementaire. NULL pour un paiement initial';



CREATE TABLE IF NOT EXISTS "public"."product_images" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "product_id" "uuid" NOT NULL,
    "image_url" "text" NOT NULL,
    "alt_text" "text",
    "is_primary" boolean DEFAULT false NOT NULL,
    "sort_order" integer DEFAULT 0 NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "product_images_sort_order_check" CHECK (("sort_order" >= 0))
);


ALTER TABLE "public"."product_images" OWNER TO "postgres";


COMMENT ON TABLE "public"."product_images" IS 'Images des produits du catalogue BabyGo';



CREATE TABLE IF NOT EXISTS "public"."product_units" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "product_id" "uuid" NOT NULL,
    "inventory_code" "text" NOT NULL,
    "serial_number" "text",
    "status" "text" DEFAULT 'available'::"text" NOT NULL,
    "condition_notes" "text",
    "purchase_date" "date",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "product_units_inventory_code_check" CHECK (("length"(TRIM(BOTH FROM "inventory_code")) > 0)),
    CONSTRAINT "product_units_status_check" CHECK (("status" = ANY (ARRAY['available'::"text", 'rented'::"text", 'cleaning'::"text", 'maintenance'::"text", 'damaged'::"text", 'retired'::"text"])))
);


ALTER TABLE "public"."product_units" OWNER TO "postgres";


COMMENT ON TABLE "public"."product_units" IS 'Exemplaires physiques des articles à louer sur BabyGo';



CREATE TABLE IF NOT EXISTS "public"."products" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "category_id" "uuid" NOT NULL,
    "name" "text" NOT NULL,
    "slug" "text" NOT NULL,
    "brand" "text",
    "short_description" "text",
    "description" "text",
    "price_per_day" numeric(10,2) NOT NULL,
    "min_age_months" integer,
    "max_age_months" integer,
    "min_weight_kg" numeric(6,2),
    "max_weight_kg" numeric(6,2),
    "dimensions" "text",
    "safety_standards" "text",
    "manual_url" "text",
    "accessories" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,
    "specifications" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "is_active" boolean DEFAULT true NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "products_accessories_check" CHECK (("jsonb_typeof"("accessories") = 'array'::"text")),
    CONSTRAINT "products_check" CHECK ((("max_age_months" >= "min_age_months") AND ("max_age_months" >= 0))),
    CONSTRAINT "products_check1" CHECK ((("max_weight_kg" >= "min_weight_kg") AND ("max_weight_kg" >= (0)::numeric))),
    CONSTRAINT "products_min_age_months_check" CHECK (("min_age_months" >= 0)),
    CONSTRAINT "products_min_weight_kg_check" CHECK (("min_weight_kg" >= (0)::numeric)),
    CONSTRAINT "products_price_per_day_check" CHECK (("price_per_day" >= (0)::numeric)),
    CONSTRAINT "products_specifications_check" CHECK (("jsonb_typeof"("specifications") = 'object'::"text"))
);


ALTER TABLE "public"."products" OWNER TO "postgres";


COMMENT ON TABLE "public"."products" IS 'Fiches des produits du catalogue BabyGo';



CREATE TABLE IF NOT EXISTS "public"."profiles" (
    "id" "uuid" NOT NULL,
    "first_name" "text",
    "last_name" "text",
    "phone" "text",
    "avatar_url" "text",
    "role" "text" DEFAULT 'customer'::"text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "profiles_role_check" CHECK (("role" = ANY (ARRAY['customer'::"text", 'admin'::"text"])))
);


ALTER TABLE "public"."profiles" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."rental_extensions" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "reservation_id" "uuid" NOT NULL,
    "requested_by" "uuid" NOT NULL,
    "old_return_at" timestamp with time zone NOT NULL,
    "new_return_at" timestamp with time zone NOT NULL,
    "additional_days" integer NOT NULL,
    "additional_amount" numeric(10,2) NOT NULL,
    "currency" "text" DEFAULT 'EUR'::"text" NOT NULL,
    "status" "text" DEFAULT 'pending'::"text" NOT NULL,
    "decision_reason" "text",
    "decided_by" "uuid",
    "decided_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "separate_payment" boolean DEFAULT false NOT NULL,
    CONSTRAINT "rental_extensions_additional_amount_check" CHECK ((("additional_amount" >= (0)::numeric) AND ("additional_amount" <= 99999999.99))),
    CONSTRAINT "rental_extensions_additional_days_check" CHECK (("additional_days" >= 0)),
    CONSTRAINT "rental_extensions_currency_check" CHECK (("currency" = 'EUR'::"text")),
    CONSTRAINT "rental_extensions_status_check" CHECK (("status" = ANY (ARRAY['pending'::"text", 'approved'::"text", 'rejected'::"text", 'cancelled'::"text"]))),
    CONSTRAINT "valid_extension_dates" CHECK (("isfinite"("old_return_at") AND "isfinite"("new_return_at") AND ("new_return_at" > "old_return_at"))),
    CONSTRAINT "valid_extension_decision_date" CHECK ((("decided_at" IS NULL) OR ("decided_at" >= "created_at"))),
    CONSTRAINT "valid_extension_reason" CHECK (((("decision_reason" IS NULL) OR ("length"(TRIM(BOTH FROM "decision_reason")) > 0)) AND (("status" <> 'rejected'::"text") OR ("decision_reason" IS NOT NULL)))),
    CONSTRAINT "valid_extension_separate_payment" CHECK (((NOT "separate_payment") OR (("status" = 'approved'::"text") AND ("additional_amount" > (0)::numeric)))),
    CONSTRAINT "valid_extension_status" CHECK (((("status" = 'pending'::"text") AND ("decided_at" IS NULL) AND ("decided_by" IS NULL) AND ("decision_reason" IS NULL)) OR (("status" = ANY (ARRAY['approved'::"text", 'rejected'::"text", 'cancelled'::"text"])) AND ("decided_at" IS NOT NULL) AND ("decided_by" IS NOT NULL))))
);


ALTER TABLE "public"."rental_extensions" OWNER TO "postgres";


COMMENT ON TABLE "public"."rental_extensions" IS 'Historique des demandes de prolongation de location BabyGo';



COMMENT ON COLUMN "public"."rental_extensions"."old_return_at" IS 'Date de retour prevue au moment de la demande';



COMMENT ON COLUMN "public"."rental_extensions"."new_return_at" IS 'Nouvelle date de retour demandee';



COMMENT ON COLUMN "public"."rental_extensions"."additional_days" IS 'Nombre de jours supplementaires facturables';



COMMENT ON COLUMN "public"."rental_extensions"."additional_amount" IS 'Montant supplementaire calcule pour la prolongation';



CREATE TABLE IF NOT EXISTS "public"."reservation_items" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "reservation_id" "uuid" NOT NULL,
    "product_unit_id" "uuid" NOT NULL,
    "start_at" timestamp with time zone NOT NULL,
    "end_at" timestamp with time zone NOT NULL,
    "unit_price_per_day" numeric(10,2) NOT NULL,
    "rental_days" integer NOT NULL,
    "total_price" numeric(10,2) GENERATED ALWAYS AS (("unit_price_per_day" * ("rental_days")::numeric)) STORED,
    "status" "text" DEFAULT 'pending'::"text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "reservation_items_rental_days_check" CHECK (("rental_days" > 0)),
    CONSTRAINT "reservation_items_status_check" CHECK (("status" = ANY (ARRAY['pending'::"text", 'confirmed'::"text", 'in_progress'::"text", 'completed'::"text", 'cancelled'::"text"]))),
    CONSTRAINT "reservation_items_unit_price_per_day_check" CHECK (("unit_price_per_day" >= (0)::numeric)),
    CONSTRAINT "valid_item_dates" CHECK (("end_at" > "start_at"))
);


ALTER TABLE "public"."reservation_items" OWNER TO "postgres";


COMMENT ON TABLE "public"."reservation_items" IS 'Exemplaires physiques associés aux réservations BabyGo';



CREATE TABLE IF NOT EXISTS "public"."reservations" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "reference" "text" DEFAULT ('BG-'::"text" || ("nextval"('"private"."reservation_reference_seq"'::"regclass"))::"text") NOT NULL,
    "user_id" "uuid" NOT NULL,
    "pickup_at" timestamp with time zone NOT NULL,
    "return_at" timestamp with time zone NOT NULL,
    "actual_pickup_at" timestamp with time zone,
    "actual_return_at" timestamp with time zone,
    "status" "text" DEFAULT 'pending'::"text" NOT NULL,
    "subtotal" numeric(10,2) DEFAULT 0 NOT NULL,
    "discount_amount" numeric(10,2) DEFAULT 0 NOT NULL,
    "tax_amount" numeric(10,2) DEFAULT 0 NOT NULL,
    "total_price" numeric(10,2) GENERATED ALWAYS AS ((("subtotal" - "discount_amount") + "tax_amount")) STORED,
    "customer_notes" "text",
    "terms_accepted_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "reservations_check" CHECK ((("discount_amount" >= (0)::numeric) AND ("discount_amount" <= "subtotal"))),
    CONSTRAINT "reservations_status_check" CHECK (("status" = ANY (ARRAY['pending'::"text", 'confirmed'::"text", 'in_progress'::"text", 'completed'::"text", 'cancelled'::"text"]))),
    CONSTRAINT "reservations_subtotal_check" CHECK (("subtotal" >= (0)::numeric)),
    CONSTRAINT "reservations_tax_amount_check" CHECK (("tax_amount" >= (0)::numeric)),
    CONSTRAINT "valid_actual_dates" CHECK ((("actual_return_at" IS NULL) OR (("actual_pickup_at" IS NOT NULL) AND ("actual_return_at" >= "actual_pickup_at")))),
    CONSTRAINT "valid_reservation_dates" CHECK (("return_at" > "pickup_at"))
);


ALTER TABLE "public"."reservations" OWNER TO "postgres";


COMMENT ON TABLE "public"."reservations" IS 'Réservations des clients du service de location BabyGo';



ALTER TABLE ONLY "public"."cart_items"
    ADD CONSTRAINT "cart_items_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."carts"
    ADD CONSTRAINT "carts_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."carts"
    ADD CONSTRAINT "carts_user_id_key" UNIQUE ("user_id");



ALTER TABLE ONLY "public"."categories"
    ADD CONSTRAINT "categories_name_key" UNIQUE ("name");



ALTER TABLE ONLY "public"."categories"
    ADD CONSTRAINT "categories_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."categories"
    ADD CONSTRAINT "categories_slug_key" UNIQUE ("slug");



ALTER TABLE ONLY "public"."deposits"
    ADD CONSTRAINT "deposits_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."deposits"
    ADD CONSTRAINT "deposits_reservation_id_key" UNIQUE ("reservation_id");



ALTER TABLE ONLY "public"."maintenance_records"
    ADD CONSTRAINT "maintenance_records_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."payments"
    ADD CONSTRAINT "payments_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."reservation_items"
    ADD CONSTRAINT "prevent_overlapping_reservations" EXCLUDE USING "gist" ("product_unit_id" WITH =, "tstzrange"("start_at", "end_at", '[)'::"text") WITH &&) WHERE (("status" = ANY (ARRAY['pending'::"text", 'confirmed'::"text", 'in_progress'::"text"])));



ALTER TABLE ONLY "public"."product_images"
    ADD CONSTRAINT "product_images_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."product_images"
    ADD CONSTRAINT "product_images_product_id_image_url_key" UNIQUE ("product_id", "image_url");



ALTER TABLE ONLY "public"."product_units"
    ADD CONSTRAINT "product_units_inventory_code_key" UNIQUE ("inventory_code");



ALTER TABLE ONLY "public"."product_units"
    ADD CONSTRAINT "product_units_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."products"
    ADD CONSTRAINT "products_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."products"
    ADD CONSTRAINT "products_slug_key" UNIQUE ("slug");



ALTER TABLE ONLY "public"."profiles"
    ADD CONSTRAINT "profiles_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."rental_extensions"
    ADD CONSTRAINT "rental_extensions_id_reservation_unique" UNIQUE ("id", "reservation_id");



ALTER TABLE ONLY "public"."rental_extensions"
    ADD CONSTRAINT "rental_extensions_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."reservation_items"
    ADD CONSTRAINT "reservation_items_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."reservation_items"
    ADD CONSTRAINT "reservation_items_reservation_id_product_unit_id_key" UNIQUE ("reservation_id", "product_unit_id");



ALTER TABLE ONLY "public"."reservations"
    ADD CONSTRAINT "reservations_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."reservations"
    ADD CONSTRAINT "reservations_reference_key" UNIQUE ("reference");



ALTER TABLE ONLY "public"."reservations"
    ADD CONSTRAINT "reservations_sync_key" UNIQUE ("id", "pickup_at", "return_at", "status");



ALTER TABLE ONLY "public"."cart_items"
    ADD CONSTRAINT "unique_cart_product" UNIQUE ("cart_id", "product_id");



ALTER TABLE ONLY "public"."payments"
    ADD CONSTRAINT "unique_payment_reference" UNIQUE ("provider", "provider_reference");



CREATE INDEX "cart_items_product_idx" ON "public"."cart_items" USING "btree" ("product_id");



CREATE INDEX "deposits_status_idx" ON "public"."deposits" USING "btree" ("status");



CREATE UNIQUE INDEX "maintenance_one_active_per_unit" ON "public"."maintenance_records" USING "btree" ("product_unit_id") WHERE ("status" = ANY (ARRAY['open'::"text", 'in_progress'::"text"]));



CREATE INDEX "maintenance_records_status_idx" ON "public"."maintenance_records" USING "btree" ("status");



CREATE INDEX "maintenance_records_unit_idx" ON "public"."maintenance_records" USING "btree" ("product_unit_id");



CREATE INDEX "payments_extension_idx" ON "public"."payments" USING "btree" ("rental_extension_id");



CREATE UNIQUE INDEX "payments_one_active_per_extension" ON "public"."payments" USING "btree" ("rental_extension_id") WHERE (("rental_extension_id" IS NOT NULL) AND ("status" = ANY (ARRAY['pending'::"text", 'paid'::"text", 'partially_refunded'::"text", 'refunded'::"text"])));



CREATE UNIQUE INDEX "payments_one_initial_per_reservation" ON "public"."payments" USING "btree" ("reservation_id") WHERE (("rental_extension_id" IS NULL) AND ("status" = ANY (ARRAY['pending'::"text", 'paid'::"text", 'partially_refunded'::"text", 'refunded'::"text"])));



CREATE INDEX "payments_reservation_idx" ON "public"."payments" USING "btree" ("reservation_id");



CREATE INDEX "payments_status_idx" ON "public"."payments" USING "btree" ("status");



CREATE UNIQUE INDEX "product_images_primary_idx" ON "public"."product_images" USING "btree" ("product_id") WHERE ("is_primary" = true);



CREATE INDEX "product_images_product_id_idx" ON "public"."product_images" USING "btree" ("product_id");



CREATE INDEX "product_units_product_id_idx" ON "public"."product_units" USING "btree" ("product_id");



CREATE INDEX "product_units_status_idx" ON "public"."product_units" USING "btree" ("status");



CREATE INDEX "products_category_id_idx" ON "public"."products" USING "btree" ("category_id");



CREATE UNIQUE INDEX "rental_extensions_one_pending" ON "public"."rental_extensions" USING "btree" ("reservation_id") WHERE ("status" = 'pending'::"text");



CREATE INDEX "rental_extensions_requester_idx" ON "public"."rental_extensions" USING "btree" ("requested_by");



CREATE INDEX "rental_extensions_reservation_idx" ON "public"."rental_extensions" USING "btree" ("reservation_id");



CREATE INDEX "rental_extensions_status_idx" ON "public"."rental_extensions" USING "btree" ("status");



CREATE INDEX "reservation_items_product_unit_id_idx" ON "public"."reservation_items" USING "btree" ("product_unit_id");



CREATE INDEX "reservations_dates_idx" ON "public"."reservations" USING "btree" ("pickup_at", "return_at");



CREATE INDEX "reservations_status_idx" ON "public"."reservations" USING "btree" ("status");



CREATE INDEX "reservations_user_id_idx" ON "public"."reservations" USING "btree" ("user_id");



CREATE OR REPLACE TRIGGER "on_product_unit_updated" BEFORE UPDATE ON "public"."product_units" FOR EACH ROW EXECUTE FUNCTION "private"."update_product_unit_timestamp"();



CREATE OR REPLACE TRIGGER "on_product_updated" BEFORE UPDATE ON "public"."products" FOR EACH ROW EXECUTE FUNCTION "private"."update_product_timestamp"();



CREATE OR REPLACE TRIGGER "on_profile_updated" BEFORE UPDATE ON "public"."profiles" FOR EACH ROW EXECUTE FUNCTION "private"."update_profile_timestamp"();



CREATE OR REPLACE TRIGGER "on_reservation_updated" BEFORE UPDATE ON "public"."reservations" FOR EACH ROW EXECUTE FUNCTION "private"."update_reservation_timestamp"();



ALTER TABLE ONLY "public"."cart_items"
    ADD CONSTRAINT "cart_items_cart_id_fkey" FOREIGN KEY ("cart_id") REFERENCES "public"."carts"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."cart_items"
    ADD CONSTRAINT "cart_items_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."carts"
    ADD CONSTRAINT "carts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."deposits"
    ADD CONSTRAINT "deposits_reservation_id_fkey" FOREIGN KEY ("reservation_id") REFERENCES "public"."reservations"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."maintenance_records"
    ADD CONSTRAINT "maintenance_records_product_unit_id_fkey" FOREIGN KEY ("product_unit_id") REFERENCES "public"."product_units"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."maintenance_records"
    ADD CONSTRAINT "maintenance_records_reported_by_fkey" FOREIGN KEY ("reported_by") REFERENCES "public"."profiles"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."maintenance_records"
    ADD CONSTRAINT "maintenance_records_resolved_by_fkey" FOREIGN KEY ("resolved_by") REFERENCES "public"."profiles"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."payments"
    ADD CONSTRAINT "payments_extension_reservation_fk" FOREIGN KEY ("rental_extension_id", "reservation_id") REFERENCES "public"."rental_extensions"("id", "reservation_id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."payments"
    ADD CONSTRAINT "payments_reservation_id_fkey" FOREIGN KEY ("reservation_id") REFERENCES "public"."reservations"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."product_images"
    ADD CONSTRAINT "product_images_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."product_units"
    ADD CONSTRAINT "product_units_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."products"
    ADD CONSTRAINT "products_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."profiles"
    ADD CONSTRAINT "profiles_id_fkey" FOREIGN KEY ("id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."rental_extensions"
    ADD CONSTRAINT "rental_extensions_decided_by_fkey" FOREIGN KEY ("decided_by") REFERENCES "public"."profiles"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."rental_extensions"
    ADD CONSTRAINT "rental_extensions_requested_by_fkey" FOREIGN KEY ("requested_by") REFERENCES "public"."profiles"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."rental_extensions"
    ADD CONSTRAINT "rental_extensions_reservation_id_fkey" FOREIGN KEY ("reservation_id") REFERENCES "public"."reservations"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."reservation_items"
    ADD CONSTRAINT "reservation_items_product_unit_id_fkey" FOREIGN KEY ("product_unit_id") REFERENCES "public"."product_units"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."reservation_items"
    ADD CONSTRAINT "reservation_items_reservation_fk" FOREIGN KEY ("reservation_id", "start_at", "end_at", "status") REFERENCES "public"."reservations"("id", "pickup_at", "return_at", "status") ON UPDATE CASCADE ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."reservations"
    ADD CONSTRAINT "reservations_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("id") ON DELETE RESTRICT;



CREATE POLICY "Admin insert categories" ON "public"."categories" FOR INSERT TO "authenticated" WITH CHECK (( SELECT "babygo_security"."is_admin"() AS "is_admin"));



CREATE POLICY "Admin insert product images" ON "public"."product_images" FOR INSERT TO "authenticated" WITH CHECK (( SELECT "babygo_security"."is_admin"() AS "is_admin"));



CREATE POLICY "Admin insert products" ON "public"."products" FOR INSERT TO "authenticated" WITH CHECK (( SELECT "babygo_security"."is_admin"() AS "is_admin"));



CREATE POLICY "Admin read all deposits" ON "public"."deposits" FOR SELECT TO "authenticated" USING (( SELECT "babygo_security"."is_admin"() AS "is_admin"));



CREATE POLICY "Admin read all payments" ON "public"."payments" FOR SELECT TO "authenticated" USING (( SELECT "babygo_security"."is_admin"() AS "is_admin"));



CREATE POLICY "Admin read all profiles" ON "public"."profiles" FOR SELECT TO "authenticated" USING (( SELECT "babygo_security"."is_admin"() AS "is_admin"));



CREATE POLICY "Admin read all rental extensions" ON "public"."rental_extensions" FOR SELECT TO "authenticated" USING (( SELECT "babygo_security"."is_admin"() AS "is_admin"));



CREATE POLICY "Admin read all reservation items" ON "public"."reservation_items" FOR SELECT TO "authenticated" USING (( SELECT "babygo_security"."is_admin"() AS "is_admin"));



CREATE POLICY "Admin read all reservations" ON "public"."reservations" FOR SELECT TO "authenticated" USING (( SELECT "babygo_security"."is_admin"() AS "is_admin"));



CREATE POLICY "Admin read categories" ON "public"."categories" FOR SELECT TO "authenticated" USING (( SELECT "babygo_security"."is_admin"() AS "is_admin"));



CREATE POLICY "Admin read maintenance records" ON "public"."maintenance_records" FOR SELECT TO "authenticated" USING (( SELECT "babygo_security"."is_admin"() AS "is_admin"));



CREATE POLICY "Admin read product images" ON "public"."product_images" FOR SELECT TO "authenticated" USING (( SELECT "babygo_security"."is_admin"() AS "is_admin"));



CREATE POLICY "Admin read product units" ON "public"."product_units" FOR SELECT TO "authenticated" USING (( SELECT "babygo_security"."is_admin"() AS "is_admin"));



CREATE POLICY "Admin read products" ON "public"."products" FOR SELECT TO "authenticated" USING (( SELECT "babygo_security"."is_admin"() AS "is_admin"));



CREATE POLICY "Admin update categories" ON "public"."categories" FOR UPDATE TO "authenticated" USING (( SELECT "babygo_security"."is_admin"() AS "is_admin")) WITH CHECK (( SELECT "babygo_security"."is_admin"() AS "is_admin"));



CREATE POLICY "Admin update product images" ON "public"."product_images" FOR UPDATE TO "authenticated" USING (( SELECT "babygo_security"."is_admin"() AS "is_admin")) WITH CHECK (( SELECT "babygo_security"."is_admin"() AS "is_admin"));



CREATE POLICY "Admin update product units" ON "public"."product_units" FOR UPDATE TO "authenticated" USING (( SELECT "babygo_security"."is_admin"() AS "is_admin")) WITH CHECK (( SELECT "babygo_security"."is_admin"() AS "is_admin"));



CREATE POLICY "Admin update products" ON "public"."products" FOR UPDATE TO "authenticated" USING (( SELECT "babygo_security"."is_admin"() AS "is_admin")) WITH CHECK (( SELECT "babygo_security"."is_admin"() AS "is_admin"));



CREATE POLICY "Read active categories" ON "public"."categories" FOR SELECT TO "authenticated", "anon" USING (("is_active" = true));



CREATE POLICY "Read active product images" ON "public"."product_images" FOR SELECT TO "authenticated", "anon" USING ((EXISTS ( SELECT 1
   FROM "public"."products"
  WHERE (("products"."id" = "product_images"."product_id") AND ("products"."is_active" = true)))));



CREATE POLICY "Read active products" ON "public"."products" FOR SELECT TO "authenticated", "anon" USING ((("is_active" = true) AND (EXISTS ( SELECT 1
   FROM "public"."categories"
  WHERE (("categories"."id" = "products"."category_id") AND ("categories"."is_active" = true))))));



CREATE POLICY "Read own cart" ON "public"."carts" FOR SELECT TO "authenticated" USING (("user_id" = ( SELECT "auth"."uid"() AS "uid")));



CREATE POLICY "Read own cart items" ON "public"."cart_items" FOR SELECT TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."carts" "c"
  WHERE (("c"."id" = "cart_items"."cart_id") AND ("c"."user_id" = ( SELECT "auth"."uid"() AS "uid"))))));



CREATE POLICY "Read own deposits" ON "public"."deposits" FOR SELECT TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."reservations" "r"
  WHERE (("r"."id" = "deposits"."reservation_id") AND ("r"."user_id" = ( SELECT "auth"."uid"() AS "uid"))))));



CREATE POLICY "Read own payments" ON "public"."payments" FOR SELECT TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."reservations" "r"
  WHERE (("r"."id" = "payments"."reservation_id") AND ("r"."user_id" = ( SELECT "auth"."uid"() AS "uid"))))));



CREATE POLICY "Read own profile" ON "public"."profiles" FOR SELECT TO "authenticated" USING (("id" = ( SELECT "auth"."uid"() AS "uid")));



CREATE POLICY "Read own rental extensions" ON "public"."rental_extensions" FOR SELECT TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."reservations" "r"
  WHERE (("r"."id" = "rental_extensions"."reservation_id") AND ("r"."user_id" = ( SELECT "auth"."uid"() AS "uid"))))));



CREATE POLICY "Read own reservation items" ON "public"."reservation_items" FOR SELECT TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."reservations" "r"
  WHERE (("r"."id" = "reservation_items"."reservation_id") AND ("r"."user_id" = ( SELECT "auth"."uid"() AS "uid"))))));



CREATE POLICY "Read own reservations" ON "public"."reservations" FOR SELECT TO "authenticated" USING ((( SELECT "auth"."uid"() AS "uid") = "user_id"));



CREATE POLICY "Update own profile" ON "public"."profiles" FOR UPDATE TO "authenticated" USING (("id" = ( SELECT "auth"."uid"() AS "uid"))) WITH CHECK (("id" = ( SELECT "auth"."uid"() AS "uid")));



ALTER TABLE "public"."cart_items" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."carts" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."categories" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."deposits" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."maintenance_records" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."payments" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."product_images" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."product_units" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."products" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."profiles" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."rental_extensions" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."reservation_items" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."reservations" ENABLE ROW LEVEL SECURITY;


REVOKE ALL ON SCHEMA "babygo_security", "private" FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON TABLE "public"."cart_items" FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON TABLE "public"."carts" FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON TABLE "public"."categories" FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON TABLE "public"."deposits" FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON TABLE "public"."maintenance_records" FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON TABLE "public"."payments" FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON TABLE "public"."product_images" FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON TABLE "public"."product_units" FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON TABLE "public"."products" FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON TABLE "public"."profiles" FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON TABLE "public"."rental_extensions" FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON TABLE "public"."reservation_items" FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON TABLE "public"."reservations" FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION "babygo_security"."calculate_extension"("p_reservation_id" "uuid", "p_new_return_at" timestamp with time zone) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION "babygo_security"."is_admin"() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION "private"."handle_new_user"() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION "private"."update_product_timestamp"() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION "private"."update_product_unit_timestamp"() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION "private"."update_profile_timestamp"() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION "private"."update_reservation_timestamp"() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION "public"."approve_extension"("p_extension_id" "uuid") FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION "public"."cancel_booking"("p_reservation_id" "uuid") FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION "public"."cancel_deposit"("p_deposit_id" "uuid") FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION "public"."cancel_extension"("p_extension_id" "uuid") FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION "public"."checkout_cart"("p_terms_accepted" boolean, "p_customer_notes" "text") FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION "public"."clear_cart"() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION "public"."complete_maintenance"("p_maintenance_id" "uuid", "p_resolution_notes" "text", "p_safety_check_passed" boolean, "p_cost" numeric) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION "public"."confirm_cleaning"("p_product_unit_id" "uuid", "p_is_safe" boolean, "p_condition_notes" "text") FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION "public"."confirm_deposit_receipt"("p_deposit_id" "uuid") FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION "public"."confirm_payment"("p_payment_id" "uuid", "p_provider_reference" "text", "p_amount" numeric, "p_currency" "text") FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION "public"."confirm_pickup"("p_reservation_id" "uuid") FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION "public"."confirm_return"("p_reservation_id" "uuid") FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION "public"."create_booking"("p_start_at" timestamp with time zone, "p_end_at" timestamp with time zone, "p_product_ids" "uuid"[], "p_terms_accepted" boolean, "p_customer_notes" "text") FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION "public"."create_deposit"("p_reservation_id" "uuid", "p_amount" numeric) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION "public"."create_extension_payment"("p_extension_id" "uuid", "p_provider" "text", "p_provider_reference" "text") FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION "public"."create_payment"("p_reservation_id" "uuid", "p_provider" "text", "p_provider_reference" "text") FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION "public"."fail_payment"("p_payment_id" "uuid", "p_status" "text") FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION "public"."get_or_create_cart"() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION "public"."get_product_availability"("p_start_at" timestamp with time zone, "p_end_at" timestamp with time zone) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION "public"."open_maintenance"("p_product_unit_id" "uuid", "p_intervention_type" "text", "p_issue_description" "text") FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION "public"."refund_payment"("p_payment_id" "uuid", "p_total_refunded" numeric) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION "public"."reject_extension"("p_extension_id" "uuid", "p_reason" "text") FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION "public"."request_extension"("p_reservation_id" "uuid", "p_new_return_at" timestamp with time zone) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION "public"."set_cart_dates"("p_start_at" timestamp with time zone, "p_end_at" timestamp with time zone) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION "public"."set_cart_item_quantity"("p_product_id" "uuid", "p_quantity" integer) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION "public"."settle_deposit"("p_deposit_id" "uuid", "p_retained_amount" numeric, "p_retention_reason" "text") FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION "public"."start_maintenance"("p_maintenance_id" "uuid") FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON SEQUENCE "private"."reservation_reference_seq" FROM PUBLIC, anon, authenticated, service_role;

GRANT USAGE ON SCHEMA "babygo_security" TO "authenticated";



GRANT USAGE ON SCHEMA "public" TO "postgres";
GRANT USAGE ON SCHEMA "public" TO "anon";
GRANT USAGE ON SCHEMA "public" TO "authenticated";
GRANT USAGE ON SCHEMA "public" TO "service_role";



REVOKE ALL ON FUNCTION "babygo_security"."calculate_extension"("p_reservation_id" "uuid", "p_new_return_at" timestamp with time zone) FROM PUBLIC;



REVOKE ALL ON FUNCTION "babygo_security"."is_admin"() FROM PUBLIC;
GRANT ALL ON FUNCTION "babygo_security"."is_admin"() TO "authenticated";



REVOKE ALL ON FUNCTION "private"."handle_new_user"() FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."approve_extension"("p_extension_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."approve_extension"("p_extension_id" "uuid") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."cancel_booking"("p_reservation_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cancel_booking"("p_reservation_id" "uuid") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."cancel_deposit"("p_deposit_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cancel_deposit"("p_deposit_id" "uuid") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."cancel_extension"("p_extension_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cancel_extension"("p_extension_id" "uuid") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."checkout_cart"("p_terms_accepted" boolean, "p_customer_notes" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."checkout_cart"("p_terms_accepted" boolean, "p_customer_notes" "text") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."clear_cart"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."clear_cart"() TO "authenticated";



REVOKE ALL ON FUNCTION "public"."complete_maintenance"("p_maintenance_id" "uuid", "p_resolution_notes" "text", "p_safety_check_passed" boolean, "p_cost" numeric) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."complete_maintenance"("p_maintenance_id" "uuid", "p_resolution_notes" "text", "p_safety_check_passed" boolean, "p_cost" numeric) TO "authenticated";



REVOKE ALL ON FUNCTION "public"."confirm_cleaning"("p_product_unit_id" "uuid", "p_is_safe" boolean, "p_condition_notes" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."confirm_cleaning"("p_product_unit_id" "uuid", "p_is_safe" boolean, "p_condition_notes" "text") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."confirm_deposit_receipt"("p_deposit_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."confirm_deposit_receipt"("p_deposit_id" "uuid") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."confirm_payment"("p_payment_id" "uuid", "p_provider_reference" "text", "p_amount" numeric, "p_currency" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."confirm_payment"("p_payment_id" "uuid", "p_provider_reference" "text", "p_amount" numeric, "p_currency" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."confirm_pickup"("p_reservation_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."confirm_pickup"("p_reservation_id" "uuid") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."confirm_return"("p_reservation_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."confirm_return"("p_reservation_id" "uuid") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."create_booking"("p_start_at" timestamp with time zone, "p_end_at" timestamp with time zone, "p_product_ids" "uuid"[], "p_terms_accepted" boolean, "p_customer_notes" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."create_booking"("p_start_at" timestamp with time zone, "p_end_at" timestamp with time zone, "p_product_ids" "uuid"[], "p_terms_accepted" boolean, "p_customer_notes" "text") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."create_deposit"("p_reservation_id" "uuid", "p_amount" numeric) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."create_deposit"("p_reservation_id" "uuid", "p_amount" numeric) TO "authenticated";



REVOKE ALL ON FUNCTION "public"."create_extension_payment"("p_extension_id" "uuid", "p_provider" "text", "p_provider_reference" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."create_extension_payment"("p_extension_id" "uuid", "p_provider" "text", "p_provider_reference" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."create_payment"("p_reservation_id" "uuid", "p_provider" "text", "p_provider_reference" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."create_payment"("p_reservation_id" "uuid", "p_provider" "text", "p_provider_reference" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."fail_payment"("p_payment_id" "uuid", "p_status" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."fail_payment"("p_payment_id" "uuid", "p_status" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."get_or_create_cart"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."get_or_create_cart"() TO "authenticated";



REVOKE ALL ON FUNCTION "public"."get_product_availability"("p_start_at" timestamp with time zone, "p_end_at" timestamp with time zone) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."get_product_availability"("p_start_at" timestamp with time zone, "p_end_at" timestamp with time zone) TO "anon";
GRANT ALL ON FUNCTION "public"."get_product_availability"("p_start_at" timestamp with time zone, "p_end_at" timestamp with time zone) TO "authenticated";



REVOKE ALL ON FUNCTION "public"."open_maintenance"("p_product_unit_id" "uuid", "p_intervention_type" "text", "p_issue_description" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."open_maintenance"("p_product_unit_id" "uuid", "p_intervention_type" "text", "p_issue_description" "text") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."refund_payment"("p_payment_id" "uuid", "p_total_refunded" numeric) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."refund_payment"("p_payment_id" "uuid", "p_total_refunded" numeric) TO "service_role";



REVOKE ALL ON FUNCTION "public"."reject_extension"("p_extension_id" "uuid", "p_reason" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."reject_extension"("p_extension_id" "uuid", "p_reason" "text") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."request_extension"("p_reservation_id" "uuid", "p_new_return_at" timestamp with time zone) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."request_extension"("p_reservation_id" "uuid", "p_new_return_at" timestamp with time zone) TO "authenticated";



REVOKE ALL ON FUNCTION "public"."set_cart_dates"("p_start_at" timestamp with time zone, "p_end_at" timestamp with time zone) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."set_cart_dates"("p_start_at" timestamp with time zone, "p_end_at" timestamp with time zone) TO "authenticated";



REVOKE ALL ON FUNCTION "public"."set_cart_item_quantity"("p_product_id" "uuid", "p_quantity" integer) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."set_cart_item_quantity"("p_product_id" "uuid", "p_quantity" integer) TO "authenticated";



REVOKE ALL ON FUNCTION "public"."settle_deposit"("p_deposit_id" "uuid", "p_retained_amount" numeric, "p_retention_reason" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."settle_deposit"("p_deposit_id" "uuid", "p_retained_amount" numeric, "p_retention_reason" "text") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."start_maintenance"("p_maintenance_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."start_maintenance"("p_maintenance_id" "uuid") TO "authenticated";



GRANT REFERENCES,TRIGGER,TRUNCATE,MAINTAIN ON TABLE "public"."cart_items" TO "service_role";
GRANT SELECT ON TABLE "public"."cart_items" TO "authenticated";



GRANT REFERENCES,TRIGGER,TRUNCATE,MAINTAIN ON TABLE "public"."carts" TO "service_role";
GRANT SELECT ON TABLE "public"."carts" TO "authenticated";



GRANT REFERENCES,TRIGGER,TRUNCATE,MAINTAIN ON TABLE "public"."categories" TO "service_role";
GRANT SELECT ON TABLE "public"."categories" TO "anon";
GRANT SELECT,INSERT ON TABLE "public"."categories" TO "authenticated";



GRANT UPDATE("name") ON TABLE "public"."categories" TO "authenticated";



GRANT UPDATE("slug") ON TABLE "public"."categories" TO "authenticated";



GRANT UPDATE("description") ON TABLE "public"."categories" TO "authenticated";



GRANT UPDATE("image_url") ON TABLE "public"."categories" TO "authenticated";



GRANT UPDATE("is_active") ON TABLE "public"."categories" TO "authenticated";



GRANT REFERENCES,TRIGGER,TRUNCATE,MAINTAIN ON TABLE "public"."deposits" TO "service_role";
GRANT SELECT ON TABLE "public"."deposits" TO "authenticated";



GRANT REFERENCES,TRIGGER,TRUNCATE,MAINTAIN ON TABLE "public"."maintenance_records" TO "service_role";
GRANT SELECT ON TABLE "public"."maintenance_records" TO "authenticated";



GRANT REFERENCES,TRIGGER,TRUNCATE,MAINTAIN ON TABLE "public"."payments" TO "service_role";
GRANT SELECT ON TABLE "public"."payments" TO "authenticated";



GRANT REFERENCES,TRIGGER,TRUNCATE,MAINTAIN ON TABLE "public"."product_images" TO "service_role";
GRANT SELECT ON TABLE "public"."product_images" TO "anon";
GRANT SELECT,INSERT ON TABLE "public"."product_images" TO "authenticated";



GRANT UPDATE("product_id") ON TABLE "public"."product_images" TO "authenticated";



GRANT UPDATE("image_url") ON TABLE "public"."product_images" TO "authenticated";



GRANT UPDATE("alt_text") ON TABLE "public"."product_images" TO "authenticated";



GRANT UPDATE("is_primary") ON TABLE "public"."product_images" TO "authenticated";



GRANT UPDATE("sort_order") ON TABLE "public"."product_images" TO "authenticated";



GRANT REFERENCES,TRIGGER,TRUNCATE,MAINTAIN ON TABLE "public"."product_units" TO "service_role";
GRANT SELECT ON TABLE "public"."product_units" TO "authenticated";



GRANT UPDATE("inventory_code") ON TABLE "public"."product_units" TO "authenticated";



GRANT UPDATE("serial_number") ON TABLE "public"."product_units" TO "authenticated";



GRANT UPDATE("condition_notes") ON TABLE "public"."product_units" TO "authenticated";



GRANT UPDATE("purchase_date") ON TABLE "public"."product_units" TO "authenticated";



GRANT REFERENCES,TRIGGER,TRUNCATE,MAINTAIN ON TABLE "public"."products" TO "service_role";
GRANT SELECT ON TABLE "public"."products" TO "anon";
GRANT SELECT,INSERT ON TABLE "public"."products" TO "authenticated";



GRANT UPDATE("category_id") ON TABLE "public"."products" TO "authenticated";



GRANT UPDATE("name") ON TABLE "public"."products" TO "authenticated";



GRANT UPDATE("slug") ON TABLE "public"."products" TO "authenticated";



GRANT UPDATE("brand") ON TABLE "public"."products" TO "authenticated";



GRANT UPDATE("short_description") ON TABLE "public"."products" TO "authenticated";



GRANT UPDATE("description") ON TABLE "public"."products" TO "authenticated";



GRANT UPDATE("price_per_day") ON TABLE "public"."products" TO "authenticated";



GRANT UPDATE("min_age_months") ON TABLE "public"."products" TO "authenticated";



GRANT UPDATE("max_age_months") ON TABLE "public"."products" TO "authenticated";



GRANT UPDATE("min_weight_kg") ON TABLE "public"."products" TO "authenticated";



GRANT UPDATE("max_weight_kg") ON TABLE "public"."products" TO "authenticated";



GRANT UPDATE("dimensions") ON TABLE "public"."products" TO "authenticated";



GRANT UPDATE("safety_standards") ON TABLE "public"."products" TO "authenticated";



GRANT UPDATE("manual_url") ON TABLE "public"."products" TO "authenticated";



GRANT UPDATE("accessories") ON TABLE "public"."products" TO "authenticated";



GRANT UPDATE("specifications") ON TABLE "public"."products" TO "authenticated";



GRANT UPDATE("is_active") ON TABLE "public"."products" TO "authenticated";



GRANT REFERENCES,TRIGGER,TRUNCATE,MAINTAIN ON TABLE "public"."profiles" TO "service_role";
GRANT SELECT ON TABLE "public"."profiles" TO "authenticated";



GRANT UPDATE("first_name") ON TABLE "public"."profiles" TO "authenticated";



GRANT UPDATE("last_name") ON TABLE "public"."profiles" TO "authenticated";



GRANT UPDATE("phone") ON TABLE "public"."profiles" TO "authenticated";



GRANT UPDATE("avatar_url") ON TABLE "public"."profiles" TO "authenticated";



GRANT REFERENCES,TRIGGER,TRUNCATE,MAINTAIN ON TABLE "public"."rental_extensions" TO "service_role";
GRANT SELECT ON TABLE "public"."rental_extensions" TO "authenticated";



GRANT REFERENCES,TRIGGER,TRUNCATE,MAINTAIN ON TABLE "public"."reservation_items" TO "service_role";
GRANT SELECT ON TABLE "public"."reservation_items" TO "authenticated";



GRANT REFERENCES,TRIGGER,TRUNCATE,MAINTAIN ON TABLE "public"."reservations" TO "service_role";
GRANT SELECT ON TABLE "public"."reservations" TO "authenticated";

CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW
EXECUTE FUNCTION private.handle_new_user();

INSERT INTO "public"."categories" ("id", "name", "slug", "description", "image_url", "is_active", "created_at") VALUES
	('c69480e0-0390-45cf-ba15-3b4a6e245a18', 'Poussettes', 'poussettes', 'Poussettes et équipements de promenade.', NULL, true, '2026-12-03 11:43:42.928995+00'),
	('3bdb7439-5b22-4fc6-893c-e2f505cb8891', 'Sièges auto', 'sieges-auto', 'Sièges auto et coques pour bébé.', NULL, true, '2026-12-03 11:43:42.928995+00'),
	('409711c5-6d43-4ad9-83a2-c4af5b91add6', 'Lits', 'lits', 'Lits parapluie, berceaux et couchages.', NULL, true, '2026-12-03 11:43:42.928995+00'),
	('fdf19844-594c-4d4a-8510-31869e5c05f0', 'Chaises hautes', 'chaises-hautes', 'Chaises hautes et équipements pour les repas.', NULL, true, '2026-12-03 11:43:42.928995+00'),
	('325f3ce7-4500-4186-9624-db8ba6a7d873', 'Portage', 'portage', 'Porte-bébés et écharpes de portage.', NULL, true, '2026-12-03 11:43:42.928995+00'),
	('33fd60e7-bcac-463c-8fa4-6481ae6002ee', 'Transats', 'transats', 'Transats et équipements de détente.', NULL, true, '2026-12-03 11:43:42.928995+00'),
	('32dad9f2-7f30-4ac7-8306-ab519237cd66', 'Jeux', 'jeux', 'Jouets et équipements pour l’éveil.', NULL, true, '2026-12-03 11:43:42.928995+00'),
	('26c7ee1c-eadd-47cb-aa79-79f0caada4f3', 'Sport', 'sport', 'Équipements de sport et activités en extérieur.', NULL, true, '2026-12-03 11:43:42.928995+00'),
	('20725f07-b404-4d47-b86f-4e3d3761a649', 'Bain', 'bain', 'Baignoires et accessoires de bain.', NULL, true, '2026-12-03 11:43:42.928995+00'),
	('48e1e057-7911-4b2d-b0e0-744032cdd1f5', 'Accessoires', 'accessoires', 'Accessoires et matériel complémentaire.', NULL, true, '2026-12-03 11:43:42.928995+00');

INSERT INTO "public"."products" ("id", "category_id", "name", "slug", "brand", "short_description", "description", "price_per_day", "min_age_months", "max_age_months", "min_weight_kg", "max_weight_kg", "dimensions", "safety_standards", "manual_url", "accessories", "specifications", "is_active", "created_at", "updated_at") VALUES
	('9d3f22da-974f-490a-a17f-a5f775ebd61c', '3bdb7439-5b22-4fc6-893c-e2f505cb8891', 'Siège auto Cloud T', 'siege-auto-cloud-t', 'CYBEX', 'Siège auto pour les déplacements en voiture.', NULL, 7.20, NULL, NULL, NULL, NULL, NULL, NULL, NULL, '[]', '{}', true, '2026-12-03 12:04:00.967217+00', '2026-12-03 12:04:00.967217+00'),
	('5bade96c-aaeb-44e5-a962-b6bb8a1daf48', 'fdf19844-594c-4d4a-8510-31869e5c05f0', 'Chaise haute Tripp Trapp', 'chaise-haute-tripp-trapp', 'STOKKE', 'Chaise haute pour les repas en famille.', NULL, 4.20, NULL, NULL, NULL, NULL, NULL, NULL, NULL, '[]', '{}', true, '2026-12-03 12:04:00.967217+00', '2026-12-03 12:04:00.967217+00'),
	('d324148e-60a5-480b-a09e-cf3c2b0680c9', '409711c5-6d43-4ad9-83a2-c4af5b91add6', 'Lit parapluie Light', 'lit-parapluie-light', 'BABYBJÖRN', 'Lit de voyage pour les déplacements.', NULL, 5.00, NULL, NULL, NULL, NULL, NULL, NULL, NULL, '[]', '{}', true, '2026-12-03 12:04:00.967217+00', '2026-12-03 12:04:00.967217+00'),
	('5b942aa1-d7c7-466c-8b9d-c172c60c24d9', 'c69480e0-0390-45cf-ba15-3b4a6e245a18', 'Poussette duo Fox 5', 'poussette-duo-fox-5', 'BUGABOO', 'Poussette pour les promenades en famille.', NULL, 11.50, NULL, NULL, NULL, NULL, NULL, NULL, NULL, '[]', '{}', true, '2026-12-03 12:04:00.967217+00', '2026-12-03 12:04:00.967217+00'),
	('f46020dc-ff53-478b-8cf0-c8498f927f24', '325f3ce7-4500-4186-9624-db8ba6a7d873', 'Porte-bébé Omni', 'porte-bebe-omni', 'ERGOBABY', 'Porte-bébé pour les déplacements quotidiens.', NULL, 3.50, NULL, NULL, NULL, NULL, NULL, NULL, NULL, '[]', '{}', true, '2026-12-03 12:04:00.967217+00', '2026-12-03 12:04:00.967217+00'),
	('c49c8f29-fc16-4b18-8deb-dd6dfcbdf608', '3bdb7439-5b22-4fc6-893c-e2f505cb8891', 'Siège auto Pearl 360', 'siege-auto-pearl-360', 'MAXI-COSI', 'Siège auto pour les trajets en famille.', NULL, 8.00, NULL, NULL, NULL, NULL, NULL, NULL, NULL, '[]', '{}', true, '2026-12-03 12:04:00.967217+00', '2026-12-03 12:04:00.967217+00'),
	('3001ba92-d6b3-4b26-91a0-32543a885d25', '409711c5-6d43-4ad9-83a2-c4af5b91add6', 'Berceau cododo Next2Me', 'berceau-cododo-next2me', 'CHICCO', 'Berceau cododo pour le sommeil de bébé.', NULL, 6.00, NULL, NULL, NULL, NULL, NULL, NULL, NULL, '[]', '{}', true, '2026-12-03 12:04:00.967217+00', '2026-12-03 12:04:00.967217+00'),
	('b0ab15e1-1319-4a46-b916-ee11d96e93a4', 'c69480e0-0390-45cf-ba15-3b4a6e245a18', 'Poussette compacte YOYO²', 'poussette-compacte-yoyo2', 'BABYZEN', 'Compacte et légère, idéale pour les déplacements en famille.', 'Compacte et légère, idéale pour les déplacements en famille. Le matériel est contrôlé avant et après chaque location.', 6.50, NULL, NULL, NULL, NULL, NULL, NULL, NULL, '[]', '{}', true, '2026-12-03 12:05:48.692726+00', '2026-12-03 12:05:48.692726+00');

INSERT INTO "public"."product_units" ("id", "product_id", "inventory_code", "serial_number", "status", "condition_notes", "purchase_date", "created_at", "updated_at") VALUES
	('f139b034-6e62-495a-bef4-abb116942b47', 'b0ab15e1-1319-4a46-b916-ee11d96e93a4', 'YOYO-001', NULL, 'available', NULL, NULL, '2026-12-03 12:15:36.228714+00', '2026-12-03 12:15:36.228714+00'),
	('eca1cc43-aefb-42ee-a6eb-80c3fd4b23ed', 'b0ab15e1-1319-4a46-b916-ee11d96e93a4', 'YOYO-002', NULL, 'available', NULL, NULL, '2026-12-03 12:15:36.228714+00', '2026-12-03 12:15:36.228714+00'),
	('54887cdb-8a71-44de-81e8-3dfc30058577', 'b0ab15e1-1319-4a46-b916-ee11d96e93a4', 'YOYO-003', NULL, 'available', NULL, NULL, '2026-12-03 12:15:36.228714+00', '2026-12-03 12:15:36.228714+00'),
	('d192796a-088f-4250-8774-fa394f53e165', 'b0ab15e1-1319-4a46-b916-ee11d96e93a4', 'YOYO-004', NULL, 'available', NULL, NULL, '2026-12-03 12:15:36.228714+00', '2026-12-03 12:15:36.228714+00'),
	('a2d145e9-3dac-415d-8d38-8800fc8ddfd0', '9d3f22da-974f-490a-a17f-a5f775ebd61c', 'CLOUD-001', NULL, 'available', NULL, NULL, '2026-12-03 12:15:36.228714+00', '2026-12-03 12:15:36.228714+00'),
	('c9492f69-0333-450d-968e-1db0e2611fec', '9d3f22da-974f-490a-a17f-a5f775ebd61c', 'CLOUD-002', NULL, 'available', NULL, NULL, '2026-12-03 12:15:36.228714+00', '2026-12-03 12:15:36.228714+00'),
	('38203f98-0b41-4bfe-8ba6-5b1e354ee56d', '5bade96c-aaeb-44e5-a962-b6bb8a1daf48', 'TRIPP-001', NULL, 'available', NULL, NULL, '2026-12-03 12:15:36.228714+00', '2026-12-03 12:15:36.228714+00'),
	('e474f977-6d80-4223-8b0e-87be5f52db05', '5bade96c-aaeb-44e5-a962-b6bb8a1daf48', 'TRIPP-002', NULL, 'available', NULL, NULL, '2026-12-03 12:15:36.228714+00', '2026-12-03 12:15:36.228714+00'),
	('4adf1d3f-b63d-4074-a2c4-3ca64c98ac38', '5bade96c-aaeb-44e5-a962-b6bb8a1daf48', 'TRIPP-003', NULL, 'available', NULL, NULL, '2026-12-03 12:15:36.228714+00', '2026-12-03 12:15:36.228714+00'),
	('4b372359-2362-4178-9990-576ec677bd8b', '5bade96c-aaeb-44e5-a962-b6bb8a1daf48', 'TRIPP-004', NULL, 'available', NULL, NULL, '2026-12-03 12:15:36.228714+00', '2026-12-03 12:15:36.228714+00'),
	('be4168f0-5ea9-4893-8121-7acb396b5196', '5bade96c-aaeb-44e5-a962-b6bb8a1daf48', 'TRIPP-005', NULL, 'available', NULL, NULL, '2026-12-03 12:15:36.228714+00', '2026-12-03 12:15:36.228714+00'),
	('0d4b12c5-db97-45dd-8bd5-600a033144fd', 'd324148e-60a5-480b-a09e-cf3c2b0680c9', 'LIGHT-001', NULL, 'available', NULL, NULL, '2026-12-03 12:15:36.228714+00', '2026-12-03 12:15:36.228714+00'),
	('4ef5f347-6956-4920-aa0c-1e0317149ff3', 'd324148e-60a5-480b-a09e-cf3c2b0680c9', 'LIGHT-002', NULL, 'available', NULL, NULL, '2026-12-03 12:15:36.228714+00', '2026-12-03 12:15:36.228714+00'),
	('c33d612e-83fa-4d47-a8bc-e88ebbc5887a', 'd324148e-60a5-480b-a09e-cf3c2b0680c9', 'LIGHT-003', NULL, 'available', NULL, NULL, '2026-12-03 12:15:36.228714+00', '2026-12-03 12:15:36.228714+00'),
	('b6de1258-ae57-4d76-a516-d06138ac2765', '5b942aa1-d7c7-466c-8b9d-c172c60c24d9', 'FOX-001', NULL, 'available', NULL, NULL, '2026-12-03 12:15:36.228714+00', '2026-12-03 12:15:36.228714+00'),
	('4673574b-ade4-40c5-857f-b58e166c58d5', 'f46020dc-ff53-478b-8cf0-c8498f927f24', 'OMNI-001', NULL, 'available', NULL, NULL, '2026-12-03 12:15:36.228714+00', '2026-12-03 12:15:36.228714+00'),
	('9fed809a-f703-40c2-93ca-e58819d7efbd', 'f46020dc-ff53-478b-8cf0-c8498f927f24', 'OMNI-002', NULL, 'available', NULL, NULL, '2026-12-03 12:15:36.228714+00', '2026-12-03 12:15:36.228714+00'),
	('cce91b80-6383-46b6-8035-538dd6f9af7c', 'f46020dc-ff53-478b-8cf0-c8498f927f24', 'OMNI-003', NULL, 'available', NULL, NULL, '2026-12-03 12:15:36.228714+00', '2026-12-03 12:15:36.228714+00'),
	('1dbb0469-49b6-4153-bb18-458ba7c1b098', 'f46020dc-ff53-478b-8cf0-c8498f927f24', 'OMNI-004', NULL, 'available', NULL, NULL, '2026-12-03 12:15:36.228714+00', '2026-12-03 12:15:36.228714+00'),
	('ccf73303-7177-48f8-86fc-5737ba7637c0', '3001ba92-d6b3-4b26-91a0-32543a885d25', 'NEXT2ME-001', NULL, 'available', NULL, NULL, '2026-12-03 12:15:36.228714+00', '2026-12-03 12:15:36.228714+00'),
	('14c44a34-7216-4040-863e-7dad8cb44532', '3001ba92-d6b3-4b26-91a0-32543a885d25', 'NEXT2ME-002', NULL, 'available', NULL, NULL, '2026-12-03 12:15:36.228714+00', '2026-12-03 12:15:36.228714+00');

DO $$
BEGIN
    IF (SELECT count(*) FROM public.categories) <> 10
        OR (SELECT count(*) FROM public.products) <> 8
        OR (SELECT count(*) FROM public.product_units) <> 21 THEN
        RAISE EXCEPTION 'Donnees initiales incompletes';
    END IF;
    IF has_column_privilege('authenticated', 'public.profiles', 'role', 'UPDATE')
        OR has_column_privilege('authenticated', 'public.product_units', 'status', 'UPDATE')
        OR NOT has_column_privilege('authenticated', 'public.profiles', 'first_name', 'UPDATE') THEN
        RAISE EXCEPTION 'Droits de modification incoherents';
    END IF;
    IF EXISTS (
        SELECT 1
        FROM unnest(ARRAY[
            'public.create_payment(uuid,text,text)',
            'public.create_extension_payment(uuid,text,text)',
            'public.confirm_payment(uuid,text,numeric,text)',
            'public.fail_payment(uuid,text)',
            'public.refund_payment(uuid,numeric)'
        ]) AS f(signature)
        WHERE has_function_privilege('anon', f.signature, 'EXECUTE')
           OR has_function_privilege('authenticated', f.signature, 'EXECUTE')
           OR NOT has_function_privilege('service_role', f.signature, 'EXECUTE')
    ) THEN
        RAISE EXCEPTION 'Droits des fonctions de paiement incoherents';
    END IF;
END;
$$;

COMMIT;
