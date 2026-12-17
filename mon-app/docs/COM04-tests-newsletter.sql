begin;

-- ---------------------------------------------------------------------
-- Outils de test (schéma temporaire, supprimé par le ROLLBACK)
-- ---------------------------------------------------------------------
create schema com04_tests;
grant usage on schema com04_tests to anon, authenticated, service_role;

create table com04_tests.resultats (
    num serial,
    compte text,
    cas text,
    attendu text,
    obtenu text,
    ok boolean
);
grant insert, select on com04_tests.resultats to anon, authenticated, service_role;
grant usage on sequence com04_tests.resultats_num_seq to anon, authenticated, service_role;

create function com04_tests.id(p_nom text) returns uuid language sql immutable as $$
    select case p_nom
        when 'famille A' then '00000000-0000-4000-a000-0000000004aa'::uuid
        when 'famille B' then '00000000-0000-4000-a000-0000000004bb'::uuid
    end
$$;

-- Simule la connexion (comme Supabase avec le jeton JWT)
create function com04_tests.se_connecter(p_nom text) returns void language plpgsql as $$
begin
    if p_nom in ('visiteur', 'serveur') then
        perform set_config('request.jwt.claims', '{"role":"anon"}', true);
        perform set_config('request.jwt.claim.sub', '', true);
    else
        perform set_config('request.jwt.claims',
            json_build_object('sub', com04_tests.id(p_nom), 'role', 'authenticated')::text, true);
        perform set_config('request.jwt.claim.sub', com04_tests.id(p_nom)::text, true);
    end if;
end;
$$;

-- Requête qui DOIT être refusée
create function com04_tests.doit_refuser(p_compte text, p_cas text, p_sql text) returns void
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
    insert into com04_tests.resultats (compte, cas, attendu, obtenu, ok)
    values (p_compte, p_cas, 'refuse', v_obtenu, v_obtenu like 'refuse%');
end;
$$;

-- Requête qui renvoie une valeur (texte) et vérifie la valeur attendue
create function com04_tests.doit_valoir(p_compte text, p_cas text, p_sql text, p_attendu text) returns void
language plpgsql as $$
declare
    v_obtenu text;
begin
    begin
        execute p_sql into v_obtenu;
        v_obtenu := coalesce(v_obtenu, 'null');
    exception when others then
        v_obtenu := 'erreur (' || sqlerrm || ')';
    end;
    insert into com04_tests.resultats (compte, cas, attendu, obtenu, ok)
    values (p_compte, p_cas, p_attendu, v_obtenu, v_obtenu = p_attendu);
end;
$$;

grant execute on all functions in schema com04_tests to anon, authenticated, service_role;

-- État d'une adresse, lu en tant que postgres (le seul qui voit la table)
create function com04_tests.etat(p_email text) returns text language sql as $$
    select coalesce((select status || ' x' || count(*) over ()
                     from private.newsletter_subscribers where email = p_email limit 1), 'absente')
$$;

-- Comptes fictifs (le trigger de profil crée leurs profils)
insert into auth.users (id, email, raw_user_meta_data) values
    (com04_tests.id('famille A'), 'famille.a@test.babygo.be', '{"first_name":"Alice"}'),
    (com04_tests.id('famille B'), 'famille.b@test.babygo.be', '{"first_name":"Bruno"}');

-- =====================================================================
-- 1. Inscription depuis le pied de page (visiteur)
-- =====================================================================
set local role anon;
select com04_tests.se_connecter('visiteur');
select com04_tests.doit_valoir('visiteur', 'inscrit une adresse valide',
    $q$select public.newsletter_subscribe('  Parent.Test@Exemple.be ')::text$q$, '');
select com04_tests.doit_refuser('visiteur', 'refuse une adresse invalide',
    $q$select public.newsletter_subscribe('pas-une-adresse')$q$);
select com04_tests.doit_refuser('visiteur', 'refuse une adresse vide',
    $q$select public.newsletter_subscribe('')$q$);
select com04_tests.doit_valoir('visiteur', 'deuxieme inscription de la meme adresse acceptee (doublon)',
    $q$select public.newsletter_subscribe('parent.test@exemple.be')::text$q$, '');
reset role;

select com04_tests.doit_valoir('postgres', 'adresse enregistree une seule fois, en minuscules',
    $q$select com04_tests.etat('parent.test@exemple.be')$q$, 'subscribed x1');

-- =====================================================================
-- 2. La liste n'est pas accessible publiquement
-- =====================================================================
set local role anon;
select com04_tests.se_connecter('visiteur');
select com04_tests.doit_refuser('visiteur', 'ne lit pas la liste des abonnes',
    $q$select count(*) from private.newsletter_subscribers$q$);
select com04_tests.doit_refuser('visiteur', 'ne recupere pas la liste d''envoi',
    $q$select count(*) from public.newsletter_recipients()$q$);
