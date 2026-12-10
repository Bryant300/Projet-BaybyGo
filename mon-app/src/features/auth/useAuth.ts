// AUTH01 — Contexte de session partagé par toute l'application.
// AuthProvider.tsx remplit ce contexte ; n'importe quel composant peut ensuite appeler useAuth()
// pour savoir si quelqu'un est connecté, avec quel rôle, et pour le déconnecter.
import { createContext, useContext } from 'react'
import type { Session } from '@supabase/supabase-js'
import { publicPaths } from '../../components/layout/publicNavigation'

/** Rôles possibles dans la table `profiles` (contrainte `profiles_role_check`). */
export type UserRole = 'customer' | 'admin'

/** Ce que l'application garde du profil de la personne connectée. */
export interface AuthProfile {
  id: string
  role: UserRole
  firstName: string | null
}

export interface AuthState {
  /** Session Supabase (null = personne n'est connecté). */
  session: Session | null
  /** Profil lié au compte (identifiant + rôle famille/admin). */
  profile: AuthProfile | null
  /** Vrai tant que la session ou le profil sont en cours de chargement. */
  loading: boolean
  /** Ferme la session. */
  signOut: () => Promise<void>
}

export const AuthContext = createContext<AuthState | null>(null)

/** Accès à la session depuis n'importe quel composant placé dans <AuthProvider>. */
export function useAuth(): AuthState {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth() doit être utilisé à l’intérieur de <AuthProvider>.')
  return context
}

/** Page d'accueil de l'espace admin : le tableau de bord (premier onglet de NavigationAdmin). */
export const ADMIN_HOME_PATH = '/admin'

/** Le « bon espace » après connexion : admin → back-office, famille → Mon compte. */
export function spaceForRole(role: UserRole): string {
  return role === 'admin' ? ADMIN_HOME_PATH : publicPaths.compte
}
