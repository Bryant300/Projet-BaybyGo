BEGIN;

SET LOCAL lock_timeout = '4s';
SET LOCAL ima01.project_url = 'https://VOTRE-PROJET.supabase.co';

LOCK TABLE public.products IN SHARE MODE;
LOCK TABLE public.categories, public.product_images IN SHARE ROW EXCLUSIVE MODE;

CREATE TEMP TABLE ima01_v2_products (
  slug text NOT NULL,
  view_name text NOT NULL,
  sort_order integer NOT NULL,
  alt_text text NOT NULL,
  PRIMARY KEY (slug, view_name)
) ON COMMIT DROP;
INSERT INTO ima01_v2_products VALUES
  ('berceau-cododo-next2me', 'situation', 0, 'Berceau gris à paroi en maille dans une chambre lumineuse'),
  ('berceau-cododo-next2me', 'principale', 1, 'Berceau gris à paroi en maille vu de trois quarts'),
  ('berceau-cododo-next2me', 'alternative', 2, 'Berceau gris à paroi en maille vu de l’autre côté'),
  ('chaise-haute-tripp-trapp', 'situation', 0, 'Chaise haute en bois clair près d’une table'),
  ('chaise-haute-tripp-trapp', 'principale', 1, 'Chaise haute en bois clair avec repose-pieds, vue de face en biais'),
  ('chaise-haute-tripp-trapp', 'alternative', 2, 'Chaise haute en bois clair vue de l’arrière'),
  ('lit-parapluie-light', 'situation', 0, 'Lit parapluie noir à parois en maille dans une chambre'),
  ('lit-parapluie-light', 'principale', 1, 'Lit parapluie noir à parois en maille, vu du côté long'),
  ('lit-parapluie-light', 'alternative', 2, 'Lit parapluie noir à parois en maille, vu du côté court'),
  ('porte-bebe-omni', 'situation', 0, 'Porte-bébé gris graphite posé sur un banc en bois'),
  ('porte-bebe-omni', 'principale', 1, 'Porte-bébé gris graphite avec bretelles rembourrées'),
  ('porte-bebe-omni', 'alternative', 2, 'Porte-bébé gris graphite à plat, bretelles et ceinture déployées'),
  ('poussette-compacte-yoyo2', 'situation', 0, 'Poussette compacte à capote taupe dans une entrée lumineuse'),
  ('poussette-compacte-yoyo2', 'principale', 1, 'Poussette compacte à capote taupe, vue de trois quarts avant'),
  ('poussette-compacte-yoyo2', 'alternative', 2, 'Poussette compacte à capote taupe, vue plus latérale'),
  ('poussette-duo-fox-5', 'situation', 0, 'Poussette noire avec nacelle devant un mur de pierre claire'),
  ('poussette-duo-fox-5', 'principale', 1, 'Poussette noire avec nacelle, vue de trois quarts'),
  ('poussette-duo-fox-5', 'alternative', 2, 'Poussette noire avec nacelle, vue de profil'),
  ('siege-auto-cloud-t', 'situation', 0, 'Coque auto noire à poignée relevée dans une entrée'),
  ('siege-auto-cloud-t', 'principale', 1, 'Coque auto noire à capote et poignée relevée, vue de trois quarts'),
  ('siege-auto-cloud-t', 'alternative', 2, 'Coque auto noire à capote et poignée relevée, vue de profil'),
  ('siege-auto-pearl-360', 'situation', 0, 'Siège auto gris graphite près d’une porte de garage ouverte'),
  ('siege-auto-pearl-360', 'principale', 1, 'Siège auto gris graphite à appui-tête rembourré, vu de trois quarts avant'),
  ('siege-auto-pearl-360', 'alternative', 2, 'Siège auto gris graphite à appui-tête rembourré, vu de trois quarts côté');

CREATE TEMP TABLE ima01_v2_categories (slug text PRIMARY KEY) ON COMMIT DROP;
INSERT INTO ima01_v2_categories VALUES
  ('transats'),
  ('portage'),
  ('sieges-auto'),
  ('lits'),
  ('poussettes'),
  ('chaises-hautes'),
  ('sport'),
  ('jeux'),
  ('bain'),
  ('accessoires');

CREATE TEMP VIEW ima01_v2_product_paths AS
SELECT m.*, m.slug || '-' || m.view_name AS file_stem,
       current_setting('ima01.project_url') || '/storage/v1/object/public/catalogue-ima-01/products/' AS prefix
FROM ima01_v2_products m;

