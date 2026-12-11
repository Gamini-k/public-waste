import { lazy, Suspense } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { RequireRole } from './components/common/RequireRole.tsx'
import { AppLayout } from './components/layout/AppLayout.tsx'
import { WorkerLayout } from './components/layout/WorkerLayout.tsx'
import { PublicSiteLayout } from './components/layout/PublicSiteLayout.tsx'
import { LoadingState } from './components/ui/Spinner.tsx'
import { AuthProvider } from './context/AuthContext.tsx'
import { CitizenPage } from './pages/citizen/CitizenPage.tsx'
import { AccountPlaceholderPage } from './pages/public/AccountPlaceholderPage.tsx'
import { ForgotPasswordPage } from './pages/public/ForgotPasswordPage.tsx'
import { HomePage } from './pages/public/HomePage.tsx'
import { LoginPage } from './pages/public/LoginPage.tsx'
import { PolicyPlaceholderPage } from './pages/public/PolicyPlaceholderPage.tsx'
import { RegisterPage } from './pages/public/RegisterPage.tsx'
import { ResetPasswordPage } from './pages/public/ResetPasswordPage.tsx'
import { WorkerPage } from './pages/worker/WorkerPage.tsx'
import { WorkerProfilePage } from './pages/worker/WorkerProfilePage.tsx'
import { NotFoundPage } from './pages/NotFoundPage.tsx'

const DesignSystemPage = lazy(async () => {
  const module = await import('./pages/system/DesignSystemPage.tsx')
  return { default: module.DesignSystemPage }
})

const AdminPage = lazy(async () => {
  const module = await import('./pages/admin/AdminPage.tsx')
  return { default: module.AdminPage }
})

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route element={<PublicSiteLayout />}>
            <Route index element={<HomePage />} />
            <Route path="report" element={<AccountPlaceholderPage />} />
            <Route path="login" element={<LoginPage />} />
            <Route path="register" element={<RegisterPage />} />
            <Route path="forgot-password" element={<ForgotPasswordPage />} />
            <Route path="reset-password" element={<ResetPasswordPage />} />
            <Route path="privacy" element={<PolicyPlaceholderPage title="Privacy" />} />
            <Route path="terms" element={<PolicyPlaceholderPage title="Terms" />} />
          </Route>
          <Route
            path="citizen"
            element={
              <RequireRole roles={['citizen']}>
                <Navigate replace to="/citizen/dashboard" />
              </RequireRole>
            }
          />
          <Route
            path="citizen/dashboard"
            element={
              <RequireRole roles={['citizen']}>
                <CitizenPage />
              </RequireRole>
            }
          />
          <Route
            path="worker"
            element={
              <RequireRole roles={['worker']}>
                <WorkerLayout />
              </RequireRole>
            }
          >
            <Route index element={<Navigate replace to="dashboard" />} />
            <Route path="dashboard" element={<WorkerPage />} />
            <Route path="profile" element={<WorkerProfilePage />} />
          </Route>
          <Route element={<AppLayout />}>
            <Route
              path="admin"
              element={
                <RequireRole roles={['admin']}>
                  <Navigate replace to="/admin/dashboard" />
                </RequireRole>
              }
            />
            <Route
              path="admin/dashboard"
              element={
                <RequireRole roles={['admin']}>
                  <Suspense
                    fallback={<LoadingState label="Loading administrator workspace" />}
                  >
                    <AdminPage />
                  </Suspense>
                </RequireRole>
              }
            />
            <Route
              path="system"
              element={
                <Suspense fallback={<LoadingState label="Loading design system" />}>
                  <DesignSystemPage />
                </Suspense>
              }
            />
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  )
}

export default App
