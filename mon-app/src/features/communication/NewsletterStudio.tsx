import { useEffect, useState, type FormEvent } from 'react'
import { getSupabaseClient } from '../../lib/supabase'
import NavigationAdmin from '../admin/components/NavigationAdmin'
import './communication.css'

type Draft = { id: string; subject: string; body: string }

export default function NewsletterStudio() {
  const [drafts, setDrafts] = useState<Draft[]>([])
  const [subject, setSubject] = useState('')
  const [body, setBody] = useState('')
  const [status, setStatus] = useState('Chargement…')
  const [busy, setBusy] = useState(true)
  const [preview, setPreview] = useState(false)

  useEffect(() => {
    let active = true
    async function load() {
      const client = await getSupabaseClient()
      if (!client) throw new Error()
      const { data } = await client.from('newsletter_drafts').select('id,subject,body').order('created_at', { ascending: false }).limit(50).throwOnError()
      if (active) {
        setDrafts(data)
        setStatus(data.length ? '' : 'Aucun brouillon enregistré.')
      }
    }
    load().catch(() => { if (active) setStatus('Brouillons indisponibles. Rechargez la page.') })
      .finally(() => { if (active) setBusy(false) })
    return () => { active = false }
  }, [])

  async function save(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    try {
      const client = await getSupabaseClient()
      if (!client) throw new Error()
      const { data } = await client.from('newsletter_drafts').insert({ subject: subject.trim(), body: body.trim() })
        .select('id,subject,body').single().throwOnError()
      setDrafts(previous => [data, ...previous].slice(0, 50))
      setStatus('Nouvelle version enregistrée.')
    } catch { setStatus('Enregistrement impossible. Réessayez.') }
    finally { setBusy(false) }
  }
  const incomplete = !body.trim() || !subject.trim()
  return <><NavigationAdmin /><section className='communications'>
    <h1>Newsletter</h1>
    <p role='status'>{status}</p>
    {drafts.length > 0 && <label>Reprendre un brouillon<select value='' disabled={busy} onChange={event => {
      const draft = drafts.find(item => item.id === event.target.value)
      if (draft) { setSubject(draft.subject); setBody(draft.body); setPreview(false) }
    }}><option value=''>Choisir une version</option>{drafts.map((draft, index) =>
      <option key={draft.id} value={draft.id}>{index + 1} · {draft.subject}</option>)}</select></label>}
    <form onSubmit={save}>
      <label>Objet<input required maxLength={120} value={subject} onChange={event => setSubject(event.target.value)} /></label>
      <label>Contenu<textarea required maxLength={10000} rows={8} value={body} onChange={event => setBody(event.target.value)} /></label>
      <button disabled={busy || incomplete}>Enregistrer une version</button>
      <button type='button' disabled={incomplete} aria-expanded={preview} onClick={() => setPreview(!preview)}>{preview ? 'Masquer' : 'Tester le rendu'}</button>
    </form>
    {preview && <article><strong>Aperçu local · aucun envoi</strong><h2>{subject}</h2><p>{body}</p><small>Baby GO · Se désinscrire</small></article>}
  </section></>
}
