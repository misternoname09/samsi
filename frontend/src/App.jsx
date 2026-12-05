import { BrowserRouter, Link, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext.jsx';
import Header from './components/Header.jsx';
import MobileNav from './components/MobileNav.jsx';
import { AdminRoute, ProtectedRoute, PublicOnlyRoute } from './components/RouteGuards.jsx';
import LoginPage from './pages/LoginPage.jsx';
import RegisterPage from './pages/RegisterPage.jsx';
import DashboardPage from './pages/DashboardPage.jsx';
import SalonsPage from './pages/SalonsPage.jsx';
import MessagesPage from './pages/MessagesPage.jsx';
import FichiersPage from './pages/FichiersPage.jsx';
import AnnoncesPage from './pages/AnnoncesPage.jsx';
import AgendaPage from './pages/AgendaPage.jsx';
import AdminPage from './pages/AdminPage.jsx';
import ComptePage from './pages/ComptePage.jsx';
import PrivacyPage from './pages/PrivacyPage.jsx';

function AppLayout() {
  const { pathname } = useLocation();
  const isChatView = pathname.startsWith('/salons') || pathname.startsWith('/messages');
  const isAuthPage = pathname === '/connexion' || pathname === '/inscription';
  const hideFooter = isChatView || isAuthPage;
  const inActiveChat = /^\/(salons|messages)\/[^/]+/.test(pathname);

  return (
    <div className="flex min-h-dvh flex-col">
      <Header />
      <main className={`flex-1 ${!inActiveChat && !isAuthPage ? 'pb-16 lg:pb-0' : ''}`}>
        <Routes>
          <Route
            path="/connexion"
            element={
              <PublicOnlyRoute>
                <LoginPage />
              </PublicOnlyRoute>
            }
          />
          <Route
            path="/inscription"
            element={
              <PublicOnlyRoute>
                <RegisterPage />
              </PublicOnlyRoute>
            }
          />
          <Route path="/confidentialite" element={<PrivacyPage />} />
          <Route
            path="/"
            element={
              <ProtectedRoute>
                <DashboardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/salons"
            element={
              <ProtectedRoute>
                <SalonsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/salons/:salonId"
            element={
              <ProtectedRoute>
                <SalonsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/messages"
            element={
              <ProtectedRoute>
                <MessagesPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/messages/:peerId"
            element={
              <ProtectedRoute>
                <MessagesPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/fichiers"
            element={
              <ProtectedRoute>
                <FichiersPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/fichiers/:salonId"
            element={
              <ProtectedRoute>
                <FichiersPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/annonces"
            element={
              <ProtectedRoute>
                <AnnoncesPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/agenda"
            element={
              <ProtectedRoute>
                <AgendaPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/compte"
            element={
              <ProtectedRoute>
                <ComptePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin"
            element={
              <AdminRoute>
                <AdminPage />
              </AdminRoute>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      {!hideFooter && (
        <footer className="border-t border-slate-200/70 py-5 pb-20 text-center text-xs text-slate-500 lg:pb-5 dark:border-slate-800/70 dark:text-slate-400">
          <span className="font-semibold text-slate-700 dark:text-slate-300">SAMSI</span>
          <span className="mx-1.5">·</span>
          <span>Master Intelligence Artificielle</span>
          <span className="mx-2">·</span>
          <Link to="/confidentialite" className="hover:text-indigo-600 hover:underline dark:hover:text-indigo-400">
            Confidentialité & données personnelles
          </Link>
        </footer>
      )}
      <MobileNav />
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppLayout />
      </AuthProvider>
    </BrowserRouter>
  );
}
