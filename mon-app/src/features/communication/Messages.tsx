import { useEffect, useState, type FormEvent } from 'react'
import { getSupabaseClient } from '../../lib/supabase'
import NavigationAdmin from '../admin/components/NavigationAdmin'
import ClientNav from '../client/ClientNav'
import './communication.css'

type Message = { id: string; from_agency: boolean; body: string; created_at: string }
type Family = { id: string; first_name: string | null; last_name: string | null }

export default function Messages({ agency = false }: { agency?: boolean }) {
  const [families, setFamilies] = useState<Family[]>([])
  const [selected, setSelected] = useState('')
  const [messages, setMessages] = useState<Message[]>([])
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [sending, setSending] = useState(false)
  const [revision, setRevision] = useState(0)
  const [limit, setLimit] = useState(30)

  useEffect(() => {
    let active = true
    async function read() {
      const client = await getSupabaseClient()
      if (!client) throw new Error()
      if (agency) {
        const { data } = await client.from('profiles').select('id,first_name,last_name')
          .eq('role', 'customer').order('last_name').throwOnError()
        if (!active) return
        setFamilies(data)
        if (!selected) return
      }
      let query = client.from('agency_messages').select('id,from_agency,body,created_at')
      if (agency) query = query.eq('family_id', selected)
      const { data } = await query.order('created_at', { ascending: false }).limit(limit + 1).throwOnError()
      if (active) setMessages(data)
    }
    read().catch(() => {
      if (active) setError('Impossible de charger la conversation. Réessayez.')
    }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [agency, selected, revision, limit])

  function refresh() {
    setError('')
    setLoading(true)
    setRevision(value => value + 1)
  }

  async function send(event: FormEvent) {
    event.preventDefault()
    if (sending || !text.trim()) return
    setSending(true)
    try {
      const client = await getSupabaseClient()
      if (!client) throw new Error()
      await client.rpc('send_agency_message', { p_family: agency ? selected : null, p_body: text.trim() }).throwOnError()
      setText('')
      refresh()
    } catch {
      setError('Envoi non confirmé. Actualisez la conversation avant de réessayer.')
    } finally { setSending(false) }
  }

  return <>
    {agency ? <NavigationAdmin /> : <ClientNav />}
    <section className='communications'>
      <h1>{agency ? 'Messages des familles' : 'Écrire à l’agence'}</h1>
      {agency && <label>Famille<select disabled={sending} value={selected} onChange={event => {
        setSelected(event.target.value)
        setText('')
        setMessages([])
        setLimit(30)
        refresh()
      }}>
        <option value=''>Choisir une famille</option>
        {families.map(family => <option key={family.id} value={family.id}>
          {family.first_name} {family.last_name} · {family.id.slice(0, 8)}
        </option>)}
      </select></label>}
      <button type='button' disabled={loading || sending} onClick={refresh}>Actualiser</button>
      {loading && <p role='status'>Chargement…</p>}
      {error && <p role='alert'>{error}</p>}
      {(!agency || selected) && <>
        {!loading && !error && !messages.length && <p>Aucun message pour le moment.</p>}
        {messages.length > limit && <button onClick={() => setLimit(limit + 30)}>Messages précédents</button>}
        <ol>{messages.slice(0, limit).reverse().map(message => <li key={message.id}>
          <strong>{message.from_agency ? 'Agence' : 'Famille'}</strong> · <time dateTime={message.created_at}>
            {new Date(message.created_at).toLocaleString('fr-BE')}</time>
          <p>{message.body}</p>
        </li>)}</ol>
        <form onSubmit={send}>
          <label>Votre message<textarea required disabled={sending} maxLength={2000} value={text} onChange={event => setText(event.target.value)} /></label>
          <button disabled={sending || loading || !text.trim()}>{sending ? 'Envoi…' : 'Envoyer'}</button>
        </form>
      </>}
    </section>
  </>
}
