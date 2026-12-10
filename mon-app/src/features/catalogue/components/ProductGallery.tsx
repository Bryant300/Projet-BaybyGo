import { useState } from 'react'
import CataloguePhoto from './CataloguePhoto'
import type { CatalogueImage } from '../types/catalogue.types'

export default function ProductGallery({ images }: { images: CatalogueImage[] }) {
  const [selected, setSelected] = useState(0)

  return (
    <section className="product-gallery" aria-label="Photos du produit">
      <CataloguePhoto image={images[selected] ?? null} loading="eager" />
      {images.length > 1 && (
        <ul role="list">
          {images.map((image, index) => (
            <li key={image.src}>
              <button
                type="button"
                aria-label={`Afficher la photo ${index + 1} · ${image.alt}`}
                aria-pressed={selected === index}
                onClick={() => setSelected(index)}
              >
                <CataloguePhoto image={image} decorative />
              </button>
            </li>
          ))}
        </ul>
      )}
      {images.length > 0 && <p className="catalogue-visual-notice">Visuels illustratifs, non contractuels.</p>}
    </section>
  )
}
