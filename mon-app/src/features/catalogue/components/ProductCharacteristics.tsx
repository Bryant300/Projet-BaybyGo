import type { ProductAttribute, ProductDetails } from '../types/catalogue.types'

const quantity = new Intl.NumberFormat('fr-BE')

function range(min: number | null, max: number | null, unit: string) {
  if (min !== null && max !== null) {
    if (min === max) return `${quantity.format(min)} ${unit}`
    return `De ${quantity.format(min)} à ${quantity.format(max)} ${unit}`
  }
  if (min !== null) return `À partir de ${quantity.format(min)} ${unit}`
  if (max !== null) return `Jusqu’à ${quantity.format(max)} ${unit}`
  return 'Non renseigné'
}

function publicManual(url: string | null) {
  if (!url || !URL.canParse(url)) return null
  const parsed = new URL(url)
  return ['http:', 'https:'].includes(parsed.protocol) && !parsed.username && !parsed.password ? parsed.href : null
}

function attributeLabel(key: string) {
  return key.replace(/[_-]+/g, ' ')
}

function AttributeValue({ value }: { value: ProductAttribute }) {
  if (Array.isArray(value)) {
    return value.length ? (
      <ul role="list">
        {value.map((item, index) => <li key={index}><AttributeValue value={item} /></li>)}
      </ul>
    ) : 'Non renseigné'
  }
  if (value && typeof value === 'object') {
    const entries = Object.entries(value)
    return entries.length ? (
      <dl>
        {entries.map(([key, item]) => (
          <div key={key}><dt>{attributeLabel(key)}</dt><dd><AttributeValue value={item} /></dd></div>
        ))}
      </dl>
    ) : 'Non renseigné'
  }
  if (typeof value === 'boolean') return value ? 'Oui' : 'Non'
  return value === null || value === '' ? 'Non renseigné' : String(value)
}

export default function ProductCharacteristics({ product }: { product: ProductDetails }) {
  const manual = publicManual(product.manual_url)

  return (
    <div className="product-characteristics">
      <section aria-labelledby="product-technical-title">
        <h2 id="product-technical-title">Caractéristiques</h2>
        <dl>
          <div><dt>Dimensions</dt><dd>{product.dimensions?.trim() || 'Non renseignées'}</dd></div>
          <div><dt>Âge compatible</dt><dd>{range(product.min_age_months, product.max_age_months, 'mois')}</dd></div>
          <div><dt>Poids compatible</dt><dd>{range(product.min_weight_kg, product.max_weight_kg, 'kg')}</dd></div>
          <div><dt>Normes de sécurité</dt><dd>{product.safety_standards?.trim() || 'Non renseignées'}</dd></div>
          <div><dt>Notice</dt><dd>{manual ? <a href={manual} referrerPolicy="no-referrer">Consulter la notice</a> : 'Notice indisponible'}</dd></div>
        </dl>
      </section>
      <section aria-labelledby="product-accessories-title">
        <h2 id="product-accessories-title">Équipements et accessoires</h2>
        {product.accessories.length ? <AttributeValue value={product.accessories} /> : <p>Aucun équipement ni accessoire renseigné.</p>}
      </section>
      {Object.keys(product.specifications).length > 0 && (
        <section aria-labelledby="product-specifications-title">
          <h2 id="product-specifications-title">Détails techniques</h2>
          <AttributeValue value={product.specifications} />
        </section>
      )}
    </div>
  )
}
