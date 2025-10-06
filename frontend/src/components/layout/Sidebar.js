import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import { 
  Home, 
  Shuffle, 
  History, 
  Settings,
  HelpCircle,
  Plus,
  Activity 
} from 'lucide-react';

const Sidebar = () => {
  const location = useLocation();

  const navigationItems = [
    {
      name: 'Dashboard',
      href: '/',
      icon: Home,
      description: 'Overview and quick actions',
    },
    {
      name: 'New Sync',
      href: '/sync',
      icon: Plus,
      description: 'Start a new playlist sync',
      highlight: true,
    },
    {
      name: 'Sync History',
      href: '/history',
      icon: History,
      description: 'View past sync operations',
    },
    {
      name: 'Activity',
      href: '/activity',
      icon: Activity,
      description: 'Real-time sync progress',
    },
  ];

  const bottomItems = [
    {
      name: 'Settings',
      href: '/settings',
      icon: Settings,
    },
    {
      name: 'Help',
      href: '/help',
      icon: HelpCircle,
    },
  ];

  const isActivePath = (href) => {
    if (href === '/') {
      return location.pathname === '/';
    }
    return location.pathname.startsWith(href);
  };

  const NavItem = ({ item, className = '' }) => {
    const Icon = item.icon;
    const isActive = isActivePath(item.href);

    return (
      <Link
        to={item.href}
        className={`group relative flex items-center gap-3 px-3 py-2 rounded-lg transition-all duration-200 ${
          isActive
            ? 'bg-primary text-white'
            : 'text-secondary hover:text-primary hover:bg-tertiary'
        } ${className}`}
      >
        {/* Active indicator */}
        {isActive && (
          <motion.div
            layoutId="sidebar-active"
            className="absolute left-0 top-0 bottom-0 w-1 bg-white rounded-r"
            transition={{ type: 'spring', stiffness: 300, damping: 30 }}
          />
        )}

        <Icon className={`w-5 h-5 ${isActive ? 'text-white' : 'text-secondary group-hover:text-primary'}`} />
        
        <div className="flex-1">
          <div className={`text-sm font-medium ${isActive ? 'text-white' : 'text-primary'}`}>
            {item.name}
          </div>
          {item.description && (
            <div className={`text-xs ${isActive ? 'text-gray-200' : 'text-muted'}`}>
              {item.description}
            </div>
          )}
        </div>

        {item.highlight && !isActive && (
          <div className="w-2 h-2 bg-primary rounded-full"></div>
        )}
      </Link>
    );
  };

  return (
    <aside className="fixed left-0 top-16 bottom-0 w-64 bg-secondary border-r border-primary overflow-y-auto">
      <div className="p-4">
        {/* Navigation Items */}
        <nav className="space-y-2">
          <div className="mb-6">
            <h2 className="text-xs font-semibold text-muted uppercase tracking-wider mb-3">
              Navigation
            </h2>
            {navigationItems.map((item) => (
              <NavItem key={item.name} item={item} />
            ))}
          </div>

          {/* Quick Stats */}
          <div className="mb-6 p-3 bg-tertiary rounded-lg">
            <h3 className="text-sm font-medium text-primary mb-2">Quick Stats</h3>
            <div className="space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-secondary">Total Syncs</span>
                <span className="text-primary font-medium">42</span>
              </div>
              <div className="flex justify-between">
                <span className="text-secondary">Success Rate</span>
                <span className="text-success font-medium">98%</span>
              </div>
              <div className="flex justify-between">
                <span className="text-secondary">Last Sync</span>
                <span className="text-primary font-medium">2h ago</span>
              </div>
            </div>
          </div>

          {/* Service Status */}
          <div className="mb-6 p-3 bg-tertiary rounded-lg">
            <h3 className="text-sm font-medium text-primary mb-2">Services</h3>
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <div className="w-2 h-2 bg-success rounded-full"></div>
                <span className="text-xs text-secondary">Spotify</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-2 h-2 bg-success rounded-full"></div>
                <span className="text-xs text-secondary">YouTube Music</span>
              </div>
            </div>
          </div>
        </nav>

        {/* Bottom Items */}
        <div className="absolute bottom-4 left-4 right-4">
          <div className="space-y-2">
            {bottomItems.map((item) => (
              <NavItem key={item.name} item={item} />
            ))}
          </div>

          {/* Version Info */}
          <div className="mt-4 pt-4 border-t border-primary">
            <div className="text-xs text-muted text-center">
              Spotisync v1.0.0
            </div>
          </div>
        </div>
      </div>
    </aside>
  );
};

export default Sidebar;