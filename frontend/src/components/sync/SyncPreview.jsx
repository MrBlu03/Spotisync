import React, { useState, useEffect } from 'react';
import { 
  Play, 
  ArrowRight, 
  Check, 
  X, 
  AlertCircle, 
  Music, 
  Clock, 
  Filter,
  ChevronDown,
  ChevronUp,
  ExternalLink
} from 'lucide-react';
import { useSync } from '../../context/SyncContext';
import { api } from '../../services/api';

const SyncPreview = ({ sessionId, onExecute, onCancel }) => {
  const [preview, setPreview] = useState(null);
  const [matches, setMatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedMatches, setSelectedMatches] = useState(new Set());
  const [filterLevel, setFilterLevel] = useState('all');
  const [expandedMatches, setExpandedMatches] = useState(new Set());
  const [targetPlaylistName, setTargetPlaylistName] = useState('');
  const [manualMatches, setManualMatches] = useState({});
  const { executeSync } = useSync();

  useEffect(() => {
    if (sessionId) {
      loadPreview();
    }
  }, [sessionId]);

  const loadPreview = async () => {
    try {
      setLoading(true);
      setError(null);

      // Get session details
      const sessionResponse = await api.sync.getSession(sessionId);
      setPreview(sessionResponse);

      // Set default target playlist name
      const sourceName = sessionResponse.source_playlist_name || 'Playlist';
      const targetPlatform = sessionResponse.target_platform;
      setTargetPlaylistName(`${sourceName} (from ${sessionResponse.source_platform})`);

      // Get matches
      const matchesResponse = await api.sync.getSessionMatches(sessionId);
      setMatches(matchesResponse.matches || []);

      // Select good and perfect matches by default
      const autoSelected = new Set();
      matchesResponse.matches?.forEach(match => {
        if (match.confidence_level === 'perfect' || match.confidence_level === 'good') {
          autoSelected.add(match.id);
        }
      });
      setSelectedMatches(autoSelected);

    } catch (error) {
      console.error('Failed to load preview:', error);
      setError(error.response?.data?.message || 'Failed to load sync preview');
    } finally {
      setLoading(false);
    }
  };

  const handleMatchToggle = (matchId) => {
    setSelectedMatches(prev => {
      const newSet = new Set(prev);
      if (newSet.has(matchId)) {
        newSet.delete(matchId);
      } else {
        newSet.add(matchId);
      }
      return newSet;
    });
  };

  const handleExpandMatch = (matchId) => {
    setExpandedMatches(prev => {
      const newSet = new Set(prev);
      if (newSet.has(matchId)) {
        newSet.delete(matchId);
      } else {
        newSet.add(matchId);
      }
      return newSet;
    });
  };

  const handleManualMatch = (matchId, newTrackData) => {
    setManualMatches(prev => ({
      ...prev,
      [matchId]: newTrackData
    }));
    setSelectedMatches(prev => new Set([...prev, matchId]));
  };

  const getFilteredMatches = () => {
    if (filterLevel === 'all') return matches;
    return matches.filter(match => match.confidence_level === filterLevel);
  };

  const getConfidenceColor = (level) => {
    const colors = {
      perfect: 'text-green-600 bg-green-100',
      good: 'text-blue-600 bg-blue-100',
      partial: 'text-yellow-600 bg-yellow-100',
      poor: 'text-red-600 bg-red-100'
    };
    return colors[level] || 'text-gray-600 bg-gray-100';
  };

  const getConfidenceIcon = (level) => {
    switch (level) {
      case 'perfect': return <Check size={14} />;
      case 'good': return <Check size={14} />;
      case 'partial': return <AlertCircle size={14} />;
      case 'poor': return <X size={14} />;
      default: return <AlertCircle size={14} />;
    }
  };

  const getStatsSummary = () => {
    const selected = Array.from(selectedMatches);
    const selectedWithData = selected.filter(id => {
      const match = matches.find(m => m.id === id);
      return match && (match.matched_track_data || manualMatches[id]);
    });

    const byConfidence = {
      perfect: 0,
      good: 0,
      partial: 0,
      poor: 0
    };

    selected.forEach(id => {
      const match = matches.find(m => m.id === id);
      if (match) {
        byConfidence[match.confidence_level]++;
      }
    });

    return {
      total: matches.length,
      selected: selectedWithData.length,
      skipped: matches.length - selected.length,
      byConfidence
    };
  };

  const handleExecuteSync = async () => {
    if (!targetPlaylistName.trim()) {
      setError('Please enter a name for the target playlist');
      return;
    }

    try {
      const selectedArray = Array.from(selectedMatches);
      const approved = selectedArray.filter(id => {
        const match = matches.find(m => m.id === id);
        return match && (match.matched_track_data || manualMatches[id]);
      });
      const rejected = matches
        .filter(match => !selectedMatches.has(match.id))
        .map(match => match.id);

      await executeSync(sessionId, {
        target_playlist_name: targetPlaylistName,
        approved_matches: approved,
        rejected_matches: rejected,
        manual_matches: manualMatches
      });

      onExecute();
    } catch (error) {
      setError(error.message || 'Failed to execute sync');
    }
  };

  if (loading) {
    return (
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
        <div className="flex items-center justify-center space-x-3">
          <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-blue-600"></div>
          <span className="text-gray-600">Loading sync preview...</span>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
        <div className="flex items-center space-x-3 text-red-600">
          <AlertCircle size={20} />
          <div>
            <h3 className="font-medium">Error loading preview</h3>
            <p className="text-sm text-red-500">{error}</p>
          </div>
        </div>
      </div>
    );
  }

  if (!preview) {
    return null;
  }

  const stats = getStatsSummary();
  const filteredMatches = getFilteredMatches();

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-xl font-semibold text-gray-900">Sync Preview</h2>
            <p className="text-gray-600 text-sm">
              Review matches before syncing to {preview.target_platform}
            </p>
          </div>
          <div className="flex items-center space-x-2 text-sm text-gray-500">
            <span className="capitalize">{preview.source_platform}</span>
            <ArrowRight size={16} />
            <span className="capitalize">{preview.target_platform}</span>
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
          <div className="text-center">
            <div className="text-2xl font-bold text-gray-900">{stats.total}</div>
            <div className="text-sm text-gray-600">Total Tracks</div>
          </div>
          <div className="text-center">
            <div className="text-2xl font-bold text-green-600">{stats.selected}</div>
            <div className="text-sm text-gray-600">Will Sync</div>
          </div>
          <div className="text-center">
            <div className="text-2xl font-bold text-gray-600">{stats.skipped}</div>
            <div className="text-sm text-gray-600">Skipped</div>
          </div>
          <div className="text-center">
            <div className="text-2xl font-bold text-blue-600">
              {stats.byConfidence.perfect + stats.byConfidence.good}
            </div>
            <div className="text-sm text-gray-600">High Quality</div>
          </div>
        </div>

        <div className="flex items-center space-x-4">
          <div className="flex-1">
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Target Playlist Name
            </label>
            <input
              type="text"
              value={targetPlaylistName}
              onChange={(e) => setTargetPlaylistName(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-blue-500 focus:border-blue-500"
              placeholder="Enter playlist name..."
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Filter by Confidence
            </label>
            <select
              value={filterLevel}
              onChange={(e) => setFilterLevel(e.target.value)}
              className="px-3 py-2 border border-gray-300 rounded-lg focus:ring-blue-500 focus:border-blue-500"
            >
              <option value="all">All ({matches.length})</option>
              <option value="perfect">Perfect ({stats.byConfidence.perfect})</option>
              <option value="good">Good ({stats.byConfidence.good})</option>
              <option value="partial">Partial ({stats.byConfidence.partial})</option>
              <option value="poor">Poor ({stats.byConfidence.poor})</option>
            </select>
          </div>
        </div>
      </div>

      {/* Matches List */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200">
        <div className="p-4 border-b border-gray-200">
          <h3 className="font-medium text-gray-900">Track Matches</h3>
          <p className="text-sm text-gray-600">
            Select tracks to include in your new playlist
          </p>
        </div>

        <div className="divide-y divide-gray-200">
          {filteredMatches.map((match) => {
            const isSelected = selectedMatches.has(match.id);
            const isExpanded = expandedMatches.has(match.id);
            const hasManualMatch = manualMatches[match.id];
            const sourceTrack = match.source_track_data;
            const matchedTrack = hasManualMatch || match.matched_track_data;

            return (
              <div key={match.id} className="p-4">
                <div className="flex items-start space-x-4">
                  <input
                    type="checkbox"
                    checked={isSelected}
                    onChange={() => handleMatchToggle(match.id)}
                    className="mt-1 h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
                    disabled={!matchedTrack}
                  />

                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between">
                      <div className="flex-1">
                        <div className="flex items-center space-x-2 mb-1">
                          <Music size={16} className="text-gray-400" />
                          <h4 className="text-sm font-medium text-gray-900 truncate">
                            {sourceTrack.title}
                          </h4>
                          <span className={`inline-flex items-center space-x-1 px-2 py-1 rounded-full text-xs font-medium ${getConfidenceColor(match.confidence_level)}`}>
                            {getConfidenceIcon(match.confidence_level)}
                            <span className="capitalize">{match.confidence_level}</span>
                          </span>
                        </div>
                        <p className="text-sm text-gray-600 mb-2">
                          by {sourceTrack.artist}
                          {sourceTrack.album && ` • ${sourceTrack.album}`}
                          {sourceTrack.duration && (
                            <span className="inline-flex items-center space-x-1 ml-2">
                              <Clock size={12} />
                              <span>{Math.floor(sourceTrack.duration / 60)}:{(sourceTrack.duration % 60).toString().padStart(2, '0')}</span>
                            </span>
                          )}
                        </p>

                        {matchedTrack ? (
                          <div className="flex items-center space-x-2 text-sm">
                            <ArrowRight size={14} className="text-gray-400" />
                            <span className="text-gray-700">
                              {matchedTrack.name || matchedTrack.title} by {' '}
                              {Array.isArray(matchedTrack.artists) 
                                ? matchedTrack.artists.map(a => a.name || a).join(', ')
                                : matchedTrack.artist || 'Unknown Artist'
                              }
                            </span>
                            {hasManualMatch && (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium bg-blue-100 text-blue-800">
                                Manual
                              </span>
                            )}
                          </div>
                        ) : (
                          <div className="flex items-center space-x-2 text-sm text-red-600">
                            <X size={14} />
                            <span>No suitable match found</span>
                          </div>
                        )}
                      </div>

                      <button
                        onClick={() => handleExpandMatch(match.id)}
                        className="text-gray-400 hover:text-gray-600"
                      >
                        {isExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                      </button>
                    </div>

                    {isExpanded && (
                      <div className="mt-4 pt-4 border-t border-gray-100 space-y-3">
                        <div className="grid md:grid-cols-2 gap-4 text-sm">
                          <div>
                            <h5 className="font-medium text-gray-700 mb-2">Source Track</h5>
                            <div className="space-y-1 text-gray-600">
                              <div>Title: {sourceTrack.title}</div>
                              <div>Artist: {sourceTrack.artist}</div>
                              {sourceTrack.album && <div>Album: {sourceTrack.album}</div>}
                              {sourceTrack.duration && (
                                <div>Duration: {Math.floor(sourceTrack.duration / 60)}:{(sourceTrack.duration % 60).toString().padStart(2, '0')}</div>
                              )}
                            </div>
                          </div>
                          
                          {matchedTrack && (
                            <div>
                              <h5 className="font-medium text-gray-700 mb-2">Matched Track</h5>
                              <div className="space-y-1 text-gray-600">
                                <div>Title: {matchedTrack.name || matchedTrack.title}</div>
                                <div>Artist: {
                                  Array.isArray(matchedTrack.artists) 
                                    ? matchedTrack.artists.map(a => a.name || a).join(', ')
                                    : matchedTrack.artist || 'Unknown'
                                }</div>
                                {matchedTrack.album?.name && <div>Album: {matchedTrack.album.name}</div>}
                                {matchedTrack.duration_ms && (
                                  <div>Duration: {Math.floor(matchedTrack.duration_ms / 60000)}:{Math.floor((matchedTrack.duration_ms % 60000) / 1000).toString().padStart(2, '0')}</div>
                                )}
                                <div>Confidence: {(match.confidence_score * 100).toFixed(1)}%</div>
                              </div>
                            </div>
                          )}
                        </div>

                        {matchedTrack && matchedTrack.external_urls?.spotify && (
                          <div className="flex space-x-2">
                            <a
                              href={matchedTrack.external_urls.spotify}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center space-x-1 text-xs text-blue-600 hover:text-blue-700"
                            >
                              <ExternalLink size={12} />
                              <span>Listen on Spotify</span>
                            </a>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {filteredMatches.length === 0 && (
          <div className="p-8 text-center text-gray-500">
            <Music size={32} className="mx-auto mb-2" />
            <p>No matches found for the selected filter.</p>
          </div>
        )}
      </div>

      {/* Actions */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
        <div className="flex items-center justify-between">
          <div className="text-sm text-gray-600">
            Ready to sync {stats.selected} of {stats.total} tracks
          </div>
          <div className="flex space-x-3">
            <button
              onClick={onCancel}
              className="px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200"
            >
              Cancel
            </button>
            <button
              onClick={handleExecuteSync}
              disabled={stats.selected === 0 || !targetPlaylistName.trim()}
              className="inline-flex items-center space-x-2 px-6 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Play size={16} />
              <span>Start Sync</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default SyncPreview;