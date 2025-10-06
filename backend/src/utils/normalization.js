/**
 * String normalization utilities for song matching
 * Based on the sophisticated matching system from sync.md
 */

// Universal normalization function
const normalizeString = (str) => {
  if (!str) return '';
  return str
    .toLowerCase()
    .replace(/[^\w\s]/g, '') // Remove special characters
    .replace(/\s+/g, ' ')    // Multiple spaces → single space
    .trim();
};

// Track-specific normalization
const normalizeTrackName = (name) => {
  if (!name) return '';
  
  return normalizeString(name)
    .replace(/\bfeat\.?\b|\bft\.?\b/gi, '') // Remove feat./ft.
    .replace(/\bfeaturing\b/gi, '')        // Remove featuring
    .replace(/\band\s/gi, '')              // Remove "and"
    .replace(/\bwith\s/gi, '')             // Remove "with"
    .replace(/\s+/g, ' ')                  // Normalize whitespace
    .trim();
};

// Artist-specific cleaning
const cleanArtistForMatching = (artistName) => {
  if (!artistName) return '';
  
  return artistName
    .replace(/\s*-\s*Topic\s*$/i, '')    // Remove "- Topic" (YouTube auto-generated)
    .replace(/\s*VEVO\s*$/i, '')         // Remove "VEVO"
    .replace(/\s*Official\s*$/i, '')     // Remove "Official"
    .replace(/\s*Records?\s*$/i, '')     // Remove "Records"
    .replace(/\s*Music\s*$/i, '')        // Remove "Music"
    .replace(/\s*Entertainment\s*$/i, '') // Remove "Entertainment"
    .trim();
};

// Search term cleaning (for API queries)
const cleanSearchTerm = (term) => {
  if (!term) return '';
  
  return term
    .toLowerCase()
    .replace(/[^\w\s]/g, ' ')  // Special chars → spaces
    .replace(/\s+/g, ' ')      // Multiple spaces → single
    .trim();
};

// Remove common words that don't help with matching
const removeStopWords = (str) => {
  if (!str) return '';
  
  const stopWords = [
    'the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 'of', 'with', 'by',
    'from', 'up', 'about', 'into', 'through', 'during', 'before', 'after', 'above', 'below',
    'between', 'among', 'within', 'without', 'along', 'following', 'across', 'behind',
    'beyond', 'plus', 'except', 'but', 'until', 'unless', 'since', 'while'
  ];
  
  return str
    .split(' ')
    .filter(word => word.length > 2 && !stopWords.includes(word))
    .join(' ');
};

// Extract meaningful words for comparison
const extractMeaningfulWords = (str) => {
  if (!str) return [];
  
  const normalized = removeStopWords(normalizeString(str));
  return normalized
    .split(' ')
    .filter(word => word.length > 2)
    .map(word => word.trim())
    .filter(word => word.length > 0);
};

// Check if strings contain each other
const containsMatch = (str1, str2, minLength = 3) => {
  if (!str1 || !str2) return false;
  
  const norm1 = normalizeString(str1);
  const norm2 = normalizeString(str2);
  
  // Both strings must be at least minLength
  if (norm1.length < minLength || norm2.length < minLength) {
    return false;
  }
  
  return norm1.includes(norm2) || norm2.includes(norm1);
};

// Strong containment match (stricter requirements)
const strongContainsMatch = (str1, str2, lengthDiffThreshold = 5) => {
  if (!str1 || !str2) return false;
  
  const norm1 = normalizeString(str1);
  const norm2 = normalizeString(str2);
  
  // Length difference should not be too large for strong match
  const lengthDiff = Math.abs(norm1.length - norm2.length);
  if (lengthDiff > lengthDiffThreshold) {
    return false;
  }
  
  return containsMatch(str1, str2);
};

// Calculate string similarity using Levenshtein distance
const calculateSimilarity = (str1, str2) => {
  if (!str1 || !str2) return 0;
  
  const norm1 = normalizeString(str1);
  const norm2 = normalizeString(str2);
  
  if (norm1 === norm2) return 1;
  
  const longer = norm1.length > norm2.length ? norm1 : norm2;
  const shorter = norm1.length > norm2.length ? norm2 : norm1;
  
  if (longer.length === 0) return 1;
  
  const distance = levenshteinDistance(longer, shorter);
  return (longer.length - distance) / longer.length;
};

// Levenshtein distance implementation
const levenshteinDistance = (str1, str2) => {
  const matrix = [];
  
  for (let i = 0; i <= str2.length; i++) {
    matrix[i] = [i];
  }
  
  for (let j = 0; j <= str1.length; j++) {
    matrix[0][j] = j;
  }
  
  for (let i = 1; i <= str2.length; i++) {
    for (let j = 1; j <= str1.length; j++) {
      if (str2.charAt(i - 1) === str1.charAt(j - 1)) {
        matrix[i][j] = matrix[i - 1][j - 1];
      } else {
        matrix[i][j] = Math.min(
          matrix[i - 1][j - 1] + 1, // substitution
          matrix[i][j - 1] + 1,     // insertion
          matrix[i - 1][j] + 1      // deletion
        );
      }
    }
  }
  
  return matrix[str2.length][str1.length];
};

