const { getDatabase } = require('../config/database');
const { logger } = require('../utils/logger');

class User {
  static get tableName() {
    return 'users';
  }

  static async create(userData) {
    try {
      const db = getDatabase();
      const [user] = await db(this.tableName)
        .insert({
          id: userData.id,
          spotify_user_id: userData.spotify_user_id,
          spotify_display_name: userData.spotify_display_name,
          spotify_email: userData.spotify_email,
          spotify_tokens: userData.spotify_tokens,
          spotify_connected: userData.spotify_connected || false,
          youtube_user_id: userData.youtube_user_id,
          youtube_credentials: userData.youtube_credentials,
          youtube_connected: userData.youtube_connected || false,
          youtube_user_info: userData.youtube_user_info ? JSON.stringify(userData.youtube_user_info) : null,
          settings: userData.settings ? JSON.stringify(userData.settings) : JSON.stringify({}),
          created_at: userData.created_at || new Date(),
          last_login: userData.last_login,
          last_activity: userData.last_activity,
          status: userData.status || 'active'
        })
        .returning('*');

      return this.format(user);
    } catch (error) {
      logger.error('Error creating user:', error);
      throw error;
    }
  }

  static async findById(id) {
    try {
      const db = getDatabase();
      const user = await db(this.tableName)
        .where('id', id)
        .first();

      return user ? this.format(user) : null;
    } catch (error) {
      logger.error('Error finding user by ID:', error);
      throw error;
    }
  }

  static async findBySpotifyId(spotifyId) {
    try {
      const db = getDatabase();
      const user = await db(this.tableName)
        .where('spotify_user_id', spotifyId)
        .first();

      return user ? this.format(user) : null;
    } catch (error) {
      logger.error('Error finding user by Spotify ID:', error);
      throw error;
    }
  }

  static async findByEmail(email) {
    try {
      const db = getDatabase();
      const user = await db(this.tableName)
        .where('spotify_email', email)
        .first();

      return user ? this.format(user) : null;
    } catch (error) {
      logger.error('Error finding user by email:', error);
      throw error;
    }
  }

  static async update(id, updates) {
    try {
      const db = getDatabase();
      
      // Prepare update data
      const updateData = { ...updates };
      
      // Handle JSON fields
      if (updateData.youtube_user_info && typeof updateData.youtube_user_info === 'object') {
        updateData.youtube_user_info = JSON.stringify(updateData.youtube_user_info);
      }
      
      if (updateData.settings && typeof updateData.settings === 'object') {
        updateData.settings = JSON.stringify(updateData.settings);
      }

      const [user] = await db(this.tableName)
        .where('id', id)
        .update({
          ...updateData,
          updated_at: new Date()
        })
        .returning('*');

      return user ? this.format(user) : null;
    } catch (error) {
      logger.error('Error updating user:', error);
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
      logger.error('Error deleting user:', error);
      throw error;
    }
  }

  static async list(options = {}) {
    try {
      const db = getDatabase();
      const { 
        limit = 50, 
        offset = 0, 
        sortBy = 'created_at', 
        sortOrder = 'desc',
        status = null 
      } = options;

      let query = db(this.tableName);

      if (status) {
        query = query.where('status', status);
      }

      const users = await query
        .orderBy(sortBy, sortOrder)
        .limit(limit)
        .offset(offset);

      return users.map(user => this.format(user));
    } catch (error) {
      logger.error('Error listing users:', error);
      throw error;
    }
  }

  static async count(options = {}) {
    try {
      const db = getDatabase();
      const { status = null } = options;

      let query = db(this.tableName);

      if (status) {
        query = query.where('status', status);
      }

      const [{ count }] = await query.count('id as count');
      return parseInt(count, 10);
    } catch (error) {
      logger.error('Error counting users:', error);
      throw error;
    }
  }

