// AGENCE02 : activité des locations sur les 7 derniers jours (départs par jour)

export interface JourActivite {
  date: Date;
  nombre: number;
}

const jourCourt = (d: Date) =>
  d
    .toLocaleDateString("fr-BE", { weekday: "short" })
    .replace(".", "")
    .replace(/^./, (c) => c.toUpperCase());

const jourLong = (d: Date) =>
  d.toLocaleDateString("fr-BE", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });

export default function ActiviteLocations({
  jours,
}: {
  jours: JourActivite[];
}) {
  const max = Math.max(1, ...jours.map((j) => j.nombre));
  const description = jours
    .map((j) => `${jourLong(j.date)} : ${j.nombre}`)
    .join(", ");

  return (
    <section className="tdb__carte">
      <header className="tdb__carte-titre">
        <h2>Activité des locations</h2>
        <span>7 derniers jours</span>
      </header>
      <div
        className="activite"
        role="img"
        aria-label={`Départs par jour. ${description}`}
      >
        {jours.map((j, i) => (
          <div
            className="activite__jour"
            key={j.date.toISOString()}
            title={`${jourLong(j.date)} : ${j.nombre} départ(s)`}
          >
            <span className="activite__valeur">{j.nombre}</span>
            <div className="activite__colonne">
              <div
                className={
                  i === jours.length - 1
                    ? "activite__barre activite__barre--jour"
                    : "activite__barre"
                }
                style={{ height: `${Math.max(3, (j.nombre / max) * 100)}%` }}
              />
            </div>
            <span className="activite__nom">{jourCourt(j.date)}</span>
          </div>
        ))}
      </div>
    </section>
  );
}
