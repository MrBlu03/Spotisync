const { getDatabase } = require('../config/database');
const { logger } = require('../utils/logger');

class SyncSession {
  static get tableName() {
    return 'sync_sessions';
  }

  static async create(sessionData) {
    try {
      const db = getDatabase();
      const [session] = await db(this.tableName)
        .insert({
          id: sessionData.id,
          user_id: sessionData.user_id,
          source_platform: sessionData.source_platform,
          source_playlist_id: sessionData.source_playlist_id,
          source_playlist_name: sessionData.source_playlist_name,
          target_platform: sessionData.target_platform,
          target_playlist_id: sessionData.target_playlist_id,
          target_playlist_name: sessionData.target_playlist_name,
          status: sessionData.status,
          settings: sessionData.settings ? JSON.stringify(sessionData.settings) : JSON.stringify({}),
          statistics: sessionData.statistics ? JSON.stringify(sessionData.statistics) : JSON.stringify({}),
          error_message: sessionData.error_message,
          created_at: sessionData.created_at || new Date(),
          started_at: sessionData.started_at,
          completed_at: sessionData.completed_at
        })
        .returning('*');

      return this.format(session);
    } catch (error) {
      logger.error('Error creating sync session:', error);
      throw error;
    }
  }

  static async findById(id) {
    try {
      const db = getDatabase();
      const session = await db(this.tableName)
        .where('id', id)
        .first();

      return session ? this.format(session) : null;
    } catch (error) {
      logger.error('Error finding sync session by ID:', error);
      throw error;
    }
  }

  static async findByUserId(userId, options = {}) {
    try {
      const db = getDatabase();
      const { 
        limit = 50, 
        offset = 0, 
        status = null,
        sortBy = 'created_at',
        sortOrder = 'desc'
      } = options;

      let query = db(this.tableName)
        .where('user_id', userId);

      if (status) {
        query = query.where('status', status);
      }

      const sessions = await query
        .orderBy(sortBy, sortOrder)
        .limit(limit)
        .offset(offset);

      return sessions.map(session => this.format(session));
    } catch (error) {
      logger.error('Error finding sync sessions by user ID:', error);
      throw error;
    }
  }

  static async update(id, updates) {
    try {
      const db = getDatabase();
      
      const updateData = { ...updates };
      
      // Handle JSON fields
      if (updateData.settings && typeof updateData.settings === 'object') {
        updateData.settings = JSON.stringify(updateData.settings);
      }
      
      if (updateData.statistics && typeof updateData.statistics === 'object') {
        updateData.statistics = JSON.stringify(updateData.statistics);
      }

      const [session] = await db(this.tableName)
        .where('id', id)
        .update({
          ...updateData,
          updated_at: new Date()
        })
        .returning('*');

      return session ? this.format(session) : null;
    } catch (error) {
      logger.error('Error updating sync session:', error);
      throw error;
    }
  }

  static async delete(id) {
    try {
      const db = getDatabase();
      const deletedCount = await db(this.tableName)
        .where('id', id)
        .del();

      return deletedCount > 0;
    } catch (error) {
      logger.error('Error deleting sync session:', error);
      throw error;
    }
  }

  static async getActiveSessionsForUser(userId) {
    try {
      const db = getDatabase();
      const sessions = await db(this.tableName)
        .where('user_id', userId)
        .whereIn('status', ['preview', 'in_progress'])
        .orderBy('created_at', 'desc');

      return sessions.map(session => this.format(session));
    } catch (error) {
      logger.error('Error getting active sessions for user:', error);
      throw error;
    }
  }

  static async getSessionWithMatches(sessionId) {
    try {
      const db = getDatabase();
      
      // Get session
      const session = await this.findById(sessionId);
      if (!session) return null;

      // Get match results for this session
      const MatchResult = require('./MatchResult');
      const matches = await MatchResult.findBySessionId(sessionId);

      return {
        ...session,
        matches
      };
    } catch (error) {
      logger.error('Error getting session with matches:', error);
      throw error;
    }
  }

  static async getUserStatistics(userId, timeframe = null) {
    try {
      const db = getDatabase();
      
      let query = db(this.tableName)
        .where('user_id', userId);

      // Apply timeframe filter if provided
      if (timeframe) {
        const cutoffDate = new Date();
        switch (timeframe) {
          case 'day':
            cutoffDate.setDate(cutoffDate.getDate() - 1);
            break;
          case 'week':
            cutoffDate.setDate(cutoffDate.getDate() - 7);
            break;
          case 'month':
            cutoffDate.setMonth(cutoffDate.getMonth() - 1);
            break;
          case 'year':
            cutoffDate.setFullYear(cutoffDate.getFullYear() - 1);
            break;
        }
        query = query.where('created_at', '>=', cutoffDate);
      }

      const stats = await query
        .select([
          db.raw('COUNT(*) as total_sessions'),
          db.raw('COUNT(CASE WHEN status = ? THEN 1 END) as completed_sessions', ['completed']),
          db.raw('COUNT(CASE WHEN status = ? THEN 1 END) as failed_sessions', ['failed']),
          db.raw('COUNT(CASE WHEN status = ? THEN 1 END) as in_progress_sessions', ['in_progress']),
          db.raw('AVG(EXTRACT(EPOCH FROM (completed_at - started_at))) as avg_duration_seconds'),
          db.raw('MAX(created_at) as last_sync_date'),
          db.raw('MIN(created_at) as first_sync_date')
        ])
        .first();

      // Get platform statistics
      const platformStats = await query
        .select([
          'source_platform',
          'target_platform',
          db.raw('COUNT(*) as count')
        ])
        .groupBy('source_platform', 'target_platform');

      return {
        sessions: {
          total: parseInt(stats.total_sessions, 10),
          completed: parseInt(stats.completed_sessions, 10),
          failed: parseInt(stats.failed_sessions, 10),
          in_progress: parseInt(stats.in_progress_sessions, 10),
          success_rate: stats.total_sessions > 0 
            ? (stats.completed_sessions / stats.total_sessions * 100).toFixed(1)
            : 0,
          avg_duration_minutes: stats.avg_duration_seconds 
            ? (stats.avg_duration_seconds / 60).toFixed(1)
            : 0,
          last_sync: stats.last_sync_date,
          first_sync: stats.first_sync_date
        },
        platforms: platformStats.map(stat => ({
          from: stat.source_platform,
          to: stat.target_platform,
          count: parseInt(stat.count, 10)
        }))
      };
    } catch (error) {
      logger.error('Error getting user sync statistics:', error);
      throw error;
    }
  }

