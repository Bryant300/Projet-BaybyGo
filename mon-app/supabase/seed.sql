-- Donn?es fictives de d?monstration et d'essai locales DATA04.
-- Catalogue historique de d?monstration. La CLI l'applique apr?s les migrations.

BEGIN;

INSERT INTO "public"."categories" ("id", "name", "slug", "description", "image_url", "is_active", "created_at") VALUES
	('c69480e0-0390-45cf-ba15-3b4a6e245a18', 'Poussettes', 'poussettes', 'Poussettes et équipements de promenade.', NULL, true, '2026-12-03 11:43:42.928995+00'),
	('3bdb7439-5b22-4fc6-893c-e2f505cb8891', 'Sièges auto', 'sieges-auto', 'Sièges auto et coques pour bébé.', NULL, true, '2026-12-03 11:43:42.928995+00'),
	('409711c5-6d43-4ad9-83a2-c4af5b91add6', 'Lits', 'lits', 'Lits parapluie, berceaux et couchages.', NULL, true, '2026-12-03 11:43:42.928995+00'),
	('fdf19844-594c-4d4a-8510-31869e5c05f0', 'Chaises hautes', 'chaises-hautes', 'Chaises hautes et équipements pour les repas.', NULL, true, '2026-12-03 11:43:42.928995+00'),
	('325f3ce7-4500-4186-9624-db8ba6a7d873', 'Portage', 'portage', 'Porte-bébés et écharpes de portage.', NULL, true, '2026-12-03 11:43:42.928995+00'),
	('33fd60e7-bcac-463c-8fa4-6481ae6002ee', 'Transats', 'transats', 'Transats et équipements de détente.', NULL, true, '2026-12-03 11:43:42.928995+00'),
	('32dad9f2-7f30-4ac7-8306-ab519237cd66', 'Jeux', 'jeux', 'Jouets et équipements pour l’éveil.', NULL, true, '2026-12-03 11:43:42.928995+00'),
	('26c7ee1c-eadd-47cb-aa79-79f0caada4f3', 'Sport', 'sport', 'Équipements de sport et activités en extérieur.', NULL, true, '2026-12-03 11:43:42.928995+00'),
	('20725f07-b404-4d47-b86f-4e3d3761a649', 'Bain', 'bain', 'Baignoires et accessoires de bain.', NULL, true, '2026-12-03 11:43:42.928995+00'),
	('48e1e057-7911-4b2d-b0e0-744032cdd1f5', 'Accessoires', 'accessoires', 'Accessoires et matériel complémentaire.', NULL, true, '2026-12-03 11:43:42.928995+00');

