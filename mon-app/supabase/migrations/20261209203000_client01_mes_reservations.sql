-- CLIENT01. À appliquer après le schéma Baby GO (seed.sql), avec le propriétaire de confiance des tables (postgres).
--
-- Objectif : afficher à une famille connectée la liste de SES réservations avec le nom et la photo des articles.
--
-- Pourquoi une fonction ? Une réservation pointe vers un exemplaire (`product_units`), et les familles n'ont pas
-- le droit de lire `product_units` (numéros de série, notes d'état… réservés à l'admin).
-- Cette fonction SECURITY DEFINER renvoie uniquement les informations publiques du catalogue (nom, slug, photo)
-- pour les réservations du compte connecté. L'identité vient du jeton de connexion (auth.uid()),
-- jamais d'un paramètre envoyé par le formulaire (règle AUTH02).

begin;

create or replace function public.get_my_reservations()
returns table (
    id uuid,
    reference text,
    status text,
    pickup_at timestamptz,
    return_at timestamptz,
    total_price numeric,
    created_at timestamptz,
    items jsonb
)
language sql
stable
security definer
set search_path to ''
as $$
    select
        r.id,
        r.reference,
        r.status,
        r.pickup_at,
        r.return_at,
        r.total_price,
        r.created_at,
        -- Articles de la réservation : uniquement des données publiques du catalogue.
        coalesce((
            select jsonb_agg(
                jsonb_build_object(
                    'product_name', p.name,
                    'product_slug', p.slug,
                    'image_url', photo.image_url,
                    'image_alt', photo.alt_text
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
        ), '[]'::jsonb) as items
    from public.reservations r
    -- Seulement les réservations du compte connecté (personne connectée = aucune ligne).
    where r.user_id = (select auth.uid())
    order by r.pickup_at desc;
$$;

alter function public.get_my_reservations() owner to postgres;
revoke all on function public.get_my_reservations() from public, anon;
grant execute on function public.get_my_reservations() to authenticated;

comment on function public.get_my_reservations() is
    'CLIENT01 : reservations du compte connecte avec nom et photo des articles';

commit;
