-- =====================================================================
-- AUTH01 — Procédure réservée : préparer un compte ADMIN fictif (tests)
-- =====================================================================
--
-- ⚠️ Réservé aux personnes autorisées : celles qui ont accès au dashboard
--    Supabase du projet (SQL Editor, rôle postgres).
--    Le front-end ne peut PAS faire cette opération : la colonne `role` de
--    `profiles` n'est pas modifiable par les utilisateurs connectés
--    (seules first_name, last_name, phone et avatar_url le sont).
--
-- ⚠️ Ne jamais écrire de mot de passe dans ce fichier ni dans Git.
--
-- ÉTAPE 1 — Créer l'utilisateur (dashboard, pas en SQL)
--   Supabase → Authentication → Users → « Add user » → « Create new user »
--     • E-mail       : admin.test@babygo.be   (adresse fictive)
--     • Mot de passe : un mot de passe fort, transmis à l'équipe hors Git
--     • Cocher « Auto Confirm User » (pas d'e-mail de confirmation)
--   Le trigger `handle_new_user` crée automatiquement sa ligne dans `profiles`
--   avec le rôle par défaut 'customer'.
--
-- ÉTAPE 2 — Exécuter ce script dans Supabase → SQL Editor
--   (remplacer l'e-mail si vous en avez choisi un autre)
-- =====================================================================

update public.profiles
set role       = 'admin',
    first_name = 'Admin',
    last_name  = 'BabyGo'
where id = (
    select id
    from auth.users
    where email = 'admin.test@babygo.be'
);

-- ÉTAPE 3 — Vérifier : la requête doit renvoyer une ligne avec role = 'admin'
select p.id, u.email, p.role, p.first_name
from public.profiles p
join auth.users u on u.id = p.id
where u.email = 'admin.test@babygo.be';

-- Pour retirer les droits plus tard :
-- update public.profiles set role = 'customer'
-- where id = (select id from auth.users where email = 'admin.test@babygo.be');
