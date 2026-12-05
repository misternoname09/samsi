import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext.jsx';
import Header from './components/Header.jsx';
import { ProtectedRoute, PublicOnlyRoute } from './components/RouteGuards.jsx';
import LoginPage from './pages/LoginPage.jsx';
import RegisterPage from './pages/RegisterPage.jsx';
import DashboardPage from './pages/DashboardPage.jsx';
import SalonsPage from './pages/SalonsPage.jsx';
import MessagesPage from './pages/MessagesPage.jsx';
import FichiersPage from './pages/FichiersPage.jsx';
import AnnoncesPage from './pages/AnnoncesPage.jsx';
import AgendaPage from './pages/AgendaPage.jsx';
import PrivacyPage from './pages/PrivacyPage.jsx';

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <div className="min-h-dvh">
          <Header />
          <main>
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
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </main>
        </div>
      </AuthProvider>
    </BrowserRouter>
  );
}
