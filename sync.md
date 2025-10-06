🎯 Complete Song Matching System Breakdown



Here's the comprehensive breakdown of how Spotisync's song matching works, perfect for rebuilding from scratch:




---



🏗️ Architecture Overview


Two-Service Architecture
Node.js Main Service: Handles Spotify API, UI, orchestration
Python Microservice: Handles YouTube Music API via ytmusicapi
Communication: HTTP REST API between services



---



🔍 Search Strategy Breakdown


1. Spotify Search Algorithm (spotifyServices.js:200-320)


Multi-Query Strategy
JAVASCRIPT
// Four-tiered search approach:
1. `track:"${cleanTrackName}" artist:"${cleanArtistName}"` // Exact quoted search
2. `track:${cleanTrackName} artist:${cleanArtistName}`     // Field-specific search  
3. `"${cleanTrackName}" "${cleanArtistName}"`              // Quoted terms
4. `${cleanTrackName} ${cleanArtistName}`                  // Basic search


Special Version Filtering
JAVASCRIPT
// Excludes unwanted versions if not in original:
const excludeTerms = [];
if (!containsLive) excludeTerms.push('live');
if (!containsInstrumental) excludeTerms.push('instrumental');
if (!containsRemix) excludeTerms.push('remix', 'mix');
if (!containsAcoustic) excludeTerms.push('acoustic');
// Constructs exclusion query: 
`track:"${cleanTrackName}" artist:"${cleanArtistName}" ${minusTerms}`


Search Term Cleaning
JAVASCRIPT
cleanSearchTerm(term) {
    return term
        .toLowerCase()
        .replace(/[^\w\s]/g, ' ') // Special chars → spaces
        .replace(/\s+/g, ' ')     // Multiple spaces → single
        .trim();
}


2. YouTube Music Search (ytmusic_search_service.py + Factory)


Python Microservice (Primary)
Uses ytmusicapi.search(query, filter='songs', limit=10)
Filters for resultType === 'song'
Returns structured JSON with videoId, title, artist, album, duration


Artist Priority Sorting
JAVASCRIPT
// Sorts results by artist relevance:
songs.sort((a, b) => {
    const aExactMatch = aArtist === normalizedSearchArtist;
    const bExactMatch = bArtist === normalizedSearchArtist;
    
    if (aExactMatch && !bExactMatch) return -1; // Exact first
    if (bExactMatch && !aExactMatch) return 1;
    
    // Then containment matches
    const aContains = aArtist.includes(normalizedSearchArtist);
    const bContains = bArtist.includes(normalizedSearchArtist);
    // ... etc
});



---



🎯 Confidence Scoring System


Spotify Match Confidence (spotifyServices.js:330-438)


Confidence Levels
perfect: Auto-sync without review
good: Generally safe for auto-sync
partial: Requires manual review
poor: Effectively rejected


Scoring Algorithm



1. Special Version Rejection

JAVASCRIPT
// Immediate rejection if Spotify has special version that original doesn't:
const specialVersions = ['live', 'instrumental', 'remix', 'acoustic', 'cover', 'edit'];
for (const version of specialVersions) {
    if (version.spotifyHas && !version.originalHas) {
        return 'poor'; // Immediate rejection
    }
}



2. Track Name Normalization

JAVASCRIPT
const normalizeTrackName = (name) => {
    return normalizeString(name)
        .replace(/\bfeat\.?\b|\bft\.?\b/g, '') // Remove feat./ft.
        .replace(/\sand\s/g, '')              // Remove "and"
        .replace(/\s+/g, ' ')                 // Normalize spaces
        .trim();
};



3. Artist Name Cleaning

JAVASCRIPT
cleanArtistForMatching(artistName) {
    return artistName
        .replace(/\s*-\s*Topic\s*$/i, '')    // Remove "- Topic"
        .replace(/\s*VEVO\s*$/i, '')         // Remove "VEVO"
        .replace(/\s*Official\s*$/i, '')     // Remove "Official"
        .trim();
}



4. Confidence Logic Flow

JAVASCRIPT
// Perfect match conditions:
if (trackMatch && artistMatch) return 'perfect';
// Enhanced perfect matching for high-quality partials:
if (strongTrackMatch && strongArtistMatch) return 'perfect';
if ((trackMatch && strongArtistMatch) || (artistMatch && strongTrackMatch)) {
    return 'perfect';
}
// Good match conditions:
if ((trackMatch && artistPartialMatch) || (artistMatch && trackPartialMatch)) {
    return 'good';
}
if (trackPartialMatch && artistPartialMatch) return 'good';
// Partial match:
if (trackMatch || artistMatch || trackPartialMatch || artistPartialMatch) {
    return 'partial';
}
return 'poor';



---



🔄 Sync Process Flow


1. Preview Phase (syncService.js:16-218)


