import type { SupabaseClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL?.trim()
const publicKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim()

function isPublicKey(key: string) {
  if (key.startsWith('sb_publishable_')) return true

  // Les anciennes clés publiques Supabase portent le rôle « anon ».
  try {
    const parts = key.split('.')
    if (parts.length !== 3) return false
    const payload = parts[1].replace(/-/g, '+').replace(/_/g, '/')
    return JSON.parse(atob(payload)).role === 'anon'
  } catch {
    return false
  }
}

function readPublicConfig() {
  if (!url || !publicKey || !isPublicKey(publicKey)) return null

  try {
    const parsedUrl = new URL(url)
    if (!['https:', 'http:'].includes(parsedUrl.protocol) || parsedUrl.username || parsedUrl.password) return null
    return { url, publicKey }
  } catch {
    return null
  }
}

const publicConfig = readPublicConfig()
export const isSupabaseConfigured = publicConfig !== null

let client: SupabaseClient | undefined

export async function getSupabaseClient() {
  if (!publicConfig) return null

  if (!client) {
    const { createClient } = await import('@supabase/supabase-js')
    client ??= createClient(publicConfig.url, publicConfig.publicKey)
  }
  return client
}
