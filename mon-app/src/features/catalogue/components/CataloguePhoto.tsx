import { useState } from 'react'
import type { CatalogueImage } from '../types/catalogue.types'

interface CataloguePhotoProps {
  image: CatalogueImage | null
  decorative?: boolean
  loading?: 'eager' | 'lazy'
}

export default function CataloguePhoto({ image, decorative = false, loading = 'lazy' }: CataloguePhotoProps) {
  const [failedSource, setFailedSource] = useState<string>()

  return (
    <div className="catalogue-photo" aria-hidden={decorative || undefined}>
      {image && image.src !== failedSource ? (
        <img
          src={image.src}
          alt={decorative ? '' : image.alt}
          loading={loading}
          referrerPolicy="no-referrer"
          onError={() => setFailedSource(image.src)}
        />
      ) : !decorative && <span>Photo indisponible</span>}
    </div>
  )
}