// Check for special versions in track names
const detectSpecialVersions = (trackName) => {
  if (!trackName) return {};
  
  const name = trackName.toLowerCase();
  
  return {
    live: /\b(live|concert|tour)\b/.test(name),
    instrumental: /\binstrumental\b/.test(name),
    remix: /\b(remix|mix|rmx)\b/.test(name),
    acoustic: /\bacoustic\b/.test(name),
    cover: /\bcover\b/.test(name),
    edit: /\b(edit|radio edit|extended)\b/.test(name),
    explicit: /\b(explicit|uncensored)\b/.test(name),
    clean: /\b(clean|radio|censored)\b/.test(name),
    demo: /\bdemo\b/.test(name),
    alternate: /\b(alternate|alternative|alt)\b/.test(name),
    deluxe: /\bdeluxe\b/.test(name),
    remaster: /\b(remaster|remastered)\b/.test(name)
  };
};

// Check if two tracks have compatible versions
const areVersionsCompatible = (track1, track2) => {
  const versions1 = detectSpecialVersions(track1);
  const versions2 = detectSpecialVersions(track2);
  
  // If one has a special version that the other doesn't, they're incompatible
  const specialVersionKeys = ['live', 'instrumental', 'remix', 'acoustic', 'cover'];
  
  for (const key of specialVersionKeys) {
    if (versions1[key] !== versions2[key]) {
      return false;
    }
  }
  
  return true;
};

// Extract artist from a combined string (artist - title format)
const extractArtistFromString = (str) => {
  if (!str) return '';
  
  // Common patterns: "Artist - Title", "Artist: Title", "Artist | Title"
  const patterns = [
    /^(.+?)\s*-\s*(.+)$/,  // Artist - Title
    /^(.+?)\s*:\s*(.+)$/,  // Artist: Title
    /^(.+?)\s*\|\s*(.+)$/, // Artist | Title
    /^(.+?)\s*–\s*(.+)$/,  // Artist – Title (em dash)
    /^(.+?)\s*—\s*(.+)$/   // Artist — Title (em dash)
  ];
  
  for (const pattern of patterns) {
    const match = str.match(pattern);
    if (match) {
      return match[1].trim();
    }
  }
  
  return str; // Return original if no pattern matches
};

// Extract title from a combined string
const extractTitleFromString = (str) => {
  if (!str) return '';
  
  const patterns = [
    /^(.+?)\s*-\s*(.+)$/,
    /^(.+?)\s*:\s*(.+)$/,
    /^(.+?)\s*\|\s*(.+)$/,
    /^(.+?)\s*–\s*(.+)$/,
    /^(.+?)\s*—\s*(.+)$/
  ];
  
  for (const pattern of patterns) {
    const match = str.match(pattern);
    if (match) {
      return match[2].trim();
    }
  }
  
  return str; // Return original if no pattern matches
};

// Clean and normalize a query for searching
const normalizeSearchQuery = (query) => {
  if (!query) return '';
  
  // Extract artist and title if possible
  const artist = extractArtistFromString(query);
  const title = extractTitleFromString(query);
  
  if (artist !== query) {
    // If we extracted both, normalize them separately and recombine
    const cleanArtist = cleanArtistForMatching(artist);
    const cleanTitle = normalizeTrackName(title);
    return `${cleanArtist} ${cleanTitle}`.trim();
  } else {
    // Just normalize the whole query
    return normalizeTrackName(query);
  }
};

// Calculate word overlap between two strings
const calculateWordOverlap = (str1, str2) => {
  if (!str1 || !str2) return 0;
  
  const words1 = extractMeaningfulWords(str1);
  const words2 = extractMeaningfulWords(str2);
  
  if (words1.length === 0 || words2.length === 0) return 0;
  
  const commonWords = words1.filter(word => 
    words2.some(w2 => w2.includes(word) || word.includes(w2))
  );
  
  return commonWords.length / Math.max(words1.length, words2.length);
};

module.exports = {
  normalizeString,
  normalizeTrackName,
  cleanArtistForMatching,
  cleanSearchTerm,
  removeStopWords,
  extractMeaningfulWords,
  containsMatch,
  strongContainsMatch,
  calculateSimilarity,
  levenshteinDistance,
  detectSpecialVersions,
  areVersionsCompatible,
  extractArtistFromString,
  extractTitleFromString,
  normalizeSearchQuery,
  calculateWordOverlap
};