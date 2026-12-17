begin;

insert into auth.users (id, email) values
    ('faad0000-0000-4000-8000-000000000001', 'famille-fictive1@example.invalid'),
    ('faad0000-0000-4000-8000-000000000002', 'famille-fictive2@example.invalid'),
    ('faad0000-0000-4000-8000-000000000003', 'admin-fictif@example.invalid');
update public.profiles set role = 'admin' where id = 'faad0000-0000-4000-8000-000000000003';
insert into public.categories (id, name, slug)
    values ('faad0000-0000-4000-8000-000000000004', 'Catégorie fictive', 'test-fictif');
insert into public.products (id, category_id, name, slug, price_per_day) values
    ('faad0000-0000-4000-8000-000000000005','faad0000-0000-4000-8000-000000000004','Lit fictif','test-lit', 10),
    ('faad0000-0000-4000-8000-000000000006','faad0000-0000-4000-8000-000000000004','Siège fictif','test-siege', 15);
insert into public.product_units (product_id, inventory_code) values
    ('faad0000-0000-4000-8000-000000000005','TEST-FICTIF-1'),
    ('faad0000-0000-4000-8000-000000000006','TEST-FICTIF-2');

set local role anon;
do $$
begin
    if has_function_privilege('anon', 'public.book_product(uuid,int,timestamptz,timestamptz,text,boolean,text,numeric)', 'execute')
       or has_function_privilege('anon', 'public.update_my_reservation_dates(uuid,timestamptz,timestamptz)', 'execute')
       or has_table_privilege('anon', 'public.promotion_codes', 'select') then
        raise exception 'Privilèges anonymes excessifs';
    end if;
end $$;

set local role authenticated;
select set_config('request.jwt.claim.sub', 'faad0000-0000-4000-8000-000000000003', true);
insert into public.promotion_codes(code, discount_percent) values ('FICTIF10',10);
insert into public.promotion_codes(code, discount_eur, valid_until) values ('FICTIFX',1,now() - interval '1 day');

do $$
declare
    family_a uuid := 'faad0000-0000-4000-8000-000000000001';
    family_b uuid := 'faad0000-0000-4000-8000-000000000002';
    bed uuid := 'faad0000-0000-4000-8000-000000000005';
    seat uuid := 'faad0000-0000-4000-8000-000000000006';
    start_time timestamptz := now() + interval '10 days';
    end_time timestamptz := start_time + interval '48 hours';
    booking jsonb;
    first_id uuid;
    second_id uuid;
begin
    perform set_config('request.jwt.claim.sub', family_a::text, true);
    if exists (select 1 from public.promotion_codes) then raise exception 'Codes visibles par famille'; end if;
    begin
        insert into public.promotion_codes(code,discount_percent) values ('INTERDIT', 100);
        raise exception 'Code créé par famille';
    exception when insufficient_privilege then null;
    end;
    begin
        perform public.book_product(bed,1,start_time,end_time,'FICTIFX',true,null,19);
        raise exception 'Code expiré accepté';
    exception when raise_exception then
        if sqlerrm <> 'Code promotionnel invalide ou expiré' then raise; end if;
    end;
    begin
        perform public.book_product(bed,1,start_time,end_time,null,true,null,0);
        raise exception 'Prix falsifié accepté';
    exception when raise_exception then
        if sqlerrm <> 'Tarif modifié' then raise; end if;
    end;
    booking := public.book_product(bed,1,start_time,end_time,' fictif10 ',true,null,18);
    if (booking->>'total_price')::numeric is distinct from 18 then raise exception 'Remise incorrecte'; end if;
    first_id := (booking->>'reservation_id')::uuid;
    perform set_config('request.jwt.claim.sub', family_b::text, true);
    begin
        perform public.update_my_reservation_dates(first_id,start_time,end_time);
        raise exception 'Modification de la réservation tierce';
    exception when insufficient_privilege then null;
    end;
    begin
        perform public.cancel_my_reservation(first_id,null);
        raise exception 'Annulation de la réservation tierce';
    exception when raise_exception then
        if sqlerrm <> 'Reservation introuvable ou acces non autorise' then raise; end if;
    end;
    booking := public.book_product(bed,1,end_time,end_time + interval '24 hours',null,true,null,10);
    second_id := (booking->>'reservation_id')::uuid;
    begin
        perform public.update_my_reservation_dates(second_id,start_time,end_time);
        raise exception 'Surbooking à la modification';
    exception when raise_exception then
        if sqlerrm <> 'Stock insuffisant' then raise; end if;
    end;
    if (public.get_my_reservation(second_id)->>'pickup_at')::timestamptz is distinct from end_time then
        raise exception 'Modification partielle';
    end if;
    perform set_config('request.jwt.claim.sub', family_a::text, true);
    perform public.cancel_my_reservation(first_id,'Test fictif');
    perform set_config('request.jwt.claim.sub', family_b::text, true);
    perform public.update_my_reservation_dates(second_id,start_time,end_time + interval '1 minute');
    if (public.get_my_reservation(second_id)->>'total_price')::numeric is distinct from 30 then
        raise exception 'Durée modifiée incorrecte';
    end if;
    perform public.change_my_reservation_article(second_id,'test-lit',seat,15,null);
    if (public.get_my_reservation(second_id)->>'total_price')::numeric is distinct from 45 then
        raise exception 'Tarif non actualisé';
    end if;
    perform public.request_extension(second_id,end_time + interval '48 hours');
    perform public.cancel_my_reservation(second_id,null);
    if exists (select 1 from public.rental_extensions where reservation_id = second_id and status = 'pending')
        or (select available_stock from public.get_product_availability(start_time,end_time)
            where product_id = seat) is distinct from 1 then
        raise exception 'Annulation incomplète';
    end if;
    booking := public.book_product(bed,1,now()+interval '1 hour',now()+interval '2 hours',null,true,null,10);
    first_id := (booking->>'reservation_id')::uuid;
    perform public.update_my_reservation_dates(first_id,start_time,end_time);
    begin
        perform public.change_my_reservation_article(first_id,'test-lit',seat,15,null);
        raise exception 'Délai contourné';
    exception when raise_exception then
        if sqlerrm <> 'Changement limité à 48 h avant le retrait' then raise; end if;
    end;
end $$;
rollback;
