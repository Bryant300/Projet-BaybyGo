begin;

create table public.promotion_codes (
    code text primary key check (code = upper(btrim(code)) and code <> ''),
    discount_percent numeric(5,2) check (discount_percent > 0 and discount_percent <= 100),
    discount_eur numeric(10,2) check (discount_eur > 0 and discount_eur <= 99999999.99),
    valid_from timestamptz,
    valid_until timestamptz,
    is_active boolean not null default true,
    created_at timestamptz not null default now(),
    check (num_nonnulls(discount_percent, discount_eur) = 1),
    check (valid_until > valid_from)
);

alter table public.promotion_codes enable row level security;
revoke all on public.promotion_codes from public, anon, authenticated, service_role;
grant select, insert (code, discount_percent, discount_eur, valid_from, valid_until, is_active),
    update (is_active) on public.promotion_codes to authenticated;
create policy "Administrators read promotions" on public.promotion_codes
    for select to authenticated using ((select babygo_security.is_admin()));
create policy "Administrators create promotions" on public.promotion_codes
    for insert to authenticated with check ((select babygo_security.is_admin()));
create policy "Administrators activate promotions" on public.promotion_codes
    for update to authenticated using ((select babygo_security.is_admin()))
    with check ((select babygo_security.is_admin()));

alter table public.reservations
    add column promotion_code text references public.promotion_codes(code),
    add column cancellation_reason text,
    add column first_pickup_at timestamptz,
    add column article_changed_at timestamptz;

create function public.quote_product_booking(
    p_product_id uuid, p_quantity integer, p_start_at timestamptz, p_end_at timestamptz, p_code text
) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
    daily_rate numeric;
    days integer;
    subtotal numeric;
    discount numeric := 0;
    promotion public.promotion_codes%rowtype;
begin
    if auth.uid() is null then
        raise exception 'Connexion obligatoire' using errcode = '42501';
    end if;
    if p_quantity is null or p_quantity < 1 then
        raise exception 'Quantité invalide';
    end if;
    if p_start_at is null or p_end_at is null
       or not isfinite(p_start_at) or not isfinite(p_end_at)
       or p_start_at < now() or p_end_at <= p_start_at then
        raise exception 'Dates de location invalides';
    end if;
    select p.price_per_day into daily_rate
    from public.products p join public.categories c on c.id = p.category_id
    where p.id = p_product_id and p.is_active and c.is_active;
    if not found or daily_rate not between 0 and 99999999.99 then
        raise exception 'Tarif indisponible';
    end if;
    days := ceil(extract(epoch from (p_end_at - p_start_at)) / 86400)::integer;
    subtotal := daily_rate * days * p_quantity;
    if subtotal > 99999999.99 then
        raise exception 'Montant invalide';
    end if;
    if nullif(btrim(p_code), '') is not null then
        select * into promotion from public.promotion_codes
        where code = upper(btrim(p_code)) and is_active
            and (valid_from is null or valid_from <= statement_timestamp())
            and (valid_until is null or valid_until > statement_timestamp());
        if not found then
            raise exception 'Code promotionnel invalide ou expiré';
        end if;
        discount := least(subtotal, coalesce(promotion.discount_eur,
            round(subtotal * promotion.discount_percent / 100, 2)));
    end if;
    return jsonb_build_object('unit_price_per_day', daily_rate, 'rental_days', days,
        'subtotal', subtotal, 'discount_amount', discount, 'total_price', subtotal - discount);
end;
$$;

create function public.book_product(
    p_product_id uuid, p_quantity integer, p_start_at timestamptz, p_end_at timestamptz,
    p_code text, p_terms_accepted boolean, p_customer_notes text, p_expected_total numeric
) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
    quote jsonb;
    booking jsonb;
    applied_code text := nullif(upper(btrim(p_code)), '');
    confirmed_total numeric;
begin
    if auth.uid() is null then
        raise exception 'Connexion obligatoire' using errcode = '42501';
    end if;
    perform p.id from public.products p join public.categories c on p.category_id = c.id
        where p.id = p_product_id for update of p for share of c;
    perform code from public.promotion_codes where code = applied_code for share;
    quote := public.quote_product_booking(p_product_id, p_quantity, p_start_at, p_end_at, applied_code);
    if (quote->>'total_price')::numeric is distinct from p_expected_total then
        raise exception 'Tarif modifié';
    end if;
    if not exists (
        select 1 from public.get_product_availability(p_start_at, p_end_at)
        where product_id = p_product_id and available_stock >= p_quantity
    ) then
        raise exception 'Stock insuffisant';
    end if;
    booking := public.create_booking(p_start_at, p_end_at,
        array_fill(p_product_id, array[p_quantity]), p_terms_accepted, p_customer_notes);
    if (booking->>'total_price')::numeric is distinct from (quote->>'subtotal')::numeric then
        raise exception 'Tarif modifié';
    end if;
    if applied_code is not null then
        update public.reservations
        set promotion_code = applied_code, discount_amount = (quote->>'discount_amount')::numeric
        where id = (booking->>'reservation_id')::uuid and user_id = auth.uid()
        returning total_price into strict confirmed_total;
        booking := booking || jsonb_build_object('total_price', confirmed_total);
    end if;
    return booking;
