import { Link } from 'react-router-dom'
import { publicPaths } from '../../../components/layout/publicNavigation'
import { useCatalogue, useCatalogueStock } from '../../catalogue/useCatalogue'
import ProductCard from '../../catalogue/components/ProductCard'
import { selectFeaturedProducts } from '../data/featuredProducts'

export default function FeaturedProducts({ start, end }: { start: string; end: string }) {
  const { catalogue, retry } = useCatalogue()
  const { period, stock, checkingAvailability, retryStock } = useCatalogueStock(start, end)
  const categories = catalogue.status === 'loaded' ? catalogue.categories : []
  const products = selectFeaturedProducts(categories)
  const categoryNames = new Map(categories.map(({ id, name }) => [id, name]))
  const search = period.status === 'valid' ? new URLSearchParams({ retrait: start, retour: end }).toString() : ''

  return (
    <section className="home-products" aria-labelledby="home-products-title">
      <div className="home-container">
        <div className="home-section-intro">
          <p className="home-eyebrow">Sélection phare</p>
          <h2 id="home-products-title">Le matériel à découvrir</h2>
          {products.length > 0 && !search && (
            <p><a href="#dates-location">Choisissez vos dates</a> pour vérifier la disponibilité.</p>
          )}
          {checkingAvailability && <p role="status">Vérification des disponibilités…</p>}
          {stock === null && (
            <div className="catalogue-status">
              <p role="alert">Impossible de vérifier les disponibilités pour cette période.</p>
              <button type="button" onClick={retryStock}>Réessayer</button>
            </div>
          )}
        </div>
        {catalogue.status === 'loading' && <p role="status">Chargement de la sélection…</p>}
        {catalogue.status === 'unconfigured' && <p>Le catalogue est indisponible pour le moment.</p>}
        {catalogue.status === 'error' && (
          <div className="catalogue-status">
            <p role="alert">Impossible de charger la sélection pour le moment.</p>
            <button type="button" onClick={retry}>Réessayer</button>
          </div>
        )}
        {catalogue.status === 'loaded' && (products.length ? (
          <>
            <ul className="home-products__grid" role="list">
              {products.map((product) => (
                <li key={product.id}>
                  <ProductCard
                    product={product}
                    categoryName={categoryNames.get(product.categoryId)}
                    catalogueSearch={search}
                    availableStock={stock ? stock.get(product.id) ?? 0 : undefined}
                  />
                </li>
              ))}
            </ul>
            <p className="catalogue-visual-notice">Visuels illustratifs, non contractuels.</p>
          </>
        ) : <p>Aucun équipement dans la sélection pour le moment.</p>)}
        <Link className="home-button" to={{ pathname: publicPaths.catalogue, search }}>Voir tout le catalogue</Link>
      </div>
    </section>
  )
}
