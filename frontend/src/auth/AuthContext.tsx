import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react'
import { getMe, getToken, login as apiLogin, setToken, type AuthUser } from '../api/client'
import { PersonnelRole } from '../api/types'

interface AuthState {
  user: AuthUser | null
  loading: boolean
  isAdmin: boolean
  isViewOnly: boolean
  login: (email: string, password: string) => Promise<void>
  logout: () => void
}

const AuthContext = createContext<AuthState>({
  user: null,
  loading: true,
  isAdmin: false,
  isViewOnly: false,
  login: async () => {},
  logout: () => {},
})

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!getToken()) {
      setLoading(false)
      return
    }
    getMe()
      .then(setUser)
      .catch(() => setToken(null))
      .finally(() => setLoading(false))
  }, [])

  const login = useCallback(async (email: string, password: string) => {
    const res = await apiLogin(email, password)
    setToken(res.token)
    setUser(res.user)
  }, [])

  const logout = useCallback(() => {
    setToken(null)
    setUser(null)
  }, [])

  const isAdmin = user?.roles.includes('Admin') ?? false
  const hasCrewViewRole =
    (user?.workRoles ?? []).some(
      (role) =>
        role === PersonnelRole.Cameraman || role === PersonnelRole.Director,
    )

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isAdmin,
        isViewOnly:
          !isAdmin &&
          (hasCrewViewRole ||
            (user?.roles.includes('Manager') ?? false) ||
            (user?.roles.includes('AssistantManager') ?? false)),
        login,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export const useAuth = () => useContext(AuthContext)
