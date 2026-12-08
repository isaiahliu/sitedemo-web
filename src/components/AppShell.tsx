import { useState } from 'react'
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { useAuth } from '../features/auth/auth-context'
import { Button } from './ui'

export function AppShell() {
  const { user, signOut } = useAuth()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const [signingOut, setSigningOut] = useState(false)

  async function handleSignOut() {
    setSigningOut(true)
    try {
      await signOut()
      // 换账号时不要把上一个用户的数据留在缓存里
      queryClient.clear()
      navigate('/login', { replace: true })
    } finally {
      setSigningOut(false)
    }
  }

  return (
    <div className="app">
      <header className="app-header">
        <div className="app-header__inner">
          <Link to="/orders" className="brand">
            <span className="brand__mark">SD</span>
            <span className="brand__text">
              Sitedemo<span className="brand__sep">/</span>Procurement
            </span>
          </Link>

          <nav className="app-nav" aria-label="Main">
            <NavLink
              to="/orders"
              className={({ isActive }) =>
                isActive ? 'app-nav__link app-nav__link--active' : 'app-nav__link'
              }
            >
              Purchase orders
            </NavLink>
          </nav>

          <div className="app-header__user">
            <span className="user-chip" title={user?.email ?? ''}>
              {user?.email ?? 'Signed in'}
            </span>
            <Button variant="ghost" onClick={() => void handleSignOut()} disabled={signingOut}>
              {signingOut ? 'Signing out…' : 'Sign out'}
            </Button>
          </div>
        </div>
      </header>

      <main className="app-main">
        <Outlet />
      </main>

      <footer className="app-footer">
        <span>Demo · Cloudflare Pages frontend + Supabase backend</span>
        <span className="app-footer__sep">·</span>
        <span>All data is protected by row level security</span>
      </footer>
    </div>
  )
}
