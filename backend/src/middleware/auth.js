const jwt = require('jsonwebtoken');
const { logger } = require('../utils/logger');
const config = require('../config/config');

// Generate JWT tokens
const generateTokens = (user) => {
  const payload = {
    userId: user.id,
    email: user.spotify_email || user.email,
    iat: Math.floor(Date.now() / 1000)
  };

  const accessToken = jwt.sign(payload, config.JWT_SECRET, {
    expiresIn: config.JWT_EXPIRES_IN
  });

  const refreshToken = jwt.sign(payload, config.JWT_SECRET, {
    expiresIn: config.JWT_REFRESH_EXPIRES_IN
  });

  return { accessToken, refreshToken };
};

// Authenticate JWT token middleware
const authenticateToken = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1]; // Bearer TOKEN

  if (!token) {
    return res.status(401).json({
      success: false,
      error: 'Access token required'
    });
  }

  jwt.verify(token, config.JWT_SECRET, (err, decoded) => {
    if (err) {
      logger.warn('Invalid token attempt', { 
        ip: req.ip,
        userAgent: req.get('User-Agent'),
        error: err.message 
      });

      if (err.name === 'TokenExpiredError') {
        return res.status(401).json({
          success: false,
          error: 'Token expired',
          code: 'TOKEN_EXPIRED'
        });
      }

      return res.status(403).json({
        success: false,
        error: 'Invalid token'
      });
    }

    req.user = decoded;
    next();
  });
};

// Optional authentication (for public/private hybrid endpoints)
const optionalAuth = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    req.user = null;
    return next();
  }

  jwt.verify(token, config.JWT_SECRET, (err, decoded) => {
    if (err) {
      req.user = null;
    } else {
      req.user = decoded;
    }
    next();
  });
};

// Socket.IO authentication middleware
const authenticateSocket = (socket, next) => {
  try {
    const token = socket.handshake.auth.token;

    if (!token) {
      logger.warn('Socket connection without token', { 
        socketId: socket.id,
        ip: socket.handshake.address 
      });
      return next(new Error('Authentication token required'));
    }

    jwt.verify(token, config.JWT_SECRET, (err, decoded) => {
      if (err) {
        logger.warn('Invalid socket token', { 
          socketId: socket.id,
          ip: socket.handshake.address,
          error: err.message 
        });
        return next(new Error('Invalid authentication token'));
      }

      socket.userId = decoded.userId;
      socket.userEmail = decoded.email;
      next();
    });

  } catch (error) {
    logger.error('Socket authentication error:', error);
    next(new Error('Authentication failed'));
  }
};

// Check if user has required permissions
const requirePermissions = (permissions) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        error: 'Authentication required'
      });
    }

    // For now, all authenticated users have all permissions
    // This can be extended later for role-based access control
    next();
  };
};

// Check service connections
const requireSpotifyConnection = async (req, res, next) => {
  try {
    const User = require('../models/User');
    const user = await User.findById(req.user.id);

    if (!user || !user.spotify_connected) {
      return res.status(400).json({
        success: false,
        error: 'Spotify account not connected',
        code: 'SPOTIFY_NOT_CONNECTED'
      });
    }

    req.spotifyUser = user;
    next();
  } catch (error) {
    logger.error('Error checking Spotify connection:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to verify Spotify connection'
    });
  }
};

const requireYouTubeConnection = async (req, res, next) => {
  try {
    const User = require('../models/User');
    const user = await User.findById(req.user.id);

    if (!user || !user.youtube_connected) {
      return res.status(400).json({
        success: false,
        error: 'YouTube Music account not connected',
        code: 'YOUTUBE_NOT_CONNECTED'
      });
    }

    req.youtubeUser = user;
    next();
  } catch (error) {
    logger.error('Error checking YouTube connection:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to verify YouTube Music connection'
    });
  }
};

// Rate limiting for authenticated users
const createUserRateLimit = (windowMs, max, message) => {
  const requests = new Map();

  return (req, res, next) => {
    if (!req.user) {
      return next();
    }

    const userId = req.user.userId;
    const now = Date.now();
    const windowStart = now - windowMs;

    // Clean old entries
    if (requests.has(userId)) {
      const userRequests = requests.get(userId);
      const validRequests = userRequests.filter(timestamp => timestamp > windowStart);
      requests.set(userId, validRequests);
    }

    // Check rate limit
    const userRequests = requests.get(userId) || [];
    if (userRequests.length >= max) {
      logger.warn('User rate limit exceeded', { 
        userId,
        requestCount: userRequests.length,
        limit: max 
      });
      
      return res.status(429).json({
        success: false,
        error: message || 'Too many requests'
      });
    }

    // Add current request
    userRequests.push(now);
    requests.set(userId, userRequests);

    next();
  };
};

// Verify admin access (for future use)
const requireAdmin = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({
      success: false,
      error: 'Authentication required'
    });
  }

  // Check if user is admin (this would be based on user role in database)
  // For now, we'll check against a list of admin emails
  const adminEmails = (process.env.ADMIN_EMAILS || '').split(',');
  
  if (!adminEmails.includes(req.user.email)) {
    logger.warn('Unauthorized admin access attempt', { 
      userId: req.user.userId,
      email: req.user.email 
    });
    
    return res.status(403).json({
      success: false,
      error: 'Admin access required'
    });
  }

  next();
};

// Session validation
const validateSession = async (req, res, next) => {
  try {
    if (!req.user) {
      return next();
    }

    const User = require('../models/User');
    const user = await User.findById(req.user.userId);

    if (!user) {
      return res.status(401).json({
        success: false,
        error: 'User session invalid'
      });
    }

    // Check if user account is active
    if (user.status === 'suspended' || user.status === 'deleted') {
      return res.status(401).json({
        success: false,
        error: 'Account suspended or deleted'
      });
    }

    // Update last activity
    await User.update(user.id, { last_activity: new Date() });

    req.userRecord = user;
    next();

  } catch (error) {
    logger.error('Session validation error:', error);
    res.status(500).json({
      success: false,
      error: 'Session validation failed'
    });
  }
};

module.exports = {
  generateTokens,
  authenticateToken,
  optionalAuth,
  authenticateSocket,
  requirePermissions,
  requireSpotifyConnection,
  requireYouTubeConnection,
  createUserRateLimit,
  requireAdmin,
  validateSession
};