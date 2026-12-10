BEGIN;

CREATE TABLE public.product_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES public.products (id) ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  rating smallint NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment text NOT NULL CHECK (char_length(comment) <= 2000 AND comment ~ '[^[:space:]]'),
  created_at timestamptz NOT NULL DEFAULT now(),
  is_published boolean NOT NULL DEFAULT false
);

CREATE INDEX product_reviews_product_idx ON public.product_reviews (product_id);
CREATE INDEX product_reviews_author_idx ON public.product_reviews (author_id);
CREATE INDEX product_reviews_published_product_idx
  ON public.product_reviews (product_id, created_at DESC, id DESC) WHERE is_published;
CREATE INDEX product_reviews_published_recent_idx
  ON public.product_reviews (created_at DESC, id DESC) WHERE is_published;

ALTER TABLE public.product_reviews ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.product_reviews FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.product_reviews TO service_role;

-- Le propriétaire des RPC applique les mêmes RLS du catalogue qu'un visiteur.
-- Aucun rôle API n'hérite de ce rôle de lecture des avis.
CREATE ROLE cat05_review_reader NOLOGIN NOBYPASSRLS;
GRANT anon TO cat05_review_reader WITH INHERIT TRUE, SET FALSE;
GRANT cat05_review_reader TO postgres WITH SET TRUE;
GRANT USAGE ON SCHEMA public TO cat05_review_reader;
GRANT SELECT (id, product_id, rating, comment, created_at)
  ON TABLE public.product_reviews TO cat05_review_reader;

CREATE POLICY "Read published reviews for visible products"
  ON public.product_reviews FOR SELECT TO cat05_review_reader
  USING (
    is_published AND EXISTS (
      SELECT 1
      FROM public.products p
      JOIN public.categories c ON c.id = p.category_id
      WHERE p.id = product_reviews.product_id AND p.is_active AND c.is_active
    )
  );

CREATE FUNCTION public.list_published_product_reviews(p_product_id uuid DEFAULT NULL, p_page integer DEFAULT 1)
RETURNS TABLE (id uuid, rating smallint, comment text, created_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT r.id, r.rating, r.comment, r.created_at
  FROM public.product_reviews r
  WHERE p_product_id IS NULL OR r.product_id = p_product_id
  ORDER BY r.created_at DESC, r.id DESC
  LIMIT CASE WHEN p_product_id IS NULL THEN 3 ELSE 5 END
  OFFSET CASE WHEN p_product_id IS NULL THEN 0 ELSE greatest(p_page::bigint - 1, 0) * 5 END;
$$;

CREATE FUNCTION public.get_product_review_summary(p_product_id uuid)
RETURNS TABLE (average_rating double precision, review_count bigint)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT avg(rating)::double precision, count(*)
  FROM public.product_reviews
  WHERE product_id = p_product_id;
$$;

REVOKE ALL ON FUNCTION public.get_product_review_summary(uuid)
  FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.list_published_product_reviews(uuid, integer)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.list_published_product_reviews(uuid, integer),
  public.get_product_review_summary(uuid) TO anon, authenticated;

-- Nécessaire uniquement pour le transfert de propriété, dans cette transaction.
GRANT CREATE ON SCHEMA public TO cat05_review_reader;
ALTER FUNCTION public.list_published_product_reviews(uuid, integer) OWNER TO cat05_review_reader;
ALTER FUNCTION public.get_product_review_summary(uuid) OWNER TO cat05_review_reader;
REVOKE CREATE ON SCHEMA public FROM cat05_review_reader;

COMMIT;
