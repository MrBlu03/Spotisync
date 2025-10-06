const express = require('express');
const router = express.Router();
const { authenticateToken } = require('../middleware/auth');
const spotifyService = require('../services/spotifyService');
const { logger } = require('../utils/logger');
const { sanitizeForLogging } = require('../utils/encryption');

router.get('/spotify/tracks', authenticateToken, async (req, res) => {
  try {
    const { q, limit = 20, offset = 0 } = req.query;

    if (!q) {
      return res.status(400).json({
        error: 'Query required',
        message: 'Please provide a search query (q parameter)'
      });
    }

    if (!req.user.spotify_connected) {
      return res.status(400).json({ 
        error: 'Spotify not connected',
        message: 'Please connect your Spotify account first'
      });
    }

    const results = await spotifyService.searchTracks(
      req.user.spotify_tokens,
      q,
      { limit: parseInt(limit), offset: parseInt(offset) }
    );

    logger.info('Spotify track search completed', {
      userId: req.user.id,
      query: q,
      resultCount: results.tracks?.items?.length || 0
    });

    res.json(results);
  } catch (error) {
    logger.error('Error searching Spotify tracks:', {
      userId: req.user.id,
      query: req.query.q,
      error: error.message
    });

    if (error.message.includes('token')) {
      return res.status(401).json({
        error: 'Spotify authentication expired',
        message: 'Please reconnect your Spotify account'
      });
    }

    res.status(500).json({
      error: 'Search failed',
      message: 'An error occurred while searching for tracks'
    });
  }
});

router.get('/spotify/playlists', authenticateToken, async (req, res) => {
  try {
    const { q, limit = 20, offset = 0 } = req.query;

    if (!q) {
      return res.status(400).json({
        error: 'Query required',
        message: 'Please provide a search query (q parameter)'
      });
    }

    if (!req.user.spotify_connected) {
      return res.status(400).json({ 
        error: 'Spotify not connected',
        message: 'Please connect your Spotify account first'
      });
    }

    const results = await spotifyService.searchPlaylists(
      req.user.spotify_tokens,
      q,
      { limit: parseInt(limit), offset: parseInt(offset) }
    );

    logger.info('Spotify playlist search completed', {
      userId: req.user.id,
      query: q,
      resultCount: results.playlists?.items?.length || 0
    });

    res.json(results);
  } catch (error) {
    logger.error('Error searching Spotify playlists:', {
      userId: req.user.id,
      query: req.query.q,
      error: error.message
    });

    if (error.message.includes('token')) {
      return res.status(401).json({
        error: 'Spotify authentication expired',
        message: 'Please reconnect your Spotify account'
      });
    }

    res.status(500).json({
      error: 'Search failed',
      message: 'An error occurred while searching for playlists'
    });
  }
});

