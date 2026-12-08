export default function CataloguePagination({ page, pageCount, onChange }: {
  page: number
  pageCount: number
  onChange: (page: number) => void
}) {
  const pages = [...new Set([1, page - 1, page, page + 1, pageCount])]
    .filter((number) => number > 0 && number <= pageCount)
    .sort((a, b) => a - b)

  return (
    <nav className="catalogue-pagination" aria-label="Pagination du catalogue">
      <button type="button" disabled={page === 1} aria-label="Page précédente" onClick={() => onChange(page - 1)}>‹</button>
      {pages.map((number, index) => (
        <span key={number}>
          {index > 0 && number - pages[index - 1] > 1 && <span aria-hidden="true">…</span>}
          <button type="button" aria-label={`Page ${number}`} aria-current={page === number ? 'page' : undefined} onClick={() => onChange(number)}>
            {number}
          </button>
        </span>
      ))}
      <button type="button" disabled={page === pageCount} aria-label="Page suivante" onClick={() => onChange(page + 1)}>›</button>
    </nav>
  )
}