Track Processing Loop
JAVASCRIPT
for (let i = 0; i < youtubeTrackIds.length; i++) {
    const youtubeTrack = youtubeTrackIds[i];
    const trackInfo = this.youtubeMusic.normalizeTrackInfo(youtubeTrack);
    
    // 1. Check existing playlist first
    const existingTrack = this.findExistingTrack(trackInfo, spotifyTracks);
    
    if (existingTrack) {
        // Mark as duplicate, skip search
        results.duplicates.push({...});
        continue;
    }
    
    // 2. Search Spotify for matches
    const spotifyMatches = await this.spotify.searchTrack(trackInfo.title, trackInfo.artist);
    
    // 3. Categorize by confidence
    const perfectMatches = spotifyMatches.filter(m => m.confidence === 'perfect');
    const goodMatches = spotifyMatches.filter(m => m.confidence === 'good');
    const partialMatches = spotifyMatches.filter(m => m.confidence === 'partial');
    
    // 4. Apply matching rules
    if (perfectMatches.length === 1) {
        results.perfectMatches.push({...}); // Auto-approve
    } else if (perfectMatches.length > 1) {
        const bestMatch = this.selectBestMatch(perfectMatches, trackInfo);
        results.perfectMatches.push({...}); // Auto-approve best
    } else if (goodMatches.length === 1) {
        results.perfectMatches.push({...}); // Auto-approve single good
    } else if (goodMatches.length > 1) {
        results.uncertainMatches.push({...}); // Manual review
    } else if (partialMatches.length > 0) {
        const bestMatch = this.selectBestMatch(partialMatches, trackInfo);
        if (bestMatch.confidence === 'perfect') {
            results.perfectMatches.push({...}); // Upgraded to perfect
        } else {
            results.uncertainMatches.push({...}); // Manual review
        }
    } else {
        results.noMatches.push({...}); // No matches found
    }
}


2. Best Match Selection (syncService.js:644-709)


Detailed Scoring System
JAVASCRIPT
calculateDetailedScore(originalTrack, spotifyMatch) {
    let score = 0;
    
    // Title matching (60% of score)
    if (originalTitle === spotifyTitle) {
        score += 60; // Perfect title
    } else if (containment_match) {
        score += 40; // Partial title
    } else {
        // Common words analysis
        const commonWords = originalWords.filter(word => 
            word.length > 2 && spotifyWords.some(sw => sw.includes(word))
        );
        score += Math.min(30, (commonWords.length / originalWords.length) * 30);
    }
    
    // Artist matching (40% of score)
    if (artistMatch) {
        score += 40; // Perfect artist
    } else if (partialArtistMatch) {
        score += 20; // Partial artist
    }
    
    // Confidence bonus
    if (spotifyMatch.confidence === 'perfect') score += 10;
    else if (spotifyMatch.confidence === 'good') score += 5;
    
    return score;
}


3. Existing Track Detection (syncService.js:517-572)


Multi-Level Matching
JAVASCRIPT
findExistingTrack(youtubeTrack, spotifyTracks) {
    for (const spotifyTrack of spotifyTracks) {
        // 1. Exact matches
        const titleMatch = normalizeString(youtubeTrack.title) === normalizeString(spotifyTrack.name);
        const artistMatch = spotifyTrack.artists.some(artist => 
            normalizeString(youtubeTrack.artist) === normalizeString(artist)
        );
        
        if (titleMatch && artistMatch) return spotifyTrack;
        
        // 2. Strong partial matches with length checks
        const titlePartialMatch = /* containment logic */;
        const artistPartialMatch = /* containment logic */;
        
        if (titlePartialMatch && artistPartialMatch && sufficient_length) {
            return spotifyTrack;
        }
        
        // 3. Confidence-based matching
        const confidence = this.spotify.calculateMatchConfidence(...);
        if (confidence === 'perfect' || confidence === 'good') {
            return spotifyTrack;
        }
    }
    return null;
}



---



⚙️ Key Normalization Functions


Universal Normalization
JAVASCRIPT
const normalizeString = (str) => str.toLowerCase().replace(/[^\w\s]/g, '').trim();


Track-Specific Normalization
JAVASCRIPT
const normalizeTrackName = (name) => {
    return normalizeString(name)
        .replace(/\bfeat\.?\b|\bft\.?\b/g, '') // Remove featuring
        .replace(/\sand\s/g, '')              // Remove conjunctions
        .replace(/\s+/g, ' ')                 // Normalize whitespace
        .trim();
};


Artist-Specific Cleaning
JAVASCRIPT
cleanArtistForMatching(artistName) {
    return artistName
        .replace(/\s*-\s*Topic\s*$/i, '')    // YouTube auto-generated
        .replace(/\s*VEVO\s*$/i, '')         // VEVO channels
        .replace(/\s*Official\s*$/i, '')     // Official channels
        .trim();
}



---



🎛️ Configuration Parameters


Search Limits
Spotify: 10 results per query, up to 4 queries per track
YouTube: 10 results per search via Python service
Rate Limiting: 100ms delay between Spotify searches, 250ms for YouTube additions


Auto-Approval Rules
Single perfect match: Auto-approve
Multiple perfect matches: Auto-approve best scored
Single good match: Auto-approve (aggressive setting)
Multiple good/partial matches: Manual review required


Quality Thresholds
Minimum string length: 3 characters for partial matching
Artist length difference: ≤5 characters for strong matches
Title length difference: ≤3 characters for strong matches



---



🔧 Rebuild Recommendations


Simplification Opportunities
Single confidence algorithm: Unify Spotify and YouTube matching logic
Cleaner search strategy: Reduce from 4 queries to 2-3 more targeted ones
Centralized normalization: Single normalization function for all platforms
Configurable thresholds: Make auto-approval rules adjustable


Architecture Improvements
Direct YouTube Music integration: Eliminate Python microservice dependency
Caching layer: Cache search results to reduce API calls
Batch processing: Process multiple tracks simultaneously
Better error handling: More granular error categories and recovery



This system is quite sophisticated but has room for simplification while maintaining effectiveness!