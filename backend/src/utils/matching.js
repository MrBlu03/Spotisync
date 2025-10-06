/**
 * Confidence scoring system for song matching
 * Implements the sophisticated 4-tier system from sync.md
 */

const {
  normalizeString,
  normalizeTrackName,
  cleanArtistForMatching,
  containsMatch,
  strongContainsMatch,
  detectSpecialVersions,
  areVersionsCompatible,
  calculateSimilarity,
  calculateWordOverlap
} = require('./normalization');

const config = require('../config/config');

/**
 * Calculate match confidence between original track and potential match
 * Returns: 'perfect', 'good', 'partial', or 'poor'
 */
const calculateMatchConfidence = (originalTrack, potentialMatch) => {
  // 1. Special Version Rejection (immediate poor rating)
  const originalVersions = detectSpecialVersions(originalTrack.title);
  const matchVersions = detectSpecialVersions(potentialMatch.name);
  
  // If potential match has special version that original doesn't have
  const specialVersions = ['live', 'instrumental', 'remix', 'acoustic', 'cover', 'edit'];
  for (const version of specialVersions) {
    if (matchVersions[version] && !originalVersions[version]) {
      return config.CONFIDENCE_LEVELS.POOR;
    }
  }
  
  // 2. Normalize for comparison
  const normalizedOriginalTitle = normalizeTrackName(originalTrack.title);
  const normalizedMatchTitle = normalizeTrackName(potentialMatch.name);
  const normalizedOriginalArtist = cleanArtistForMatching(originalTrack.artist);
  
  // Handle multiple artists in potential match
  const matchArtists = Array.isArray(potentialMatch.artists) 
    ? potentialMatch.artists.map(a => a.name || a) 
    : [potentialMatch.artist || potentialMatch.artists?.[0]?.name || ''];
  
  const normalizedMatchArtists = matchArtists.map(artist => cleanArtistForMatching(artist));
  
  // 3. Calculate different types of matches
  const titleMatch = normalizedOriginalTitle === normalizedMatchTitle;
  const titlePartialMatch = containsMatch(normalizedOriginalTitle, normalizedMatchTitle);
  const titleStrongMatch = strongContainsMatch(normalizedOriginalTitle, normalizedMatchTitle);
  
  // Artist matching - check against all artists
  const artistMatch = normalizedMatchArtists.some(artist => 
    normalizedOriginalArtist === artist
  );
  const artistPartialMatch = normalizedMatchArtists.some(artist => 
    containsMatch(normalizedOriginalArtist, artist)
  );
  const artistStrongMatch = normalizedMatchArtists.some(artist => 
    strongContainsMatch(normalizedOriginalArtist, artist)
  );
  
  // 4. Apply confidence logic from sync.md
  
  // Perfect match conditions
  if (titleMatch && artistMatch) {
    return config.CONFIDENCE_LEVELS.PERFECT;
  }
  
  // Enhanced perfect matching for high-quality partials
  if (titleStrongMatch && artistStrongMatch) {
    return config.CONFIDENCE_LEVELS.PERFECT;
  }
  
  if ((titleMatch && artistStrongMatch) || (artistMatch && titleStrongMatch)) {
    return config.CONFIDENCE_LEVELS.PERFECT;
  }
  
  // Good match conditions
  if ((titleMatch && artistPartialMatch) || (artistMatch && titlePartialMatch)) {
    return config.CONFIDENCE_LEVELS.GOOD;
  }
  
  if (titlePartialMatch && artistPartialMatch) {
    return config.CONFIDENCE_LEVELS.GOOD;
  }
  
  // Additional good match: high similarity scores
  const titleSimilarity = calculateSimilarity(normalizedOriginalTitle, normalizedMatchTitle);
  const bestArtistSimilarity = Math.max(...normalizedMatchArtists.map(artist => 
    calculateSimilarity(normalizedOriginalArtist, artist)
  ));
  
  if (titleSimilarity > 0.85 && bestArtistSimilarity > 0.8) {
    return config.CONFIDENCE_LEVELS.GOOD;
  }
  
  // Partial match conditions
  if (titleMatch || artistMatch || titlePartialMatch || artistPartialMatch) {
    return config.CONFIDENCE_LEVELS.PARTIAL;
  }
  
  // Check word overlap for partial matches
  const titleWordOverlap = calculateWordOverlap(originalTrack.title, potentialMatch.name);
  const artistWordOverlap = Math.max(...matchArtists.map(artist => 
    calculateWordOverlap(originalTrack.artist, artist)
  ));
  
  if (titleWordOverlap > 0.6 || artistWordOverlap > 0.7) {
    return config.CONFIDENCE_LEVELS.PARTIAL;
  }
  
  // Poor match (default)
  return config.CONFIDENCE_LEVELS.POOR;
};

