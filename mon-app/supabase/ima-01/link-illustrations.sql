BEGIN;

-- Remplacer par l’origine du projet qui héberge les fichiers Storage.
SET LOCAL ima01.project_url = 'https://VOTRE-PROJET.supabase.co';

CREATE TEMP TABLE ima01_products (slug text PRIMARY KEY) ON COMMIT DROP;
INSERT INTO ima01_products (slug) VALUES
  ('berceau-cododo-next2me'),
  ('chaise-haute-tripp-trapp'),
  ('lit-parapluie-light'),
  ('porte-bebe-omni'),
  ('poussette-compacte-yoyo2'),
  ('poussette-duo-fox-5'),
  ('siege-auto-cloud-t'),
  ('siege-auto-pearl-360');

CREATE TEMP TABLE ima01_categories (slug text PRIMARY KEY) ON COMMIT DROP;
INSERT INTO ima01_categories (slug) VALUES
  ('accessoires'),
  ('bain'),
  ('chaises-hautes'),
  ('jeux'),
  ('lits'),
  ('portage'),
  ('poussettes'),
  ('sieges-auto'),
  ('sport'),
  ('transats');

CREATE TEMP VIEW ima01_product_objects AS
SELECT p.slug, 'products/' || p.slug || '-' || v.suffix || '.webp' AS object_name,
       v.sort_order, v.description
FROM ima01_products AS p
CROSS JOIN (VALUES
  ('principale', 0, 'vue principale'),
  ('alternative', 1, 'vue alternative'),
  ('situation', 2, 'vue en situation')
) AS v(suffix, sort_order, description);

CREATE TEMP VIEW ima01_category_objects AS
SELECT slug, 'categories/' || slug || '.webp' AS object_name
FROM ima01_categories;

DO $$
DECLARE
  project_url text := current_setting('ima01.project_url');
  missing text;
BEGIN
  IF project_url = 'https://VOTRE-PROJET.supabase.co'
    OR project_url !~ '^https?://[a-zA-Z0-9.-]+(:[0-9]+)?$' THEN
    RAISE EXCEPTION 'IMA-01 : renseigner l’origine Supabase sans barre oblique finale.';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM storage.buckets WHERE id = 'catalogue-ima-01' AND public) THEN
    RAISE EXCEPTION 'IMA-01 : le bucket public catalogue-ima-01 est introuvable.';
  END IF;

  SELECT string_agg(source.object_name, ', ' ORDER BY source.object_name) INTO missing
  FROM (
    SELECT object_name FROM ima01_product_objects
    UNION ALL
    SELECT object_name FROM ima01_category_objects
  ) AS source
  WHERE NOT EXISTS (
    SELECT 1 FROM storage.objects AS object
    WHERE object.bucket_id = 'catalogue-ima-01' AND object.name = source.object_name
  );
  IF missing IS NOT NULL THEN
    RAISE EXCEPTION 'IMA-01 : fichiers Storage manquants : %', missing;
  END IF;

  SELECT string_agg(slug, ', ' ORDER BY slug) INTO missing
  FROM ima01_products AS source
  WHERE NOT EXISTS (SELECT 1 FROM public.products AS p WHERE p.slug = source.slug);
  IF missing IS NOT NULL THEN
    RAISE EXCEPTION 'IMA-01 : produits introuvables : %', missing;
  END IF;

  SELECT string_agg(slug, ', ' ORDER BY slug) INTO missing
  FROM ima01_categories AS source
  WHERE NOT EXISTS (SELECT 1 FROM public.categories AS c WHERE c.slug = source.slug);
  IF missing IS NOT NULL THEN
    RAISE EXCEPTION 'IMA-01 : catégories introuvables : %', missing;
  END IF;
END $$;

-- Calcule les positions et la photo principale à partir du même état des images.
LOCK TABLE public.product_images IN SHARE ROW EXCLUSIVE MODE;

WITH target_products AS (
  SELECT p.id, p.name, p.slug,
         COALESCE(MAX(i.sort_order) + 1, 0) AS first_sort_order,
         COALESCE(BOOL_OR(i.is_primary), false) AS has_primary
  FROM public.products AS p
  JOIN ima01_products AS source ON source.slug = p.slug
  LEFT JOIN public.product_images AS i ON i.product_id = p.id
  GROUP BY p.id, p.name, p.slug
)
INSERT INTO public.product_images (product_id, image_url, alt_text, is_primary, sort_order)
SELECT p.id,
       current_setting('ima01.project_url') || '/storage/v1/object/public/catalogue-ima-01/' || source.object_name,
       p.name || ' — ' || source.description || ' · Illustration générée par IA',
       source.sort_order = 0 AND NOT p.has_primary,
       p.first_sort_order + source.sort_order
FROM target_products AS p
JOIN ima01_product_objects AS source ON source.slug = p.slug
ON CONFLICT (product_id, image_url) DO NOTHING;

UPDATE public.categories AS c
SET image_url = current_setting('ima01.project_url') || '/storage/v1/object/public/catalogue-ima-01/' || source.object_name
FROM ima01_category_objects AS source
WHERE c.slug = source.slug AND NULLIF(BTRIM(c.image_url), '') IS NULL;

-- Les vues dépendent des tables temporaires supprimées au COMMIT.
DROP VIEW ima01_product_objects, ima01_category_objects;

COMMIT;
