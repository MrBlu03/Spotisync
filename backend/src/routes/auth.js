const express = require('express');
const rateLimit = require('express-rate-limit');
const { body, validationResult } = require('express-validator');
const SpotifyWebApi = require('spotify-web-api-node');
const axios = require('axios');
const { v4: uuidv4 } = require('uuid');

const config = require('../config/config');
const { logger } = require('../utils/logger');
const { authenticateToken, generateTokens } = require('../middleware/auth');
const { encrypt, decrypt } = require('../utils/encryption');
const User = require('../models/User');
const { validateYouTubeCredentials } = require('../services/youtubeService');

const router = express.Router();

// Rate limiting for auth routes
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 5, // limit each IP to 5 requests per windowMs
  message: { error: 'Too many authentication attempts, please try again later' },
  standardHeaders: true,
  legacyHeaders: false,
});

// Spotify API setup
const spotifyApi = new SpotifyWebApi({
  clientId: config.SPOTIFY_CLIENT_ID,
  clientSecret: config.SPOTIFY_CLIENT_SECRET,
  redirectUri: config.SPOTIFY_REDIRECT_URI
});

// Spotify OAuth initiation
router.post('/spotify/login', authLimiter, async (req, res) => {
  try {
    // Generate state for CSRF protection
    const state = uuidv4();
    
    // Store state in session or cache (you might want to use Redis)
    req.session = req.session || {};
    req.session.oauth_state = state;
    
    const scopes = config.SPOTIFY_SCOPES;
    const showDialog = true; // Force approval dialog
    
    const authURL = spotifyApi.createAuthorizeURL(scopes, state, showDialog);
    
    logger.info('Spotify OAuth URL generated', { 
      ip: req.ip,
      userAgent: req.get('User-Agent'),
      state: state.substring(0, 8) + '...' // Log partial state for debugging
    });
    
    res.json({ 
      success: true,
      authUrl: authURL,
      state: state
    });
    
  } catch (error) {
    logger.error('Failed to generate Spotify auth URL:', error);
    res.status(500).json({ 
      success: false,
      error: 'Failed to initiate Spotify authentication' 
    });
  }
});

// Spotify OAuth callback
router.post('/spotify/callback', [
  authLimiter,
  body('code').notEmpty().withMessage('Authorization code is required'),
  body('state').notEmpty().withMessage('State parameter is required')
], async (req, res) => {
  try {
    // Validate request
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        error: 'Invalid request parameters',
        details: errors.array()
      });
    }
    
    const { code, state } = req.body;
    
    // Verify state parameter (CSRF protection)
    if (!req.session?.oauth_state || req.session.oauth_state !== state) {
      logger.warn('Invalid OAuth state parameter', { 
        ip: req.ip,
        providedState: state?.substring(0, 8) + '...',
        expectedState: req.session?.oauth_state?.substring(0, 8) + '...'
      });
      return res.status(400).json({
        success: false,
        error: 'Invalid state parameter'
      });
    }
    
    // Clear state from session
    delete req.session.oauth_state;
    
    // Exchange code for tokens
    const tokenData = await spotifyApi.authorizationCodeGrant(code);
    const { access_token, refresh_token, expires_in } = tokenData.body;
    
    // Set access token to get user info
    spotifyApi.setAccessToken(access_token);
    const userProfile = await spotifyApi.getMe();
    
    const spotifyUser = userProfile.body;
    
    // Encrypt tokens before storing
    const encryptedTokens = encrypt(JSON.stringify({
      access_token,
      refresh_token,
      expires_in,
      obtained_at: Date.now()
    }));
    
    // Find or create user
    let user = await User.findBySpotifyId(spotifyUser.id);
    
    if (user) {
      // Update existing user
      user = await User.update(user.id, {
        spotify_display_name: spotifyUser.display_name,
        spotify_email: spotifyUser.email,
        spotify_tokens: encryptedTokens,
        spotify_connected: true,
        last_login: new Date()
      });
    } else {
      // Create new user
      user = await User.create({
        id: uuidv4(),
        spotify_user_id: spotifyUser.id,
        spotify_display_name: spotifyUser.display_name,
        spotify_email: spotifyUser.email,
        spotify_tokens: encryptedTokens,
        spotify_connected: true,
        created_at: new Date(),
        last_login: new Date()
      });
    }
    
    // Generate JWT tokens
    const tokens = generateTokens(user);
    
    logger.info('Spotify authentication successful', {
      userId: user.id,
      spotifyId: spotifyUser.id,
      email: spotifyUser.email
    });
    
    res.json({
      success: true,
      token: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      user: {
        id: user.id,
        spotify_id: spotifyUser.id,
        display_name: spotifyUser.display_name,
        email: spotifyUser.email,
        image: spotifyUser.images?.[0]?.url,
        country: spotifyUser.country,
        product: spotifyUser.product
      }
    });
    
  } catch (error) {
    logger.error('Spotify OAuth callback failed:', error);
    
    // Handle specific Spotify API errors
    if (error.statusCode === 400) {
      return res.status(400).json({
        success: false,
        error: 'Invalid authorization code or expired'
      });
    }
    
    res.status(500).json({
      success: false,
      error: 'Authentication failed'
    });
  }
});

