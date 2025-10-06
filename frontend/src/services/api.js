import axios from 'axios';
import { authService } from './auth';

const API_BASE_URL = process.env.REACT_APP_API_URL || 'http://localhost:5000';

// Create axios instance
export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000, // 30 seconds
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor to add auth token
apiClient.interceptors.request.use(
  (config) => {
    const token = authService.getToken();
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Response interceptor for error handling and token refresh
apiClient.interceptors.response.use(
  (response) => {
    return response;
  },
  async (error) => {
    const originalRequest = error.config;

    // Handle 401 unauthorized errors
    if (error.response?.status === 401 && !originalRequest._retry) {
      originalRequest._retry = true;

      try {
        // Try to refresh token
        const response = await apiClient.post('/api/auth/refresh');
        const newToken = response.data.token;
        
        authService.setToken(newToken);
        apiClient.defaults.headers.common['Authorization'] = `Bearer ${newToken}`;
        originalRequest.headers.Authorization = `Bearer ${newToken}`;
        
        // Retry original request
        return apiClient(originalRequest);
      } catch (refreshError) {
        // Refresh failed, redirect to login
        authService.removeToken();
        window.location.href = '/auth/login';
        return Promise.reject(refreshError);
      }
    }

    // Handle network errors
    if (!error.response) {
      error.message = 'Network error. Please check your connection.';
    }

    return Promise.reject(error);
  }
);

// API service modules
export const authAPI = {
  // Spotify authentication
  initiateSpotifyLogin: () => apiClient.post('/api/auth/spotify/login'),
  handleSpotifyCallback: (code, state) => 
    apiClient.post('/api/auth/spotify/callback', { code, state }),
  
  // YouTube Music authentication
  validateYouTubeCredentials: (credentials) => 
    apiClient.post('/api/auth/youtube/validate', { credentials }),
  
  // General auth
  verifyToken: () => apiClient.get('/api/auth/verify'),
  refreshToken: () => apiClient.post('/api/auth/refresh'),
  logout: () => apiClient.post('/api/auth/logout'),
  getAuthStatus: () => apiClient.get('/api/auth/status'),
  
  // Service connections
  disconnectSpotify: () => apiClient.post('/api/auth/spotify/disconnect'),
  disconnectYouTube: () => apiClient.post('/api/auth/youtube/disconnect'),
};

export const playlistAPI = {
  // Get playlists
  getSpotifyPlaylists: (params = {}) => 
    apiClient.get('/api/playlists/spotify', { params }),
  getYouTubePlaylists: (params = {}) => 
    apiClient.get('/api/playlists/youtube', { params }),
  
  // Get playlist tracks
  getPlaylistTracks: (platform, playlistId, params = {}) => 
    apiClient.get(`/api/playlists/${platform}/${playlistId}/tracks`, { params }),
  
  // Create playlist
  createPlaylist: (platform, data) => 
    apiClient.post(`/api/playlists/${platform}`, data),
  
  // Update playlist
  updatePlaylist: (platform, playlistId, data) => 
    apiClient.put(`/api/playlists/${platform}/${playlistId}`, data),
};

export const syncService = {
  // Generate sync preview
  generatePreview: (data) => apiClient.post('/api/sync/preview', data),
  
  // Execute sync
  executeSync: (sessionId, approvedMatches) => 
    apiClient.post('/api/sync/execute', { sessionId, approvedMatches }),
  
  // Get sync status
  getSyncStatus: (sessionId) => apiClient.get(`/api/sync/status/${sessionId}`),
  
  // Manual match operations
  submitManualMatch: (data) => apiClient.post('/api/sync/manual-match', data),
  
  // Sync history
  getSyncHistory: (params = {}) => apiClient.get('/api/sync/history', { params }),
  
  // Cancel sync
  cancelSync: (sessionId) => apiClient.delete(`/api/sync/${sessionId}`),
  
  // Get sync session details
  getSyncSession: (sessionId) => apiClient.get(`/api/sync/session/${sessionId}`),
};

export const searchAPI = {
  // Search tracks
  searchSpotify: (query, params = {}) => 
    apiClient.post('/api/search/spotify', { query, ...params }),
  searchYouTube: (query, params = {}) => 
    apiClient.post('/api/search/youtube', { query, ...params }),
  
  // Get search suggestions
  getSearchSuggestions: (query) => 
    apiClient.get(`/api/search/suggestions/${encodeURIComponent(query)}`),
  
  // Advanced search
  advancedSearch: (platform, filters) => 
    apiClient.post(`/api/search/${platform}/advanced`, filters),
};

export const userAPI = {
  // Profile management
  getProfile: () => apiClient.get('/api/user/profile'),
  updateProfile: (data) => apiClient.put('/api/user/profile', data),
  
  // Settings
  getSettings: () => apiClient.get('/api/user/settings'),
  updateSettings: (settings) => apiClient.put('/api/user/settings', settings),
  
  // Statistics
  getUserStatistics: () => apiClient.get('/api/user/statistics'),
  
  // Usage data
  getUsageData: (timeframe) => 
    apiClient.get('/api/user/usage', { params: { timeframe } }),
};

export const healthAPI = {
  // Health checks
  checkAPIHealth: () => apiClient.get('/api/health'),
  checkServiceHealth: (service) => apiClient.get(`/api/health/${service}`),
  
  // System status
  getSystemStatus: () => apiClient.get('/api/health/system'),
};

// Utility functions
export const createFormData = (data) => {
  const formData = new FormData();
  Object.keys(data).forEach(key => {
    if (data[key] !== null && data[key] !== undefined) {
      if (Array.isArray(data[key])) {
        data[key].forEach(item => formData.append(key, item));
      } else {
        formData.append(key, data[key]);
      }
    }
  });
  return formData;
};

export const downloadFile = async (url, filename) => {
  try {
    const response = await apiClient.get(url, {
      responseType: 'blob',
    });
    
    const blob = new Blob([response.data]);
    const downloadUrl = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = downloadUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.URL.revokeObjectURL(downloadUrl);
    
    return { success: true };
  } catch (error) {
    console.error('File download failed:', error);
    return { success: false, error: error.message };
  }
};

export const uploadFile = async (endpoint, file, onProgress = null) => {
  try {
    const formData = new FormData();
    formData.append('file', file);
    
    const config = {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    };
    
    if (onProgress) {
      config.onUploadProgress = (progressEvent) => {
        const percentCompleted = Math.round(
          (progressEvent.loaded * 100) / progressEvent.total
        );
        onProgress(percentCompleted);
      };
    }
    
    const response = await apiClient.post(endpoint, formData, config);
    return { success: true, data: response.data };
  } catch (error) {
    console.error('File upload failed:', error);
    return { success: false, error: error.message };
  }
};

// Export default client
export default apiClient;