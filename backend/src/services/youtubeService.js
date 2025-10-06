const axios = require('axios');
const { logger } = require('../utils/logger');
const { decrypt } = require('../utils/encryption');
const config = require('../config/config');

class YouTubeService {
  constructor() {
    this.pythonServiceUrl = config.PYTHON_SERVICE_URL;
    this.timeout = config.EXTERNAL_REQUEST_TIMEOUT;
  }

  // Validate YouTube Music credentials
  async validateCredentials(credentials) {
    try {
      const response = await axios.post(
        `${this.pythonServiceUrl}/validate-credentials`,
        {
          cookies: credentials
        },
        {
          timeout: this.timeout,
          headers: {
            'Content-Type': 'application/json'
          }
        }
      );

      return response.data;
    } catch (error) {
      logger.error('YouTube credential validation failed:', error);
      
      if (error.code === 'ECONNREFUSED') {
        return {
          success: false,
          error: 'YouTube Music service is unavailable'
        };
      }
      
      if (error.response?.data) {
        return error.response.data;
      }
      
      return {
        success: false,
        error: 'Failed to validate YouTube Music credentials'
      };
    }
  }

  // Initialize with user credentials
  async initializeWithUser(user) {
    try {
      if (!user.youtube_credentials) {
        throw new Error('No YouTube Music credentials found for user');
      }

      const credentials = decrypt(user.youtube_credentials);
      return credentials;
    } catch (error) {
      logger.error('Failed to initialize YouTube Music with user credentials:', error);
      throw error;
    }
  }

  // Search for songs
  async searchSongs(user, query, options = {}) {
    try {
      const credentials = await this.initializeWithUser(user);
      const { limit = 10 } = options;

      const response = await axios.post(
        `${this.pythonServiceUrl}/search`,
        {
          query,
          credentials,
          limit
        },
        {
          timeout: this.timeout,
          headers: {
            'Content-Type': 'application/json'
          }
        }
      );

      if (response.data.success) {
        // Process and enhance results
        const enhancedResults = this.enhanceSearchResults(response.data.results, query);
        
        return {
          success: true,
          results: enhancedResults,
          totalFound: response.data.results.length
        };
      } else {
        return response.data;
      }
    } catch (error) {
      logger.error('YouTube Music search failed:', error);
      return {
        success: false,
        error: this.handleError(error)
      };
    }
  }

  // Get user's playlists
  async getUserPlaylists(user, options = {}) {
    try {
      const credentials = await this.initializeWithUser(user);
      const { limit = 25 } = options;

      const response = await axios.post(
        `${this.pythonServiceUrl}/user-playlists`,
        {
          credentials,
          limit
        },
        {
          timeout: this.timeout,
          headers: {
            'Content-Type': 'application/json'
          }
        }
      );

      if (response.data.success) {
        const processedPlaylists = response.data.playlists.map(playlist => ({
          id: playlist.browseId || playlist.playlistId,
          name: playlist.title,
          description: playlist.description || '',
          thumbnail: playlist.thumbnails?.[0]?.url,
          trackCount: playlist.count || 0,
          owner: playlist.author,
          privacy: playlist.privacy || 'PRIVATE',
          created: playlist.year
        }));

        return {
          success: true,
          playlists: processedPlaylists,
          total: processedPlaylists.length
        };
      } else {
        return response.data;
      }
    } catch (error) {
      logger.error('Failed to get YouTube Music playlists:', error);
      return {
        success: false,
        error: this.handleError(error)
      };
    }
  }

  // Get playlist tracks
  async getPlaylistTracks(user, playlistId, options = {}) {
    try {
      const credentials = await this.initializeWithUser(user);
      const { limit } = options;

      const response = await axios.post(
        `${this.pythonServiceUrl}/playlist`,
        {
          playlist_id: playlistId,
          credentials,
          limit
        },
        {
          timeout: this.timeout,
          headers: {
            'Content-Type': 'application/json'
          }
        }
      );

      if (response.data.success) {
        const processedTracks = response.data.tracks.map(track => ({
          id: track.videoId,
          title: track.title,
          artist: track.artists?.[0]?.name || 'Unknown Artist',
          artists: track.artists || [],
          album: track.album?.name,
          duration: track.duration_seconds,
          thumbnail: track.thumbnails?.[0]?.url,
          isAvailable: track.isAvailable !== false,
          isExplicit: track.isExplicit || false
        }));

        return {
          success: true,
          playlist: response.data.playlist,
          tracks: processedTracks,
          total: processedTracks.length
        };
      } else {
        return response.data;
      }
    } catch (error) {
      logger.error('Failed to get YouTube Music playlist tracks:', error);
      return {
        success: false,
        error: this.handleError(error)
      };
    }
  }

