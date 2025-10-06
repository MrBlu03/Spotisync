import React from 'react';
import Header from './Header';
import Sidebar from './Sidebar';
import { useWebSocket } from '../../hooks/useWebSocket';

const Layout = ({ children }) => {
  // Initialize WebSocket connection
  useWebSocket();

  return (
    <div className="min-h-screen bg-primary">
      <Header />
      <div className="flex">
        <Sidebar />
        <main className="flex-1 p-6 ml-64">
          <div className="max-w-7xl mx-auto">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
};

export default Layout;