end;
$$;

create function private.check_family_finances(p_reservation_id uuid) returns void
language plpgsql set search_path = ''
as $$
begin
    if exists (select 1 from public.payments where reservation_id = p_reservation_id
               and status in ('pending', 'paid', 'partially_refunded'))
       or exists (select 1 from public.deposits where reservation_id = p_reservation_id
                  and status in ('held', 'settled')) then
        raise exception 'Paiement ou caution à vérifier en agence';
    end if;
end;
$$;

create function private.cancel_related_requests() returns trigger
language plpgsql set search_path = ''
as $$
begin
    perform private.check_family_finances(old.id);
    update public.deposits set status = 'cancelled', updated_at = clock_timestamp()
    where reservation_id = old.id and status = 'pending';
    update public.rental_extensions
    set status = 'cancelled', decided_by = auth.uid(), decided_at = clock_timestamp(),
        updated_at = clock_timestamp()
    where reservation_id = old.id and status = 'pending';
    return new;
end;
$$;
create trigger cancel_related_requests before update of status on public.reservations
    for each row when (new.status = 'cancelled' and old.status <> 'cancelled')
    execute function private.cancel_related_requests();

create function public.cancel_my_reservation(p_reservation_id uuid, p_reason text)
returns void language plpgsql security definer set search_path = ''
as $$
begin
    perform public.cancel_booking(p_reservation_id);
    update public.reservations set cancellation_reason = nullif(btrim(p_reason), '')
    where id = p_reservation_id and user_id = auth.uid() and cancellation_reason is null
        and status = 'cancelled' and nullif(btrim(p_reason), '') is not null;
end;
$$;

create function private.lock_family_booking(p_reservation_id uuid)
returns public.reservations language plpgsql set search_path = ''
as $$
declare
    booking public.reservations%rowtype;
begin
    select * into booking from public.reservations
    where id = p_reservation_id and user_id = auth.uid() for update;
    if not found then
        raise exception 'Reservation introuvable ou acces non autorise' using errcode = '42501';
    end if;
    if booking.status not in ('pending', 'confirmed') or booking.actual_pickup_at is not null
       or booking.pickup_at <= clock_timestamp() then
        raise exception 'Modification impossible après le retrait';
    end if;
    perform private.check_family_finances(booking.id);
    if booking.discount_amount <> 0 or booking.tax_amount <> 0 or booking.promotion_code is not null then
        raise exception 'Reservation avec remise ou taxe non prise en charge';
    end if;
    if exists (select 1 from public.rental_extensions where reservation_id = booking.id
               and status in ('pending', 'approved')) then
        raise exception 'Prolongation en cours ou validée';
    end if;
    return booking;
end;
$$;

create function private.unit_is_free(
    p_unit public.product_units, p_start_at timestamptz, p_end_at timestamptz, p_exclude uuid
) returns boolean language sql stable set search_path = ''
as $$
    select (p_unit.status = 'available' or (p_unit.status = 'rented' and exists (
        select 1 from public.reservation_items ri where ri.product_unit_id = p_unit.id
        and ri.status = 'in_progress' and ri.end_at > now() and ri.end_at <= p_start_at
    ))) and not exists (
        select 1 from public.reservation_items ri where ri.product_unit_id = p_unit.id
        and ri.reservation_id is distinct from p_exclude and ri.status in ('pending','confirmed','in_progress')
        and ((ri.status = 'in_progress' and ri.end_at <= now())
          or tstzrange(ri.start_at, ri.end_at, '[)') && tstzrange(p_start_at, p_end_at, '[)'))
    );
$$;

create function public.update_my_reservation_dates(
    p_reservation_id uuid, p_start_at timestamptz, p_end_at timestamptz
) returns void language plpgsql security definer set search_path = ''
as $$
declare
    booking public.reservations%rowtype;
    days integer;
    unit public.product_units%rowtype;
