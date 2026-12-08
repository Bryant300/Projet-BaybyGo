import { BrowserRouter, Route, Routes } from 'react-router-dom'
import PublicLayout from './components/layout/PublicLayout'
import { publicPaths } from './components/layout/publicNavigation'
import HomePage from './features/accueil/HomePage'
import './App.css'

function TemporaryPage({ title }: { title: string }) {
  return (
    <div className="temporary-page">
      <h1>{title}</h1>
      <p>Cette page est en cours de préparation.</p>
    </div>
  )
}

const temporaryPages = [
  { path: publicPaths.catalogue, title: 'Catégories' },
  { path: publicPaths.securite, title: 'Hygiène & Sécurité' },
  { path: publicPaths.compte, title: 'Mon compte' },
  { path: publicPaths.panier, title: 'Panier de réservation' },
  { path: publicPaths.faq, title: 'FAQ' },
  { path: publicPaths.fonctionnement, title: 'Comment ça marche' },
]

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<PublicLayout />}>
          <Route index element={<HomePage />} />
          {temporaryPages.map(({ path, title }) => (
            <Route key={path} path={path} element={<TemporaryPage title={title} />} />
          ))}
          <Route path="*" element={<TemporaryPage title="Page introuvable" />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}

export default App