router.get('/youtube/tracks', authenticateToken, async (req, res) => {
  try {
    const { q, limit = 20 } = req.query;

    if (!q) {
      return res.status(400).json({
        error: 'Query required',
        message: 'Please provide a search query (q parameter)'
      });
    }

    if (!req.user.youtube_connected) {
      return res.status(400).json({ 
        error: 'YouTube Music not connected',
        message: 'Please connect your YouTube Music account first'
      });
    }

    const response = await fetch(`${process.env.PYTHON_SERVICE_URL}/search/tracks`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${req.user.youtube_credentials}`
      },
      body: JSON.stringify({
        query: q,
        limit: parseInt(limit)
      })
    });

    if (!response.ok) {
      if (response.status === 401) {
        return res.status(401).json({
          error: 'YouTube Music authentication expired',
          message: 'Please reconnect your YouTube Music account'
        });
      }
      throw new Error(`YouTube service error: ${response.status}`);
    }

    const results = await response.json();

    logger.info('YouTube Music track search completed', {
      userId: req.user.id,
      query: q,
      resultCount: results.length || 0
    });

    res.json({ tracks: results });
  } catch (error) {
    logger.error('Error searching YouTube Music tracks:', {
      userId: req.user.id,
      query: req.query.q,
      error: error.message
    });

    if (error.message.includes('401') || error.message.includes('authentication')) {
      return res.status(401).json({
        error: 'YouTube Music authentication expired',
        message: 'Please reconnect your YouTube Music account'
      });
    }

    res.status(500).json({
      error: 'Search failed',
      message: 'An error occurred while searching for tracks'
    });
  }
});

router.get('/youtube/playlists', authenticateToken, async (req, res) => {
  try {
    const { q, limit = 20 } = req.query;

    if (!q) {
      return res.status(400).json({
        error: 'Query required',
        message: 'Please provide a search query (q parameter)'
      });
    }

    if (!req.user.youtube_connected) {
      return res.status(400).json({ 
        error: 'YouTube Music not connected',
        message: 'Please connect your YouTube Music account first'
      });
    }

    const response = await fetch(`${process.env.PYTHON_SERVICE_URL}/search/playlists`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${req.user.youtube_credentials}`
      },
      body: JSON.stringify({
        query: q,
        limit: parseInt(limit)
      })
    });

    if (!response.ok) {
      if (response.status === 401) {
        return res.status(401).json({
          error: 'YouTube Music authentication expired',
          message: 'Please reconnect your YouTube Music account'
        });
      }
      throw new Error(`YouTube service error: ${response.status}`);
    }

    const results = await response.json();

    logger.info('YouTube Music playlist search completed', {
      userId: req.user.id,
      query: q,
      resultCount: results.length || 0
    });

    res.json({ playlists: results });
  } catch (error) {
    logger.error('Error searching YouTube Music playlists:', {
      userId: req.user.id,
      query: req.query.q,
      error: error.message
    });

    if (error.message.includes('401') || error.message.includes('authentication')) {
      return res.status(401).json({
        error: 'YouTube Music authentication expired',
        message: 'Please reconnect your YouTube Music account'
      });
    }

    res.status(500).json({
      error: 'Search failed',
      message: 'An error occurred while searching for playlists'
    });
  }
});

router.post('/match', authenticateToken, async (req, res) => {
  try {
    const { track, target_platform } = req.body;

    if (!track || !target_platform) {
      return res.status(400).json({
        error: 'Missing required fields',
        message: 'Please provide track data and target_platform'
      });
    }

    if (!track.title || !track.artist) {
      return res.status(400).json({
        error: 'Invalid track data',
        message: 'Track must have title and artist'
      });
    }

    const supportedPlatforms = ['spotify', 'youtube'];
    if (!supportedPlatforms.includes(target_platform)) {
      return res.status(400).json({
        error: 'Unsupported platform',
        message: 'Supported platforms: spotify, youtube'
      });
    }

    let matches = [];

    if (target_platform === 'spotify') {
      if (!req.user.spotify_connected) {
        return res.status(400).json({ 
          error: 'Spotify not connected',
          message: 'Please connect your Spotify account first'
        });
      }

      matches = await spotifyService.findTrackMatches(req.user.spotify_tokens, track);
    } else if (target_platform === 'youtube') {
      if (!req.user.youtube_connected) {
        return res.status(400).json({ 
          error: 'YouTube Music not connected',
          message: 'Please connect your YouTube Music account first'
        });
      }

      const response = await fetch(`${process.env.PYTHON_SERVICE_URL}/search/match`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${req.user.youtube_credentials}`
        },
        body: JSON.stringify({ track })
      });

      if (!response.ok) {
        throw new Error(`YouTube service error: ${response.status}`);
      }

      const result = await response.json();
      matches = result.matches || [];
    }

    logger.info('Track matching completed', {
      userId: req.user.id,
      targetPlatform: target_platform,
      trackTitle: track.title,
      matchCount: matches.length
    });

    res.json({
      track,
      target_platform,
      matches,
      match_count: matches.length
    });
  } catch (error) {
    logger.error('Error matching track:', {
      userId: req.user.id,
      requestBody: sanitizeForLogging(req.body),
      error: error.message
    });

    if (error.message.includes('token') || error.message.includes('authentication')) {
      return res.status(401).json({
        error: 'Authentication expired',
        message: 'Please reconnect your account'
      });
    }

    res.status(500).json({
      error: 'Match failed',
      message: 'An error occurred while matching the track'
    });
  }
});

module.exports = router;