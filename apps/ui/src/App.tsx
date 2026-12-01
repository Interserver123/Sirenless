import { HashRouter, NavLink, Navigate, Route, Routes } from 'react-router'
import { supabase } from './lib/supabase'
import { useSession } from './lib/useSession'
import { Dashboard } from './pages/Dashboard'
import { Focus } from './pages/Focus'
import { Goals } from './pages/Goals'
import { Login } from './pages/Login'
import { Placeholder } from './pages/Placeholder'
import { Review } from './pages/Review'
import { Today } from './pages/Today'

const NAV = [
  { to: '/dashboard', label: 'Dashboard' },
  { to: '/today', label: 'Today' },
  { to: '/focus', label: 'Focus' },
  { to: '/plan', label: 'Plan' },
  { to: '/goals', label: 'Goals' },
  { to: '/habits', label: 'Habits' },
  { to: '/review', label: 'Review' },
]

export default function App() {
  const session = useSession()
  if (session === undefined) return <div className="p-6 text-mute">Loading…</div>
  if (!session) return <Login />

  return (
    // HashRouter: works from file/app-protocol URLs inside Tauri and Capacitor
    <HashRouter>
      <div className="flex h-full flex-col md:flex-row">
        <nav className="flex shrink-0 gap-1 overflow-x-auto border-b border-line bg-navy p-2 md:w-52 md:flex-col md:border-r md:border-b-0 md:p-4">
          <div className="hidden px-3 pb-4 text-lg font-semibold md:block">Sirenless</div>
          {NAV.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              className={({ isActive }) =>
                `rounded-lg px-3 py-2 text-sm whitespace-nowrap ${isActive ? 'bg-navy-2 text-ink' : 'text-mute hover:text-ink'}`
              }
            >
              {n.label}
            </NavLink>
          ))}
          <button
            onClick={() => supabase.auth.signOut()}
            className="rounded-lg px-3 py-2 text-left text-sm text-mute hover:text-ink md:mt-auto"
          >
            Sign out
          </button>
        </nav>
        <main className="flex-1 overflow-y-auto p-4 md:p-8">
          <Routes>
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/today" element={<Today />} />
            <Route path="/focus" element={<Focus />} />
            <Route path="/plan" element={<Placeholder title="Plan" phase="Phase 2 (Year → 6M → Month → Week → Day)" />} />
            <Route path="/goals" element={<Goals />} />
            <Route path="/habits" element={<Placeholder title="Habits" phase="Phase 6" />} />
            <Route path="/review" element={<Review />} />
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Routes>
        </main>
      </div>
    </HashRouter>
  )
}
