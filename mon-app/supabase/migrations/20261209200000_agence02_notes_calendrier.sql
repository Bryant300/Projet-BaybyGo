-- AGENCE02 : notes de couleur dans le calendrier de l'agence (poubelles, rappels…).
-- À appliquer avec le propriétaire des tables (SQL Editor de Supabase).
-- Réservé aux admins : les clients n'y ont aucun accès.

begin;

create table public.calendar_notes (
    id uuid primary key default gen_random_uuid(),
    note_date date not null,
    label text not null,
    color text not null default 'green',
    created_by uuid default auth.uid() references public.profiles (id) on delete set null,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    constraint calendar_notes_label_check
        check (length(trim(label)) between 1 and 60),
    constraint calendar_notes_color_check
        check (color in ('green', 'blue', 'yellow', 'orange', 'purple'))
);

create index calendar_notes_note_date_idx on public.calendar_notes (note_date);

alter table public.calendar_notes enable row level security;

create policy "Admin read calendar notes" on public.calendar_notes
    for select to authenticated
    using ((select babygo_security.is_admin()));

create policy "Admin insert calendar notes" on public.calendar_notes
    for insert to authenticated
    with check ((select babygo_security.is_admin()));

create policy "Admin update calendar notes" on public.calendar_notes
    for update to authenticated
    using ((select babygo_security.is_admin()))
    with check ((select babygo_security.is_admin()));

create policy "Admin delete calendar notes" on public.calendar_notes
    for delete to authenticated
    using ((select babygo_security.is_admin()));

-- Droits : lecture, ajout, modification du texte/jour/couleur, suppression (aucun accès anonyme)
revoke all on table public.calendar_notes from public, anon, authenticated;
grant select, insert, delete on table public.calendar_notes to authenticated;
grant update (note_date, label, color) on table public.calendar_notes to authenticated;

-- Date de dernière modification
create or replace function private.update_calendar_note_timestamp()
returns trigger
language plpgsql
set search_path to ''
as $$
begin
    new.updated_at := now();
    return new;
end;
$$;

create trigger calendar_notes_updated_at
    before update on public.calendar_notes
    for each row execute function private.update_calendar_note_timestamp();

commit;
