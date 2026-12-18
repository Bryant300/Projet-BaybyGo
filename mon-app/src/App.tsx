import { lazy, Suspense } from 'react';
import { BrowserRouter, Link, Navigate, Outlet, Route, Routes } from 'react-router-dom';
import { useAuth } from './features/auth/useAuth';
import FaqPage from './features/informations/pages/FaqPage';
import HygienePage from './features/informations/pages/HygienePage';
import ContactPage from './features/informations/pages/ContactPage';
import RentalGuidePage from './features/informations/pages/RentalGuidePage';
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

// Écrans connectés chargés à la demande : le visiteur ne télécharge pas le code de l’agence.
const GestionReservations = lazy(() => import('./features/admin/components/GestionReservations'));
const GestionPromotions = lazy(() => import('./features/admin/components/GestionPromotions'));
const StatistiquesLocations = lazy(() => import('./features/admin/components/StatistiquesLocations'));
const Messages = lazy(() => import('./features/communication/Messages'));
const NewsletterStudio = lazy(() => import('./features/communication/NewsletterStudio'));
const GestionStock = lazy(() => import('./features/stock/components/GestionStock'));
const GestionProduits = lazy(() => import('./features/produits/components/GestionProduits'));
const TableauDeBord = lazy(() => import('./features/admin/components/TableauDeBord'));
const GestionClients = lazy(() => import('./features/clients/components/GestionClients'));

function ProtectedRoutes({ admin = false }: { admin?: boolean }) {
  const { profile, loading, session } = useAuth();
  if (loading) return <p role='status'>Vérification de votre accès…</p>;
  if (!profile || profile.id !== session?.user.id || (admin && profile.role !== 'admin')) {
    return <div className='temporary-page'><h1>Accès réservé</h1>
      <p>{admin ? 'Cette page est réservée à l’agence.' : 'Connectez-vous pour accéder à cet espace.'}</p>
      <Link to='/'>Retour à l’accueil</Link></div>;
  }
  return (
    <Suspense fallback={<p role='status'>Chargement…</p>}>
      <Outlet key={profile.id} />
    </Suspense>
  );
}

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
          <Route element={<ProtectedRoutes admin />}>
            <Route path='stock' element={<GestionStock />} />
            <Route path='produits' element={<GestionProduits />} />
            <Route path='admin' element={<TableauDeBord />} />
            <Route path='clients' element={<GestionClients />} />
            <Route path='admin/reservations' element={<GestionReservations />} />
            <Route path='admin/promotions' element={<GestionPromotions />} />
            <Route path='admin/statistiques' element={<StatistiquesLocations />} />
            <Route path='admin/messages' element={<Messages agency />} />
            <Route path='admin/newsletter' element={<NewsletterStudio />} />
          </Route>
          <Route element={<ProtectedRoutes />}>
            <Route path={`${publicPaths.compte}/messages`} element={<Messages />} />
          </Route>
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
          <Route path={publicPaths.faq} element={<FaqPage />} />
          <Route path={publicPaths.contact} element={<ContactPage />} />
          <Route path={publicPaths.securite} element={<HygienePage />} />
          <Route path={publicPaths.fonctionnement} element={<RentalGuidePage />} />
          <Route path={publicPaths.panier} element={<Navigate to={publicPaths.compte} replace />} />
          <Route
            path="*"
            element={<div className='temporary-page'><h1>Page introuvable</h1><Link to='/'>Retour à l’accueil</Link></div>}
          />
        </Route>
      </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
