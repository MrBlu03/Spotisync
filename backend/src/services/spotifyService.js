const SpotifyWebApi = require('spotify-web-api-node');
const { logger } = require('../utils/logger');
const { decrypt } = require('../utils/encryption');
const { 
  normalizeString, 
  normalizeTrackName, 
  cleanArtistForMatching 
} = require('../utils/normalization');
const { calculateMatchConfidence } = require('../utils/matching');
const config = require('../config/config');

class SpotifyService {
  constructor() {
    this.spotifyApi = new SpotifyWebApi({
      clientId: config.SPOTIFY_CLIENT_ID,
      clientSecret: config.SPOTIFY_CLIENT_SECRET,
      redirectUri: config.SPOTIFY_REDIRECT_URI
    });
  }

  // Initialize with user tokens
  async initializeWithUser(user) {
    try {
      if (!user.spotify_tokens) {
        throw new Error('No Spotify tokens found for user');
      }

      const tokens = JSON.parse(decrypt(user.spotify_tokens));
      
      // Check if token is expired
      const tokenAge = Date.now() - tokens.obtained_at;
      const expiresIn = tokens.expires_in * 1000; // Convert to ms
      
      if (tokenAge >= expiresIn) {
        // Refresh token
        await this.refreshToken(user, tokens.refresh_token);
      } else {
        this.spotifyApi.setAccessToken(tokens.access_token);
        this.spotifyApi.setRefreshToken(tokens.refresh_token);
      }

      return true;
    } catch (error) {
      logger.error('Failed to initialize Spotify API with user tokens:', error);
      throw error;
    }
  }

  // Refresh Spotify token
  async refreshToken(user, refreshToken) {
    try {
      this.spotifyApi.setRefreshToken(refreshToken);
      const data = await this.spotifyApi.refreshAccessToken();
      
      const newTokens = {
        access_token: data.body.access_token,
        refresh_token: refreshToken, // Refresh token usually doesn't change
        expires_in: data.body.expires_in,
        obtained_at: Date.now()
      };

      // Update user with new tokens
      const User = require('../models/User');
      const { encrypt } = require('../utils/encryption');
      
      await User.update(user.id, {
        spotify_tokens: encrypt(JSON.stringify(newTokens))
      });

      this.spotifyApi.setAccessToken(newTokens.access_token);
      
      logger.info('Spotify token refreshed successfully', { userId: user.id });
      return newTokens;
    } catch (error) {
      logger.error('Failed to refresh Spotify token:', error);
      throw error;
    }
  }

  // Get user's playlists
  async getUserPlaylists(user, options = {}) {
    try {
      await this.initializeWithUser(user);
      
      const { limit = 50, offset = 0 } = options;
      
      const data = await this.spotifyApi.getUserPlaylists({ limit, offset });
      
      const playlists = data.body.items.map(playlist => ({
        id: playlist.id,
        name: playlist.name,
        description: playlist.description,
        public: playlist.public,
        collaborative: playlist.collaborative,
        owner: {
          id: playlist.owner.id,
          display_name: playlist.owner.display_name
        },
        tracks: {
          total: playlist.tracks.total
        },
        images: playlist.images,
        external_urls: playlist.external_urls,
        snapshot_id: playlist.snapshot_id
      }));

      return {
        success: true,
        playlists,
        total: data.body.total,
        limit: data.body.limit,
        offset: data.body.offset
      };
    } catch (error) {
      logger.error('Failed to get Spotify playlists:', error);
      return {
        success: false,
        error: error.message || 'Failed to fetch playlists'
      };
    }
  }