CREATE TEMP VIEW ima01_v2_image_rows AS
SELECT i.id, v.sort_order, v.alt_text, v.prefix || v.file_stem || '-v2.webp' AS image_url
FROM ima01_v2_product_paths v
JOIN public.products p USING (slug)
JOIN public.product_images i ON i.product_id = p.id AND i.image_url IN (
  v.prefix || v.file_stem || '.webp', v.prefix || v.file_stem || '-v2.webp'
);

CREATE TEMP VIEW ima01_v2_category_paths AS
SELECT m.slug, current_setting('ima01.project_url') || '/storage/v1/object/public/catalogue-ima-01/categories/' AS prefix
FROM ima01_v2_categories m;

DO $$
DECLARE
  origin text := current_setting('ima01.project_url');
BEGIN
  IF origin = 'https://VOTRE-PROJET.supabase.co' OR origin !~ '^https?://[a-zA-Z0-9.-]+(:[0-9]+)?$' THEN
    RAISE EXCEPTION 'IMA-01 v2 : renseigner l’origine Supabase sans barre oblique finale.';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM storage.buckets WHERE id = 'catalogue-ima-01' AND public)
     OR EXISTS (
       SELECT 1 FROM (
         SELECT 'products/' || file_stem || '-v2.webp' AS name FROM ima01_v2_product_paths
         UNION ALL
         SELECT 'categories/' || slug || '-v2.webp' FROM ima01_v2_categories
       ) AS expected
       WHERE NOT EXISTS (
         SELECT 1 FROM storage.objects obj
         WHERE obj.bucket_id = 'catalogue-ima-01' AND obj.name = expected.name
       )
     )
  THEN
    RAISE EXCEPTION 'IMA-01 v2 : fichiers Storage manquants ou bucket indisponible.';
  END IF;

  IF EXISTS (
    SELECT 1 FROM ima01_v2_product_paths v
    LEFT JOIN public.products p USING (slug)
    WHERE NOT COALESCE(p.is_active, false)
       OR (SELECT count(*) FROM public.product_images i WHERE i.product_id = p.id) <> 3
       OR (SELECT count(*) FROM public.product_images i WHERE i.product_id = p.id
           AND i.image_url IN (v.prefix || v.file_stem || '.webp', v.prefix || v.file_stem || '-v2.webp')) <> 1
  ) THEN
    RAISE EXCEPTION 'IMA-01 v2 : produit ou série de trois images inattendus.';
  END IF;

  IF EXISTS (
    SELECT 1 FROM ima01_v2_category_paths v
    LEFT JOIN public.categories c USING (slug)
    WHERE NOT COALESCE(c.is_active, false) OR c.image_url IS NULL OR c.image_url NOT IN (
      v.prefix || v.slug || '.webp', v.prefix || v.slug || '-v2.webp'
    )
  ) THEN
    RAISE EXCEPTION 'IMA-01 v2 : catégorie ou URL actuelle inattendue.';
  END IF;
END $$;

-- Libère l’unicité de la principale avant de promouvoir la vue en situation.
UPDATE public.product_images i
SET is_primary = false
FROM ima01_v2_image_rows v
WHERE i.id = v.id AND i.is_primary AND v.sort_order <> 0;

UPDATE public.product_images i
SET image_url = v.image_url, alt_text = v.alt_text, sort_order = v.sort_order, is_primary = (v.sort_order = 0)
FROM ima01_v2_image_rows v
WHERE i.id = v.id
  AND (i.image_url, i.alt_text, i.sort_order, i.is_primary)
    IS DISTINCT FROM (v.image_url, v.alt_text, v.sort_order, v.sort_order = 0);

UPDATE public.categories c
SET image_url = v.prefix || v.slug || '-v2.webp'
FROM ima01_v2_category_paths v
WHERE c.slug = v.slug AND c.image_url IS DISTINCT FROM v.prefix || v.slug || '-v2.webp';

DO $$
BEGIN
  IF (SELECT count(*) FROM ima01_v2_image_rows v JOIN public.product_images i USING (id)
      WHERE i.image_url = v.image_url AND i.alt_text = v.alt_text
        AND i.sort_order = v.sort_order AND i.is_primary = (v.sort_order = 0)) <> 24
     OR (SELECT count(*) FROM ima01_v2_category_paths v JOIN public.categories c USING (slug)
         WHERE c.image_url = v.prefix || v.slug || '-v2.webp') <> 10
  THEN
    RAISE EXCEPTION 'IMA-01 v2 : associations incomplètes, transaction annulée.';
  END IF;
END $$;

DROP VIEW ima01_v2_image_rows, ima01_v2_product_paths, ima01_v2_category_paths;
COMMIT;