  static async getUserStatistics(id) {
    try {
      const db = getDatabase();
      
      // Get user sync statistics
      const syncStats = await db('sync_sessions')
        .where('user_id', id)
        .select([
          db.raw('COUNT(*) as total_syncs'),
          db.raw('COUNT(CASE WHEN status = ? THEN 1 END) as completed_syncs', ['completed']),
          db.raw('COUNT(CASE WHEN status = ? THEN 1 END) as failed_syncs', ['failed']),
          db.raw('MAX(created_at) as last_sync_date')
        ])
        .first();

      // Get match statistics
      const matchStats = await db('match_results')
        .join('sync_sessions', 'match_results.session_id', 'sync_sessions.id')
        .where('sync_sessions.user_id', id)
        .select([
          db.raw('COUNT(*) as total_matches'),
          db.raw('COUNT(CASE WHEN confidence_level = ? THEN 1 END) as perfect_matches', ['perfect']),
          db.raw('COUNT(CASE WHEN confidence_level = ? THEN 1 END) as good_matches', ['good']),
          db.raw('COUNT(CASE WHEN is_manual = true THEN 1 END) as manual_matches'),
          db.raw('AVG(confidence_score) as avg_confidence_score')
        ])
        .first();

      return {
        syncs: {
          total: parseInt(syncStats.total_syncs, 10),
          completed: parseInt(syncStats.completed_syncs, 10),
          failed: parseInt(syncStats.failed_syncs, 10),
          success_rate: syncStats.total_syncs > 0 
            ? (syncStats.completed_syncs / syncStats.total_syncs * 100).toFixed(1)
            : 0,
          last_sync: syncStats.last_sync_date
        },
        matches: {
          total: parseInt(matchStats.total_matches, 10),
          perfect: parseInt(matchStats.perfect_matches, 10),
          good: parseInt(matchStats.good_matches, 10),
          manual: parseInt(matchStats.manual_matches, 10),
          avg_confidence: matchStats.avg_confidence_score 
            ? parseFloat(matchStats.avg_confidence_score).toFixed(2)
            : 0
        }
      };
    } catch (error) {
      logger.error('Error getting user statistics:', error);
      throw error;
    }
  }

  static async updateLastActivity(id) {
    try {
      const db = getDatabase();
      await db(this.tableName)
        .where('id', id)
        .update({ 
          last_activity: new Date(),
          updated_at: new Date()
        });
      
      return true;
    } catch (error) {
      logger.error('Error updating last activity:', error);
      throw error;
    }
  }

  static async getConnectedServices(id) {
    try {
      const user = await this.findById(id);
      if (!user) return null;

      return {
        spotify: {
          connected: user.spotify_connected,
          user_id: user.spotify_user_id,
          display_name: user.spotify_display_name,
          email: user.spotify_email
        },
        youtube: {
          connected: user.youtube_connected,
          user_id: user.youtube_user_id,
          user_info: user.youtube_user_info
        }
      };
    } catch (error) {
      logger.error('Error getting connected services:', error);
      throw error;
    }
  }

  static async cleanupInactiveUsers(daysInactive = 365) {
    try {
      const db = getDatabase();
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - daysInactive);

      const deletedCount = await db(this.tableName)
        .where('last_activity', '<', cutoffDate)
        .orWhere('last_login', '<', cutoffDate)
        .del();

      logger.info(`Cleaned up ${deletedCount} inactive users`);
      return deletedCount;
    } catch (error) {
      logger.error('Error cleaning up inactive users:', error);
      throw error;
    }
  }

  // Format user data for API responses
  static format(user) {
    if (!user) return null;

    // Parse JSON fields
    let youtube_user_info = null;
    let settings = {};

    try {
      if (user.youtube_user_info) {
        youtube_user_info = typeof user.youtube_user_info === 'string' 
          ? JSON.parse(user.youtube_user_info)
          : user.youtube_user_info;
      }
    } catch (e) {
      logger.warn('Failed to parse youtube_user_info for user:', user.id);
    }

    try {
      if (user.settings) {
        settings = typeof user.settings === 'string' 
          ? JSON.parse(user.settings)
          : user.settings;
      }
    } catch (e) {
      logger.warn('Failed to parse settings for user:', user.id);
    }

    return {
      id: user.id,
      spotify_user_id: user.spotify_user_id,
      spotify_display_name: user.spotify_display_name,
      spotify_email: user.spotify_email,
      spotify_tokens: user.spotify_tokens,
      spotify_connected: user.spotify_connected,
      youtube_user_id: user.youtube_user_id,
      youtube_credentials: user.youtube_credentials,
      youtube_connected: user.youtube_connected,
      youtube_user_info: youtube_user_info,
      settings: settings,
      created_at: user.created_at,
      updated_at: user.updated_at,
      last_login: user.last_login,
      last_activity: user.last_activity,
      last_logout: user.last_logout,
      status: user.status || 'active'
    };
  }

  // Sanitize user data for public API responses (remove sensitive fields)
  static sanitize(user) {
    if (!user) return null;

    const sanitized = { ...user };
    
    // Remove sensitive fields
    delete sanitized.spotify_tokens;
    delete sanitized.youtube_credentials;
    
    return sanitized;
  }
}

module.exports = User;