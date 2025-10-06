const express = require('express');
const router = express.Router();
const { authenticateToken } = require('../middleware/auth');
const syncService = require('../services/syncService');
const SyncSession = require('../models/SyncSession');
const MatchResult = require('../models/MatchResult');
const { logger } = require('../utils/logger');
const { sanitizeForLogging } = require('../utils/encryption');

router.post('/preview', authenticateToken, async (req, res) => {
  try {
    const {
      source_platform,
      target_platform,
      source_playlist_id,
      settings = {}
    } = req.body;

    if (!source_platform || !target_platform || !source_playlist_id) {
      return res.status(400).json({
        error: 'Missing required fields',
        message: 'Please provide source_platform, target_platform, and source_playlist_id'
      });
    }

    if (source_platform === target_platform) {
      return res.status(400).json({
        error: 'Invalid sync configuration',
        message: 'Source and target platforms must be different'
      });
    }

    const supportedPlatforms = ['spotify', 'youtube'];
    if (!supportedPlatforms.includes(source_platform) || !supportedPlatforms.includes(target_platform)) {
      return res.status(400).json({
        error: 'Unsupported platform',
        message: 'Supported platforms: spotify, youtube'
      });
    }

    const sessionData = {
      user_id: req.user.id,
      source_platform,
      target_platform,
      source_playlist_id,
      sync_type: 'preview',
      settings
    };

    const preview = await syncService.generateSyncPreview(sessionData, req.user);

    logger.info('Generated sync preview', {
      userId: req.user.id,
      sessionId: preview.session.id,
      totalTracks: preview.preview.total_tracks,
      matchSummary: preview.preview.match_summary
    });

    res.json(preview);
  } catch (error) {
    logger.error('Error generating sync preview:', {
      userId: req.user.id,
      error: error.message,
      requestBody: sanitizeForLogging(req.body)
    });

    if (error.message.includes('not connected')) {
      return res.status(400).json({
        error: 'Service not connected',
        message: error.message
      });
    }

    if (error.message.includes('not found')) {
      return res.status(404).json({
        error: 'Playlist not found',
        message: 'The source playlist could not be found'
      });
    }

    res.status(500).json({
      error: 'Failed to generate preview',
      message: 'An error occurred while generating the sync preview'
    });
  }
});

router.post('/execute', authenticateToken, async (req, res) => {
  try {
    const {
      session_id,
      target_playlist_name,
      approved_matches = [],
      rejected_matches = [],
      manual_matches = {}
    } = req.body;

    if (!session_id) {
      return res.status(400).json({
        error: 'Session ID required',
        message: 'Please provide a session_id from the preview'
      });
    }

    const session = await SyncSession.findById(session_id);
    if (!session) {
      return res.status(404).json({
        error: 'Session not found',
        message: 'The sync session could not be found'
      });
    }

    if (session.user_id !== req.user.id) {
      return res.status(403).json({
        error: 'Access denied',
        message: 'You do not have permission to access this session'
      });
    }

    if (session.sync_type !== 'preview') {
      return res.status(400).json({
        error: 'Invalid session type',
        message: 'Only preview sessions can be executed'
      });
    }

    const executionData = {
      target_playlist_name,
      approved_matches,
      rejected_matches,
      manual_matches
    };

    const result = await syncService.executeSyncSession(session_id, executionData, req.user);

    logger.info('Started sync execution', {
      userId: req.user.id,
      sessionId: session_id,
      targetPlaylistName: target_playlist_name
    });

    res.json(result);
  } catch (error) {
    logger.error('Error executing sync:', {
      userId: req.user.id,
      sessionId: req.body.session_id,
      error: error.message
    });

    if (error.message.includes('not connected')) {
      return res.status(400).json({
        error: 'Service not connected',
        message: error.message
      });
    }

    res.status(500).json({
      error: 'Failed to execute sync',
      message: 'An error occurred while executing the sync'
    });
  }
});

router.get('/sessions', authenticateToken, async (req, res) => {
  try {
    const {
      limit = 20,
      offset = 0,
      status,
      source_platform,
      target_platform
    } = req.query;

    const options = {
      limit: parseInt(limit),
      offset: parseInt(offset)
    };

    if (status) options.status = status;
    if (source_platform) options.source_platform = source_platform;
    if (target_platform) options.target_platform = target_platform;

    const sessions = await SyncSession.findByUserId(req.user.id, options);

    res.json({
      sessions,
      pagination: {
        limit: parseInt(limit),
        offset: parseInt(offset),
        has_more: sessions.length === parseInt(limit)
      }
    });
  } catch (error) {
    logger.error('Error fetching sync sessions:', {
      userId: req.user.id,
      error: error.message
    });

    res.status(500).json({
      error: 'Failed to fetch sessions',
      message: 'An error occurred while retrieving sync sessions'
    });
  }
});