INSERT INTO "public"."products" ("id", "category_id", "name", "slug", "brand", "short_description", "description", "price_per_day", "min_age_months", "max_age_months", "min_weight_kg", "max_weight_kg", "dimensions", "safety_standards", "manual_url", "accessories", "specifications", "is_active", "created_at", "updated_at") VALUES
	('9d3f22da-974f-490a-a17f-a5f775ebd61c', '3bdb7439-5b22-4fc6-893c-e2f505cb8891', 'Siège auto Cloud T', 'siege-auto-cloud-t', 'CYBEX', 'Siège auto pour les déplacements en voiture.', NULL, 7.20, NULL, NULL, NULL, NULL, NULL, NULL, NULL, '[]', '{}', true, '2026-12-03 12:04:00.967217+00', '2026-12-03 12:04:00.967217+00'),
	('5bade96c-aaeb-44e5-a962-b6bb8a1daf48', 'fdf19844-594c-4d4a-8510-31869e5c05f0', 'Chaise haute Tripp Trapp', 'chaise-haute-tripp-trapp', 'STOKKE', 'Chaise haute pour les repas en famille.', NULL, 4.20, NULL, NULL, NULL, NULL, NULL, NULL, NULL, '[]', '{}', true, '2026-12-03 12:04:00.967217+00', '2026-12-03 12:04:00.967217+00'),
	('d324148e-60a5-480b-a09e-cf3c2b0680c9', '409711c5-6d43-4ad9-83a2-c4af5b91add6', 'Lit parapluie Light', 'lit-parapluie-light', 'BABYBJÖRN', 'Lit de voyage pour les déplacements.', NULL, 5.00, NULL, NULL, NULL, NULL, NULL, NULL, NULL, '[]', '{}', true, '2026-12-03 12:04:00.967217+00', '2026-12-03 12:04:00.967217+00'),
	('5b942aa1-d7c7-466c-8b9d-c172c60c24d9', 'c69480e0-0390-45cf-ba15-3b4a6e245a18', 'Poussette duo Fox 5', 'poussette-duo-fox-5', 'BUGABOO', 'Poussette pour les promenades en famille.', NULL, 11.50, NULL, NULL, NULL, NULL, NULL, NULL, NULL, '[]', '{}', true, '2026-12-03 12:04:00.967217+00', '2026-12-03 12:04:00.967217+00'),
	('f46020dc-ff53-478b-8cf0-c8498f927f24', '325f3ce7-4500-4186-9624-db8ba6a7d873', 'Porte-bébé Omni', 'porte-bebe-omni', 'ERGOBABY', 'Porte-bébé pour les déplacements quotidiens.', NULL, 3.50, NULL, NULL, NULL, NULL, NULL, NULL, NULL, '[]', '{}', true, '2026-12-03 12:04:00.967217+00', '2026-12-03 12:04:00.967217+00'),
	('c49c8f29-fc16-4b18-8deb-dd6dfcbdf608', '3bdb7439-5b22-4fc6-893c-e2f505cb8891', 'Siège auto Pearl 360', 'siege-auto-pearl-360', 'MAXI-COSI', 'Siège auto pour les trajets en famille.', NULL, 8.00, NULL, NULL, NULL, NULL, NULL, NULL, NULL, '[]', '{}', true, '2026-12-03 12:04:00.967217+00', '2026-12-03 12:04:00.967217+00'),
	('3001ba92-d6b3-4b26-91a0-32543a885d25', '409711c5-6d43-4ad9-83a2-c4af5b91add6', 'Berceau cododo Next2Me', 'berceau-cododo-next2me', 'CHICCO', 'Berceau cododo pour le sommeil de bébé.', NULL, 6.00, NULL, NULL, NULL, NULL, NULL, NULL, NULL, '[]', '{}', true, '2026-12-03 12:04:00.967217+00', '2026-12-03 12:04:00.967217+00'),
	('b0ab15e1-1319-4a46-b916-ee11d96e93a4', 'c69480e0-0390-45cf-ba15-3b4a6e245a18', 'Poussette compacte YOYO²', 'poussette-compacte-yoyo2', 'BABYZEN', 'Compacte et légère, idéale pour les déplacements en famille.', 'Compacte et légère, idéale pour les déplacements en famille. Le matériel est contrôlé avant et après chaque location.', 6.50, NULL, NULL, NULL, NULL, NULL, NULL, NULL, '[]', '{}', true, '2026-12-03 12:05:48.692726+00', '2026-12-03 12:05:48.692726+00');