  // Get playlist tracks
  async getPlaylistTracks(user, playlistId, options = {}) {
    try {
      await this.initializeWithUser(user);
      
      const { limit = 100, offset = 0 } = options;
      
      const data = await this.spotifyApi.getPlaylistTracks(playlistId, { limit, offset });
      
      const tracks = data.body.items
        .filter(item => item.track && item.track.type === 'track')
        .map(item => ({
          id: item.track.id,
          name: item.track.name,
          artists: item.track.artists.map(artist => ({
            id: artist.id,
            name: artist.name
          })),
          album: {
            id: item.track.album.id,
            name: item.track.album.name,
            images: item.track.album.images
          },
          duration_ms: item.track.duration_ms,
          explicit: item.track.explicit,
          popularity: item.track.popularity,
          preview_url: item.track.preview_url,
          external_urls: item.track.external_urls,
          added_at: item.added_at,
          added_by: item.added_by
        }));

      return {
        success: true,
        tracks,
        total: data.body.total,
        limit: data.body.limit,
        offset: data.body.offset
      };
    } catch (error) {
      logger.error('Failed to get playlist tracks:', error);
      return {
        success: false,
        error: error.message || 'Failed to fetch playlist tracks'
      };
    }
  }

  // Search for tracks with multi-query strategy
  async searchTrack(user, title, artist, options = {}) {
    try {
      await this.initializeWithUser(user);
      
      const { limit = 10, includeVersions = false } = options;
      
      // Clean search terms
      const cleanTitle = this.cleanSearchTerm(title);
      const cleanArtist = this.cleanSearchTerm(artist);
      
      // Multi-query search strategy (4-tier approach)
      const searchQueries = [
        // 1. Exact quoted search
        `track:"${cleanTitle}" artist:"${cleanArtist}"`,
        // 2. Field-specific search
        `track:${cleanTitle} artist:${cleanArtist}`,
        // 3. Quoted terms
        `"${cleanTitle}" "${cleanArtist}"`,
        // 4. Basic search
        `${cleanTitle} ${cleanArtist}`
      ];

      let allResults = [];
      
      // Execute searches with delays
      for (let i = 0; i < searchQueries.length; i++) {
        try {
          if (i > 0) {
            // Add delay between searches to respect rate limits
            await this.delay(config.SPOTIFY_SEARCH_DELAY);
          }
          
          const query = searchQueries[i];
          const searchResult = await this.spotifyApi.searchTracks(query, { 
            limit: Math.min(limit, 20) 
          });
          
          const tracks = searchResult.body.tracks.items.map(track => ({
            ...track,
            searchQuery: query,
            searchIndex: i
          }));
          
          allResults.push(...tracks);
          
          // If we got good results from early queries, we might not need to continue
          if (i < 2 && tracks.length >= limit) {
            break;
          }
        } catch (searchError) {
          logger.warn(`Search query ${i + 1} failed:`, searchError.message);
          continue;
        }
      }

      // Remove duplicates based on track ID
      const uniqueResults = this.removeDuplicates(allResults);
      
      // Filter special versions if requested
      let filteredResults = uniqueResults;
      if (!includeVersions) {
        filteredResults = this.filterSpecialVersions(uniqueResults, title, artist);
      }
      
      // Calculate confidence scores
      const resultsWithConfidence = filteredResults.map(track => ({
        ...track,
        confidence: calculateMatchConfidence({
          title: title,
          artist: artist
        }, {
          name: track.name,
          artists: track.artists
        }),
        matchScore: this.calculateDetailedScore({
          title: title,
          artist: artist
        }, track)
      }));
      
      // Sort by confidence and match score
      resultsWithConfidence.sort((a, b) => {
        const confidenceOrder = { 'perfect': 4, 'good': 3, 'partial': 2, 'poor': 1 };
        const aConfidence = confidenceOrder[a.confidence] || 0;
        const bConfidence = confidenceOrder[b.confidence] || 0;
        
        if (aConfidence !== bConfidence) {
          return bConfidence - aConfidence;
        }
        
        return b.matchScore - a.matchScore;
      });
      
      // Limit results
      const finalResults = resultsWithConfidence.slice(0, limit);
      
      return {
        success: true,
        results: finalResults,
        totalFound: uniqueResults.length,
        searchQueries: searchQueries
      };
      
    } catch (error) {
      logger.error('Spotify track search failed:', error);
      return {
        success: false,
        error: error.message || 'Search failed'
      };
    }
  }

