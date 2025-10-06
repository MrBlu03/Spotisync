const express = require('express');
const router = express.Router();
const { authenticateToken } = require('../middleware/auth');
const User = require('../models/User');
const { logger } = require('../utils/logger');
const { sanitizeForLogging } = require('../utils/encryption');

router.get('/profile', authenticateToken, async (req, res) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({
        error: 'User not found',
        message: 'Your user profile could not be found'
      });
    }

    // Sanitize sensitive data for API response
    const sanitizedUser = User.sanitize(user);

    res.json({
      user: sanitizedUser
    });
  } catch (error) {
    logger.error('Error fetching user profile:', {
      userId: req.user.id,
      error: error.message
    });

    res.status(500).json({
      error: 'Failed to fetch profile',
      message: 'An error occurred while retrieving your profile'
    });
  }
});

router.put('/profile', authenticateToken, async (req, res) => {
  try {
    const { settings } = req.body;

    if (!settings) {
      return res.status(400).json({
        error: 'No updates provided',
        message: 'Please provide settings to update'
      });
    }

    const updatedUser = await User.update(req.user.id, { settings });
    if (!updatedUser) {
      return res.status(404).json({
        error: 'User not found',
        message: 'Your user profile could not be found'
      });
    }

    const sanitizedUser = User.sanitize(updatedUser);

    logger.info('User profile updated', {
      userId: req.user.id,
      updatedFields: Object.keys(req.body)
    });

    res.json({
      user: sanitizedUser,
      message: 'Profile updated successfully'
    });
  } catch (error) {
    logger.error('Error updating user profile:', {
      userId: req.user.id,
      error: error.message,
      requestBody: sanitizeForLogging(req.body)
    });

    res.status(500).json({
      error: 'Failed to update profile',
      message: 'An error occurred while updating your profile'
    });
  }
});

router.get('/connected-services', authenticateToken, async (req, res) => {
  try {
    const services = await User.getConnectedServices(req.user.id);
    if (!services) {
      return res.status(404).json({
        error: 'User not found',
        message: 'Your user profile could not be found'
      });
    }

    res.json({
      connected_services: services
    });
  } catch (error) {
    logger.error('Error fetching connected services:', {
      userId: req.user.id,
      error: error.message
    });

    res.status(500).json({
      error: 'Failed to fetch services',
      message: 'An error occurred while retrieving connected services'
    });
  }
});

router.get('/statistics', authenticateToken, async (req, res) => {
  try {
    const stats = await User.getUserStatistics(req.user.id);

    res.json({
      statistics: stats
    });
  } catch (error) {
    logger.error('Error fetching user statistics:', {
      userId: req.user.id,
      error: error.message
    });

    res.status(500).json({
      error: 'Failed to fetch statistics',
      message: 'An error occurred while retrieving your statistics'
    });
  }
});

router.post('/activity', authenticateToken, async (req, res) => {
  try {
    await User.updateLastActivity(req.user.id);

    res.json({
      message: 'Activity updated successfully'
    });
  } catch (error) {
    logger.error('Error updating user activity:', {
      userId: req.user.id,
      error: error.message
    });

    res.status(500).json({
      error: 'Failed to update activity',
      message: 'An error occurred while updating your activity'
    });
  }
});

router.delete('/account', authenticateToken, async (req, res) => {
  try {
    const { confirm } = req.body;

    if (confirm !== 'DELETE_MY_ACCOUNT') {
      return res.status(400).json({
        error: 'Confirmation required',
        message: 'Please provide confirmation by setting confirm to "DELETE_MY_ACCOUNT"'
      });
    }

    const deleted = await User.delete(req.user.id);
    if (!deleted) {
      return res.status(404).json({
        error: 'User not found',
        message: 'Your user account could not be found'
      });
    }

    logger.info('User account deleted', {
      userId: req.user.id,
      userEmail: req.user.spotify_email
    });

    res.json({
      message: 'Account deleted successfully'
    });
  } catch (error) {
    logger.error('Error deleting user account:', {
      userId: req.user.id,
      error: error.message
    });

    res.status(500).json({
      error: 'Failed to delete account',
      message: 'An error occurred while deleting your account'
    });
  }
});