select com04_tests.doit_refuser('visiteur', 'ne lit pas l''etat d''un compte',
    $q$select public.get_my_newsletter()$q$);
reset role;

set local role authenticated;
select com04_tests.se_connecter('famille A');
select com04_tests.doit_refuser('famille A', 'ne lit pas la liste des abonnes',
    $q$select count(*) from private.newsletter_subscribers$q$);
select com04_tests.doit_refuser('famille A', 'ne recupere pas la liste d''envoi',
    $q$select count(*) from public.newsletter_recipients()$q$);
reset role;

-- =====================================================================
-- 3. Désinscription par le lien (jeton secret)
-- =====================================================================
create temporary table jeton_test on commit drop as
    select unsubscribe_token as t from private.newsletter_subscribers where email = 'parent.test@exemple.be';
grant select on jeton_test to anon;

set local role anon;
select com04_tests.se_connecter('visiteur');
select com04_tests.doit_valoir('visiteur', 'un faux jeton ne desinscrit personne',
    $q$select public.newsletter_unsubscribe(gen_random_uuid())::text$q$, 'false');
select com04_tests.doit_valoir('visiteur', 'le bon jeton desinscrit l''adresse',
    $q$select public.newsletter_unsubscribe((select t from jeton_test))::text$q$, 'true');
reset role;

select com04_tests.doit_valoir('postgres', 'adresse marquee desinscrite',
    $q$select com04_tests.etat('parent.test@exemple.be')$q$, 'unsubscribed x1');

-- =====================================================================
-- 4. Espace famille : le compte gère sa propre inscription
-- =====================================================================
set local role authenticated;
select com04_tests.se_connecter('famille B');
select com04_tests.doit_valoir('famille B', 's''inscrit depuis son compte',
    $q$select public.set_my_newsletter(true)::text$q$, 'true');
select com04_tests.doit_valoir('famille B', 'voit qu''elle est inscrite',
    $q$select public.get_my_newsletter()::text$q$, 'true');

select com04_tests.se_connecter('famille A');
select com04_tests.doit_valoir('famille A', 'ne voit pas l''inscription de famille B',
    $q$select public.get_my_newsletter()::text$q$, 'false');
select com04_tests.doit_valoir('famille A', 's''inscrit puis se desinscrit depuis son compte',
    $q$select (public.set_my_newsletter(true) and not public.set_my_newsletter(false))::text$q$, 'true');
select com04_tests.doit_valoir('famille A', 'voit qu''elle est desinscrite',
    $q$select public.get_my_newsletter()::text$q$, 'false');
reset role;

select com04_tests.doit_valoir('postgres', 'famille B toujours inscrite (A n''a pas touche B)',
    $q$select com04_tests.etat('famille.b@test.babygo.be')$q$, 'subscribed x1');

-- =====================================================================
-- 5. Une personne désinscrite est exclue des prochains envois
-- =====================================================================
set local role service_role;
select com04_tests.se_connecter('serveur');
select com04_tests.doit_valoir('serveur', 'la liste d''envoi contient famille B',
    $q$select count(*)::text from public.newsletter_recipients() where email = 'famille.b@test.babygo.be'$q$, '1');
select com04_tests.doit_valoir('serveur', 'la liste d''envoi exclut l''adresse desinscrite par lien',
    $q$select count(*)::text from public.newsletter_recipients() where email = 'parent.test@exemple.be'$q$, '0');
select com04_tests.doit_valoir('serveur', 'la liste d''envoi exclut famille A desinscrite',
    $q$select count(*)::text from public.newsletter_recipients() where email = 'famille.a@test.babygo.be'$q$, '0');
reset role;

-- Réinscription après désinscription : l'adresse redevient « inscrite », sans doublon
set local role anon;
select com04_tests.se_connecter('visiteur');
select com04_tests.doit_valoir('visiteur', 'peut se reinscrire apres une desinscription',
    $q$select public.newsletter_subscribe('parent.test@exemple.be')::text$q$, '');
reset role;
select com04_tests.doit_valoir('postgres', 'reinscrite, toujours une seule ligne',
    $q$select com04_tests.etat('parent.test@exemple.be')$q$, 'subscribed x1');

-- =====================================================================
-- BILAN
-- =====================================================================
select num as "#",
       case when ok then '✅ OK' else '❌ ECHEC' end as resultat,
       compte, cas, attendu, obtenu
from com04_tests.resultats
order by num;

do $$
declare
    v_total integer;
    v_echecs integer;
begin
    select count(*), count(*) filter (where not ok) into v_total, v_echecs from com04_tests.resultats;
    if v_echecs > 0 then
        raise exception 'COM04 : % test(s) en echec sur %', v_echecs, v_total;
    end if;
    raise notice 'COM04 : % tests reussis sur %', v_total, v_total;
end;
$$;

-- Tout est annulé : aucune adresse ni aucun compte fictif ne reste en base.
rollback;
