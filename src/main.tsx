import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './styles.css'
import { App } from './App'
import { isSupabaseConfigured } from './lib/supabase'

function ConfigNotice() {
  return (
    <div className="auth">
      <div className="auth__panel">
        <div className="auth__brand">
          <span className="brand__mark">SD</span>
          <div>
            <strong>Sitedemo</strong>
            <span>Procurement</span>
          </div>
        </div>
        <h1 className="auth__title">Supabase is not configured</h1>
        <p className="auth__subtitle">
          This build has no <code>VITE_SUPABASE_URL</code> or publishable key, so it cannot reach
          the database yet.
        </p>
        <ol className="config-steps">
          <li>
            Run <code>npx supabase start</code> in <code>sitedemo/</code> and copy the API URL and
            anon key.
          </li>
          <li>
            Copy <code>sitedemo-web/.env.example</code> to <code>.env.local</code> and fill in the
            two values.
          </li>
          <li>
            Restart <code>npm run dev</code>. For Cloudflare Pages, set the same variables under
            <em> Settings → Environment variables</em>.
          </li>
        </ol>
      </div>
    </div>
  )
}

const rootElement = document.getElementById('root')
if (!rootElement) throw new Error('Missing #root element in index.html')

createRoot(rootElement).render(
  <StrictMode>{isSupabaseConfigured ? <App /> : <ConfigNotice />}</StrictMode>,
)
