import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Music, 
  Settings, 
  LogOut, 
  User, 
  Bell,
  Wifi,
  WifiOff,
  ChevronDown 
} from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useWebSocket } from '../../hooks/useWebSocket';

const Header = () => {
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const { user, logout, spotifyConnected, youtubeConnected } = useAuth();
  const { isConnected: wsConnected } = useWebSocket();

  const handleLogout = async () => {
    await logout();
    setUserMenuOpen(false);
  };

  const getConnectionStatus = () => {
    const connections = [];
    if (spotifyConnected) connections.push('Spotify');
    if (youtubeConnected) connections.push('YouTube Music');
    return connections.length > 0 ? connections.join(' + ') : 'No services connected';
  };

  return (
    <header className="bg-secondary border-b border-primary sticky top-0 z-40">
      <div className="px-6 py-4">
        <div className="flex items-center justify-between">
          {/* Logo and Title */}
          <Link to="/" className="flex items-center gap-3 hover:opacity-80 transition-opacity">
            <div className="p-2 bg-primary rounded-lg">
              <Music className="w-6 h-6 text-white" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-primary">Spotisync</h1>
              <p className="text-xs text-muted">Playlist Synchronization</p>
            </div>
          </Link>

          {/* Center Status */}
          <div className="hidden md:flex items-center gap-4">
            {/* Connection Status */}
            <div className="flex items-center gap-2 px-3 py-1 bg-tertiary rounded-full">
              {wsConnected ? (
                <Wifi className="w-4 h-4 text-success" />
              ) : (
                <WifiOff className="w-4 h-4 text-error" />
              )}
              <span className="text-sm text-secondary">
                {getConnectionStatus()}
              </span>
            </div>
          </div>

          {/* Right Side Actions */}
          <div className="flex items-center gap-4">
            {/* Notifications */}
            <div className="relative">
              <button
                onClick={() => setNotificationsOpen(!notificationsOpen)}
                className="p-2 hover:bg-tertiary rounded-lg transition-colors relative"
              >
                <Bell className="w-5 h-5 text-secondary" />
                {/* Notification badge */}
                <span className="absolute -top-1 -right-1 w-3 h-3 bg-error rounded-full text-xs"></span>
              </button>

              <AnimatePresence>
                {notificationsOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 10 }}
                    className="absolute right-0 top-full mt-2 w-80 bg-card border border-primary rounded-lg shadow-lg z-50"
                  >
                    <div className="p-4 border-b border-primary">
                      <h3 className="font-medium">Notifications</h3>
                    </div>
                    <div className="p-4 text-center text-secondary">
                      No new notifications
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* User Menu */}
            <div className="relative">
              <button
                onClick={() => setUserMenuOpen(!userMenuOpen)}
                className="flex items-center gap-2 p-2 hover:bg-tertiary rounded-lg transition-colors"
              >
                <div className="w-8 h-8 bg-primary rounded-full flex items-center justify-center">
                  <User className="w-4 h-4 text-white" />
                </div>
                <div className="hidden md:block text-left">
                  <div className="text-sm font-medium text-primary">
                    {user?.display_name || user?.email || 'User'}
                  </div>
                  <div className="text-xs text-secondary">
                    {user?.email || 'user@example.com'}
                  </div>
                </div>
                <ChevronDown className="w-4 h-4 text-secondary" />
              </button>

              <AnimatePresence>
                {userMenuOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 10 }}
                    className="absolute right-0 top-full mt-2 w-64 bg-card border border-primary rounded-lg shadow-lg z-50"
                  >
                    <div className="p-4 border-b border-primary">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 bg-primary rounded-full flex items-center justify-center">
                          <User className="w-5 h-5 text-white" />
                        </div>
                        <div>
                          <div className="font-medium text-primary">
                            {user?.display_name || user?.email || 'User'}
                          </div>
                          <div className="text-sm text-secondary">
                            {user?.email || 'user@example.com'}
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="p-2">
                      <Link
                        to="/settings"
                        className="flex items-center gap-3 px-3 py-2 hover:bg-tertiary rounded-lg transition-colors"
                        onClick={() => setUserMenuOpen(false)}
                      >
                        <Settings className="w-4 h-4 text-secondary" />
                        <span className="text-sm">Settings</span>
                      </Link>

                      <button
                        onClick={handleLogout}
                        className="w-full flex items-center gap-3 px-3 py-2 hover:bg-tertiary rounded-lg transition-colors text-left"
                      >
                        <LogOut className="w-4 h-4 text-secondary" />
                        <span className="text-sm">Sign Out</span>
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </div>
      </div>

      {/* Click outside to close menus */}
      {(userMenuOpen || notificationsOpen) && (
        <div
          className="fixed inset-0 z-30"
          onClick={() => {
            setUserMenuOpen(false);
            setNotificationsOpen(false);
          }}
        />
      )}
    </header>
  );
};

export default Header;