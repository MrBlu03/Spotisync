const { v4: uuidv4 } = require('uuid');
const { logger, logSync, logAsyncOperation } = require('../utils/logger');
const { 
  calculateMatchConfidence, 
  calculateDetailedScore, 
  findBestMatch, 
  categorizeMatches,
  findExistingTrack 
} = require('../utils/matching');
const { normalizeTrackName } = require('../utils/normalization');
const SpotifyService = require('./spotifyService');
const { YouTubeService } = require('./youtubeService');
const SyncSession = require('../models/SyncSession');
const MatchResult = require('../models/MatchResult');
const config = require('../config/config');

class SyncService {
  constructor(io) {
    this.io = io; // Socket.IO instance for real-time updates
    this.spotifyService = new SpotifyService();
    this.youtubeService = new YouTubeService();
    this.activeSessions = new Map(); // Track active sync sessions
  }

  /**
   * Generate sync preview - analyze tracks and provide match predictions
   */
  async generatePreview(userId, options = {}) {
    const sessionId = uuidv4();
    
    return await logAsyncOperation(
      'sync_preview_generation',
      async () => {
        const {
          sourcePlaylistId,
          targetPlaylistId,
          sourcePlatform,
          targetPlatform,
          settings = {}
        } = options;

        logSync('preview_started', { 
          sessionId, 
          userId, 
          sourcePlatform, 
          targetPlatform,
          sourcePlaylistId,
          targetPlaylistId
        });

        // Create sync session record
        const session = await SyncSession.create({
          id: sessionId,
          user_id: userId,
          source_platform: sourcePlatform,
          source_playlist_id: sourcePlaylistId,
          target_platform: targetPlatform,
          target_playlist_id: targetPlaylistId,
          status: config.SYNC_STATUSES.PREVIEW,
          settings: settings,
          created_at: new Date()
        });

        try {
          // Get user from database to initialize services
          const User = require('../models/User');
          const user = await User.findById(userId);

          if (!user) {
            throw new Error('User not found');
          }

          // Get source tracks
          const sourceTracksResult = await this.getPlaylistTracks(
            user, 
            sourcePlaylistId, 
            sourcePlatform
          );

          if (!sourceTracksResult.success) {
            throw new Error(`Failed to get source tracks: ${sourceTracksResult.error}`);
          }

          // Get target tracks (for duplicate detection)
          const targetTracksResult = await this.getPlaylistTracks(
            user, 
            targetPlaylistId, 
            targetPlatform
          );

          if (!targetTracksResult.success) {
            throw new Error(`Failed to get target tracks: ${targetTracksResult.error}`);
          }

          const sourceTracks = sourceTracksResult.tracks;
          const targetTracks = targetTracksResult.tracks;

          // Process each source track
          const results = {
            perfectMatches: [],
            goodMatches: [],
            uncertainMatches: [],
            noMatches: [],
            duplicates: []
          };

          const totalTracks = sourceTracks.length;
          let processedTracks = 0;

          // Send initial progress update
          this.sendProgressUpdate(userId, sessionId, {
            phase: 'analyzing',
            total: totalTracks,
            processed: 0,
            currentTrack: null
          });

          for (const sourceTrack of sourceTracks) {
            try {
              // Normalize track info
              const trackInfo = this.normalizeTrackInfo(sourceTrack, sourcePlatform);

              // Send progress update
              this.sendProgressUpdate(userId, sessionId, {
                phase: 'analyzing',
                total: totalTracks,
                processed: processedTracks,
                currentTrack: trackInfo
              });

              // Check for existing track (duplicate detection)
              const existingTrack = findExistingTrack(trackInfo, targetTracks);

              if (existingTrack) {
                results.duplicates.push({
                  id: uuidv4(),
                  sourceTrack: trackInfo,
                  existingTrack: existingTrack,
                  reason: 'Already exists in target playlist'
                });
                processedTracks++;
                continue;
              }

              // Search for matches on target platform
              const searchResult = await this.searchForMatches(
                user,
                trackInfo,
                targetPlatform,
                settings
              );

              if (!searchResult.success) {
                results.noMatches.push({
                  id: uuidv4(),
                  sourceTrack: trackInfo,
                  error: searchResult.error,
                  searchAttempted: true
                });
                processedTracks++;
                continue;
              }

              // Categorize matches by confidence
              const categorized = categorizeMatches(trackInfo, searchResult.results);

              // Apply matching rules from sync.md
              if (categorized.perfect.length === 1) {
                // Single perfect match - auto-approve
                results.perfectMatches.push({
                  id: uuidv4(),
                  sourceTrack: trackInfo,
                  selectedMatch: categorized.perfect[0],
                  alternatives: [],
                  autoApproved: true,
                  reason: 'Single perfect match'
                });
              } else if (categorized.perfect.length > 1) {
                // Multiple perfect matches - auto-approve best scored
                const bestMatch = findBestMatch(trackInfo, categorized.perfect);
                results.perfectMatches.push({
                  id: uuidv4(),
                  sourceTrack: trackInfo,
                  selectedMatch: bestMatch,
                  alternatives: categorized.perfect.filter(m => m.id !== bestMatch.id),
                  autoApproved: true,
                  reason: 'Best of multiple perfect matches'
                });
              } else if (categorized.good.length === 1) {
                // Single good match - auto-approve (aggressive setting)
                results.perfectMatches.push({
                  id: uuidv4(),
                  sourceTrack: trackInfo,
                  selectedMatch: categorized.good[0],
                  alternatives: [],
                  autoApproved: true,
                  reason: 'Single good match'
                });
              } else if (categorized.good.length > 1) {
                // Multiple good matches - manual review required
                const bestMatch = findBestMatch(trackInfo, categorized.good);
                results.uncertainMatches.push({
                  id: uuidv4(),
                  sourceTrack: trackInfo,
                  suggestedMatch: bestMatch,
                  alternatives: categorized.good,
                  reason: 'Multiple good matches require review'
                });
              } else if (categorized.partial.length > 0) {
                // Partial matches - check if any can be upgraded
                const bestMatch = findBestMatch(trackInfo, categorized.partial);
                
                if (bestMatch.confidence === 'perfect') {
                  // Upgraded to perfect during best match selection
                  results.perfectMatches.push({
                    id: uuidv4(),
                    sourceTrack: trackInfo,
                    selectedMatch: bestMatch,
                    alternatives: categorized.partial.filter(m => m.id !== bestMatch.id),
                    autoApproved: true,
                    reason: 'Upgraded partial match'
                  });
                } else {
                  // Manual review required
                  results.uncertainMatches.push({
                    id: uuidv4(),
                    sourceTrack: trackInfo,
                    suggestedMatch: bestMatch,
                    alternatives: categorized.partial,
                    reason: 'Partial matches require review'
                  });
                }
              } else {
                // No acceptable matches found
                results.noMatches.push({
                  id: uuidv4(),
                  sourceTrack: trackInfo,
                  searchResults: searchResult.results,
                  reason: 'No confident matches found'
                });
              }

              processedTracks++;

              // Add small delay to respect rate limits
              if (targetPlatform === 'spotify') {
                await this.delay(config.SPOTIFY_SEARCH_DELAY);
              } else if (targetPlatform === 'youtube') {
                await this.delay(config.YOUTUBE_SEARCH_DELAY);
              }

            } catch (trackError) {
              logger.error(`Error processing track ${sourceTrack.id}:`, trackError);
              results.noMatches.push({
                id: uuidv4(),
                sourceTrack: this.normalizeTrackInfo(sourceTrack, sourcePlatform),
                error: trackError.message,
                searchAttempted: false
              });
              processedTracks++;
            }
          }

          // Save match results to database
          await this.saveMatchResults(sessionId, results);

          // Update session with results
          await SyncSession.update(sessionId, {
            statistics: {
              total: totalTracks,
              perfect: results.perfectMatches.length,
              good: results.goodMatches.length,
              uncertain: results.uncertainMatches.length,
              noMatches: results.noMatches.length,
              duplicates: results.duplicates.length
            }
          });

          // Send completion update
          this.sendProgressUpdate(userId, sessionId, {
            phase: 'completed',
            total: totalTracks,
            processed: totalTracks,
            results: results
          });

          logSync('preview_completed', { 
            sessionId, 
            userId,
            statistics: {
              total: totalTracks,
              perfect: results.perfectMatches.length,
              uncertain: results.uncertainMatches.length,
              noMatches: results.noMatches.length
            }
          });

          return {
            success: true,
            sessionId,
            results,
            statistics: {
              total: totalTracks,
              perfect: results.perfectMatches.length,
              good: results.goodMatches.length,
              uncertain: results.uncertainMatches.length,
              noMatches: results.noMatches.length,
              duplicates: results.duplicates.length
            }
          };

        } catch (error) {
          // Update session with error status
          await SyncSession.update(sessionId, {
            status: config.SYNC_STATUSES.FAILED,
            error_message: error.message
          });

          throw error;
        }
      },
      { sessionId, userId }
    );
  }

