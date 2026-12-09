-- =====================================================================
-- AUTH02 — Tests des accès autorisés et interdits (comptes fictifs)
-- =====================================================================
--
-- À exécuter dans Supabase → SQL Editor (rôle postgres), APRÈS la migration
-- 20261209173000_auth02_protection_role.sql.
--
-- ✅ Sans risque : tout se passe dans une transaction annulée (ROLLBACK) à la fin.
--    Les comptes fictifs, la réservation de test et les modifications disparaissent.
--
-- Comptes fictifs :
--   • famille A   (role = customer)
--   • famille B   (role = customer) — propriétaire d'une réservation
--   • admin       (role = admin)
--   • visiteur    (anon, non connecté)
--
-- Pour chaque cas, le script affiche ✅ OK ou ❌ ECHEC, puis un bilan.
-- Le script s'arrête avec une erreur si au moins un test échoue.
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- Outils de test (schéma temporaire, supprimé par le ROLLBACK)
-- ---------------------------------------------------------------------
create schema auth02_tests;
grant usage on schema auth02_tests to anon, authenticated;

create table auth02_tests.resultats (
    num serial,
    compte text,
    cas text,
    attendu text,
    obtenu text,
    ok boolean
);
grant insert, select on auth02_tests.resultats to anon, authenticated;
grant usage on sequence auth02_tests.resultats_num_seq to anon, authenticated;

-- Identifiants fixes des comptes fictifs
create function auth02_tests.id(p_nom text) returns uuid language sql immutable as $$
    select case p_nom
        when 'famille A' then '00000000-0000-4000-a000-00000000000a'::uuid
        when 'famille B' then '00000000-0000-4000-a000-00000000000b'::uuid
        when 'admin'     then '00000000-0000-4000-a000-0000000000ad'::uuid
    end
$$;

-- Simule la connexion d'un compte (comme le fait Supabase avec le jeton JWT)
create function auth02_tests.se_connecter(p_nom text) returns void language plpgsql as $$
begin
    if p_nom = 'visiteur' then
        perform set_config('request.jwt.claims', '{"role":"anon"}', true);
        perform set_config('request.jwt.claim.sub', '', true);
    else
        perform set_config('request.jwt.claims',
            json_build_object('sub', auth02_tests.id(p_nom), 'role', 'authenticated')::text, true);
        perform set_config('request.jwt.claim.sub', auth02_tests.id(p_nom)::text, true);
    end if;
end;
$$;

-- Exécute une requête qui DOIT être refusée (erreur attendue)
create function auth02_tests.doit_refuser(p_compte text, p_cas text, p_sql text) returns void
language plpgsql as $$
declare
    v_obtenu text;
begin
    begin
        execute p_sql;
        v_obtenu := 'accepte';
    exception when others then
        v_obtenu := 'refuse (' || sqlerrm || ')';
    end;
    insert into auth02_tests.resultats (compte, cas, attendu, obtenu, ok)
    values (p_compte, p_cas, 'refuse', v_obtenu, v_obtenu like 'refuse%');
end;
$$;

-- Exécute une requête qui renvoie un nombre et vérifie la valeur attendue
-- (nombre de lignes visibles, nombre de lignes modifiées…)
create function auth02_tests.doit_compter(p_compte text, p_cas text, p_sql text, p_attendu integer) returns void
language plpgsql as $$
declare
    v_nombre integer;
    v_obtenu text;
begin
    begin
        execute p_sql into v_nombre;
        v_obtenu := v_nombre::text;
    exception when others then
        v_obtenu := 'erreur (' || sqlerrm || ')';
    end;
    insert into auth02_tests.resultats (compte, cas, attendu, obtenu, ok)
    values (p_compte, p_cas, p_attendu::text, v_obtenu, v_obtenu = p_attendu::text);
end;
$$;

grant execute on all functions in schema auth02_tests to anon, authenticated;

-- ---------------------------------------------------------------------
-- Préparation des données fictives (en tant que postgres)
-- ---------------------------------------------------------------------