  // Add track to playlist
  async addTrackToPlaylist(user, playlistId, videoId) {
    try {
      const credentials = await this.initializeWithUser(user);

      const response = await axios.post(
        `${this.pythonServiceUrl}/add-to-playlist`,
        {
          playlist_id: playlistId,
          video_id: videoId
        },
        {
          timeout: this.timeout,
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${credentials}`
          }
        }
      );

      return response.data;
    } catch (error) {
      logger.error('Failed to add track to YouTube Music playlist:', error);
      return {
        success: false,
        error: this.handleError(error)
      };
    }
  }

  // Create playlist
  async createPlaylist(user, title, options = {}) {
    try {
      const credentials = await this.initializeWithUser(user);
      const { description = '', privacyStatus = 'PRIVATE' } = options;

      const response = await axios.post(
        `${this.pythonServiceUrl}/create-playlist`,
        {
          title,
          description,
          privacy_status: privacyStatus
        },
        {
          timeout: this.timeout,
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${credentials}`
          }
        }
      );

      return response.data;
    } catch (error) {
      logger.error('Failed to create YouTube Music playlist:', error);
      return {
        success: false,
        error: this.handleError(error)
      };
    }
  }

  // Helper methods

  enhanceSearchResults(results, originalQuery) {
    return results.map(track => {
      // Extract artist priority score based on query
      const artistRelevanceScore = this.calculateArtistRelevance(track, originalQuery);
      
      return {
        id: track.videoId,
        title: track.title,
        artist: track.artists?.[0]?.name || 'Unknown Artist',
        artists: track.artists || [],
        album: track.album?.name,
        duration: track.duration_seconds,
        thumbnail: track.thumbnails?.[0]?.url,
        isAvailable: track.isAvailable !== false,
        isExplicit: track.isExplicit || false,
        artistRelevanceScore,
        // Additional metadata for matching
        resultType: track.resultType,
        category: track.category
      };
    }).sort((a, b) => b.artistRelevanceScore - a.artistRelevanceScore);
  }

  calculateArtistRelevance(track, originalQuery) {
    if (!track.artists || track.artists.length === 0) {
      return 0;
    }

    const queryLower = originalQuery.toLowerCase();
    const trackArtist = track.artists[0].name.toLowerCase();

    // Extract potential artist from query (rough heuristic)
    const queryParts = queryLower.split(' ');
    
    // Try to find artist matches
    let maxRelevance = 0;
    
    for (const part of queryParts) {
      if (part.length < 2) continue;
      
      if (trackArtist === part) {
        maxRelevance = Math.max(maxRelevance, 3); // Exact match
      } else if (trackArtist.includes(part)) {
        maxRelevance = Math.max(maxRelevance, 2); // Contains match
      } else if (part.includes(trackArtist)) {
        maxRelevance = Math.max(maxRelevance, 1); // Partial match
      }
    }
    
    return maxRelevance;
  }

  handleError(error) {
    if (error.code === 'ECONNREFUSED') {
      return 'YouTube Music service is unavailable';
    }
    
    if (error.response?.status === 401) {
      return 'YouTube Music credentials are invalid or expired';
    }
    
    if (error.response?.status === 429) {
      return 'Rate limit exceeded. Please try again later.';
    }
    
    if (error.response?.data?.error) {
      return error.response.data.error;
    }
    
    return error.message || 'YouTube Music service error';
  }

  // Check service health
  async checkHealth() {
    try {
      const response = await axios.get(
        `${this.pythonServiceUrl}/health`,
        { timeout: 5000 }
      );
      
      return {
        success: true,
        status: response.data.status,
        service: response.data.service
      };
    } catch (error) {
      logger.error('YouTube Music service health check failed:', error);
      return {
        success: false,
        error: 'Service unavailable'
      };
    }
  }

  // Sort results by artist priority (from spec)
  sortByArtistPriority(songs, searchArtist) {
    const normalizedSearchArtist = searchArtist.toLowerCase().trim();
    
    return songs.sort((a, b) => {
      const aArtist = (a.artist || '').toLowerCase().trim();
      const bArtist = (b.artist || '').toLowerCase().trim();
      
      const aExactMatch = aArtist === normalizedSearchArtist;
      const bExactMatch = bArtist === normalizedSearchArtist;
      
      if (aExactMatch && !bExactMatch) return -1;
      if (bExactMatch && !aExactMatch) return 1;
      
      const aContains = aArtist.includes(normalizedSearchArtist);
      const bContains = bArtist.includes(normalizedSearchArtist);
      
      if (aContains && !bContains) return -1;
      if (bContains && !aContains) return 1;
      
      const aContained = normalizedSearchArtist.includes(aArtist);
      const bContained = normalizedSearchArtist.includes(bArtist);
      
      if (aContained && !bContained) return -1;
      if (bContained && !aContained) return 1;
      
      return 0;
    });
  }
}

// Export standalone validation function
const validateYouTubeCredentials = async (credentials) => {
  const service = new YouTubeService();
  return await service.validateCredentials(credentials);
};

module.exports = { 
  YouTubeService,
  validateYouTubeCredentials
};