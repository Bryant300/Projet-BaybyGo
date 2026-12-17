-- AUTH01 / SUIVI01 : lorsque la confirmation par e-mail est active, l'inscription n'ouvre pas de session
-- et le frontend ne peut pas compléter le profil. L'agence voyait alors « Sans nom ».
-- Le trigger reprend le prénom et le nom saisis à l'inscription. Le rôle n'est JAMAIS lu
-- depuis les métadonnées, modifiables par l'utilisateur : il reste « customer » par défaut.
CREATE OR REPLACE FUNCTION private.signup_name(value text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT nullif(left(btrim(regexp_replace(coalesce(value, ''), '[[:cntrl:]]', '', 'g')), 100), '')
$$;

REVOKE ALL ON FUNCTION private.signup_name(text) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION private.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.profiles (id, first_name, last_name)
  VALUES (
    new.id,
    private.signup_name(new.raw_user_meta_data ->> 'first_name'),
    private.signup_name(new.raw_user_meta_data ->> 'last_name')
  );
  RETURN new;
END;
$$;

-- Rattrapage : complète uniquement les noms vides, sans écraser une valeur saisie ensuite.
UPDATE public.profiles p
SET first_name = coalesce(p.first_name, private.signup_name(u.raw_user_meta_data ->> 'first_name')),
    last_name = coalesce(p.last_name, private.signup_name(u.raw_user_meta_data ->> 'last_name'))
FROM auth.users u
WHERE u.id = p.id
  AND (p.first_name IS NULL OR p.last_name IS NULL)
  AND (u.raw_user_meta_data ? 'first_name' OR u.raw_user_meta_data ? 'last_name');
