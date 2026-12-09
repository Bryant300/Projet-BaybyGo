-- SUIVI01 : liste des clients pour l'agence, avec leur e-mail.
-- L'e-mail est dans auth.users, que le site ne peut pas lire : cette fonction, réservée
-- aux admins, le renvoie avec le profil. À appliquer avec le propriétaire des tables.

begin;

create or replace function public.list_customers_for_admin()
returns table (
    id uuid,
    email text,
    first_name text,
    last_name text,
    phone text,
    created_at timestamptz
)
language plpgsql
security definer
set search_path to ''
as $$
begin
    if auth.uid() is null or not babygo_security.is_admin() then
        raise exception 'Acces administrateur obligatoire'
            using errcode = '42501';
    end if;

    return query
    select
        p.id,
        u.email::text,
        p.first_name,
        p.last_name,
        p.phone,
        p.created_at
    from public.profiles p
    join auth.users u on u.id = p.id
    where p.role = 'customer'
    order by p.created_at desc;
end;
$$;

revoke all on function public.list_customers_for_admin() from public, anon;
grant execute on function public.list_customers_for_admin() to authenticated;

commit;
