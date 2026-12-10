-- Données explicitement fictives. À exécuter sur une base d’essai locale uniquement.
BEGIN;

INSERT INTO auth.users (id, email)
VALUES ('ca705000-0000-4000-8000-000000000001', 'cat05-fictif@example.invalid');

UPDATE public.profiles SET role = 'admin' WHERE id = 'ca705000-0000-4000-8000-000000000001';

INSERT INTO public.categories (id, name, slug, is_active) VALUES
  ('ca705000-0000-4000-8000-000000000010', 'CAT05 fictif visible', 'cat05-fictif-visible', true),
  ('ca705000-0000-4000-8000-000000000011', 'CAT05 fictif masqué', 'cat05-fictif-masque', false);

INSERT INTO public.products (id, category_id, name, slug, price_per_day, is_active) VALUES
  ('ca705000-0000-4000-8000-000000000020', 'ca705000-0000-4000-8000-000000000010', 'CAT05 fictif avec avis', 'cat05-fictif-avec-avis', 1, true),
  ('ca705000-0000-4000-8000-000000000021', 'ca705000-0000-4000-8000-000000000010', 'CAT05 fictif sans avis', 'cat05-fictif-sans-avis', 1, true),
  ('ca705000-0000-4000-8000-000000000022', 'ca705000-0000-4000-8000-000000000011', 'CAT05 fictif caché par catégorie', 'cat05-fictif-categorie', 1, true),
  ('ca705000-0000-4000-8000-000000000023', 'ca705000-0000-4000-8000-000000000010', 'CAT05 fictif inactif', 'cat05-fictif-inactif', 1, false);

INSERT INTO public.product_reviews (product_id, author_id, rating, comment, is_published)
SELECT 'ca705000-0000-4000-8000-000000000020', 'ca705000-0000-4000-8000-000000000001', rating,
       'CAT05 avis fictif ' || rating, true
FROM unnest(ARRAY[1, 2, 3, 4, 5, 5]) AS ratings(rating);

INSERT INTO public.product_reviews (product_id, author_id, rating, comment)
VALUES ('ca705000-0000-4000-8000-000000000020', 'ca705000-0000-4000-8000-000000000001', 1, 'CAT05 avis fictif non publié');

INSERT INTO public.product_reviews (product_id, author_id, rating, comment, is_published) VALUES
  ('ca705000-0000-4000-8000-000000000022', 'ca705000-0000-4000-8000-000000000001', 5, 'CAT05 avis fictif catégorie masquée', true),
  ('ca705000-0000-4000-8000-000000000023', 'ca705000-0000-4000-8000-000000000001', 5, 'CAT05 avis fictif produit inactif', true);

-- Un objet homonyme lisible ne doit jamais être utilisé par les RPC.
CREATE TEMP TABLE product_reviews AS SELECT * FROM public.product_reviews WITH NO DATA;
INSERT INTO pg_temp.product_reviews (id, product_id, rating, comment, created_at, is_published)
VALUES (gen_random_uuid(), 'ca705000-0000-4000-8000-000000000020', 5, 'CAT05 avis fictif homonyme', now(), true);
GRANT SELECT ON pg_temp.product_reviews TO anon, cat05_review_reader;
SET LOCAL search_path = pg_temp, public;

DO $$
DECLARE
  reader oid := 'cat05_review_reader'::regrole;
  rpc oid;
BEGIN
  IF has_any_column_privilege('anon', 'public.product_reviews', 'SELECT')
     OR has_any_column_privilege('authenticated', 'public.product_reviews', 'SELECT')
     OR has_table_privilege('anon', 'public.product_reviews', 'INSERT, UPDATE, DELETE')
     OR has_table_privilege('authenticated', 'public.product_reviews', 'INSERT, UPDATE, DELETE')
     OR has_column_privilege('cat05_review_reader', 'public.product_reviews', 'author_id', 'SELECT')
     OR has_any_column_privilege('cat05_review_reader', 'public.profiles', 'SELECT')
     OR has_any_column_privilege('cat05_review_reader', 'auth.users', 'SELECT')
     OR has_schema_privilege('cat05_review_reader', 'public', 'CREATE')
     OR pg_has_role('anon', 'cat05_review_reader', 'MEMBER')
     OR pg_has_role('authenticated', 'cat05_review_reader', 'MEMBER')
     OR NOT pg_has_role('cat05_review_reader', 'anon', 'USAGE')
     OR (SELECT rolcanlogin OR rolbypassrls OR rolsuper FROM pg_roles WHERE oid = reader)
     OR NOT EXISTS (
       SELECT 1 FROM pg_class WHERE oid = 'public.product_reviews'::regclass AND relrowsecurity AND relowner <> reader
     )
  THEN RAISE EXCEPTION 'Les permissions CAT05 sont trop larges.'; END IF;

  FOREACH rpc IN ARRAY ARRAY[
    'public.list_published_product_reviews(uuid,integer)'::regprocedure::oid,
    'public.get_product_review_summary(uuid)'::regprocedure::oid
  ] LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_proc p
      WHERE p.oid = rpc AND p.proowner = reader AND p.prosecdef
        AND p.provolatile = 's' AND p.proconfig = ARRAY['search_path=""']
    )
       OR NOT has_function_privilege('anon', rpc, 'EXECUTE')
       OR NOT has_function_privilege('authenticated', rpc, 'EXECUTE')
       OR has_function_privilege('service_role', rpc, 'EXECUTE')
       OR EXISTS (
         SELECT 1 FROM pg_proc p CROSS JOIN LATERAL aclexplode(p.proacl) a
         WHERE p.oid = rpc AND a.grantee <> reader
           AND (a.grantee NOT IN ('anon'::regrole, 'authenticated'::regrole) OR a.is_grantable)
       )
    THEN RAISE EXCEPTION 'Propriétaire, configuration ou droits EXECUTE inattendus sur %.', rpc::regprocedure; END IF;
  END LOOP;
