const express = require('express');
const router = express.Router();
const { authenticateToken } = require('../middleware/auth');
const spotifyService = require('../services/spotifyService');
const { logger } = require('../utils/logger');
const { sanitizeForLogging } = require('../utils/encryption');

router.get('/spotify', authenticateToken, async (req, res) => {
  try {
    const { limit = 20, offset = 0 } = req.query;
    
    if (!req.user.spotify_connected) {
      return res.status(400).json({ 
        error: 'Spotify not connected',
        message: 'Please connect your Spotify account first'
      });
    }

    const playlists = await spotifyService.getUserPlaylists(
      req.user.spotify_tokens,
      { limit: parseInt(limit), offset: parseInt(offset) }
    );

    logger.info('Retrieved Spotify playlists', {
      userId: req.user.id,
      playlistCount: playlists.items?.length || 0
    });

    res.json(playlists);
  } catch (error) {
    logger.error('Error fetching Spotify playlists:', {
      userId: req.user.id,
      error: error.message,
      stack: error.stack
    });

    if (error.message.includes('token')) {
      return res.status(401).json({
        error: 'Spotify authentication expired',
        message: 'Please reconnect your Spotify account'
      });
    }

    res.status(500).json({
      error: 'Failed to fetch playlists',
      message: 'An error occurred while retrieving your Spotify playlists'
    });
  }
});

router.get('/spotify/:playlistId', authenticateToken, async (req, res) => {
  try {
    const { playlistId } = req.params;
    const { limit = 50, offset = 0 } = req.query;

    if (!req.user.spotify_connected) {
      return res.status(400).json({ 
        error: 'Spotify not connected',
        message: 'Please connect your Spotify account first'
      });
    }

    const playlist = await spotifyService.getPlaylistTracks(
      req.user.spotify_tokens,
      playlistId,
      { limit: parseInt(limit), offset: parseInt(offset) }
    );

    logger.info('Retrieved Spotify playlist details', {
      userId: req.user.id,
      playlistId,
      trackCount: playlist.tracks?.items?.length || 0
    });

    res.json(playlist);
  } catch (error) {
    logger.error('Error fetching Spotify playlist:', {
      userId: req.user.id,
      playlistId: req.params.playlistId,
      error: error.message
    });

    if (error.message.includes('token')) {
      return res.status(401).json({
        error: 'Spotify authentication expired',
        message: 'Please reconnect your Spotify account'
      });
    }

    if (error.message.includes('not found')) {
      return res.status(404).json({
        error: 'Playlist not found',
        message: 'The requested playlist could not be found'
      });
    }

    res.status(500).json({
      error: 'Failed to fetch playlist',
      message: 'An error occurred while retrieving the playlist'
    });
  }
});

router.get('/youtube', authenticateToken, async (req, res) => {
  try {
    if (!req.user.youtube_connected) {
      return res.status(400).json({ 
        error: 'YouTube Music not connected',
        message: 'Please connect your YouTube Music account first'
      });
    }

    const response = await fetch(`${process.env.PYTHON_SERVICE_URL}/playlists`, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${req.user.youtube_credentials}`
      }
    });

    if (!response.ok) {
      throw new Error(`YouTube service error: ${response.status}`);
    }

    const playlists = await response.json();

    logger.info('Retrieved YouTube Music playlists', {
      userId: req.user.id,
      playlistCount: playlists.length || 0
    });

    res.json({ playlists });
  } catch (error) {
    logger.error('Error fetching YouTube Music playlists:', {
      userId: req.user.id,
      error: error.message
    });

    if (error.message.includes('401') || error.message.includes('authentication')) {
      return res.status(401).json({
        error: 'YouTube Music authentication expired',
        message: 'Please reconnect your YouTube Music account'
      });
    }

    res.status(500).json({
      error: 'Failed to fetch playlists',
      message: 'An error occurred while retrieving your YouTube Music playlists'
    });
  }
});

router.get('/youtube/:playlistId', authenticateToken, async (req, res) => {
  try {
    const { playlistId } = req.params;

    if (!req.user.youtube_connected) {
      return res.status(400).json({ 
        error: 'YouTube Music not connected',
        message: 'Please connect your YouTube Music account first'
      });
    }

    const response = await fetch(`${process.env.PYTHON_SERVICE_URL}/playlist/${playlistId}`, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${req.user.youtube_credentials}`
      }
    });

    if (!response.ok) {
      if (response.status === 404) {
        return res.status(404).json({
          error: 'Playlist not found',
          message: 'The requested playlist could not be found'
        });
      }
      throw new Error(`YouTube service error: ${response.status}`);
    }

    const playlist = await response.json();

    logger.info('Retrieved YouTube Music playlist details', {
      userId: req.user.id,
      playlistId,
      trackCount: playlist.tracks?.length || 0
    });

    res.json(playlist);
  } catch (error) {
    logger.error('Error fetching YouTube Music playlist:', {
      userId: req.user.id,
      playlistId: req.params.playlistId,
      error: error.message
    });

    if (error.message.includes('401') || error.message.includes('authentication')) {
      return res.status(401).json({
        error: 'YouTube Music authentication expired',
        message: 'Please reconnect your YouTube Music account'
      });
    }

    res.status(500).json({
      error: 'Failed to fetch playlist',
      message: 'An error occurred while retrieving the playlist'
    });
  }
});

