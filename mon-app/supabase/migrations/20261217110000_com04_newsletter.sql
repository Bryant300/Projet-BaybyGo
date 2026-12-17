-- COM04 — Inscription et désinscription à la newsletter.
--
-- Principe (même logique qu'AUTH02) :
--   - la liste des adresses est rangée dans le schéma `private`, que l'API Supabase n'expose pas,
--     et aucun rôle API (anon, authenticated) n'a de droit direct sur la table ;
--   - le site passe uniquement par des fonctions serveur (SECURITY DEFINER) qui font
--     exactement une chose chacune et vérifient leurs paramètres ;
--   - la désinscription exige un jeton secret (lien reçu par e-mail) ou la session du compte.
-- À appliquer après les migrations DATA04, AUTH02 et COM06.

begin;

-- 1. Table des abonnés ---------------------------------------------------------------
create table if not exists private.newsletter_subscribers (
  id uuid primary key default gen_random_uuid(),
  -- Adresse toujours enregistrée en minuscules, sans espaces autour.
  email text not null
    check (email = pg_catalog.lower(pg_catalog.btrim(email)))
    check (pg_catalog.char_length(email) between 6 and 254)
    check (email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  status text not null default 'subscribed' check (status in ('subscribed', 'unsubscribed')),
  -- Jeton secret du lien « Se désinscrire » (impossible à deviner).
  unsubscribe_token uuid not null default gen_random_uuid(),
  subscribed_at timestamptz not null default now(),
  unsubscribed_at timestamptz,
  check ((status = 'unsubscribed') = (unsubscribed_at is not null))
);

-- Une seule ligne par adresse : c'est ce qui empêche les inscriptions en double.
create unique index if not exists newsletter_subscribers_email_key
  on private.newsletter_subscribers (email);
create unique index if not exists newsletter_subscribers_token_key
  on private.newsletter_subscribers (unsubscribe_token);

-- La liste n'est jamais lisible par l'API, même si le schéma était exposé un jour.
alter table private.newsletter_subscribers enable row level security;
revoke all on table private.newsletter_subscribers from public, anon, authenticated, service_role;

-- Normalise et vérifie une adresse. Renvoie null si elle n'est pas valide.
create or replace function private.newsletter_clean_email(p_email text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when v is not null
      and pg_catalog.char_length(v) between 6 and 254
      and v ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'
    then v
  end
  from (select pg_catalog.lower(pg_catalog.btrim(p_email)) as v) as cleaned
$$;
revoke all on function private.newsletter_clean_email(text) from public, anon, authenticated;

-- 2. Inscription depuis le pied de page (visiteur ou compte connecté) ---------------------
-- Ne renvoie rien : la réponse est la même pour une nouvelle adresse et pour une adresse
-- déjà inscrite, pour que personne ne puisse tester si une adresse est dans la liste.
create or replace function public.newsletter_subscribe(p_email text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_email text := private.newsletter_clean_email(p_email);
begin
  if v_email is null then
    raise exception 'Adresse e-mail invalide' using errcode = '22023';
  end if;

  -- Doublon : la ligne existe déjà → on la remet simplement « inscrite ».
  insert into private.newsletter_subscribers (email)
  values (v_email)
  on conflict (email) do update
    set status = 'subscribed',
        subscribed_at = case when private.newsletter_subscribers.status = 'subscribed'
                             then private.newsletter_subscribers.subscribed_at else now() end,
        unsubscribed_at = null;
end;
$$;

-- 3. Désinscription par le lien reçu par e-mail ------------------------------------------
-- Vérification : le jeton secret propre à l'adresse. Renvoie true si le jeton est connu.
create or replace function public.newsletter_unsubscribe(p_token uuid)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if p_token is null then
    return false;
  end if;

  update private.newsletter_subscribers
     set status = 'unsubscribed',
         unsubscribed_at = coalesce(unsubscribed_at, now())
   where unsubscribe_token = p_token;

  return found;
end;
$$;

-- 4. Espace famille : état et choix du compte connecté -----------------------------------
-- L'adresse vient du compte (auth.users), jamais d'un paramètre envoyé par le navigateur.
create or replace function public.get_my_newsletter()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from private.newsletter_subscribers s
    join auth.users u on s.email = pg_catalog.lower(u.email)
    where u.id = auth.uid() and s.status = 'subscribed'
  )
$$;

create or replace function public.set_my_newsletter(p_subscribed boolean)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_email text;
begin
  select private.newsletter_clean_email(u.email) into v_email
  from auth.users u
  where u.id = auth.uid();

  if v_email is null then
    raise exception 'Compte non connecté ou sans adresse e-mail' using errcode = '42501';
  end if;

  if p_subscribed then
    perform public.newsletter_subscribe(v_email);
  else
    update private.newsletter_subscribers
       set status = 'unsubscribed',
           unsubscribed_at = coalesce(unsubscribed_at, now())
     where email = v_email;
  end if;

  return coalesce(p_subscribed, false);
end;
$$;

-- 5. Liste d'envoi : réservée au serveur (service_role, par ex. le mailer COM06) ----------
-- Seules les adresses « inscrites » en sortent : une personne désinscrite n'est plus envoyée.
create or replace function public.newsletter_recipients()
returns table (email text, unsubscribe_token uuid)
language sql
stable
security definer
set search_path = ''
as $$
  select s.email, s.unsubscribe_token
  from private.newsletter_subscribers s
  where s.status = 'subscribed'
  order by s.subscribed_at
$$;

-- 6. Droits d'exécution ------------------------------------------------------------------
revoke all on function public.newsletter_subscribe(text) from public;
revoke all on function public.newsletter_unsubscribe(uuid) from public;
revoke all on function public.get_my_newsletter() from public, anon;
revoke all on function public.set_my_newsletter(boolean) from public, anon;
revoke all on function public.newsletter_recipients() from public, anon, authenticated;

grant execute on function public.newsletter_subscribe(text) to anon, authenticated;
grant execute on function public.newsletter_unsubscribe(uuid) to anon, authenticated;
grant execute on function public.get_my_newsletter() to authenticated;
grant execute on function public.set_my_newsletter(boolean) to authenticated;
grant execute on function public.newsletter_recipients() to service_role;

-- 7. Contrôles en fin de migration (la migration échoue si une règle n'est pas respectée) --
do $$
begin
  if pg_catalog.has_table_privilege('anon', 'private.newsletter_subscribers', 'SELECT')
     or pg_catalog.has_table_privilege('authenticated', 'private.newsletter_subscribers', 'SELECT') then
    raise exception 'COM04 : la liste des abonnés ne doit pas être lisible par l''API.';
  end if;
  if pg_catalog.has_function_privilege('anon', 'public.newsletter_recipients()', 'EXECUTE')
     or pg_catalog.has_function_privilege('authenticated', 'public.newsletter_recipients()', 'EXECUTE') then
    raise exception 'COM04 : la liste d''envoi est réservée au serveur.';
  end if;
end;
$$;

notify pgrst, 'reload schema';

commit;
