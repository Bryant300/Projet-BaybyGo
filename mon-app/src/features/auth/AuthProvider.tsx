// AUTH01 — Garde la session ouverte pendant toute la navigation.
// Placé tout en haut de l'application (App.tsx), il :
//   1. récupère la session sauvegardée par Supabase (elle survit aux changements de page et au rechargement) ;
//   2. écoute les connexions / déconnexions ;
//   3. charge le profil lié au compte (identifiant + rôle famille ou admin).
import { useEffect, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { getProfile, signOut, watchSession } from './services/authService'
import { AuthContext, type AuthProfile } from './useAuth'

export default function AuthProvider({ children }: { children: ReactNode }) {
  // undefined = on ne sait pas encore (premier chargement) ; null = personne n'est connecté.
  const [session, setSession] = useState<Session | null | undefined>(undefined)
  const [profile, setProfile] = useState<AuthProfile | null>(null)
  // Identifiant du compte pour lequel le profil a fini de charger (réussite ou échec).
  const [profileLoadedFor, setProfileLoadedFor] = useState<string | null>(null)

  // 1 + 2. Abonnement aux changements de session (Supabase envoie aussi la session existante au démarrage).
  useEffect(() => {
    let stop: (() => void) | undefined
    let cancelled = false

    watchSession((nextSession) => setSession(nextSession)).then((unsubscribe) => {
      if (cancelled) unsubscribe()
      else stop = unsubscribe
    })

    return () => {
      cancelled = true
      stop?.()
    }
  }, [])

  // 3. Chargement du profil à chaque changement d'utilisateur.
  const userId = session?.user.id
  useEffect(() => {
    if (!userId) return
    let cancelled = false

    getProfile(userId)
      .then((nextProfile) => {
        if (!cancelled) setProfile(nextProfile)
      })
      .catch(() => {
        // Profil illisible : on reste connecté, mais sans rôle (traité comme une famille).
        if (!cancelled) setProfile(null)
      })
      .finally(() => {
        if (!cancelled) setProfileLoadedFor(userId)
      })

    return () => {
      cancelled = true
    }
  }, [userId])

  const value = {
    session: session ?? null,
    // On ne renvoie le profil que s'il correspond bien au compte connecté.
    profile: userId && profile?.id === userId ? profile : null,
    loading: session === undefined || (userId !== undefined && profileLoadedFor !== userId),
    signOut,
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
