-- CLIENT — Détail d'une réservation. À appliquer après le schéma Baby GO (seed.sql) et CLIENT01,
-- avec le propriétaire de confiance des tables (postgres).
--
-- Objectif : la page « Détail de la réservation » affiche, pour UNE réservation de la famille connectée,
-- les dates, les articles (nom, photo, prix/jour × jours), le récapitulatif du paiement et la caution.
--
-- Comme get_my_reservations() (CLIENT01), cette fonction SECURITY DEFINER est nécessaire car les familles
-- ne peuvent pas lire `product_units`. Elle reçoit l'identifiant de la réservation à afficher,
-- mais vérifie qu'elle appartient au compte connecté (auth.uid()) : la réservation d'une autre famille
-- renvoie NULL, exactement comme une réservation qui n'existe pas (règle AUTH02).

begin;

create or replace function public.get_my_reservation(p_reservation_id uuid)
returns jsonb
language sql
stable
security definer
set search_path to ''
as $$
    select jsonb_build_object(
        'id', r.id,
        'reference', r.reference,
        'status', r.status,
        'pickup_at', r.pickup_at,
        'return_at', r.return_at,
        'subtotal', r.subtotal,
        'discount_amount', r.discount_amount,
        'tax_amount', r.tax_amount,
        'total_price', r.total_price,

        -- Articles : données publiques du catalogue + prix de la ligne.
        'items', coalesce((
            select jsonb_agg(
                jsonb_build_object(
                    'product_name', p.name,
                    'product_slug', p.slug,
                    'image_url', photo.image_url,
                    'image_alt', photo.alt_text,
                    'unit_price_per_day', ri.unit_price_per_day,
                    'rental_days', ri.rental_days,
                    'total_price', ri.total_price
                )
                order by ri.created_at
            )
            from public.reservation_items ri
            join public.product_units u on u.id = ri.product_unit_id
            join public.products p on p.id = u.product_id
            left join lateral (
                select pi.image_url, pi.alt_text
                from public.product_images pi
                where pi.product_id = p.id
                order by pi.is_primary desc, pi.sort_order, pi.id
                limit 1
            ) as photo on true
            where ri.reservation_id = r.id
        ), '[]'::jsonb),

        -- Dernier paiement de la location (hors prolongations).
        'payment', (
            select jsonb_build_object('provider', pay.provider, 'status', pay.status, 'amount', pay.amount)
            from public.payments pay
            where pay.reservation_id = r.id and pay.rental_extension_id is null
            order by pay.created_at desc
            limit 1
        ),

        -- Caution liée à la réservation.
        'deposit', (
            select jsonb_build_object('amount', d.amount, 'status', d.status)
            from public.deposits d
            where d.reservation_id = r.id
            order by d.created_at desc
            limit 1
        )
    )
    from public.reservations r
    where r.id = p_reservation_id
      -- La réservation doit appartenir au compte connecté.
      and r.user_id = (select auth.uid());
$$;

alter function public.get_my_reservation(uuid) owner to postgres;
revoke all on function public.get_my_reservation(uuid) from public, anon;
grant execute on function public.get_my_reservation(uuid) to authenticated;

comment on function public.get_my_reservation(uuid) is
    'CLIENT : detail d''une reservation du compte connecte (articles, paiement, caution)';

commit;