  /**
   * Execute sync with approved matches
   */
  async executeSync(userId, sessionId, approvedMatches) {
    return await logAsyncOperation(
      'sync_execution',
      async () => {
        logSync('execution_started', { sessionId, userId, matchCount: approvedMatches.length });

        // Get session and user
        const session = await SyncSession.findById(sessionId);
        if (!session || session.user_id !== userId) {
          throw new Error('Sync session not found or unauthorized');
        }

        const User = require('../models/User');
        const user = await User.findById(userId);

        if (!user) {
          throw new Error('User not found');
        }

        // Update session status
        await SyncSession.update(sessionId, {
          status: config.SYNC_STATUSES.IN_PROGRESS,
          started_at: new Date()
        });

        // Track this session as active
        this.activeSessions.set(sessionId, {
          userId,
          startTime: Date.now(),
          total: approvedMatches.length,
          processed: 0,
          successful: 0,
          failed: 0
        });

        const results = {
          total: approvedMatches.length,
          successful: 0,
          failed: 0,
          errors: []
        };

        try {
          for (let i = 0; i < approvedMatches.length; i++) {
            const match = approvedMatches[i];
            
            try {
              // Send progress update
              this.sendSyncProgressUpdate(userId, sessionId, {
                total: results.total,
                processed: i,
                successful: results.successful,
                failed: results.failed,
                currentTrack: match.sourceTrack
              });

              // Add track to target playlist
              const addResult = await this.addTrackToPlaylist(
                user,
                session.target_playlist_id,
                match.selectedMatch,
                session.target_platform
              );

              if (addResult.success) {
                results.successful++;
                
                // Update match result status
                await MatchResult.updateByMatchId(match.id, {
                  status: config.MATCH_STATUSES.SYNCED,
                  processed_at: new Date()
                });
              } else {
                results.failed++;
                results.errors.push({
                  track: match.sourceTrack,
                  error: addResult.error
                });

                // Update match result with error
                await MatchResult.updateByMatchId(match.id, {
                  status: config.MATCH_STATUSES.FAILED,
                  error_message: addResult.error,
                  processed_at: new Date()
                });
              }

              // Update active session tracking
              const activeSession = this.activeSessions.get(sessionId);
              if (activeSession) {
                activeSession.processed = i + 1;
                activeSession.successful = results.successful;
                activeSession.failed = results.failed;
              }

              // Rate limiting delay
              if (session.target_platform === 'spotify') {
                await this.delay(config.SPOTIFY_SEARCH_DELAY);
              } else if (session.target_platform === 'youtube') {
                await this.delay(config.YOUTUBE_SEARCH_DELAY);
              }

            } catch (trackError) {
              logger.error(`Error syncing track ${match.sourceTrack.id}:`, trackError);
              results.failed++;
              results.errors.push({
                track: match.sourceTrack,
                error: trackError.message
              });

              // Update match result with error
              await MatchResult.updateByMatchId(match.id, {
                status: config.MATCH_STATUSES.FAILED,
                error_message: trackError.message,
                processed_at: new Date()
              });
            }
          }

          // Update session with final results
          await SyncSession.update(sessionId, {
            status: config.SYNC_STATUSES.COMPLETED,
            completed_at: new Date(),
            statistics: {
              ...session.statistics,
              synced: results.successful,
              failed: results.failed
            }
          });

          // Send final progress update
          this.sendSyncProgressUpdate(userId, sessionId, {
            ...results,
            processed: results.total,
            completed: true
          });

          // Remove from active sessions
          this.activeSessions.delete(sessionId);

          logSync('execution_completed', { 
            sessionId, 
            userId, 
            results: {
              total: results.total,
              successful: results.successful,
              failed: results.failed
            }
          });

          return {
            success: true,
            results
          };

        } catch (error) {
          // Update session with error
          await SyncSession.update(sessionId, {
            status: config.SYNC_STATUSES.FAILED,
            error_message: error.message,
            completed_at: new Date()
          });

          // Remove from active sessions
          this.activeSessions.delete(sessionId);

          throw error;
        }
      },
      { sessionId, userId }
    );
  }