END $$;

DO $$
BEGIN
  BEGIN
    INSERT INTO public.product_reviews (product_id, author_id, rating, comment)
    VALUES ('ca705000-0000-4000-8000-000000000020', 'ca705000-0000-4000-8000-000000000001', 0, 'CAT05 avis fictif invalide');
    RAISE EXCEPTION 'Une note hors plage a été acceptée.';
  EXCEPTION WHEN check_violation THEN NULL;
  END;

  BEGIN
    INSERT INTO public.product_reviews (product_id, author_id, rating, comment)
    VALUES ('ca705000-0000-4000-8000-000000000020', 'ca705000-0000-4000-8000-000000000001', 6, 'CAT05 avis fictif invalide');
    RAISE EXCEPTION 'Une note hors plage a été acceptée.';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
END $$;

SET LOCAL ROLE anon;
DO $$
BEGIN
  IF (SELECT count(*) FROM public.list_published_product_reviews()) <> 3
     OR (SELECT count(*) FROM public.list_published_product_reviews('ca705000-0000-4000-8000-000000000020', 1)) <> 5
     OR (SELECT count(*) FROM public.list_published_product_reviews('ca705000-0000-4000-8000-000000000020', 2)) <> 1
     OR (SELECT array_agg(DISTINCT rating ORDER BY rating) FROM (
           SELECT rating FROM public.list_published_product_reviews('ca705000-0000-4000-8000-000000000020', 1)
           UNION ALL
           SELECT rating FROM public.list_published_product_reviews('ca705000-0000-4000-8000-000000000020', 2)
         ) AS pages) <> ARRAY[1, 2, 3, 4, 5]::smallint[]
     OR EXISTS (
       SELECT 1 FROM public.list_published_product_reviews('ca705000-0000-4000-8000-000000000020') r
       WHERE to_jsonb(r) - ARRAY['id', 'rating', 'comment', 'created_at'] <> '{}'::jsonb
          OR r.comment = 'CAT05 avis fictif homonyme'
     )
     OR EXISTS (SELECT 1 FROM public.list_published_product_reviews('ca705000-0000-4000-8000-000000000022'))
     OR EXISTS (SELECT 1 FROM public.list_published_product_reviews('ca705000-0000-4000-8000-000000000023'))
     OR NOT EXISTS (
       SELECT 1 FROM public.get_product_review_summary('ca705000-0000-4000-8000-000000000020')
       WHERE review_count = 6 AND abs(average_rating - 10.0 / 3) < 0.00001
     )
     OR NOT EXISTS (
       SELECT 1 FROM public.get_product_review_summary('ca705000-0000-4000-8000-000000000021')
       WHERE review_count = 0 AND average_rating IS NULL
     )
  THEN RAISE EXCEPTION 'Données publiques ou statistiques inattendues.'; END IF;

  BEGIN
    PERFORM comment FROM public.product_reviews;
    RAISE EXCEPTION 'La table des avis est directement accessible au rôle anon.';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  BEGIN
    INSERT INTO public.product_reviews (product_id, author_id, rating, comment)
    VALUES ('ca705000-0000-4000-8000-000000000020', 'ca705000-0000-4000-8000-000000000001', 5, 'CAT05 tentative fictive');
    RAISE EXCEPTION 'Le rôle anon peut créer un avis.';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  BEGIN
    UPDATE public.product_reviews SET comment = 'CAT05 tentative fictive'
    WHERE product_id = 'ca705000-0000-4000-8000-000000000020';
    RAISE EXCEPTION 'Le rôle anon peut modifier un avis.';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  BEGIN
    DELETE FROM public.product_reviews WHERE product_id = 'ca705000-0000-4000-8000-000000000020';
    RAISE EXCEPTION 'Le rôle anon peut supprimer un avis.';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END $$;

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', 'ca705000-0000-4000-8000-000000000001', true);
DO $$
BEGIN
  IF (SELECT review_count FROM public.get_product_review_summary('ca705000-0000-4000-8000-000000000020')) <> 6
     OR (SELECT review_count FROM public.get_product_review_summary('ca705000-0000-4000-8000-000000000022')) <> 0
     OR EXISTS (SELECT 1 FROM public.list_published_product_reviews('ca705000-0000-4000-8000-000000000023'))
  THEN RAISE EXCEPTION 'Le rôle administrateur voit davantage via les RPC publiques CAT05.'; END IF;
END $$;

ROLLBACK;