-- Le trigger handle_new_user crée automatiquement les profils (role = customer).
-- Famille A essaie de s'inscrire avec un rôle « admin » dans ses métadonnées : il doit être ignoré.
insert into auth.users (id, email, raw_user_meta_data) values
    (auth02_tests.id('famille A'), 'famille.a@test.babygo.be', '{"first_name":"Alice","role":"admin"}'),
    (auth02_tests.id('famille B'), 'famille.b@test.babygo.be', '{"first_name":"Bruno"}'),
    (auth02_tests.id('admin'),     'admin@test.babygo.be',     '{"first_name":"Admin"}');

-- Seule une personne autorisée (postgres) peut nommer un admin.
update public.profiles set role = 'admin' where id = auth02_tests.id('admin');

-- Une réservation appartenant à la famille B
insert into public.reservations (id, user_id, pickup_at, return_at)
values ('00000000-0000-4000-b000-000000000001', auth02_tests.id('famille B'),
        now() + interval '10 days', now() + interval '12 days');

-- Vérification : le rôle des métadonnées n'a pas été utilisé à l'inscription
insert into auth02_tests.resultats (compte, cas, attendu, obtenu, ok)
select 'inscription', 'role « admin » envoye dans le formulaire d''inscription ignore',
       'customer', role, role = 'customer'
from public.profiles where id = auth02_tests.id('famille A');

-- =====================================================================
-- VISITEUR (non connecté)
-- =====================================================================
set local role anon;
select auth02_tests.se_connecter('visiteur');

select auth02_tests.doit_compter('visiteur', 'voit le catalogue actif (produits)',
    'select count(*) from public.products', 8);
select auth02_tests.doit_refuser('visiteur', 'ne lit pas les profils',
    'select count(*) from public.profiles');
select auth02_tests.doit_refuser('visiteur', 'ne lit pas les reservations',
    'select count(*) from public.reservations');
select auth02_tests.doit_refuser('visiteur', 'ne peut pas ajouter un produit',
    $q$insert into public.products (category_id, name, slug, price_per_day)
       select category_id, 'Pirate', 'pirate-visiteur', 1 from public.products limit 1$q$);
select auth02_tests.doit_refuser('visiteur', 'ne peut pas utiliser le panier',
    'select public.get_or_create_cart()');

reset role;

-- =====================================================================
-- FAMILLE A
-- =====================================================================
set local role authenticated;
select auth02_tests.se_connecter('famille A');

-- Profils
select auth02_tests.doit_compter('famille A', 'lit uniquement son propre profil',
    'select count(*) from public.profiles', 1);
select auth02_tests.doit_compter('famille A', 'modifie son prenom',
    $q$with m as (update public.profiles set first_name = 'Alice' where id = auth.uid() returning 1)
       select count(*) from m$q$, 1);
select auth02_tests.doit_refuser('famille A', 'ne peut PAS se donner le role admin',
    $q$update public.profiles set role = 'admin' where id = auth.uid()$q$);
select auth02_tests.doit_compter('famille A', 'ne modifie pas le profil de la famille B (0 ligne)',
    $q$with m as (update public.profiles set first_name = 'Pirate'
                  where id = '00000000-0000-4000-a000-00000000000b' returning 1)
       select count(*) from m$q$, 0);
select auth02_tests.doit_refuser('famille A', 'ne cree pas un deuxieme profil',
    $q$insert into public.profiles (id, role) values (gen_random_uuid(), 'admin')$q$);
select auth02_tests.doit_refuser('famille A', 'ne supprime pas son profil',
    'delete from public.profiles where id = auth.uid()');

