import Cookies from 'js-cookie';

const TOKEN_KEY = 'spotisync_token';
const USER_KEY = 'spotisync_user';
const REFRESH_TOKEN_KEY = 'spotisync_refresh_token';

class AuthService {
  constructor() {
    this.token = null;
    this.user = null;
    this.refreshToken = null;
    this.init();
  }

  init() {
    // Try to load from localStorage first, then cookies
    this.token = this.getStoredToken();
    this.user = this.getStoredUser();
    this.refreshToken = this.getStoredRefreshToken();
  }

  // Token management
  setToken(token) {
    this.token = token;
    
    // Store in both localStorage and cookies for flexibility
    localStorage.setItem(TOKEN_KEY, token);
    Cookies.set(TOKEN_KEY, token, { 
      expires: 7, // 7 days
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax'
    });
  }

  getToken() {
    return this.token || this.getStoredToken();
  }

  getStoredToken() {
    // Try localStorage first, then cookies
    return localStorage.getItem(TOKEN_KEY) || Cookies.get(TOKEN_KEY);
  }

  removeToken() {
    this.token = null;
    localStorage.removeItem(TOKEN_KEY);
    Cookies.remove(TOKEN_KEY);
  }

  // Refresh token management
  setRefreshToken(refreshToken) {
    this.refreshToken = refreshToken;
    localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken);
    Cookies.set(REFRESH_TOKEN_KEY, refreshToken, { 
      expires: 30, // 30 days
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      httpOnly: false // Note: We can't use httpOnly in frontend
    });
  }

  getRefreshToken() {
    return this.refreshToken || this.getStoredRefreshToken();
  }

  getStoredRefreshToken() {
    return localStorage.getItem(REFRESH_TOKEN_KEY) || Cookies.get(REFRESH_TOKEN_KEY);
  }

  removeRefreshToken() {
    this.refreshToken = null;
    localStorage.removeItem(REFRESH_TOKEN_KEY);
    Cookies.remove(REFRESH_TOKEN_KEY);
  }

  // User data management
  setUser(user) {
    this.user = user;
    localStorage.setItem(USER_KEY, JSON.stringify(user));
  }

  getUser() {
    return this.user || this.getStoredUser();
  }

  getStoredUser() {
    try {
      const storedUser = localStorage.getItem(USER_KEY);
      return storedUser ? JSON.parse(storedUser) : null;
    } catch (error) {
      console.error('Failed to parse stored user data:', error);
      return null;
    }
  }

  removeUser() {
    this.user = null;
    localStorage.removeItem(USER_KEY);
  }

  // Authentication state
  isAuthenticated() {
    return !!this.getToken();
  }

  // JWT token utilities
  isTokenExpired(token = null) {
    const tokenToCheck = token || this.getToken();
    if (!tokenToCheck) return true;

    try {
      const payload = JSON.parse(atob(tokenToCheck.split('.')[1]));
      const currentTime = Date.now() / 1000;
      return payload.exp < currentTime;
    } catch (error) {
      console.error('Failed to parse token:', error);
      return true;
    }
  }

  getTokenPayload(token = null) {
    const tokenToCheck = token || this.getToken();
    if (!tokenToCheck) return null;

    try {
      return JSON.parse(atob(tokenToCheck.split('.')[1]));
    } catch (error) {
      console.error('Failed to parse token payload:', error);
      return null;
    }
  }

  // OAuth state management for security
  generateState() {
    const state = Math.random().toString(36).substring(2, 15) + 
                 Math.random().toString(36).substring(2, 15);
    sessionStorage.setItem('oauth_state', state);
    return state;
  }

  verifyState(receivedState) {
    const storedState = sessionStorage.getItem('oauth_state');
    sessionStorage.removeItem('oauth_state');
    return storedState === receivedState;
  }

  // Service connection status
  setServiceConnection(service, connected) {
    const connections = this.getServiceConnections();
    connections[service] = connected;
    localStorage.setItem('service_connections', JSON.stringify(connections));
  }

  getServiceConnections() {
    try {
      const stored = localStorage.getItem('service_connections');
      return stored ? JSON.parse(stored) : {};
    } catch (error) {
      console.error('Failed to parse service connections:', error);
      return {};
    }
  }

  isServiceConnected(service) {
    const connections = this.getServiceConnections();
    return !!connections[service];
  }

  // Session management
  updateLastActivity() {
    localStorage.setItem('last_activity', Date.now().toString());
  }

  getLastActivity() {
    const lastActivity = localStorage.getItem('last_activity');
    return lastActivity ? parseInt(lastActivity, 10) : null;
  }

  isSessionExpired(timeoutMinutes = 60) {
    const lastActivity = this.getLastActivity();
    if (!lastActivity) return true;

    const timeoutMs = timeoutMinutes * 60 * 1000;
    return Date.now() - lastActivity > timeoutMs;
  }

  // Complete logout
  logout() {
    this.removeToken();
    this.removeRefreshToken();
    this.removeUser();
    localStorage.removeItem('service_connections');
    localStorage.removeItem('last_activity');
    
    // Clear all Spotisync-related data
    Object.keys(localStorage).forEach(key => {
      if (key.startsWith('spotisync_')) {
        localStorage.removeItem(key);
      }
    });

    // Clear cookies
    const cookieNames = [TOKEN_KEY, REFRESH_TOKEN_KEY];
    cookieNames.forEach(name => Cookies.remove(name));
  }

  // Security utilities
  sanitizeRedirectUrl(url) {
    try {
      const parsedUrl = new URL(url, window.location.origin);
      
      // Only allow same origin redirects
      if (parsedUrl.origin !== window.location.origin) {
        return '/';
      }
      
      return parsedUrl.pathname + parsedUrl.search;
    } catch (error) {
      console.error('Invalid redirect URL:', error);
      return '/';
    }
  }

  // Spotify OAuth helpers
  generateSpotifyAuthUrl(clientId, redirectUri, scopes = []) {
    const params = new URLSearchParams({
      response_type: 'code',
      client_id: clientId,
      scope: scopes.join(' '),
      redirect_uri: redirectUri,
      state: this.generateState(),
      show_dialog: 'true', // Force consent dialog
    });

    return `https://accounts.spotify.com/authorize?${params.toString()}`;
  }

  parseSpotifyCallback(url) {
    try {
      const urlObj = new URL(url);
      const code = urlObj.searchParams.get('code');
      const state = urlObj.searchParams.get('state');
      const error = urlObj.searchParams.get('error');

      if (error) {
        throw new Error(`Spotify OAuth error: ${error}`);
      }

      if (!code || !state) {
        throw new Error('Missing code or state parameter');
      }

      if (!this.verifyState(state)) {
        throw new Error('Invalid state parameter');
      }

      return { code, state };
    } catch (error) {
      console.error('Failed to parse Spotify callback:', error);
      throw error;
    }
  }

  // YouTube Music credential helpers
  validateYouTubeCredentials(credentialString) {
    try {
      // Basic validation of credential format
      if (!credentialString || typeof credentialString !== 'string') {
        throw new Error('Invalid credential format');
      }

      // Check if it looks like cookie data
      const cookiePattern = /[A-Za-z0-9+/=]+/;
      if (!cookiePattern.test(credentialString)) {
        throw new Error('Credentials do not appear to be valid cookie data');
      }

      return { valid: true };
    } catch (error) {
      return { valid: false, error: error.message };
    }
  }

  // Development helpers
  isDevelopment() {
    return process.env.NODE_ENV === 'development';
  }

  getDebugInfo() {
    if (!this.isDevelopment()) {
      return { error: 'Debug info only available in development' };
    }

    return {
      hasToken: !!this.getToken(),
      tokenExpired: this.isTokenExpired(),
      hasUser: !!this.getUser(),
      serviceConnections: this.getServiceConnections(),
      lastActivity: this.getLastActivity(),
      sessionExpired: this.isSessionExpired(),
    };
  }
}

// Create and export singleton instance
export const authService = new AuthService();

// Named exports for specific functions
export const {
  setToken,
  getToken,
  removeToken,
  setUser,
  getUser,
  removeUser,
  isAuthenticated,
  logout,
  generateState,
  verifyState,
} = authService;

// Default export
export default authService;