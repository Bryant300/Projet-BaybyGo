import { Link } from 'react-router-dom'
import { publicPaths } from '../../components/layout/publicNavigation'
import HeroSection from './components/HeroSection'
import LocationSteps from './components/LocationSteps'
import FeaturedProducts from './components/FeaturedProducts'
import Testimonials from './components/Testimonials'
import HomeFaq from './components/HomeFaq'
import { featuredProducts } from './data/featuredProducts'
import './HomePage.css'

export default function HomePage() {
  return (
    <div className="home-page">
      <HeroSection />
      <section className="home-promotion" aria-labelledby="home-promotion-title">
        <div className="home-promotion__banner">
          <div>
            <p className="home-promotion__label">Offre spéciale · aperçu de la maquette</p>
            <h2 id="home-promotion-title">
              Black Friday : -20 % sur toutes vos réservations avec le code <span>BABYGO20</span>
            </h2>
            <p>Offre valable sur les réservations de 3 jours et plus. À retirer en agence à Ixelles.</p>
          </div>
          <Link className="home-button home-button--light" to={publicPaths.catalogue}>Voir le catalogue</Link>
        </div>
      </section>
      <LocationSteps />
      <FeaturedProducts products={featuredProducts} />
      <Testimonials />
      <HomeFaq />
    </div>
  )
}