// YouTube Music credential validation
router.post('/youtube/validate', [
  authenticateToken,
  body('credentials').notEmpty().withMessage('Credentials are required')
], async (req, res) => {
  try {
    // Validate request
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        error: 'Invalid request parameters',
        details: errors.array()
      });
    }
    
    const { credentials } = req.body;
    const userId = req.user.id;
    
    logger.info('Validating YouTube Music credentials', { userId });
    
    // Validate credentials with Python service
    const validationResult = await validateYouTubeCredentials(credentials);
    
    if (validationResult.success) {
      // Encrypt and store credentials
      const encryptedCredentials = encrypt(credentials);
      
      // Update user with YouTube credentials
      const user = await User.update(userId, {
        youtube_credentials: encryptedCredentials,
        youtube_connected: true,
        youtube_user_info: validationResult.userInfo
      });
      
      logger.info('YouTube Music credentials validated and stored', { 
        userId,
        userInfo: validationResult.userInfo 
      });
      
      res.json({
        success: true,
        userInfo: validationResult.userInfo
      });
    } else {
      logger.warn('YouTube Music credential validation failed', { 
        userId,
        error: validationResult.error 
      });
      
      res.status(400).json({
        success: false,
        error: validationResult.error
      });
    }
    
  } catch (error) {
    logger.error('YouTube credential validation error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to validate YouTube Music credentials'
    });
  }
});

// Token refresh
router.post('/refresh', [
  body('refreshToken').notEmpty().withMessage('Refresh token is required')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        error: 'Invalid request parameters',
        details: errors.array()
      });
    }
    
    const { refreshToken } = req.body;
    
    // Verify refresh token and get user
    const decoded = jwt.verify(refreshToken, config.JWT_SECRET);
    const user = await User.findById(decoded.userId);
    
    if (!user) {
      return res.status(401).json({
        success: false,
        error: 'Invalid refresh token'
      });
    }
    
    // Generate new tokens
    const tokens = generateTokens(user);
    
    logger.info('Token refreshed successfully', { userId: user.id });
    
    res.json({
      success: true,
      token: tokens.accessToken,
      refreshToken: tokens.refreshToken
    });
    
  } catch (error) {
    logger.error('Token refresh failed:', error);
    res.status(401).json({
      success: false,
      error: 'Invalid refresh token'
    });
  }
});

// Verify token
router.get('/verify', authenticateToken, async (req, res) => {
  try {
    const user = await User.findById(req.user.id);
    
    if (!user) {
      return res.status(401).json({
        success: false,
        error: 'User not found'
      });
    }
    
    res.json({
      success: true,
      user: {
        id: user.id,
        spotify_id: user.spotify_user_id,
        youtube_id: user.youtube_user_id,
        display_name: user.spotify_display_name,
        email: user.spotify_email,
        spotify_connected: user.spotify_connected,
        youtube_connected: user.youtube_connected,
        created_at: user.created_at,
        last_login: user.last_login
      }
    });
    
  } catch (error) {
    logger.error('Token verification failed:', error);
    res.status(500).json({
      success: false,
      error: 'Token verification failed'
    });
  }
});

// Get auth status
router.get('/status', authenticateToken, async (req, res) => {
  try {
    const user = await User.findById(req.user.id);
    
    if (!user) {
      return res.status(401).json({
        success: false,
        error: 'User not found'
      });
    }
    
    res.json({
      success: true,
      spotifyConnected: user.spotify_connected,
      youtubeConnected: user.youtube_connected,
      user: {
        id: user.id,
        display_name: user.spotify_display_name,
        email: user.spotify_email
      }
    });
    
  } catch (error) {
    logger.error('Failed to get auth status:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get authentication status'
    });
  }
});

// Disconnect Spotify
router.post('/spotify/disconnect', authenticateToken, async (req, res) => {
  try {
    const userId = req.user.id;
    
    // Update user to remove Spotify connection
    await User.update(userId, {
      spotify_tokens: null,
      spotify_connected: false
    });
    
    logger.info('Spotify disconnected', { userId });
    
    res.json({
      success: true,
      message: 'Spotify account disconnected'
    });
    
  } catch (error) {
    logger.error('Failed to disconnect Spotify:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to disconnect Spotify'
    });
  }
});

// Disconnect YouTube Music
router.post('/youtube/disconnect', authenticateToken, async (req, res) => {
  try {
    const userId = req.user.id;
    
    // Update user to remove YouTube connection
    await User.update(userId, {
      youtube_credentials: null,
      youtube_connected: false,
      youtube_user_info: null
    });
    
    logger.info('YouTube Music disconnected', { userId });
    
    res.json({
      success: true,
      message: 'YouTube Music account disconnected'
    });
    
  } catch (error) {
    logger.error('Failed to disconnect YouTube Music:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to disconnect YouTube Music'
    });
  }
});

// Logout
router.post('/logout', authenticateToken, async (req, res) => {
  try {
    const userId = req.user.id;
    
    // Update last logout time
    await User.update(userId, {
      last_logout: new Date()
    });
    
    logger.info('User logged out', { userId });
    
    res.json({
      success: true,
      message: 'Logged out successfully'
    });
    
  } catch (error) {
    logger.error('Logout failed:', error);
    res.status(500).json({
      success: false,
      error: 'Logout failed'
    });
  }
});

module.exports = router;