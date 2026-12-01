import { HashRouter, NavLink, Navigate, Route, Routes } from 'react-router'
import { supabase } from './lib/supabase'
import { useSession } from './lib/useSession'
import { Coach } from './pages/Coach'
import { Dashboard } from './pages/Dashboard'
import { Focus } from './pages/Focus'
import { Goals } from './pages/Goals'
import { Guardian } from './pages/Guardian'
import { Habits } from './pages/Habits'
import { Life } from './pages/Life'
import { Login } from './pages/Login'
import { Plan } from './pages/Plan'
import { Review } from './pages/Review'
import { Today } from './pages/Today'

const NAV = [
  { to: '/dashboard', label: 'Dashboard' },
  { to: '/today', label: 'Today' },
  { to: '/focus', label: 'Focus' },
  { to: '/plan', label: 'Plan' },
  { to: '/goals', label: 'Goals' },
  { to: '/life', label: 'Life' },
  { to: '/guardian', label: 'Guardian' },
  { to: '/habits', label: 'Habits' },
  { to: '/review', label: 'Review' },
  { to: '/coach', label: 'Coach' },
]

export default function App() {
  const session = useSession()
  if (session === undefined) return <div className="p-6 text-mist">Loading…</div>
  if (!session) return <Login />

  return (
    // HashRouter: works from file/app-protocol URLs inside Tauri and Capacitor
    <HashRouter>
      <div className="flex h-full flex-col md:flex-row">
        <nav className="flex shrink-0 gap-1 overflow-x-auto border-b border-rope bg-hull p-2 md:w-56 md:flex-col md:border-r md:border-b-0 md:px-4 md:py-6">
          <div className="hidden px-3 pb-6 md:block">
            <div className="font-serif text-3xl leading-none">Sirenless</div>
            <div className="mt-1 text-[11px] tracking-wide text-mist">night watch</div>
          </div>
          {NAV.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              className={({ isActive }) =>
                // the mast: a thin tide spine marks where you are
                `relative rounded-[10px] px-3 py-2 text-sm whitespace-nowrap transition-colors duration-200 ${
                  isActive
                    ? 'bg-deck text-foam before:absolute before:top-2 before:bottom-2 before:left-0 before:w-0.5 before:rounded-full before:bg-tide'
                    : 'text-mist hover:text-foam'
                }`
              }
            >
              {n.label}
            </NavLink>
          ))}
          <button
            onClick={() => supabase.auth.signOut()}
            className="rounded-lg px-3 py-2 text-left text-sm text-mist hover:text-foam md:mt-auto"
          >
            Sign out
          </button>
        </nav>
        <main className="flex-1 overflow-y-auto p-4 md:p-8">
          <Routes>
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/today" element={<Today />} />
            <Route path="/focus" element={<Focus />} />
            <Route path="/plan" element={<Plan />} />
            <Route path="/goals" element={<Goals />} />
            <Route path="/guardian" element={<Guardian />} />
            <Route path="/habits" element={<Habits />} />
            <Route path="/life" element={<Life />} />
            <Route path="/review" element={<Review />} />
            <Route path="/coach" element={<Coach />} />
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Routes>
        </main>
      </div>
    </HashRouter>
  )
}