  /**
   * Cancel active sync session
   */
  async cancelSync(userId, sessionId) {
    const session = await SyncSession.findById(sessionId);
    
    if (!session || session.user_id !== userId) {
      throw new Error('Sync session not found or unauthorized');
    }

    if (session.status !== config.SYNC_STATUSES.IN_PROGRESS) {
      throw new Error('Cannot cancel sync that is not in progress');
    }

    // Update session status
    await SyncSession.update(sessionId, {
      status: config.SYNC_STATUSES.CANCELLED,
      completed_at: new Date()
    });

    // Remove from active sessions
    this.activeSessions.delete(sessionId);

    // Send cancellation update
    this.sendSyncProgressUpdate(userId, sessionId, {
      cancelled: true
    });

    logSync('sync_cancelled', { sessionId, userId });

    return { success: true };
  }

  /**
   * Get sync session status
   */
  async getSyncStatus(userId, sessionId) {
    const session = await SyncSession.findById(sessionId);
    
    if (!session || session.user_id !== userId) {
      throw new Error('Sync session not found or unauthorized');
    }

    // Get real-time progress if session is active
    const activeSession = this.activeSessions.get(sessionId);
    
    return {
      success: true,
      session: {
        id: session.id,
        status: session.status,
        statistics: session.statistics,
        created_at: session.created_at,
        started_at: session.started_at,
        completed_at: session.completed_at,
        error_message: session.error_message
      },
      realTimeProgress: activeSession || null
    };
  }