router.post('/spotify', authenticateToken, async (req, res) => {
  try {
    const { name, description = '', public: isPublic = false } = req.body;

    if (!name) {
      return res.status(400).json({
        error: 'Playlist name required',
        message: 'Please provide a name for the playlist'
      });
    }

    if (!req.user.spotify_connected) {
      return res.status(400).json({ 
        error: 'Spotify not connected',
        message: 'Please connect your Spotify account first'
      });
    }

    const playlist = await spotifyService.createPlaylist(
      req.user.spotify_tokens,
      req.user.spotify_user_id,
      {
        name,
        description,
        public: isPublic
      }
    );

    logger.info('Created Spotify playlist', {
      userId: req.user.id,
      playlistId: playlist.id,
      playlistName: name
    });

    res.status(201).json(playlist);
  } catch (error) {
    logger.error('Error creating Spotify playlist:', {
      userId: req.user.id,
      error: error.message,
      requestBody: sanitizeForLogging(req.body)
    });

    if (error.message.includes('token')) {
      return res.status(401).json({
        error: 'Spotify authentication expired',
        message: 'Please reconnect your Spotify account'
      });
    }

    res.status(500).json({
      error: 'Failed to create playlist',
      message: 'An error occurred while creating the playlist'
    });
  }
});

router.post('/youtube', authenticateToken, async (req, res) => {
  try {
    const { title, description = '', privacy_status = 'PRIVATE' } = req.body;

    if (!title) {
      return res.status(400).json({
        error: 'Playlist title required',
        message: 'Please provide a title for the playlist'
      });
    }

    if (!req.user.youtube_connected) {
      return res.status(400).json({ 
        error: 'YouTube Music not connected',
        message: 'Please connect your YouTube Music account first'
      });
    }

    const response = await fetch(`${process.env.PYTHON_SERVICE_URL}/playlist/create`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${req.user.youtube_credentials}`
      },
      body: JSON.stringify({
        title,
        description,
        privacy_status
      })
    });

    if (!response.ok) {
      throw new Error(`YouTube service error: ${response.status}`);
    }

    const playlist = await response.json();

    logger.info('Created YouTube Music playlist', {
      userId: req.user.id,
      playlistId: playlist.id,
      playlistTitle: title
    });

    res.status(201).json(playlist);
  } catch (error) {
    logger.error('Error creating YouTube Music playlist:', {
      userId: req.user.id,
      error: error.message,
      requestBody: sanitizeForLogging(req.body)
    });

    if (error.message.includes('401') || error.message.includes('authentication')) {
      return res.status(401).json({
        error: 'YouTube Music authentication expired',
        message: 'Please reconnect your YouTube Music account'
      });
    }

    res.status(500).json({
      error: 'Failed to create playlist',
      message: 'An error occurred while creating the playlist'
    });
  }
});

module.exports = router;