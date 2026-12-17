import { BrowserRouter, Route, Routes } from "react-router-dom";
import PublicLayout from "./components/layout/PublicLayout";
import { publicPaths } from "./components/layout/publicNavigation";
import HomePage from "./features/accueil/HomePage";
import CataloguePage from "./features/catalogue/CataloguePage";
import ProductDetailPage from "./features/catalogue/ProductDetailPage";
import CatalogueSearch from "./features/catalogue/components/CatalogueSearch";
import AuthModal from "./features/auth/AuthModal";
import AuthProvider from "./features/auth/AuthProvider";
import MesReservationsPage from "./features/client/MesReservationsPage";
import ReservationDetailPage from "./features/client/ReservationDetailPage";
import InformationsPage from "./features/client/InformationsPage";
import NewsletterForm from "./features/newsletter/NewsletterForm";
import NewsletterUnsubscribePage from "./features/newsletter/NewsletterUnsubscribePage";
import { NEWSLETTER_UNSUBSCRIBE_PATH } from "./features/newsletter/services/newsletterService";
import ProductAvailability from "./features/reservations/components/ProductAvailability";
import "./App.css";
import GestionStock from "./features/stock/components/GestionStock";
import GestionProduits from "./features/produits/components/GestionProduits";
import TableauDeBord from "./features/admin/components/TableauDeBord";
import GestionClients from "./features/clients/components/GestionClients";

function TemporaryPage({ title }: { title: string }) {
  return (
    <div className="temporary-page">
      <h1>{title}</h1>
      <p>Cette page est en cours de préparation.</p>
    </div>
  );
}

const temporaryPages = [
  { path: publicPaths.securite, title: "Hygiène & Sécurité" },
  { path: publicPaths.panier, title: "Panier de réservation" },
  { path: publicPaths.faq, title: "FAQ" },
  { path: publicPaths.fonctionnement, title: "Comment ça marche" },
];

function App() {
  return (
    // AUTH01 : AuthProvider garde la session ouverte sur toutes les pages.
    <AuthProvider>
      <BrowserRouter>
      <Routes>
        <Route
          element={
            <PublicLayout
              search={<CatalogueSearch header />}
              account={<AuthModal />}
              newsletter={<NewsletterForm />}
            />
          }
        >
          <Route index element={<HomePage />} />
          <Route path="stock" element={<GestionStock />} />
          <Route path="produits" element={<GestionProduits />} />
          <Route path="admin" element={<TableauDeBord />} />
          <Route path="clients" element={<GestionClients />} />
          <Route path={publicPaths.catalogue} element={<CataloguePage />} />
          <Route path={publicPaths.compte} element={<MesReservationsPage />} />
          <Route
            path={`${publicPaths.compte}/reservations/:id`}
            element={<ReservationDetailPage />}
          />
           <Route path={`${publicPaths.compte}/informations`}element={<InformationsPage />}/>
            <Route path={NEWSLETTER_UNSUBSCRIBE_PATH} element={<NewsletterUnsubscribePage />} />
          <Route
            path={`${publicPaths.catalogue}/:slug`}
            element={
              <ProductDetailPage
                renderAvailability={(product) => (
                  <ProductAvailability productId={product.id} />
                )}
              />
            }
          />
          {temporaryPages.map(({ path, title }) => (
            <Route
              key={path}
              path={path}
              element={<TemporaryPage title={title} />}
            />
          ))}
          <Route
            path="*"
            element={<TemporaryPage title="Page introuvable" />}
          />
        </Route>
      </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