  // Helper methods

  async getPlaylistTracks(user, playlistId, platform) {
    if (platform === 'spotify') {
      return await this.spotifyService.getPlaylistTracks(user, playlistId);
    } else if (platform === 'youtube') {
      return await this.youtubeService.getPlaylistTracks(user, playlistId);
    } else {
      throw new Error(`Unsupported platform: ${platform}`);
    }
  }

  async searchForMatches(user, trackInfo, platform, settings = {}) {
    const searchQuery = `${trackInfo.artist} ${trackInfo.title}`;
    
    if (platform === 'spotify') {
      return await this.spotifyService.searchTrack(user, trackInfo.title, trackInfo.artist, {
        limit: settings.maxSearchResults || config.DEFAULT_SEARCH_LIMIT
      });
    } else if (platform === 'youtube') {
      return await this.youtubeService.searchSongs(user, searchQuery, {
        limit: settings.maxSearchResults || config.DEFAULT_SEARCH_LIMIT
      });
    } else {
      throw new Error(`Unsupported platform: ${platform}`);
    }
  }

  async addTrackToPlaylist(user, playlistId, track, platform) {
    if (platform === 'spotify') {
      return await this.spotifyService.addTrackToPlaylist(user, playlistId, track.id);
    } else if (platform === 'youtube') {
      return await this.youtubeService.addTrackToPlaylist(user, playlistId, track.id);
    } else {
      throw new Error(`Unsupported platform: ${platform}`);
    }
  }

  normalizeTrackInfo(track, platform) {
    if (platform === 'spotify') {
      return {
        id: track.id,
        title: track.name,
        artist: track.artists?.[0]?.name || 'Unknown Artist',
        artists: track.artists?.map(a => a.name) || [],
        album: track.album?.name,
        duration: track.duration_ms ? Math.round(track.duration_ms / 1000) : null,
        platform: 'spotify'
      };
    } else if (platform === 'youtube') {
      return {
        id: track.id,
        title: track.title,
        artist: track.artist || 'Unknown Artist',
        artists: track.artists || [track.artist],
        album: track.album,
        duration: track.duration,
        platform: 'youtube'
      };
    }
    
    return track;
  }

  async saveMatchResults(sessionId, results) {
    const allMatches = [
      ...results.perfectMatches,
      ...results.goodMatches,
      ...results.uncertainMatches,
      ...results.noMatches.map(nm => ({ ...nm, selectedMatch: null })),
      ...results.duplicates.map(dup => ({ ...dup, selectedMatch: dup.existingTrack }))
    ];

    for (const match of allMatches) {
      await MatchResult.create({
        id: match.id,
        session_id: sessionId,
        source_track_data: match.sourceTrack,
        matched_track_data: match.selectedMatch || match.suggestedMatch,
        confidence_level: match.selectedMatch?.confidence || match.suggestedMatch?.confidence || 'poor',
        confidence_score: match.selectedMatch?.detailedScore || match.suggestedMatch?.detailedScore || 0,
        is_approved: match.autoApproved || false,
        is_manual: false,
        status: config.MATCH_STATUSES.PENDING,
        created_at: new Date()
      });
    }
  }

  sendProgressUpdate(userId, sessionId, progress) {
    if (this.io) {
      this.io.to(`user:${userId}`).emit('sync_progress', {
        sessionId,
        ...progress
      });
    }
  }

  sendSyncProgressUpdate(userId, sessionId, progress) {
    if (this.io) {
      this.io.to(`user:${userId}`).emit('sync_execution_progress', {
        sessionId,
        ...progress
      });
    }
  }

  delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

module.exports = SyncService;