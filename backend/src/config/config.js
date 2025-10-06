const config = {
  // Environment
  NODE_ENV: process.env.NODE_ENV || 'development',
  PORT: parseInt(process.env.PORT, 10) || 5000,
  
  // URLs
  FRONTEND_URL: process.env.FRONTEND_URL || 'http://localhost:3000',
  PYTHON_SERVICE_URL: process.env.PYTHON_SERVICE_URL || 'http://localhost:8000',
  
  // Database
  DATABASE_URL: process.env.DATABASE_URL || 'postgresql://spotisync_user:spotisync_pass@localhost:5432/spotisync_dev',
  
  // Redis
  REDIS_URL: process.env.REDIS_URL || 'redis://localhost:6379',
  
  // JWT
  JWT_SECRET: process.env.JWT_SECRET || 'dev_jwt_secret_change_in_production',
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || '24h',
  JWT_REFRESH_EXPIRES_IN: process.env.JWT_REFRESH_EXPIRES_IN || '7d',
  
  // Spotify API
  SPOTIFY_CLIENT_ID: process.env.SPOTIFY_CLIENT_ID,
  SPOTIFY_CLIENT_SECRET: process.env.SPOTIFY_CLIENT_SECRET,
  SPOTIFY_REDIRECT_URI: process.env.SPOTIFY_REDIRECT_URI || 'http://localhost:3000/auth/spotify/callback',
  
  // Rate Limiting
  RATE_LIMIT_WINDOW_MS: 15 * 60 * 1000, // 15 minutes
  RATE_LIMIT_MAX_REQUESTS: 1000,
  RATE_LIMIT_AUTH_MAX: parseInt(process.env.RATE_LIMIT_AUTH, 10) || 5,
  RATE_LIMIT_SYNC_MAX: parseInt(process.env.RATE_LIMIT_SYNC, 10) || 10,
  RATE_LIMIT_SEARCH_MAX: parseInt(process.env.RATE_LIMIT_SEARCH, 10) || 100,
  
  // Sync Configuration
  DEFAULT_SEARCH_LIMIT: parseInt(process.env.DEFAULT_SEARCH_LIMIT, 10) || 10,
  SPOTIFY_SEARCH_DELAY: parseInt(process.env.SPOTIFY_SEARCH_DELAY, 10) || 100,
  YOUTUBE_SEARCH_DELAY: parseInt(process.env.YOUTUBE_SEARCH_DELAY, 10) || 250,
  MAX_CONCURRENT_SYNCS: parseInt(process.env.MAX_CONCURRENT_SYNCS, 10) || 5,
  SYNC_TIMEOUT_MS: parseInt(process.env.SYNC_TIMEOUT_MS, 10) || 300000, // 5 minutes
  
  // Security
  BCRYPT_ROUNDS: parseInt(process.env.BCRYPT_ROUNDS, 10) || 12,
  SESSION_TIMEOUT: process.env.SESSION_TIMEOUT || '24h',
  ENCRYPTION_KEY: process.env.ENCRYPTION_KEY || 'dev_encryption_key_change_in_production',
  
  // Logging
  LOG_LEVEL: process.env.LOG_LEVEL || 'info',
  LOG_FILE: process.env.LOG_FILE || 'spotisync.log',
  LOG_MAX_SIZE: process.env.LOG_MAX_SIZE || '10m',
  LOG_MAX_FILES: parseInt(process.env.LOG_MAX_FILES, 10) || 5,
  
  // File Upload
  UPLOAD_MAX_SIZE: parseInt(process.env.UPLOAD_MAX_SIZE, 10) || 10 * 1024 * 1024, // 10MB
  UPLOAD_ALLOWED_TYPES: (process.env.UPLOAD_ALLOWED_TYPES || 'image/jpeg,image/png,text/plain').split(','),
  
  // Cache
  CACHE_TTL: parseInt(process.env.CACHE_TTL, 10) || 300, // 5 minutes
  CACHE_MAX_KEYS: parseInt(process.env.CACHE_MAX_KEYS, 10) || 1000,
  
  // External Services
  EXTERNAL_REQUEST_TIMEOUT: parseInt(process.env.EXTERNAL_REQUEST_TIMEOUT, 10) || 30000, // 30 seconds
  EXTERNAL_REQUEST_RETRIES: parseInt(process.env.EXTERNAL_REQUEST_RETRIES, 10) || 3,
  
  // WebSocket
  WS_PING_INTERVAL: parseInt(process.env.WS_PING_INTERVAL, 10) || 25000, // 25 seconds
  WS_PING_TIMEOUT: parseInt(process.env.WS_PING_TIMEOUT, 10) || 60000, // 60 seconds
  
  // Development
  ENABLE_CORS: process.env.ENABLE_CORS !== 'false',
  ENABLE_COMPRESSION: process.env.ENABLE_COMPRESSION !== 'false',
  ENABLE_RATE_LIMITING: process.env.ENABLE_RATE_LIMITING !== 'false',
  
  // Features
  FEATURES: {
    SPOTIFY_SYNC: process.env.FEATURE_SPOTIFY_SYNC !== 'false',
    YOUTUBE_SYNC: process.env.FEATURE_YOUTUBE_SYNC !== 'false',
    MANUAL_MATCHING: process.env.FEATURE_MANUAL_MATCHING !== 'false',
    BATCH_OPERATIONS: process.env.FEATURE_BATCH_OPERATIONS !== 'false',
    ANALYTICS: process.env.FEATURE_ANALYTICS !== 'false',
  },
};

// Validation
const requiredEnvVars = ['JWT_SECRET'];

if (config.NODE_ENV === 'production') {
  requiredEnvVars.push(
    'DATABASE_URL',
    'SPOTIFY_CLIENT_ID',
    'SPOTIFY_CLIENT_SECRET',
    'ENCRYPTION_KEY'
  );
}

const missingEnvVars = requiredEnvVars.filter(varName => !process.env[varName]);

if (missingEnvVars.length > 0) {
  console.error('Missing required environment variables:', missingEnvVars);
  if (config.NODE_ENV === 'production') {
    process.exit(1);
  }
}

// Spotify scopes
config.SPOTIFY_SCOPES = [
  'playlist-read-private',
  'playlist-read-collaborative',
  'playlist-modify-public',
  'playlist-modify-private',
  'user-library-read',
  'user-read-private',
  'user-read-email'
];

// YouTube Music required cookies
config.YOUTUBE_REQUIRED_COOKIES = [
  '__Secure-3PAPISID',
  '__Secure-3PSID',
  'HSID',
  'SSID',
  'APISID',
  'SID'
];

// Confidence levels for matching
config.CONFIDENCE_LEVELS = {
  PERFECT: 'perfect',
  GOOD: 'good',
  PARTIAL: 'partial',
  POOR: 'poor'
};

// Sync statuses
config.SYNC_STATUSES = {
  PREVIEW: 'preview',
  IN_PROGRESS: 'in_progress',
  COMPLETED: 'completed',
  FAILED: 'failed',
  CANCELLED: 'cancelled'
};

// Match statuses
config.MATCH_STATUSES = {
  PENDING: 'pending',
  APPROVED: 'approved',
  REJECTED: 'rejected',
  SYNCED: 'synced',
  FAILED: 'failed'
};

// Export configuration
module.exports = config;