/**
 * Calculate detailed numerical score for ranking matches
 * Used for selecting best match when multiple candidates exist
 */
const calculateDetailedScore = (originalTrack, potentialMatch) => {
  let score = 0;
  
  const originalTitle = normalizeTrackName(originalTrack.title);
  const matchTitle = normalizeTrackName(potentialMatch.name);
  const originalArtist = cleanArtistForMatching(originalTrack.artist);
  
  // Handle multiple artists
  const matchArtists = Array.isArray(potentialMatch.artists) 
    ? potentialMatch.artists.map(a => a.name || a) 
    : [potentialMatch.artist || potentialMatch.artists?.[0]?.name || ''];
  
  const matchArtist = cleanArtistForMatching(matchArtists[0] || '');
  
  // Title matching (60% of score)
  if (originalTitle === matchTitle) {
    score += 60; // Perfect title match
  } else if (containsMatch(originalTitle, matchTitle)) {
    score += 40; // Partial title match
  } else {
    // Word overlap analysis
    const wordOverlap = calculateWordOverlap(originalTrack.title, potentialMatch.name);
    score += wordOverlap * 30;
  }
  
  // Artist matching (40% of score)
  const bestArtistMatch = Math.max(...matchArtists.map(artist => {
    const cleanArtist = cleanArtistForMatching(artist);
    if (originalArtist === cleanArtist) {
      return 40; // Perfect artist match
    } else if (containsMatch(originalArtist, cleanArtist)) {
      return 20; // Partial artist match
    } else {
      const wordOverlap = calculateWordOverlap(originalTrack.artist, artist);
      return wordOverlap * 15;
    }
  }));
  
  score += bestArtistMatch;
  
  // Bonus factors
  
  // Confidence bonus (5% of score)
  const confidence = calculateMatchConfidence(originalTrack, potentialMatch);
  const confidenceBonus = {
    [config.CONFIDENCE_LEVELS.PERFECT]: 5,
    [config.CONFIDENCE_LEVELS.GOOD]: 3,
    [config.CONFIDENCE_LEVELS.PARTIAL]: 1,
    [config.CONFIDENCE_LEVELS.POOR]: 0
  };
  score += confidenceBonus[confidence] || 0;
  
  // Popularity bonus (small factor for Spotify tracks)
  if (potentialMatch.popularity) {
    score += (potentialMatch.popularity / 100) * 2;
  }
  
  // Duration similarity bonus (if available)
  if (originalTrack.duration && potentialMatch.duration_ms) {
    const originalDurationSeconds = originalTrack.duration;
    const matchDurationSeconds = potentialMatch.duration_ms / 1000;
    const durationDiff = Math.abs(originalDurationSeconds - matchDurationSeconds);
    
    // Bonus if duration difference is less than 30 seconds
    if (durationDiff < 30) {
      score += 2;
    } else if (durationDiff < 60) {
      score += 1;
    }
  }
  
  // Penalize special versions if original doesn't have them
  const originalVersions = detectSpecialVersions(originalTrack.title);
  const matchVersions = detectSpecialVersions(potentialMatch.name);
  
  const versionPenalties = {
    live: -5,
    instrumental: -10,
    remix: -8,
    acoustic: -3,
    cover: -15
  };
  
  for (const [version, penalty] of Object.entries(versionPenalties)) {
    if (matchVersions[version] && !originalVersions[version]) {
      score += penalty;
    }
  }
  
  return Math.max(0, Math.round(score * 100) / 100); // Ensure non-negative, round to 2 decimal places
};

/**
 * Find best match from a list of potential matches
 */