INSERT INTO "public"."product_units" ("id", "product_id", "inventory_code", "serial_number", "status", "condition_notes", "purchase_date", "created_at", "updated_at") VALUES
	('f139b034-6e62-495a-bef4-abb116942b47', 'b0ab15e1-1319-4a46-b916-ee11d96e93a4', 'YOYO-001', NULL, 'available', NULL, NULL, '2026-12-03 12:15:36.228714+00', '2026-12-03 12:15:36.228714+00'),
	('eca1cc43-aefb-42ee-a6eb-80c3fd4b23ed', 'b0ab15e1-1319-4a46-b916-ee11d96e93a4', 'YOYO-002', NULL, 'available', NULL, NULL, '2026-12-03 12:15:36.228714+00', '2026-12-03 12:15:36.228714+00'),
	('54887cdb-8a71-44de-81e8-3dfc30058577', 'b0ab15e1-1319-4a46-b916-ee11d96e93a4', 'YOYO-003', NULL, 'available', NULL, NULL, '2026-12-03 12:15:36.228714+00', '2026-12-03 12:15:36.228714+00'),
	('d192796a-088f-4250-8774-fa394f53e165', 'b0ab15e1-1319-4a46-b916-ee11d96e93a4', 'YOYO-004', NULL, 'available', NULL, NULL, '2026-12-03 12:15:36.228714+00', '2026-12-03 12:15:36.228714+00'),
	('a2d145e9-3dac-415d-8d38-8800fc8ddfd0', '9d3f22da-974f-490a-a17f-a5f775ebd61c', 'CLOUD-001', NULL, 'available', NULL, NULL, '2026-12-03 12:15:36.228714+00', '2026-12-03 12:15:36.228714+00'),
	('c9492f69-0333-450d-968e-1db0e2611fec', '9d3f22da-974f-490a-a17f-a5f775ebd61c', 'CLOUD-002', NULL, 'available', NULL, NULL, '2026-12-03 12:15:36.228714+00', '2026-12-03 12:15:36.228714+00'),
	('38203f98-0b41-4bfe-8ba6-5b1e354ee56d', '5bade96c-aaeb-44e5-a962-b6bb8a1daf48', 'TRIPP-001', NULL, 'available', NULL, NULL, '2026-12-03 12:15:36.228714+00', '2026-12-03 12:15:36.228714+00'),
	('e474f977-6d80-4223-8b0e-87be5f52db05', '5bade96c-aaeb-44e5-a962-b6bb8a1daf48', 'TRIPP-002', NULL, 'available', NULL, NULL, '2026-12-03 12:15:36.228714+00', '2026-12-03 12:15:36.228714+00'),
	('4adf1d3f-b63d-4074-a2c4-3ca64c98ac38', '5bade96c-aaeb-44e5-a962-b6bb8a1daf48', 'TRIPP-003', NULL, 'available', NULL, NULL, '2026-12-03 12:15:36.228714+00', '2026-12-03 12:15:36.228714+00'),
	('4b372359-2362-4178-9990-576ec677bd8b', '5bade96c-aaeb-44e5-a962-b6bb8a1daf48', 'TRIPP-004', NULL, 'available', NULL, NULL, '2026-12-03 12:15:36.228714+00', '2026-12-03 12:15:36.228714+00'),
	('be4168f0-5ea9-4893-8121-7acb396b5196', '5bade96c-aaeb-44e5-a962-b6bb8a1daf48', 'TRIPP-005', NULL, 'available', NULL, NULL, '2026-12-03 12:15:36.228714+00', '2026-12-03 12:15:36.228714+00'),
	('0d4b12c5-db97-45dd-8bd5-600a033144fd', 'd324148e-60a5-480b-a09e-cf3c2b0680c9', 'LIGHT-001', NULL, 'available', NULL, NULL, '2026-12-03 12:15:36.228714+00', '2026-12-03 12:15:36.228714+00'),
	('4ef5f347-6956-4920-aa0c-1e0317149ff3', 'd324148e-60a5-480b-a09e-cf3c2b0680c9', 'LIGHT-002', NULL, 'available', NULL, NULL, '2026-12-03 12:15:36.228714+00', '2026-12-03 12:15:36.228714+00'),
	('c33d612e-83fa-4d47-a8bc-e88ebbc5887a', 'd324148e-60a5-480b-a09e-cf3c2b0680c9', 'LIGHT-003', NULL, 'available', NULL, NULL, '2026-12-03 12:15:36.228714+00', '2026-12-03 12:15:36.228714+00'),
	('b6de1258-ae57-4d76-a516-d06138ac2765', '5b942aa1-d7c7-466c-8b9d-c172c60c24d9', 'FOX-001', NULL, 'available', NULL, NULL, '2026-12-03 12:15:36.228714+00', '2026-12-03 12:15:36.228714+00'),
	('4673574b-ade4-40c5-857f-b58e166c58d5', 'f46020dc-ff53-478b-8cf0-c8498f927f24', 'OMNI-001', NULL, 'available', NULL, NULL, '2026-12-03 12:15:36.228714+00', '2026-12-03 12:15:36.228714+00'),
	('9fed809a-f703-40c2-93ca-e58819d7efbd', 'f46020dc-ff53-478b-8cf0-c8498f927f24', 'OMNI-002', NULL, 'available', NULL, NULL, '2026-12-03 12:15:36.228714+00', '2026-12-03 12:15:36.228714+00'),
	('cce91b80-6383-46b6-8035-538dd6f9af7c', 'f46020dc-ff53-478b-8cf0-c8498f927f24', 'OMNI-003', NULL, 'available', NULL, NULL, '2026-12-03 12:15:36.228714+00', '2026-12-03 12:15:36.228714+00'),
	('1dbb0469-49b6-4153-bb18-458ba7c1b098', 'f46020dc-ff53-478b-8cf0-c8498f927f24', 'OMNI-004', NULL, 'available', NULL, NULL, '2026-12-03 12:15:36.228714+00', '2026-12-03 12:15:36.228714+00'),
	('ccf73303-7177-48f8-86fc-5737ba7637c0', '3001ba92-d6b3-4b26-91a0-32543a885d25', 'NEXT2ME-001', NULL, 'available', NULL, NULL, '2026-12-03 12:15:36.228714+00', '2026-12-03 12:15:36.228714+00'),
	('14c44a34-7216-4040-863e-7dad8cb44532', '3001ba92-d6b3-4b26-91a0-32543a885d25', 'NEXT2ME-002', NULL, 'available', NULL, NULL, '2026-12-03 12:15:36.228714+00', '2026-12-03 12:15:36.228714+00');

DO $$
BEGIN
    IF (SELECT count(*) FROM public.categories) <> 10
        OR (SELECT count(*) FROM public.products) <> 8
        OR (SELECT count(*) FROM public.product_units) <> 21 THEN
        RAISE EXCEPTION 'Donnees initiales incompletes';
    END IF;
END;
$$;

COMMIT;