  // Add track to playlist
  async addTrackToPlaylist(user, playlistId, trackId) {
    try {
      await this.initializeWithUser(user);
      
      const trackUri = `spotify:track:${trackId}`;
      const result = await this.spotifyApi.addTracksToPlaylist(playlistId, [trackUri]);
      
      return {
        success: true,
        snapshot_id: result.body.snapshot_id
      };
    } catch (error) {
      logger.error('Failed to add track to Spotify playlist:', error);
      return {
        success: false,
        error: error.message || 'Failed to add track to playlist'
      };
    }
  }

  // Create playlist
  async createPlaylist(user, name, options = {}) {
    try {
      await this.initializeWithUser(user);
      
      const { description = '', public = false, collaborative = false } = options;
      
      // Get user profile to create playlist
      const userProfile = await this.spotifyApi.getMe();
      const userId = userProfile.body.id;
      
      const result = await this.spotifyApi.createPlaylist(userId, name, {
        description,
        public,
        collaborative
      });
      
      return {
        success: true,
        playlist: {
          id: result.body.id,
          name: result.body.name,
          description: result.body.description,
          public: result.body.public,
          collaborative: result.body.collaborative,
          external_urls: result.body.external_urls,
          snapshot_id: result.body.snapshot_id
        }
      };
    } catch (error) {
      logger.error('Failed to create Spotify playlist:', error);
      return {
        success: false,
        error: error.message || 'Failed to create playlist'
      };
    }
  }

  // Helper methods

  cleanSearchTerm(term) {
    return term
      .toLowerCase()
      .replace(/[^\w\s]/g, ' ') // Special chars → spaces
      .replace(/\s+/g, ' ')     // Multiple spaces → single
      .trim();
  }

  removeDuplicates(tracks) {
    const seen = new Set();
    return tracks.filter(track => {
      if (seen.has(track.id)) {
        return false;
      }
      seen.add(track.id);
      return true;
    });
  }

  filterSpecialVersions(tracks, originalTitle, originalArtist) {
    const specialVersions = ['live', 'instrumental', 'remix', 'acoustic', 'cover', 'edit'];
    
    // Check which special versions exist in original
    const originalTitleLower = originalTitle.toLowerCase();
    const containsSpecialVersions = specialVersions.reduce((acc, version) => {
      acc[version] = originalTitleLower.includes(version);
      return acc;
    }, {});
    
    return tracks.filter(track => {
      const trackNameLower = track.name.toLowerCase();
      
      // If original doesn't contain a special version, filter out tracks that do
      for (const version of specialVersions) {
        if (!containsSpecialVersions[version] && trackNameLower.includes(version)) {
          return false;
        }
      }
      
      return true;
    });
  }

  calculateDetailedScore(originalTrack, spotifyTrack) {
    let score = 0;
    
    const originalTitle = normalizeTrackName(originalTrack.title);
    const spotifyTitle = normalizeTrackName(spotifyTrack.name);
    const originalArtist = cleanArtistForMatching(originalTrack.artist);
    const spotifyArtist = cleanArtistForMatching(spotifyTrack.artists[0].name);
    
    // Title matching (60% of score)
    if (originalTitle === spotifyTitle) {
      score += 60; // Perfect title match
    } else if (originalTitle.includes(spotifyTitle) || spotifyTitle.includes(originalTitle)) {
      score += 40; // Partial title match
    } else {
      // Common words analysis
      const originalWords = originalTitle.split(' ').filter(word => word.length > 2);
      const spotifyWords = spotifyTitle.split(' ').filter(word => word.length > 2);
      
      const commonWords = originalWords.filter(word => 
        spotifyWords.some(sw => sw.includes(word) || word.includes(sw))
      );
      
      score += Math.min(30, (commonWords.length / Math.max(originalWords.length, 1)) * 30);
    }
    
    // Artist matching (40% of score)
    if (originalArtist === spotifyArtist) {
      score += 40; // Perfect artist match
    } else if (originalArtist.includes(spotifyArtist) || spotifyArtist.includes(originalArtist)) {
      score += 20; // Partial artist match
    }
    
    // Popularity bonus (small factor)
    if (spotifyTrack.popularity) {
      score += (spotifyTrack.popularity / 100) * 5;
    }
    
    return Math.round(score * 100) / 100; // Round to 2 decimal places
  }

  delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

module.exports = SpotifyService;