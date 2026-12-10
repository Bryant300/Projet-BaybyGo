-- AGENCE02 (correctif) : à lancer UNIQUEMENT si le premier SQL des notes (version avec DELETE)
-- a déjà été appliqué sur Supabase. Sans ce correctif, la vérification AUTH02
-- (« aucun droit DELETE sur les tables publiques ») échouerait.
-- Sans danger si lancé deux fois.

begin;

alter table public.calendar_notes
    add column if not exists is_active boolean not null default true;

drop policy if exists "Admin delete calendar notes" on public.calendar_notes;
revoke delete on table public.calendar_notes from authenticated;
grant update (is_active) on table public.calendar_notes to authenticated;

commit;