  static async cleanupOldSessions(daysOld = 90) {
    try {
      const db = getDatabase();
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - daysOld);

      // Only delete completed or failed sessions older than cutoff
      const deletedCount = await db(this.tableName)
        .whereIn('status', ['completed', 'failed', 'cancelled'])
        .where('created_at', '<', cutoffDate)
        .del();

      logger.info(`Cleaned up ${deletedCount} old sync sessions`);
      return deletedCount;
    } catch (error) {
      logger.error('Error cleaning up old sync sessions:', error);
      throw error;
    }
  }

  static async getSystemStatistics(timeframe = 'month') {
    try {
      const db = getDatabase();
      
      const cutoffDate = new Date();
      switch (timeframe) {
        case 'day':
          cutoffDate.setDate(cutoffDate.getDate() - 1);
          break;
        case 'week':
          cutoffDate.setDate(cutoffDate.getDate() - 7);
          break;
        case 'month':
          cutoffDate.setMonth(cutoffDate.getMonth() - 1);
          break;
        case 'year':
          cutoffDate.setFullYear(cutoffDate.getFullYear() - 1);
          break;
      }

      const stats = await db(this.tableName)
        .where('created_at', '>=', cutoffDate)
        .select([
          db.raw('COUNT(*) as total_sessions'),
          db.raw('COUNT(DISTINCT user_id) as unique_users'),
          db.raw('COUNT(CASE WHEN status = ? THEN 1 END) as completed_sessions', ['completed']),
          db.raw('COUNT(CASE WHEN status = ? THEN 1 END) as failed_sessions', ['failed']),
          db.raw('AVG(EXTRACT(EPOCH FROM (completed_at - started_at))) as avg_duration_seconds')
        ])
        .first();

      // Platform popularity
      const platformStats = await db(this.tableName)
        .where('created_at', '>=', cutoffDate)
        .select([
          'source_platform',
          'target_platform',
          db.raw('COUNT(*) as count')
        ])
        .groupBy('source_platform', 'target_platform')
        .orderBy('count', 'desc');

      // Daily activity
      const dailyActivity = await db(this.tableName)
        .where('created_at', '>=', cutoffDate)
        .select([
          db.raw('DATE(created_at) as date'),
          db.raw('COUNT(*) as sessions'),
          db.raw('COUNT(DISTINCT user_id) as unique_users')
        ])
        .groupBy(db.raw('DATE(created_at)'))
        .orderBy('date', 'asc');

      return {
        overview: {
          total_sessions: parseInt(stats.total_sessions, 10),
          unique_users: parseInt(stats.unique_users, 10),
          completed_sessions: parseInt(stats.completed_sessions, 10),
          failed_sessions: parseInt(stats.failed_sessions, 10),
          success_rate: stats.total_sessions > 0 
            ? (stats.completed_sessions / stats.total_sessions * 100).toFixed(1)
            : 0,
          avg_duration_minutes: stats.avg_duration_seconds 
            ? (stats.avg_duration_seconds / 60).toFixed(1)
            : 0
        },
        platforms: platformStats.map(stat => ({
          from: stat.source_platform,
          to: stat.target_platform,
          count: parseInt(stat.count, 10)
        })),
        daily_activity: dailyActivity.map(day => ({
          date: day.date,
          sessions: parseInt(day.sessions, 10),
          unique_users: parseInt(day.unique_users, 10)
        }))
      };
    } catch (error) {
      logger.error('Error getting system statistics:', error);
      throw error;
    }
  }

  // Format session data for API responses
  static format(session) {
    if (!session) return null;

    let settings = {};
    let statistics = {};

    try {
      if (session.settings) {
        settings = typeof session.settings === 'string' 
          ? JSON.parse(session.settings)
          : session.settings;
      }
    } catch (e) {
      logger.warn('Failed to parse settings for session:', session.id);
    }

    try {
      if (session.statistics) {
        statistics = typeof session.statistics === 'string' 
          ? JSON.parse(session.statistics)
          : session.statistics;
      }
    } catch (e) {
      logger.warn('Failed to parse statistics for session:', session.id);
    }

    return {
      id: session.id,
      user_id: session.user_id,
      source_platform: session.source_platform,
      source_playlist_id: session.source_playlist_id,
      source_playlist_name: session.source_playlist_name,
      target_platform: session.target_platform,
      target_playlist_id: session.target_playlist_id,
      target_playlist_name: session.target_playlist_name,
      status: session.status,
      settings: settings,
      statistics: statistics,
      error_message: session.error_message,
      created_at: session.created_at,
      updated_at: session.updated_at,
      started_at: session.started_at,
      completed_at: session.completed_at
    };
  }
}

module.exports = SyncSession;