-- STOCK04 : retirer un exemplaire défectueux du stock louable, et pouvoir le remettre.
-- À appliquer après le schéma Baby GO, avec le propriétaire des tables (SQL Editor de Supabase).
-- Un exemplaire « retired » n'est jamais proposé à la location : get_product_availability
-- ne compte que les exemplaires « available ».

begin;

create or replace function public.retire_product_unit(
    p_product_unit_id uuid,
    p_reason text,
    p_confirm boolean default false
) returns jsonb
    language plpgsql
    security definer
    set search_path to ''
as $$
declare
    v_unit public.product_units%rowtype;
    v_future integer;
begin
    if auth.uid() is null or not babygo_security.is_admin() then
        raise exception 'Acces administrateur obligatoire'
            using errcode = '42501';
    end if;

    if nullif(trim(p_reason), '') is null then
        raise exception 'Le motif du retrait est obligatoire';
    end if;

    select * into v_unit
    from public.product_units
    where id = p_product_unit_id
    for update;

    if not found then
        raise exception 'Exemplaire introuvable';
    end if;

    if v_unit.status = 'retired' then
        raise exception 'Cet exemplaire est deja retire du stock';
    end if;

    if v_unit.status = 'rented' or exists (
        select 1 from public.reservation_items
        where product_unit_id = p_product_unit_id
        and status = 'in_progress'
    ) then
        raise exception
            'Le materiel est en location : enregistrez d''abord son retour';
    end if;

    -- Réservations à venir : on ne les annule pas, l'admin doit confirmer en connaissance de cause
    select count(*) into v_future
    from public.reservation_items
    where product_unit_id = p_product_unit_id
    and status in ('pending', 'confirmed')
    and end_at > now();

    if v_future > 0 and not coalesce(p_confirm, false) then
        raise exception
            'Cet exemplaire a % reservation(s) a venir : confirmation obligatoire',
            v_future;
    end if;

    -- Une réparation encore ouverte n'a plus de raison d'être : on la clôture
    update public.maintenance_records
    set
        status = 'completed',
        started_at = coalesce(started_at, clock_timestamp()),
        closed_at = clock_timestamp(),
        resolved_by = auth.uid(),
        safety_check_passed = false,
        resolution_notes = 'Exemplaire retire du stock : ' || trim(p_reason)
    where product_unit_id = p_product_unit_id
    and status in ('open', 'in_progress');

    update public.product_units
    set
        status = 'retired',
        condition_notes = concat_ws(
            E'\n',
            nullif(condition_notes, ''),
            'Retire du stock : ' || trim(p_reason)
        )
    where id = p_product_unit_id;

    return jsonb_build_object(
        'product_unit_id', p_product_unit_id,
        'inventory_code', v_unit.inventory_code,
        'previous_status', v_unit.status,
        'status', 'retired',
        'upcoming_reservations', v_future
    );
end;
$$;

create or replace function public.restore_product_unit(
    p_product_unit_id uuid,
    p_note text default null
) returns jsonb
    language plpgsql
    security definer
    set search_path to ''
as $$
declare
    v_unit public.product_units%rowtype;
begin
    if auth.uid() is null or not babygo_security.is_admin() then
        raise exception 'Acces administrateur obligatoire'
            using errcode = '42501';
    end if;

    select * into v_unit
    from public.product_units
    where id = p_product_unit_id
    for update;

    if not found then
        raise exception 'Exemplaire introuvable';
    end if;

    if v_unit.status <> 'retired' then
        raise exception 'Cet exemplaire n''est pas retire du stock';
    end if;

    -- L'exemplaire repasse par le nettoyage avant de pouvoir être reloué
    update public.product_units
    set
        status = 'cleaning',
        condition_notes = concat_ws(
            E'\n',
            nullif(condition_notes, ''),
            'Remis en stock' || coalesce(' : ' || nullif(trim(p_note), ''), '')
        )
    where id = p_product_unit_id;

    return jsonb_build_object(
        'product_unit_id', p_product_unit_id,
        'inventory_code', v_unit.inventory_code,
        'previous_status', 'retired',
        'status', 'cleaning'
    );
end;
$$;

revoke all on function public.retire_product_unit(uuid, text, boolean)
    from public, anon;
grant execute on function public.retire_product_unit(uuid, text, boolean)
    to authenticated;

revoke all on function public.restore_product_unit(uuid, text)
    from public, anon;
grant execute on function public.restore_product_unit(uuid, text)
    to authenticated;

commit;
