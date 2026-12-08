import { Link } from 'react-router-dom'
import { publicPaths } from '../../../components/layout/publicNavigation'
import type { FeaturedProduct } from '../data/featuredProducts'

const price = new Intl.NumberFormat('fr-BE', { style: 'currency', currency: 'EUR' })

export default function FeaturedProducts({ products }: { products: readonly FeaturedProduct[] }) {
  return (
    <section className="home-products" aria-labelledby="home-products-title">
      <div className="home-container">
        <div className="home-section-intro">
          <p className="home-eyebrow">Sélection provisoire</p>
          <h2 id="home-products-title">Le matériel à découvrir</h2>
          <p>Une sélection d’équipements issus du catalogue Baby GO.</p>
        </div>
        <ul className="home-products__grid" role="list">
          {products.map((product) => (
            <li key={product.id}>
              <article className="home-card home-product">
                <div className="home-product__visual">
                  {product.image && <img src={product.image.src} alt={product.image.alt} loading="lazy" />}
                </div>
                <p className="home-product__category">{product.category}</p>
                <h3>{product.name}</h3>
                <p>{product.description}</p>
                <div className="home-product__bottom">
                  <p><strong>{price.format(product.pricePerDay)}</strong> / jour</p>
                  <Link className="home-button" to={publicPaths.catalogue} aria-label={`Catalogue · ${product.name}`}>
                    Catalogue
                  </Link>
                </div>
              </article>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
