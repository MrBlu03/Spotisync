const { getDatabase } = require('../config/database');
const { logger } = require('../utils/logger');

class MatchResult {
  static get tableName() {
    return 'match_results';
  }

  static async create(matchData) {
    try {
      const db = getDatabase();
      const [match] = await db(this.tableName)
        .insert({
          id: matchData.id,
          session_id: matchData.session_id,
          source_track_data: JSON.stringify(matchData.source_track_data),
          matched_track_data: matchData.matched_track_data ? JSON.stringify(matchData.matched_track_data) : null,
          confidence_level: matchData.confidence_level,
          confidence_score: matchData.confidence_score,
          is_approved: matchData.is_approved || false,
          is_manual: matchData.is_manual || false,
          status: matchData.status || 'pending',
          error_message: matchData.error_message,
          created_at: matchData.created_at || new Date(),
          processed_at: matchData.processed_at
        })
        .returning('*');

      return this.format(match);
    } catch (error) {
      logger.error('Error creating match result:', error);
      throw error;
    }
  }

  static async findById(id) {
    try {
      const db = getDatabase();
      const match = await db(this.tableName)
        .where('id', id)
        .first();

      return match ? this.format(match) : null;
    } catch (error) {
      logger.error('Error finding match result by ID:', error);
      throw error;
    }
  }

  static async findBySessionId(sessionId, options = {}) {
    try {
      const db = getDatabase();
      const { 
        confidence_level = null,
        status = null,
        is_approved = null,
        sortBy = 'created_at',
        sortOrder = 'asc'
      } = options;

      let query = db(this.tableName)
        .where('session_id', sessionId);

      if (confidence_level) {
        query = query.where('confidence_level', confidence_level);
      }

      if (status) {
        query = query.where('status', status);
      }

      if (is_approved !== null) {
        query = query.where('is_approved', is_approved);
      }

      const matches = await query
        .orderBy(sortBy, sortOrder);

      return matches.map(match => this.format(match));
    } catch (error) {
      logger.error('Error finding match results by session ID:', error);
      throw error;
    }
  }

  static async update(id, updates) {
    try {
      const db = getDatabase();
      
      const updateData = { ...updates };
      
      // Handle JSON fields
      if (updateData.source_track_data && typeof updateData.source_track_data === 'object') {
        updateData.source_track_data = JSON.stringify(updateData.source_track_data);
      }
      
      if (updateData.matched_track_data && typeof updateData.matched_track_data === 'object') {
        updateData.matched_track_data = JSON.stringify(updateData.matched_track_data);
      }

      const [match] = await db(this.tableName)
        .where('id', id)
        .update({
          ...updateData,
          updated_at: new Date()
        })
        .returning('*');

      return match ? this.format(match) : null;
    } catch (error) {
      logger.error('Error updating match result:', error);
      throw error;
    }
  }

  static async updateByMatchId(matchId, updates) {
    // This method updates matches by their match ID (for external references)
    return await this.update(matchId, updates);
  }

  static async delete(id) {
    try {
      const db = getDatabase();
      const deletedCount = await db(this.tableName)
        .where('id', id)
        .del();

      return deletedCount > 0;
    } catch (error) {
      logger.error('Error deleting match result:', error);
      throw error;
    }
  }

  static async bulkUpdate(matchIds, updates) {
    try {
      const db = getDatabase();
      
      const updateData = { ...updates };
      
      // Handle JSON fields
      if (updateData.matched_track_data && typeof updateData.matched_track_data === 'object') {
        updateData.matched_track_data = JSON.stringify(updateData.matched_track_data);
      }

      const updatedCount = await db(this.tableName)
        .whereIn('id', matchIds)
        .update({
          ...updateData,
          updated_at: new Date()
        });

      return updatedCount;
    } catch (error) {
      logger.error('Error bulk updating match results:', error);
      throw error;
    }
  }

