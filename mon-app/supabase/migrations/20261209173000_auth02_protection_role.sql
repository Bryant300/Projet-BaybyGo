-- AUTH02. À appliquer après le schéma Baby GO (seed.sql), avec le propriétaire de confiance des tables (postgres).
--
-- Objectif : une famille ne peut JAMAIS devenir admin.
-- Le schéma protège déjà la colonne `role` (aucun droit UPDATE pour les utilisateurs de l'API).
-- Ce fichier ajoute une deuxième protection, indépendante des droits : un trigger qui refuse
-- tout changement de rôle demandé par un utilisateur de l'API (anon / authenticated),
-- même si un droit était accordé par erreur plus tard.
-- Il vérifie enfin que les règles d'accès attendues sont bien en place (RLS, pas de DELETE, etc.).

begin;

-- 1. Trigger de protection du rôle -------------------------------------------------------------

create or replace function private.protect_profile_role()
returns trigger
language plpgsql
set search_path to ''
as $$
begin
    -- Rôles de confiance : postgres (dashboard / SQL Editor, fonctions SECURITY DEFINER),
    -- service_role (serveur), supabase_admin (plateforme). Les rôles de l'API n'en font pas partie.
    if current_user in ('postgres', 'service_role', 'supabase_admin') then
        return new;
    end if;

    -- Un profil créé depuis l'API est toujours une famille.
    if tg_op = 'INSERT' and new.role is distinct from 'customer' then
        raise exception 'Attribution du role interdite'
            using errcode = '42501';
    end if;

    -- Le rôle ne peut pas être modifié depuis l'API.
    if tg_op = 'UPDATE' and new.role is distinct from old.role then
        raise exception 'Modification du role interdite'
            using errcode = '42501';
    end if;

    return new;
end;
$$;

alter function private.protect_profile_role() owner to postgres;
revoke all on function private.protect_profile_role() from public, anon, authenticated;

comment on function private.protect_profile_role() is
    'AUTH02 : empeche un utilisateur de l''API de choisir ou modifier son role';

drop trigger if exists protect_profile_role on public.profiles;
create trigger protect_profile_role
    before insert or update on public.profiles
    for each row
    execute function private.protect_profile_role();

-- 2. Vérifications automatiques des règles d'accès -----------------------------------------------

do $$
declare
    v_table text;
begin
    -- RLS activée sur toutes les tables publiques.
    select c.relname into v_table
    from pg_catalog.pg_class c
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity
    limit 1;
    if v_table is not null then
        raise exception 'RLS desactivee sur la table public.%', v_table;
    end if;

    -- Aucune suppression possible depuis l'API (on désactive avec is_active / status).
    select c.relname into v_table
    from pg_catalog.pg_class c
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r'
      and (has_table_privilege('anon', c.oid, 'DELETE')
           or has_table_privilege('authenticated', c.oid, 'DELETE'))
    limit 1;
    if v_table is not null then
        raise exception 'Droit DELETE inattendu sur public.%', v_table;
    end if;

    -- Les visiteurs (anon) ne lisent que le catalogue public.
    select c.relname into v_table
    from pg_catalog.pg_class c
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r'
      and c.relname not in ('categories', 'products', 'product_images')
      and has_table_privilege('anon', c.oid, 'SELECT')
    limit 1;
    if v_table is not null then
        raise exception 'Lecture anonyme inattendue sur public.%', v_table;
    end if;

    -- Le rôle n'est jamais modifiable ni insérable par l'API.
    if has_column_privilege('authenticated', 'public.profiles', 'role', 'UPDATE')
        or has_table_privilege('authenticated', 'public.profiles', 'INSERT') then
        raise exception 'Droits incoherents sur public.profiles';
    end if;

    if not exists (
        select 1 from pg_catalog.pg_trigger
        where tgrelid = 'public.profiles'::regclass and tgname = 'protect_profile_role'
    ) then
        raise exception 'Trigger protect_profile_role absent';
    end if;
end;
$$;

commit;
