-- COM06. À appliquer après le schéma Baby GO, avec le propriétaire de confiance des tables.

begin;

create table private.mailer_guard_policy (
  singleton boolean primary key default true check (singleton),
  enabled boolean not null default false,
  max_attempts_per_minute integer not null check (max_attempts_per_minute > 0),
  max_attempts_per_24h integer not null check (max_attempts_per_24h >= max_attempts_per_minute),
  last_checked_at timestamptz
);

insert into private.mailer_guard_policy (max_attempts_per_minute, max_attempts_per_24h)
values (5, 50);

create table private.mailer_send_registry (
  event_id uuid primary key,
  reserved_at timestamptz not null,
  status text not null default 'reserved'
    check (status in ('reserved', 'accepted', 'rejected', 'unknown', 'archived')),
  finished_at timestamptz,
  provider_message_id text,
  check ((status in ('reserved', 'archived')) = (finished_at is null)),
  check ((status = 'accepted') = (provider_message_id is not null)),
  check (provider_message_id is null or (
    pg_catalog.char_length(provider_message_id) between 1 and 250
    and provider_message_id !~ '[[:space:][:cntrl:]]'
  ))
);

create index mailer_send_registry_reserved_at_idx
  on private.mailer_send_registry (reserved_at);

create index mailer_send_registry_finished_at_idx
  on private.mailer_send_registry (finished_at, event_id)
  where finished_at is not null;

alter table private.mailer_guard_policy enable row level security;
alter table private.mailer_send_registry enable row level security;
revoke all on table private.mailer_guard_policy, private.mailer_send_registry
  from public, anon, authenticated, service_role;

create function public.com06_reserve_mail_send(p_event_id uuid)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_enabled boolean;
  v_per_minute integer;
  v_per_24h integer;
  v_now timestamptz;
  v_attempts_minute bigint;
  v_attempts_24h bigint;
begin
  if p_event_id is null or p_event_id::text !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[45][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$' then
    raise exception 'Identifiant d’envoi invalide' using errcode = '22023';
  end if;

  -- Mettre à jour la ligne commune sérialise les admissions concurrentes.
  update private.mailer_guard_policy
  set last_checked_at = pg_catalog.clock_timestamp()
  where singleton
  returning enabled, max_attempts_per_minute, max_attempts_per_24h
  into v_enabled, v_per_minute, v_per_24h;

  if not found or not v_enabled then
    return 'disabled';
  end if;

  if exists (select 1 from private.mailer_send_registry where event_id = p_event_id) then
    return 'duplicate';
  end if;

  -- L’instant de référence est lu après la prise du verrou.
  v_now := pg_catalog.clock_timestamp();
  select count(*) filter (where reserved_at > v_now - interval '1 minute'), count(*)
  into v_attempts_minute, v_attempts_24h
  from private.mailer_send_registry
  where reserved_at > v_now - interval '24 hours';

  if v_attempts_minute >= v_per_minute or v_attempts_24h >= v_per_24h then
    return 'rate_limited';
  end if;

  insert into private.mailer_send_registry (event_id, reserved_at)
  values (p_event_id, v_now);

  return 'reserved';
end;
$$;

create function public.com06_record_mail_outcome(
  p_event_id uuid,
  p_status text,
  p_provider_message_id text default null
)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if p_event_id is null or p_status is null or p_status not in ('accepted', 'rejected', 'unknown')
    or ((p_status = 'accepted') <> (p_provider_message_id is not null))
    or (p_provider_message_id is not null and (
      pg_catalog.char_length(p_provider_message_id) not between 1 and 250
      or p_provider_message_id ~ '[[:space:][:cntrl:]]'
    )) then
    raise exception 'Résultat d’envoi invalide' using errcode = '22023';
  end if;

  update private.mailer_send_registry
  set status = p_status,
      finished_at = pg_catalog.clock_timestamp(),
      provider_message_id = p_provider_message_id
  where event_id = p_event_id and status = 'reserved';

  if found then
    return true;
  end if;

  -- Répéter une écriture identique reste sans effet et renvoie le même succès.
  return exists (
    select 1
    from private.mailer_send_registry
    where event_id = p_event_id
      and status = p_status
      and provider_message_id is not distinct from p_provider_message_id
  );
end;
$$;

create function public.com06_archive_mail_outcomes()
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_archived integer;
begin
  -- Conserver l'UUID et l'heure d'admission préserve l'idempotence et les compteurs.
  with candidates as (
    select event_id
    from private.mailer_send_registry
    where finished_at <= pg_catalog.statement_timestamp() - interval '2160 hours'
    order by finished_at, event_id
    limit 1000
    for update skip locked
  )
  update private.mailer_send_registry as registry
  set status = 'archived', finished_at = null, provider_message_id = null
  from candidates
  where registry.event_id = candidates.event_id;

  get diagnostics v_archived = row_count;
  return v_archived;
end;
$$;

revoke all on function public.com06_reserve_mail_send(uuid)
  from public, anon, authenticated, service_role;
revoke all on function public.com06_record_mail_outcome(uuid, text, text)
  from public, anon, authenticated, service_role;
revoke all on function public.com06_archive_mail_outcomes()
  from public, anon, authenticated, service_role;
grant execute on function public.com06_reserve_mail_send(uuid) to service_role;
grant execute on function public.com06_record_mail_outcome(uuid, text, text) to service_role;
grant execute on function public.com06_archive_mail_outcomes() to service_role;

commit;
