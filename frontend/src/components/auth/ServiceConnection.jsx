import React, { useState } from 'react';
import { Music, Play, Check, AlertCircle, ExternalLink, RefreshCw } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import YouTubeAuthWizard from './YouTubeAuthWizard';

const ServiceConnection = () => {
  const { user, isAuthenticated, login, disconnectService, loading } = useAuth();
  const [showYouTubeWizard, setShowYouTubeWizard] = useState(false);
  const [isDisconnecting, setIsDisconnecting] = useState({ spotify: false, youtube: false });

  const handleSpotifyConnect = () => {
    login();
  };

  const handleYouTubeConnect = () => {
    setShowYouTubeWizard(true);
  };

  const handleDisconnectService = async (service) => {
    setIsDisconnecting(prev => ({ ...prev, [service]: true }));
    try {
      await disconnectService(service);
    } finally {
      setIsDisconnecting(prev => ({ ...prev, [service]: false }));
    }
  };

  const handleYouTubeSuccess = () => {
    setShowYouTubeWizard(false);
  };

  if (!isAuthenticated) {
    return (
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
        <div className="text-center">
          <Music className="mx-auto h-12 w-12 text-gray-400 mb-4" />
          <h3 className="text-lg font-medium text-gray-900 mb-2">
            Connect Your Music Services
          </h3>
          <p className="text-gray-600 mb-6">
            Sign in to start syncing your playlists between Spotify and YouTube Music
          </p>
          <button
            onClick={handleSpotifyConnect}
            disabled={loading}
            className="inline-flex items-center space-x-2 px-6 py-3 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading && <RefreshCw size={16} className="animate-spin" />}
            <span>Get Started with Spotify</span>
          </button>
        </div>
      </div>
    );
  }

  const services = [
    {
      id: 'spotify',
      name: 'Spotify',
      icon: Music,
      color: 'green',
      connected: user?.spotify_connected,
      description: 'Access your Spotify playlists and library',
      connectAction: handleSpotifyConnect,
      features: ['Import playlists', 'Search tracks', 'Create new playlists']
    },
    {
      id: 'youtube',
      name: 'YouTube Music',
      icon: Play,
      color: 'red',
      connected: user?.youtube_connected,
      description: 'Access your YouTube Music playlists and library',
      connectAction: handleYouTubeConnect,
      features: ['Import playlists', 'Search tracks', 'Create new playlists']
    }
  ];

  return (
    <>
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
        <div className="mb-6">
          <h3 className="text-lg font-medium text-gray-900 mb-2">
            Connected Services
          </h3>
          <p className="text-gray-600 text-sm">
            Connect both services to sync playlists between them
          </p>
        </div>

        <div className="grid md:grid-cols-2 gap-6">
          {services.map((service) => {
            const Icon = service.icon;
            const isConnected = service.connected;
            const isDisconnectingThis = isDisconnecting[service.id];
            
            return (
              <div
                key={service.id}
                className={`border-2 rounded-lg p-6 transition-all ${
                  isConnected
                    ? `border-${service.color}-200 bg-${service.color}-50`
                    : 'border-gray-200 bg-gray-50'
                }`}
              >
                <div className="flex items-start justify-between mb-4">
                  <div className="flex items-center space-x-3">
                    <div
                      className={`p-2 rounded-lg ${
                        isConnected
                          ? `bg-${service.color}-100 text-${service.color}-600`
                          : 'bg-gray-200 text-gray-500'
                      }`}
                    >
                      <Icon size={24} />
                    </div>
                    <div>
                      <h4 className="text-lg font-medium text-gray-900">
                        {service.name}
                      </h4>
                      <p className="text-sm text-gray-600">
                        {service.description}
                      </p>
                    </div>
                  </div>
                  
                  {isConnected && (
                    <div className={`p-1 rounded-full bg-${service.color}-100`}>
                      <Check className={`text-${service.color}-600`} size={16} />
                    </div>
                  )}
                </div>

                <div className="mb-4">
                  <h5 className="text-sm font-medium text-gray-700 mb-2">Features:</h5>
                  <ul className="text-sm text-gray-600 space-y-1">
                    {service.features.map((feature, index) => (
                      <li key={index} className="flex items-center space-x-2">
                        <Check size={14} className="text-gray-400" />
                        <span>{feature}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {isConnected ? (
                  <div className="space-y-3">
                    <div className={`flex items-center space-x-2 text-sm text-${service.color}-700`}>
                      <Check size={16} />
                      <span>Connected and ready to use</span>
                    </div>
                    
                    <div className="flex space-x-2">
                      <button
                        onClick={() => handleDisconnectService(service.id)}
                        disabled={isDisconnectingThis}
                        className="flex-1 inline-flex items-center justify-center space-x-2 px-4 py-2 border border-gray-300 text-sm font-medium text-gray-700 bg-white rounded-lg hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        {isDisconnectingThis && <RefreshCw size={14} className="animate-spin" />}
                        <span>Disconnect</span>
                      </button>
                      
                      {service.id === 'spotify' && (
                        <button
                          onClick={() => window.open('https://open.spotify.com', '_blank')}
                          className="inline-flex items-center space-x-1 px-3 py-2 text-sm text-gray-600 hover:text-gray-800"
                        >
                          <ExternalLink size={14} />
                        </button>
                      )}
                      
                      {service.id === 'youtube' && (
                        <button
                          onClick={() => window.open('https://music.youtube.com', '_blank')}
                          className="inline-flex items-center space-x-1 px-3 py-2 text-sm text-gray-600 hover:text-gray-800"
                        >
                          <ExternalLink size={14} />
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="flex items-center space-x-2 text-sm text-gray-500">
                      <AlertCircle size={16} />
                      <span>Not connected</span>
                    </div>
                    
                    <button
                      onClick={service.connectAction}
                      disabled={loading}
                      className={`w-full inline-flex items-center justify-center space-x-2 px-4 py-2 text-sm font-medium text-white bg-${service.color}-600 rounded-lg hover:bg-${service.color}-700 disabled:opacity-50 disabled:cursor-not-allowed`}
                    >
                      {loading && <RefreshCw size={16} className="animate-spin" />}
                      <span>Connect {service.name}</span>
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {user?.spotify_connected && user?.youtube_connected && (
          <div className="mt-6 p-4 bg-green-50 border border-green-200 rounded-lg">
            <div className="flex items-center space-x-2">
              <Check className="text-green-600" size={20} />
              <div>
                <h4 className="text-green-800 font-medium">All services connected!</h4>
                <p className="text-green-700 text-sm">
                  You can now sync playlists between Spotify and YouTube Music.
                </p>
              </div>
            </div>
          </div>
        )}

        {(!user?.spotify_connected || !user?.youtube_connected) && (
          <div className="mt-6 p-4 bg-blue-50 border border-blue-200 rounded-lg">
            <div className="flex items-start space-x-2">
              <AlertCircle className="text-blue-600 mt-0.5" size={20} />
              <div>
                <h4 className="text-blue-800 font-medium">Complete your setup</h4>
                <p className="text-blue-700 text-sm">
                  Connect both services to unlock playlist syncing capabilities.
                  {!user?.spotify_connected && !user?.youtube_connected && 
                    ' Start with Spotify for the easiest setup process.'
                  }
                </p>
              </div>
            </div>
          </div>
        )}
      </div>

      <YouTubeAuthWizard
        isOpen={showYouTubeWizard}
        onClose={() => setShowYouTubeWizard(false)}
        onSuccess={handleYouTubeSuccess}
      />
    </>
  );
};

export default ServiceConnection;