router.get('/sessions/:sessionId', authenticateToken, async (req, res) => {
  try {
    const { sessionId } = req.params;

    const session = await SyncSession.findById(sessionId);
    if (!session) {
      return res.status(404).json({
        error: 'Session not found',
        message: 'The sync session could not be found'
      });
    }

    if (session.user_id !== req.user.id) {
      return res.status(403).json({
        error: 'Access denied',
        message: 'You do not have permission to access this session'
      });
    }

    res.json(session);
  } catch (error) {
    logger.error('Error fetching sync session:', {
      userId: req.user.id,
      sessionId: req.params.sessionId,
      error: error.message
    });

    res.status(500).json({
      error: 'Failed to fetch session',
      message: 'An error occurred while retrieving the session'
    });
  }
});

router.get('/sessions/:sessionId/matches', authenticateToken, async (req, res) => {
  try {
    const { sessionId } = req.params;
    const {
      confidence_level,
      status,
      is_approved,
      limit = 50,
      offset = 0
    } = req.query;

    const session = await SyncSession.findById(sessionId);
    if (!session) {
      return res.status(404).json({
        error: 'Session not found',
        message: 'The sync session could not be found'
      });
    }

    if (session.user_id !== req.user.id) {
      return res.status(403).json({
        error: 'Access denied',
        message: 'You do not have permission to access this session'
      });
    }

    const options = {
      limit: parseInt(limit),
      offset: parseInt(offset)
    };

    if (confidence_level) options.confidence_level = confidence_level;
    if (status) options.status = status;
    if (is_approved !== undefined) options.is_approved = is_approved === 'true';

    const matches = await MatchResult.findBySessionId(sessionId, options);

    res.json({
      matches,
      pagination: {
        limit: parseInt(limit),
        offset: parseInt(offset),
        has_more: matches.length === parseInt(limit)
      }
    });
  } catch (error) {
    logger.error('Error fetching session matches:', {
      userId: req.user.id,
      sessionId: req.params.sessionId,
      error: error.message
    });

    res.status(500).json({
      error: 'Failed to fetch matches',
      message: 'An error occurred while retrieving session matches'
    });
  }
});

router.put('/sessions/:sessionId/matches/:matchId', authenticateToken, async (req, res) => {
  try {
    const { sessionId, matchId } = req.params;
    const { is_approved, matched_track_data } = req.body;

    const session = await SyncSession.findById(sessionId);
    if (!session) {
      return res.status(404).json({
        error: 'Session not found',
        message: 'The sync session could not be found'
      });
    }

    if (session.user_id !== req.user.id) {
      return res.status(403).json({
        error: 'Access denied',
        message: 'You do not have permission to access this session'
      });
    }

    const updates = {};
    if (is_approved !== undefined) {
      updates.is_approved = is_approved;
      updates.is_manual = true;
    }
    if (matched_track_data) {
      updates.matched_track_data = matched_track_data;
      updates.is_manual = true;
    }

    const updatedMatch = await MatchResult.update(matchId, updates);
    if (!updatedMatch) {
      return res.status(404).json({
        error: 'Match not found',
        message: 'The match result could not be found'
      });
    }

    logger.info('Updated match result', {
      userId: req.user.id,
      sessionId,
      matchId,
      updates: sanitizeForLogging(updates)
    });

    res.json(updatedMatch);
  } catch (error) {
    logger.error('Error updating match result:', {
      userId: req.user.id,
      sessionId: req.params.sessionId,
      matchId: req.params.matchId,
      error: error.message
    });

    res.status(500).json({
      error: 'Failed to update match',
      message: 'An error occurred while updating the match result'
    });
  }
});

router.delete('/sessions/:sessionId', authenticateToken, async (req, res) => {
  try {
    const { sessionId } = req.params;

    const session = await SyncSession.findById(sessionId);
    if (!session) {
      return res.status(404).json({
        error: 'Session not found',
        message: 'The sync session could not be found'
      });
    }

    if (session.user_id !== req.user.id) {
      return res.status(403).json({
        error: 'Access denied',
        message: 'You do not have permission to access this session'
      });
    }

    if (session.status === 'in_progress') {
      return res.status(400).json({
        error: 'Cannot delete active session',
        message: 'Cannot delete a session that is currently in progress'
      });
    }

    await SyncSession.delete(sessionId);

    logger.info('Deleted sync session', {
      userId: req.user.id,
      sessionId
    });

    res.json({ message: 'Session deleted successfully' });
  } catch (error) {
    logger.error('Error deleting sync session:', {
      userId: req.user.id,
      sessionId: req.params.sessionId,
      error: error.message
    });

    res.status(500).json({
      error: 'Failed to delete session',
      message: 'An error occurred while deleting the session'
    });
  }
});

router.get('/statistics', authenticateToken, async (req, res) => {
  try {
    const stats = await SyncSession.getUserStatistics(req.user.id);
    res.json(stats);
  } catch (error) {
    logger.error('Error fetching sync statistics:', {
      userId: req.user.id,
      error: error.message
    });

    res.status(500).json({
      error: 'Failed to fetch statistics',
      message: 'An error occurred while retrieving sync statistics'
    });
  }
});

module.exports = router;