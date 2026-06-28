import { createBrowserRouter, Navigate, Outlet } from 'react-router-dom'
import { useSelector } from 'react-redux'
import { UserRole } from '../utils/enums'

import LoginPage from '../pages/LoginPage'
import RegisterPage from '../pages/RegisterPage'
import DashboardPage from '../pages/DashboardPage'
import AccountsPage from '../pages/AccountsPage'
import AccountDetailPage from '../pages/AccountDetailPage'
import TransactionsPage from '../pages/TransactionsPage'
import TransactionDetailPage from '../pages/TransactionDetailPage'
import TransferPage from '../pages/TransferPage'
import CardPage from '../pages/CardPage'
import CardDetailsPage from '../pages/CardDetailsPage'
import LearnPage from '../pages/LearnPage'
import ContentDetailPage from '../pages/ContentDetailPage'
import AdminContentPage from '../pages/AdminContentPage'
import AdminLayout from '../components/layout/AdminLayout'
import AdminDashboardPage from '../pages/AdminDashboardPage'
import AdminUsersPage from '../pages/AdminUsersPage'
import AdminAuditPage from '../pages/AdminAuditPage'
import Loader from '../components/ui/Loader'

function BootGuard() {
  const isReady = useSelector((s) => s.auth.isReady)
  if (!isReady) return <Loader fullscreen />
  return <Outlet />
}

function PublicOnly() {
  const { user, isReady } = useSelector((s) => s.auth)
  if (!isReady) return <Loader fullscreen />
  if (user) return <Navigate to="/dashboard" replace />
  return <Outlet />
}

function RequireAuth() {
  const { user, isReady } = useSelector((s) => s.auth)
  if (!isReady) return <Loader fullscreen />
  if (!user) return <Navigate to="/login" replace />
  return <Outlet />
}

function RequireAdmin() {
  const { user, isReady } = useSelector((s) => s.auth)
  if (!isReady) return <Loader fullscreen />
  if (!user) return <Navigate to="/login" replace />
  if (user.role !== UserRole.ADMIN) return <Navigate to="/dashboard" replace />
  return <Outlet />
}

export const router = createBrowserRouter([
  {
    element: <BootGuard />,
    children: [
      { path: '/', element: <Navigate to="/dashboard" replace /> },

      {
        element: <PublicOnly />,
        children: [
          { path: '/login', element: <LoginPage /> },
          { path: '/register', element: <RegisterPage /> },
        ],
      },

      {
        element: <RequireAuth />,
        children: [
          { path: '/dashboard', element: <DashboardPage /> },
          { path: '/accounts', element: <AccountsPage /> },
          { path: '/accounts/:id', element: <AccountDetailPage /> },
          { path: '/transactions', element: <TransactionsPage /> },
          { path: '/transactions/:id', element: <TransactionDetailPage /> },
          { path: '/transfer', element: <TransferPage /> },
          { path: '/cards', element: <CardPage /> },
          { path: '/cards/:id', element: <CardDetailsPage /> },
          { path: '/learn', element: <LearnPage /> },
          { path: '/learn/:slug', element: <ContentDetailPage /> },
        ],
      },

      {
        element: <RequireAdmin />,
        children: [
          { path: '/admin/content', element: <AdminContentPage /> },
          {
            element: <AdminLayout />,
            children: [
              { path: '/admin', element: <AdminDashboardPage /> },
              { path: '/admin/users', element: <AdminUsersPage /> },
              { path: '/admin/audit', element: <AdminAuditPage /> },
            ],
          },
        ],
      },

      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
])