  static async getMatchStatistics(sessionId) {
    try {
      const db = getDatabase();
      
      const stats = await db(this.tableName)
        .where('session_id', sessionId)
        .select([
          db.raw('COUNT(*) as total_matches'),
          db.raw('COUNT(CASE WHEN confidence_level = ? THEN 1 END) as perfect_matches', ['perfect']),
          db.raw('COUNT(CASE WHEN confidence_level = ? THEN 1 END) as good_matches', ['good']),
          db.raw('COUNT(CASE WHEN confidence_level = ? THEN 1 END) as partial_matches', ['partial']),
          db.raw('COUNT(CASE WHEN confidence_level = ? THEN 1 END) as poor_matches', ['poor']),
          db.raw('COUNT(CASE WHEN is_approved = true THEN 1 END) as approved_matches'),
          db.raw('COUNT(CASE WHEN is_manual = true THEN 1 END) as manual_matches'),
          db.raw('COUNT(CASE WHEN status = ? THEN 1 END) as synced_matches', ['synced']),
          db.raw('COUNT(CASE WHEN status = ? THEN 1 END) as failed_matches', ['failed']),
          db.raw('AVG(confidence_score) as avg_confidence_score'),
          db.raw('MAX(confidence_score) as max_confidence_score'),
          db.raw('MIN(confidence_score) as min_confidence_score')
        ])
        .first();

      return {
        total: parseInt(stats.total_matches, 10),
        by_confidence: {
          perfect: parseInt(stats.perfect_matches, 10),
          good: parseInt(stats.good_matches, 10),
          partial: parseInt(stats.partial_matches, 10),
          poor: parseInt(stats.poor_matches, 10)
        },
        by_status: {
          approved: parseInt(stats.approved_matches, 10),
          manual: parseInt(stats.manual_matches, 10),
          synced: parseInt(stats.synced_matches, 10),
          failed: parseInt(stats.failed_matches, 10)
        },
        confidence_scores: {
          average: stats.avg_confidence_score ? parseFloat(stats.avg_confidence_score).toFixed(2) : 0,
          maximum: stats.max_confidence_score ? parseFloat(stats.max_confidence_score).toFixed(2) : 0,
          minimum: stats.min_confidence_score ? parseFloat(stats.min_confidence_score).toFixed(2) : 0
        }
      };
    } catch (error) {
      logger.error('Error getting match statistics:', error);
      throw error;
    }
  }

  static async getUserMatchHistory(userId, options = {}) {
    try {
      const db = getDatabase();
      const { 
        limit = 100, 
        offset = 0,
        confidence_level = null,
        timeframe = null
      } = options;

      let query = db(this.tableName)
        .join('sync_sessions', 'match_results.session_id', 'sync_sessions.id')
        .where('sync_sessions.user_id', userId)
        .select([
          'match_results.*',
          'sync_sessions.source_platform',
          'sync_sessions.target_platform',
          'sync_sessions.created_at as sync_created_at'
        ]);

      if (confidence_level) {
        query = query.where('match_results.confidence_level', confidence_level);
      }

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
        }
        query = query.where('sync_sessions.created_at', '>=', cutoffDate);
      }

      const matches = await query
        .orderBy('match_results.created_at', 'desc')
        .limit(limit)
        .offset(offset);

      return matches.map(match => ({
        ...this.format(match),
        source_platform: match.source_platform,
        target_platform: match.target_platform,
        sync_created_at: match.sync_created_at
      }));
    } catch (error) {
      logger.error('Error getting user match history:', error);
      throw error;
    }
  }

  static async getConfidenceDistribution(sessionId = null) {
    try {
      const db = getDatabase();
      
      let query = db(this.tableName);
      
      if (sessionId) {
        query = query.where('session_id', sessionId);
      }

      const distribution = await query
        .select([
          'confidence_level',
          db.raw('COUNT(*) as count'),
          db.raw('AVG(confidence_score) as avg_score')
        ])
        .groupBy('confidence_level')
        .orderBy('count', 'desc');

      return distribution.map(item => ({
        confidence_level: item.confidence_level,
        count: parseInt(item.count, 10),
        average_score: item.avg_score ? parseFloat(item.avg_score).toFixed(2) : 0
      }));
    } catch (error) {
      logger.error('Error getting confidence distribution:', error);
      throw error;
    }
  }

  static async cleanupOldMatches(daysOld = 90) {
    try {
      const db = getDatabase();
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - daysOld);

      // Delete match results for sessions older than cutoff
      const deletedCount = await db(this.tableName)
        .whereExists(function() {
          this.select('*')
            .from('sync_sessions')
            .whereRaw('sync_sessions.id = match_results.session_id')
            .where('sync_sessions.created_at', '<', cutoffDate)
            .whereIn('sync_sessions.status', ['completed', 'failed', 'cancelled']);
        })
        .del();

      logger.info(`Cleaned up ${deletedCount} old match results`);
      return deletedCount;
    } catch (error) {
      logger.error('Error cleaning up old match results:', error);
      throw error;
    }
  }

  // Format match result data for API responses
  static format(match) {
    if (!match) return null;

    let source_track_data = {};
    let matched_track_data = null;

    try {
      if (match.source_track_data) {
        source_track_data = typeof match.source_track_data === 'string' 
          ? JSON.parse(match.source_track_data)
          : match.source_track_data;
      }
    } catch (e) {
      logger.warn('Failed to parse source_track_data for match:', match.id);
    }

    try {
      if (match.matched_track_data) {
        matched_track_data = typeof match.matched_track_data === 'string' 
          ? JSON.parse(match.matched_track_data)
          : match.matched_track_data;
      }
    } catch (e) {
      logger.warn('Failed to parse matched_track_data for match:', match.id);
    }

    return {
      id: match.id,
      session_id: match.session_id,
      source_track_data: source_track_data,
      matched_track_data: matched_track_data,
      confidence_level: match.confidence_level,
      confidence_score: match.confidence_score,
      is_approved: match.is_approved,
      is_manual: match.is_manual,
      status: match.status,
      error_message: match.error_message,
      created_at: match.created_at,
      updated_at: match.updated_at,
      processed_at: match.processed_at
    };
  }
}

module.exports = MatchResult;