begin
    booking := private.lock_family_booking(p_reservation_id);
    if p_start_at is null or p_end_at is null or not isfinite(p_start_at) or not isfinite(p_end_at)
        or p_start_at <= clock_timestamp() or p_end_at <= p_start_at then
        raise exception 'Dates de location invalides';
    end if;
    if booking.article_changed_at > p_start_at - interval '48 hours' then
        raise exception 'Changement limité à 48 h avant le retrait';
    end if;
    days := ceil(extract(epoch from (p_end_at - p_start_at)) / 86400)::integer;
    for unit in
        select u.* from public.product_units u
        join public.reservation_items ri on u.id = ri.product_unit_id
        where ri.reservation_id = booking.id order by u.product_id, u.id for update of u
    loop
        if not private.unit_is_free(unit, p_start_at, p_end_at, booking.id) then
            raise exception 'Stock insuffisant';
        end if;
    end loop;
    if not found then raise exception 'Aucun article dans cette reservation'; end if;
    update public.reservation_items set rental_days = days where reservation_id = booking.id;
    update public.reservations
    set pickup_at = p_start_at, return_at = p_end_at,
        first_pickup_at = least(booking.first_pickup_at, booking.pickup_at, p_start_at),
        subtotal = (select sum(total_price) from public.reservation_items where reservation_id = booking.id)
    where id = booking.id;
end;
$$;

create function public.change_my_reservation_article(
    p_reservation_id uuid, p_old_slug text, p_new_product_id uuid,
    p_expected_rate numeric, p_reason text
) returns void language plpgsql security definer set search_path = ''
as $$
declare
    booking public.reservations%rowtype;
    item_id uuid;
    unit_id uuid;
    daily_rate numeric;
begin
    booking := private.lock_family_booking(p_reservation_id);
    if least(booking.first_pickup_at, booking.pickup_at) < clock_timestamp() + interval '48 hours' then
        raise exception 'Changement limité à 48 h avant le retrait';
    end if;
    select ri.id into item_id from public.reservation_items ri
    join public.product_units u on u.id = ri.product_unit_id
    join public.products p on p.id = u.product_id
    where ri.reservation_id = booking.id and p.slug = p_old_slug and p.id <> p_new_product_id
    order by ri.id limit 1 for update of ri;
    if not found then raise exception 'Article introuvable'; end if;
    select p.price_per_day into daily_rate from public.products p
    join public.categories c on c.id = p.category_id
    where p.id = p_new_product_id and p.is_active and c.is_active for update of p for share of c;
    if not found or daily_rate is distinct from p_expected_rate
        or daily_rate not between 0 and 99999999.99 then
        raise exception 'Tarif modifié';
    end if;
    select u.id into unit_id from public.product_units u
    where u.product_id = p_new_product_id
        and private.unit_is_free(u, booking.pickup_at, booking.return_at, null)
    order by u.id limit 1 for update;
    if not found then raise exception 'Stock insuffisant'; end if;
    update public.reservation_items
    set product_unit_id = unit_id, unit_price_per_day = daily_rate where id = item_id;
    update public.reservations
    set subtotal = (select sum(total_price) from public.reservation_items where reservation_id = booking.id),
        article_changed_at = clock_timestamp(),
        customer_notes = case when nullif(btrim(p_reason), '') is null then customer_notes
            else concat_ws(E'\n', customer_notes, 'Changement d’article : ' || btrim(p_reason)) end
    where id = booking.id;
end;
$$;

revoke all on function private.check_family_finances(uuid), private.cancel_related_requests(),
    private.lock_family_booking(uuid), private.unit_is_free(public.product_units, timestamptz, timestamptz, uuid)
    from public, anon, authenticated, service_role;
revoke all on function public.quote_product_booking(uuid, integer, timestamptz, timestamptz, text),
    public.book_product(uuid, integer, timestamptz, timestamptz, text, boolean, text, numeric),
    public.cancel_my_reservation(uuid, text), public.update_my_reservation_dates(uuid, timestamptz, timestamptz),
    public.change_my_reservation_article(uuid, text, uuid, numeric, text)
    from public, anon, service_role;
grant execute on function public.quote_product_booking(uuid, integer, timestamptz, timestamptz, text),
    public.book_product(uuid, integer, timestamptz, timestamptz, text, boolean, text, numeric),
    public.cancel_my_reservation(uuid, text), public.update_my_reservation_dates(uuid, timestamptz, timestamptz),
    public.change_my_reservation_article(uuid, text, uuid, numeric, text)
    to authenticated;

commit;