router.post('/disconnect/:service', authenticateToken, async (req, res) => {
  try {
    const { service } = req.params;

    if (!['spotify', 'youtube'].includes(service)) {
      return res.status(400).json({
        error: 'Invalid service',
        message: 'Service must be either "spotify" or "youtube"'
      });
    }

    const updates = {};
    
    if (service === 'spotify') {
      updates.spotify_connected = false;
      updates.spotify_tokens = null;
      updates.spotify_user_id = null;
      updates.spotify_display_name = null;
      updates.spotify_email = null;
    } else if (service === 'youtube') {
      updates.youtube_connected = false;
      updates.youtube_credentials = null;
      updates.youtube_user_id = null;
      updates.youtube_user_info = null;
    }

    const updatedUser = await User.update(req.user.id, updates);
    if (!updatedUser) {
      return res.status(404).json({
        error: 'User not found',
        message: 'Your user profile could not be found'
      });
    }

    logger.info('Service disconnected', {
      userId: req.user.id,
      service: service
    });

    res.json({
      message: `${service.charAt(0).toUpperCase() + service.slice(1)} disconnected successfully`
    });
  } catch (error) {
    logger.error('Error disconnecting service:', {
      userId: req.user.id,
      service: req.params.service,
      error: error.message
    });

    res.status(500).json({
      error: 'Failed to disconnect service',
      message: 'An error occurred while disconnecting the service'
    });
  }
});

router.get('/sync-history', authenticateToken, async (req, res) => {
  try {
    const {
      limit = 50,
      offset = 0,
      confidence_level,
      timeframe
    } = req.query;

    const options = {
      limit: parseInt(limit),
      offset: parseInt(offset)
    };

    if (confidence_level) options.confidence_level = confidence_level;
    if (timeframe) options.timeframe = timeframe;

    const MatchResult = require('../models/MatchResult');
    const history = await MatchResult.getUserMatchHistory(req.user.id, options);

    res.json({
      history,
      pagination: {
        limit: parseInt(limit),
        offset: parseInt(offset),
        has_more: history.length === parseInt(limit)
      }
    });
  } catch (error) {
    logger.error('Error fetching sync history:', {
      userId: req.user.id,
      error: error.message
    });

    res.status(500).json({
      error: 'Failed to fetch history',
      message: 'An error occurred while retrieving your sync history'
    });
  }
});

router.get('/export', authenticateToken, async (req, res) => {
  try {
    const { format = 'json' } = req.query;

    if (!['json', 'csv'].includes(format)) {
      return res.status(400).json({
        error: 'Invalid format',
        message: 'Format must be either "json" or "csv"'
      });
    }

    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({
        error: 'User not found',
        message: 'Your user profile could not be found'
      });
    }

    const SyncSession = require('../models/SyncSession');
    const MatchResult = require('../models/MatchResult');

    const [sessions, matchHistory] = await Promise.all([
      SyncSession.findByUserId(req.user.id, { limit: 1000 }),
      MatchResult.getUserMatchHistory(req.user.id, { limit: 1000 })
    ]);

    const exportData = {
      user: User.sanitize(user),
      sync_sessions: sessions,
      match_history: matchHistory,
      exported_at: new Date().toISOString()
    };

    if (format === 'json') {
      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Content-Disposition', 'attachment; filename="spotisync-export.json"');
      res.json(exportData);
    } else if (format === 'csv') {
      // Convert to CSV format
      const csv = convertToCSV(exportData);
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', 'attachment; filename="spotisync-export.csv"');
      res.send(csv);
    }

    logger.info('User data exported', {
      userId: req.user.id,
      format: format,
      sessionCount: sessions.length,
      matchCount: matchHistory.length
    });
  } catch (error) {
    logger.error('Error exporting user data:', {
      userId: req.user.id,
      error: error.message
    });

    res.status(500).json({
      error: 'Failed to export data',
      message: 'An error occurred while exporting your data'
    });
  }
});

function convertToCSV(data) {
  const sessions = data.sync_sessions;
  const matches = data.match_history;
  
  let csv = 'Type,ID,Created At,Status,Source Platform,Target Platform,Total Tracks,Successful Matches\n';
  
  sessions.forEach(session => {
    csv += `Session,${session.id},${session.created_at},${session.status},${session.source_platform},${session.target_platform},${session.total_tracks},${session.successful_matches}\n`;
  });
  
  csv += '\nType,ID,Session ID,Created At,Confidence Level,Source Track,Matched Track,Status\n';
  
  matches.forEach(match => {
    const sourceTrack = `"${match.source_track_data.title} - ${match.source_track_data.artist}"`;
    const matchedTrack = match.matched_track_data ? `"${match.matched_track_data.name} - ${match.matched_track_data.artists?.[0]?.name || 'Unknown'}"` : 'None';
    csv += `Match,${match.id},${match.session_id},${match.created_at},${match.confidence_level},${sourceTrack},${matchedTrack},${match.status}\n`;
  });
  
  return csv;
}

module.exports = router;