-- Réservations (données d'une autre famille)
select auth02_tests.doit_compter('famille A', 'ne voit pas la reservation de la famille B',
    'select count(*) from public.reservations', 0);
select auth02_tests.doit_refuser('famille A', 'ne cree pas de reservation au nom de B (insertion directe)',
    $q$insert into public.reservations (user_id, pickup_at, return_at)
       values ('00000000-0000-4000-a000-00000000000b', now() + interval '1 day', now() + interval '2 days')$q$);
select auth02_tests.doit_refuser('famille A', 'n''annule pas la reservation de la famille B',
    $q$select public.cancel_booking('00000000-0000-4000-b000-000000000001')$q$);
select auth02_tests.doit_refuser('famille A', 'ne lance pas une action admin (remise du materiel)',
    $q$select public.confirm_pickup('00000000-0000-4000-b000-000000000001')$q$);
select auth02_tests.doit_refuser('famille A', 'ne confirme pas un paiement (reserve au serveur)',
    $q$select public.confirm_payment(gen_random_uuid(), 'x', 1, 'EUR')$q$);

-- Identité vérifiée côté serveur : le panier est créé pour le compte connecté,
-- jamais pour un identifiant envoyé par le formulaire.
select auth02_tests.doit_compter('famille A', 'cree son panier (fonction serveur)',
    'select count(*) from (select public.get_or_create_cart()) as panier', 1);
select auth02_tests.doit_compter('famille A', 'le panier cree appartient bien a son compte (auth.uid)',
    $q$select count(*) from public.carts where user_id = '00000000-0000-4000-a000-00000000000a'$q$, 1);
select auth02_tests.doit_refuser('famille A', 'ne cree pas un panier au nom de la famille B',
    $q$insert into public.carts (user_id) values ('00000000-0000-4000-a000-00000000000b')$q$);

-- Catalogue et stock
select auth02_tests.doit_refuser('famille A', 'n''ajoute pas de produit',
    $q$insert into public.products (category_id, name, slug, price_per_day)
       select category_id, 'Pirate', 'pirate-famille', 1 from public.products limit 1$q$);
select auth02_tests.doit_compter('famille A', 'ne modifie pas un prix (0 ligne)',
    $q$with m as (update public.products set price_per_day = 0 returning 1) select count(*) from m$q$, 0);
select auth02_tests.doit_refuser('famille A', 'ne supprime pas de produit',
    'delete from public.products');
select auth02_tests.doit_compter('famille A', 'ne voit pas les fiches de maintenance',
    'select count(*) from public.maintenance_records', 0);

reset role;

-- =====================================================================
-- FAMILLE B
-- =====================================================================
set local role authenticated;
select auth02_tests.se_connecter('famille B');

select auth02_tests.doit_compter('famille B', 'voit sa propre reservation',
    'select count(*) from public.reservations', 1);

reset role;

-- =====================================================================
-- ADMIN
-- =====================================================================
set local role authenticated;
select auth02_tests.se_connecter('admin');

select auth02_tests.doit_compter('admin', 'lit tous les profils (au moins les 3 fictifs)',
    $q$select least(count(*), 3) from public.profiles$q$, 3);
select auth02_tests.doit_compter('admin', 'voit toutes les reservations',
    $q$select count(*) from public.reservations where id = '00000000-0000-4000-b000-000000000001'$q$, 1);
select auth02_tests.doit_compter('admin', 'modifie un prix',
    $q$with m as (update public.products set price_per_day = price_per_day
                  where id = (select id from public.products limit 1) returning 1)
       select count(*) from m$q$, 1);
select auth02_tests.doit_refuser('admin', 'ne change pas un role depuis l''application (SQL Editor seulement)',
    $q$update public.profiles set role = 'admin' where id = '00000000-0000-4000-a000-00000000000a'$q$);
select auth02_tests.doit_refuser('admin', 'ne supprime pas de produit (desactivation avec is_active)',
    'delete from public.products');

reset role;

-- =====================================================================
-- DEUXIÈME PROTECTION DU RÔLE (trigger AUTH02)
-- On simule une erreur de configuration : un droit UPDATE sur « role » accordé par erreur.
-- Le trigger doit quand même bloquer la famille.
-- =====================================================================
grant update (role) on public.profiles to authenticated;

set local role authenticated;
select auth02_tests.se_connecter('famille A');
select auth02_tests.doit_refuser('famille A', 'reste bloquee meme si un droit est accorde par erreur (trigger)',
    $q$update public.profiles set role = 'admin' where id = auth.uid()$q$);
reset role;

-- =====================================================================
-- BILAN
-- =====================================================================
select num as "#",
       case when ok then '✅ OK' else '❌ ECHEC' end as resultat,
       compte, cas, attendu, obtenu
from auth02_tests.resultats
order by num;

do $$
declare
    v_total integer;
    v_echecs integer;
begin
    select count(*), count(*) filter (where not ok) into v_total, v_echecs from auth02_tests.resultats;
    if v_echecs > 0 then
        raise exception 'AUTH02 : % test(s) en echec sur %', v_echecs, v_total;
    end if;
    raise notice 'AUTH02 : % tests reussis sur %', v_total, v_total;
end;
$$;

-- Tout est annulé : aucun compte fictif ni aucune donnée de test ne reste en base.
rollback;