const findBestMatch = (originalTrack, potentialMatches) => {
  if (!potentialMatches || potentialMatches.length === 0) {
    return null;
  }
  
  // Calculate scores for all matches
  const scoredMatches = potentialMatches.map(match => ({
    ...match,
    confidence: calculateMatchConfidence(originalTrack, match),
    detailedScore: calculateDetailedScore(originalTrack, match)
  }));
  
  // Sort by confidence first, then by detailed score
  const confidenceOrder = {
    [config.CONFIDENCE_LEVELS.PERFECT]: 4,
    [config.CONFIDENCE_LEVELS.GOOD]: 3,
    [config.CONFIDENCE_LEVELS.PARTIAL]: 2,
    [config.CONFIDENCE_LEVELS.POOR]: 1
  };
  
  scoredMatches.sort((a, b) => {
    const aConfidenceScore = confidenceOrder[a.confidence] || 0;
    const bConfidenceScore = confidenceOrder[b.confidence] || 0;
    
    if (aConfidenceScore !== bConfidenceScore) {
      return bConfidenceScore - aConfidenceScore;
    }
    
    return b.detailedScore - a.detailedScore;
  });
  
  return scoredMatches[0];
};

/**
 * Categorize matches by confidence level
 */
const categorizeMatches = (originalTrack, potentialMatches) => {
  const categories = {
    [config.CONFIDENCE_LEVELS.PERFECT]: [],
    [config.CONFIDENCE_LEVELS.GOOD]: [],
    [config.CONFIDENCE_LEVELS.PARTIAL]: [],
    [config.CONFIDENCE_LEVELS.POOR]: []
  };
  
  potentialMatches.forEach(match => {
    const confidence = calculateMatchConfidence(originalTrack, match);
    const detailedScore = calculateDetailedScore(originalTrack, match);
    
    const enhancedMatch = {
      ...match,
      confidence,
      detailedScore
    };
    
    categories[confidence].push(enhancedMatch);
  });
  
  // Sort each category by detailed score
  Object.keys(categories).forEach(level => {
    categories[level].sort((a, b) => b.detailedScore - a.detailedScore);
  });
  
  return categories;
};

/**
 * Check if a track already exists in a playlist (duplicate detection)
 */
const findExistingTrack = (youtubeTrack, spotifyTracks) => {
  for (const spotifyTrack of spotifyTracks) {
    // 1. Exact matches
    const titleMatch = normalizeString(youtubeTrack.title) === normalizeString(spotifyTrack.name);
    const artistMatch = spotifyTrack.artists.some(artist => 
      normalizeString(youtubeTrack.artist) === normalizeString(artist.name)
    );
    
    if (titleMatch && artistMatch) {
      return spotifyTrack;
    }
    
    // 2. Strong partial matches with length checks
    const titlePartialMatch = strongContainsMatch(youtubeTrack.title, spotifyTrack.name);
    const artistPartialMatch = spotifyTrack.artists.some(artist => 
      strongContainsMatch(youtubeTrack.artist, artist.name)
    );
    
    if (titlePartialMatch && artistPartialMatch) {
      return spotifyTrack;
    }
    
    // 3. Confidence-based matching
    const confidence = calculateMatchConfidence(youtubeTrack, {
      name: spotifyTrack.name,
      artists: spotifyTrack.artists
    });
    
    if (confidence === config.CONFIDENCE_LEVELS.PERFECT || confidence === config.CONFIDENCE_LEVELS.GOOD) {
      return spotifyTrack;
    }
  }
  
  return null;
};

/**
 * Validate match quality (additional quality checks)
 */
const validateMatchQuality = (originalTrack, potentialMatch, options = {}) => {
  const { 
    minTitleLength = 3,
    minArtistLength = 2,
    maxLengthDifference = 0.5 // 50% difference
  } = options;
  
  // Basic length validations
  if (originalTrack.title.length < minTitleLength || 
      potentialMatch.name.length < minTitleLength) {
    return { valid: false, reason: 'Title too short' };
  }
  
  if (originalTrack.artist.length < minArtistLength) {
    return { valid: false, reason: 'Artist name too short' };
  }
  
  // Length difference check
  const titleLengthRatio = Math.min(originalTrack.title.length, potentialMatch.name.length) /
                          Math.max(originalTrack.title.length, potentialMatch.name.length);
  
  if (titleLengthRatio < (1 - maxLengthDifference)) {
    return { valid: false, reason: 'Title length difference too large' };
  }
  
  // Version compatibility
  if (!areVersionsCompatible(originalTrack.title, potentialMatch.name)) {
    return { valid: false, reason: 'Incompatible versions' };
  }
  
  return { valid: true };
};

module.exports = {
  calculateMatchConfidence,
  calculateDetailedScore,
  findBestMatch,
  categorizeMatches,
  findExistingTrack,
  validateMatchQuality
};