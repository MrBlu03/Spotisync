import React, { createContext, useContext, useReducer, useEffect } from 'react';
import { authService } from '../services/auth';
import { apiClient } from '../services/api';

const AuthContext = createContext();

const initialState = {
  user: null,
  token: null,
  isAuthenticated: false,
  loading: true,
  spotifyConnected: false,
  youtubeConnected: false,
};

const authReducer = (state, action) => {
  switch (action.type) {
    case 'SET_LOADING':
      return {
        ...state,
        loading: action.payload,
      };

    case 'LOGIN_SUCCESS':
      return {
        ...state,
        user: action.payload.user,
        token: action.payload.token,
        isAuthenticated: true,
        loading: false,
      };

    case 'LOGOUT':
      return {
        ...initialState,
        loading: false,
      };

    case 'UPDATE_USER':
      return {
        ...state,
        user: { ...state.user, ...action.payload },
      };

    case 'SET_SPOTIFY_CONNECTION':
      return {
        ...state,
        spotifyConnected: action.payload,
      };

    case 'SET_YOUTUBE_CONNECTION':
      return {
        ...state,
        youtubeConnected: action.payload,
      };

    case 'REFRESH_TOKEN_SUCCESS':
      return {
        ...state,
        token: action.payload.token,
      };

    case 'AUTH_ERROR':
      return {
        ...initialState,
        loading: false,
      };

    default:
      return state;
  }
};

export const AuthProvider = ({ children }) => {
  const [state, dispatch] = useReducer(authReducer, initialState);

  // Initialize auth state from localStorage
  useEffect(() => {
    const initializeAuth = async () => {
      try {
        const token = authService.getToken();
        if (token) {
          // Set token in API client
          apiClient.defaults.headers.common['Authorization'] = `Bearer ${token}`;
          
          // Verify token and get user info
          const response = await apiClient.get('/api/auth/verify');
          dispatch({
            type: 'LOGIN_SUCCESS',
            payload: {
              user: response.data.user,
              token: token,
            },
          });

          // Check service connections
          await checkServiceConnections();
        } else {
          dispatch({ type: 'SET_LOADING', payload: false });
        }
      } catch (error) {
        console.error('Auth initialization failed:', error);
        authService.removeToken();
        dispatch({ type: 'AUTH_ERROR' });
      }
    };

    initializeAuth();
  }, []);

  const checkServiceConnections = async () => {
    try {
      const response = await apiClient.get('/api/auth/status');
      dispatch({
        type: 'SET_SPOTIFY_CONNECTION',
        payload: response.data.spotifyConnected,
      });
      dispatch({
        type: 'SET_YOUTUBE_CONNECTION',
        payload: response.data.youtubeConnected,
      });
    } catch (error) {
      console.error('Failed to check service connections:', error);
    }
  };

  const login = async (token, user) => {
    try {
      // Store token
      authService.setToken(token);
      
      // Set token in API client
      apiClient.defaults.headers.common['Authorization'] = `Bearer ${token}`;
      
      dispatch({
        type: 'LOGIN_SUCCESS',
        payload: { user, token },
      });

      // Check service connections
      await checkServiceConnections();

      return { success: true };
    } catch (error) {
      console.error('Login failed:', error);
      return { success: false, error: error.message };
    }
  };

  const logout = async () => {
    try {
      // Call logout endpoint
      await apiClient.post('/api/auth/logout');
    } catch (error) {
      console.error('Logout API call failed:', error);
    } finally {
      // Clear local storage and state regardless of API call result
      authService.removeToken();
      delete apiClient.defaults.headers.common['Authorization'];
      dispatch({ type: 'LOGOUT' });
    }
  };

  const connectSpotify = async () => {
    try {
      const response = await apiClient.post('/api/auth/spotify/connect');
      if (response.data.authUrl) {
        window.location.href = response.data.authUrl;
        return { success: true };
      }
      return { success: false, error: 'No auth URL received' };
    } catch (error) {
      console.error('Spotify connection failed:', error);
      return { success: false, error: error.message };
    }
  };

  const connectYoutube = async (credentials) => {
    try {
      const response = await apiClient.post('/api/auth/youtube/validate', {
        credentials,
      });
      
      if (response.data.success) {
        dispatch({ type: 'SET_YOUTUBE_CONNECTION', payload: true });
        return { success: true, userInfo: response.data.userInfo };
      }
      
      return { success: false, error: response.data.error };
    } catch (error) {
      console.error('YouTube connection failed:', error);
      return { 
        success: false, 
        error: error.response?.data?.error || error.message 
      };
    }
  };

  const disconnectService = async (service) => {
    try {
      await apiClient.post(`/api/auth/${service}/disconnect`);
      
      if (service === 'spotify') {
        dispatch({ type: 'SET_SPOTIFY_CONNECTION', payload: false });
      } else if (service === 'youtube') {
        dispatch({ type: 'SET_YOUTUBE_CONNECTION', payload: false });
      }
      
      return { success: true };
    } catch (error) {
      console.error(`${service} disconnection failed:`, error);
      return { success: false, error: error.message };
    }
  };

  const refreshToken = async () => {
    try {
      const response = await apiClient.post('/api/auth/refresh');
      const newToken = response.data.token;
      
      authService.setToken(newToken);
      apiClient.defaults.headers.common['Authorization'] = `Bearer ${newToken}`;
      
      dispatch({
        type: 'REFRESH_TOKEN_SUCCESS',
        payload: { token: newToken },
      });
      
      return { success: true, token: newToken };
    } catch (error) {
      console.error('Token refresh failed:', error);
      await logout(); // Force logout on refresh failure
      return { success: false, error: error.message };
    }
  };

  const updateUserProfile = async (updates) => {
    try {
      const response = await apiClient.put('/api/user/profile', updates);
      dispatch({
        type: 'UPDATE_USER',
        payload: response.data.user,
      });
      return { success: true, user: response.data.user };
    } catch (error) {
      console.error('Profile update failed:', error);
      return { success: false, error: error.message };
    }
  };

  const value = {
    // State
    ...state,
    
    // Actions
    login,
    logout,
    connectSpotify,
    connectYoutube,
    disconnectService,
    refreshToken,
    updateUserProfile,
    checkServiceConnections,
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuthContext = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuthContext must be used within an AuthProvider');
  }
  return context;
};