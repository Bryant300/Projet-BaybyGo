import { useState } from 'react'
import type { CatalogueImage } from '../types/catalogue.types'

interface CataloguePhotoProps {
  image: CatalogueImage | null
  decorative?: boolean
}

export default function CataloguePhoto({ image, decorative = false }: CataloguePhotoProps) {
  const [failedSource, setFailedSource] = useState<string>()

  return (
    <div className="catalogue-photo" aria-hidden={decorative || undefined}>
      {image && image.src !== failedSource ? (
        <img
          src={image.src}
          alt={image.alt}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setFailedSource(image.src)}
        />
      ) : !decorative && <span>Photo indisponible</span>}
    </div>
  )
}
