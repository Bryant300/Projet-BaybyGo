#!/usr/bin/env bash
# TEST01 / RESA01 : deux familles réservent en même temps le DERNIER exemplaire.
# Deux sessions PostgreSQL réelles et simultanées. Base locale isolée uniquement.
# Usage : bash tests/concurrence-dernier-exemplaire.sh [conteneur_db_local]
set -u
CONTAINER="${1:-supabase_db_babygo-final-1712a}"
PSQL=(docker exec -i "$CONTAINER" psql -X -U postgres -v ON_ERROR_STOP=1 -q -t -A)

FAMILY_A='dddddddd-0000-4000-8000-000000000001'
FAMILY_B='dddddddd-0000-4000-8000-000000000002'
CATEGORY='dddddddd-0000-4000-8000-000000000003'
PRODUCT='dddddddd-0000-4000-8000-000000000004'

cleanup() {
  "${PSQL[@]}" >/dev/null <<SQL
DELETE FROM public.operation_log WHERE reservation_id IN (
  SELECT id FROM public.reservations WHERE user_id IN ('$FAMILY_A', '$FAMILY_B'));
DELETE FROM public.reservation_items WHERE reservation_id IN (
  SELECT id FROM public.reservations WHERE user_id IN ('$FAMILY_A', '$FAMILY_B'));
DELETE FROM public.reservations WHERE user_id IN ('$FAMILY_A', '$FAMILY_B');
DELETE FROM public.operation_log WHERE reservation_id IS NULL AND event LIKE 'Exemplaire CONC-FICTIF%';
DELETE FROM public.product_units WHERE product_id = '$PRODUCT';
DELETE FROM public.products WHERE id = '$PRODUCT';
DELETE FROM public.categories WHERE id = '$CATEGORY';
DELETE FROM auth.users WHERE id IN ('$FAMILY_A', '$FAMILY_B');
SQL
}
trap cleanup EXIT
cleanup

"${PSQL[@]}" >/dev/null <<SQL || { echo "ÉCHEC préparation"; exit 1; }
INSERT INTO auth.users (id, email) VALUES
  ('$FAMILY_A', 'concurrence-a-fictive@example.invalid'),
  ('$FAMILY_B', 'concurrence-b-fictive@example.invalid');
INSERT INTO public.categories (id, name, slug) VALUES ('$CATEGORY', 'Concurrence fictive', 'concurrence-fictive');
INSERT INTO public.products (id, category_id, name, slug, price_per_day)
  VALUES ('$PRODUCT', '$CATEGORY', 'Dernier exemplaire fictif', 'dernier-exemplaire-fictif', 10);
INSERT INTO public.product_units (product_id, inventory_code) VALUES ('$PRODUCT', 'CONC-FICTIF-01');
SQL

booking_sql() { # $1 famille, $2 pause en secondes avant COMMIT
  cat <<SQL
BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '$1', true);
SELECT public.book_product('$PRODUCT', 1, date_trunc('hour', now()) + interval '20 days',
  date_trunc('hour', now()) + interval '21 days', NULL, true, NULL, 10)->>'reservation_id';
SELECT pg_sleep($2);
COMMIT;
SQL
}

OUT_A=$(mktemp); OUT_B=$(mktemp)
booking_sql "$FAMILY_A" 3 | "${PSQL[@]}" >"$OUT_A" 2>&1 & PID_A=$!
sleep 1   # B démarre pendant que A garde sa transaction ouverte
booking_sql "$FAMILY_B" 0 | "${PSQL[@]}" >"$OUT_B" 2>&1 & PID_B=$!
wait $PID_A; CODE_A=$?
wait $PID_B; CODE_B=$?

ACTIVE=$("${PSQL[@]}" <<SQL
SELECT count(*) FROM public.reservations r
JOIN public.reservation_items i ON i.reservation_id = r.id
JOIN public.product_units u ON u.id = i.product_unit_id
WHERE u.product_id = '$PRODUCT' AND r.status <> 'cancelled';
SQL
)

echo "Session A (code $CODE_A) : $(tr '\n' ' ' <"$OUT_A")"
echo "Session B (code $CODE_B) : $(tr '\n' ' ' <"$OUT_B")"
echo "Réservations actives sur le dernier exemplaire : $ACTIVE"
rm -f "$OUT_A" "$OUT_B"

if [ "$CODE_A" -eq 0 ] && [ "$CODE_B" -ne 0 ] && [ "$ACTIVE" = "1" ]; then
  echo "TEST01 OK : une seule réservation acceptée, la seconde est refusée."
  exit 0
fi
echo "TEST01 ÉCHEC : surbooking ou comportement inattendu."
exit 1
