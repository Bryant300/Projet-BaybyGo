// Barre de navigation de l'espace admin (maquette Figma)
import { NavLink } from "react-router-dom";
import "./NavigationAdmin.css";

// Une ligne par page admin qui existe : on en ajoute quand une page est créée
const onglets = [
  { nom: "Tableau de bord", chemin: "/admin" },
  { nom: "Stock", chemin: "/stock" },
  { nom: "Produits & Catégories", chemin: "/produits" },
  { nom: "Clients", chemin: "/clients" },
];

export default function NavigationAdmin() {
  return (
    <nav className="nav-admin" aria-label="Administration">
      <ul>
        {onglets.map(({ nom, chemin }) => (
          <li key={chemin}>
            <NavLink to={chemin}>{nom}</NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
