import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import Layout from './components/layout/Layout';
import LoginPage from './components/auth/LoginPage';
import Dashboard from './components/Dashboard/Dashboard';
import PlaylistSelector from './components/Playlists/PlaylistSelector';
import SyncPreview from './components/sync/SyncPreview';
import SyncProgress from './components/sync/SyncProgress';
import SyncResults from './components/Sync/SyncResults';
import ServiceConnection from './components/auth/ServiceConnection';
import YouTubeAuthWizard from './components/auth/YouTubeAuthWizard';
import Settings from './components/Settings/Settings';
import Loading from './components/common/Loading';
import ErrorBoundary from './components/common/ErrorBoundary';

function App() {
  const { user, loading, isAuthenticated } = useAuth();

  if (loading) {
    return <Loading fullscreen message="Loading Spotisync..." />;
  }

  return (
    <ErrorBoundary>
      <div className="App">
        {isAuthenticated ? (
          <Layout>
            <Routes>
              <Route path="/" element={<Dashboard />} />
              <Route path="/connect" element={<ServiceConnection />} />
              <Route path="/connect/youtube" element={<YouTubeAuthWizard />} />
              <Route path="/sync" element={<PlaylistSelector />} />
              <Route path="/sync/preview/:sessionId" element={<SyncPreview />} />
              <Route path="/sync/progress/:sessionId" element={<SyncProgress />} />
              <Route path="/sync/results/:sessionId" element={<SyncResults />} />
              <Route path="/settings" element={<Settings />} />
              <Route path="/auth/*" element={<Navigate to="/" replace />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Layout>
        ) : (
          <Routes>
            <Route path="/auth/*" element={<LoginPage />} />
            <Route path="*" element={<Navigate to="/auth/login" replace />} />
          </Routes>
        )}
      </div>
    </ErrorBoundary>
  );
}

export default App;