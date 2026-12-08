import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  Navigate,
  RouterProvider,
  createBrowserRouter,
  useLocation,
} from 'react-router-dom'
import { AppShell } from './components/AppShell'
import { PageLoader } from './components/ui'
import { AuthProvider } from './features/auth/AuthProvider'
import { useAuth } from './features/auth/auth-context'
import { LoginPage } from './features/auth/LoginPage'
import { PurchaseOrderEditorPage } from './features/purchase-orders/PurchaseOrderEditorPage'
import { PurchaseOrderListPage } from './features/purchase-orders/PurchaseOrderListPage'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // 采购单不是高频数据，30s 内复用缓存足够；出错只重试一次，避免 RLS 拒绝时反复打网络
      staleTime: 30_000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
})

/** 路由守卫：没有会话就回登录页，并记住原本要去的地址 */
function RequireAuth() {
  const { session, loading } = useAuth()
  const location = useLocation()

  if (loading) return <PageLoader label="Restoring session…" />
  if (!session) {
    return (
      <Navigate
        to="/login"
        replace
        state={{ from: `${location.pathname}${location.search}` }}
      />
    )
  }
  return <AppShell />
}

function NotFound() {
  return (
    <div className="auth">
      <div className="auth__panel">
        <h1 className="auth__title">404</h1>
        <p className="auth__subtitle">This page does not exist.</p>
        <a className="btn btn--primary btn--block" href="/orders">
          Back to purchase orders
        </a>
      </div>
    </div>
  )
}

const router = createBrowserRouter([
  { path: '/login', element: <LoginPage /> },
  {
    element: <RequireAuth />,
    children: [
      { path: '/', element: <Navigate to="/orders" replace /> },
      { path: '/orders', element: <PurchaseOrderListPage /> },
      { path: '/orders/new', element: <PurchaseOrderEditorPage mode="create" /> },
      { path: '/orders/:id', element: <PurchaseOrderEditorPage mode="edit" /> },
    ],
  },
  { path: '*', element: <NotFound /> },
])

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <RouterProvider router={router} />
      </AuthProvider>
    </QueryClientProvider>
  )
}
