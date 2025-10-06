import React, { useState, useEffect } from 'react';
import { 
  Play, 
  Pause, 
  Check, 
  X, 
  AlertTriangle,
  RefreshCw,
  Music,
  Clock,
  ExternalLink,
  ChevronDown,
  ChevronUp
} from 'lucide-react';
import { useSync } from '../../context/SyncContext';
import { api } from '../../services/api';

const SyncProgress = ({ sessionId, onComplete, onCancel }) => {
  const [session, setSession] = useState(null);
  const [matches, setMatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [expandedSections, setExpandedSections] = useState(new Set(['in_progress']));
  const { syncSessions, connectSocket, disconnectSocket } = useSync();

  useEffect(() => {
    if (sessionId) {
      loadSession();
      setupSocket();
    }

    return () => {
      disconnectSocket();
    };
  }, [sessionId]);

  useEffect(() => {
    // Update session from context when it changes
    const currentSession = syncSessions.find(s => s.id === sessionId);
    if (currentSession) {
      setSession(currentSession);
    }
  }, [syncSessions, sessionId]);

  const loadSession = async () => {
    try {
      setLoading(true);
      setError(null);

      const [sessionResponse, matchesResponse] = await Promise.all([
        api.sync.getSession(sessionId),
        api.sync.getSessionMatches(sessionId)
      ]);

      setSession(sessionResponse);
      setMatches(matchesResponse.matches || []);
    } catch (error) {
      console.error('Failed to load session:', error);
      setError(error.response?.data?.message || 'Failed to load sync session');
    } finally {
      setLoading(false);
    }
  };

  const setupSocket = () => {
    connectSocket((data) => {
      if (data.type === 'sync_progress' && data.session_id === sessionId) {
        setSession(prev => ({
          ...prev,
          ...data.session
        }));
      }
      
      if (data.type === 'sync_complete' && data.session_id === sessionId) {
        setSession(prev => ({
          ...prev,
          status: 'completed',
          completed_at: new Date().toISOString(),
          progress_percentage: 100
        }));
        onComplete();
      }
    });
  };

  const toggleSection = (section) => {
    setExpandedSections(prev => {
      const newSet = new Set(prev);
      if (newSet.has(section)) {
        newSet.delete(section);
      } else {
        newSet.add(section);
      }
      return newSet;
    });
  };

  const getMatchesByStatus = () => {
    const groups = {
      synced: matches.filter(m => m.status === 'synced'),
      failed: matches.filter(m => m.status === 'failed'),
      pending: matches.filter(m => m.status === 'pending'),
      skipped: matches.filter(m => m.status === 'skipped')
    };
    return groups;
  };

  const getStatusColor = (status) => {
    const colors = {
      synced: 'text-green-600 bg-green-100',
      failed: 'text-red-600 bg-red-100',
      pending: 'text-blue-600 bg-blue-100',
      skipped: 'text-gray-600 bg-gray-100'
    };
    return colors[status] || 'text-gray-600 bg-gray-100';
  };

  const getStatusIcon = (status) => {
    switch (status) {
      case 'synced': return <Check size={14} />;
      case 'failed': return <X size={14} />;
      case 'pending': return <RefreshCw size={14} className="animate-spin" />;
      case 'skipped': return <Pause size={14} />;
      default: return <AlertTriangle size={14} />;
    }
  };

  const formatDuration = (ms) => {
    if (!ms) return 'Unknown';
    const seconds = Math.floor(ms / 1000);
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;
    return `${minutes}:${remainingSeconds.toString().padStart(2, '0')}`;
  };

  const renderMatchGroup = (title, matches, status, color) => {
    const isExpanded = expandedSections.has(status);
    
    if (matches.length === 0) return null;

    return (
      <div className="border border-gray-200 rounded-lg">
        <button
          onClick={() => toggleSection(status)}
          className="w-full px-4 py-3 flex items-center justify-between bg-gray-50 hover:bg-gray-100 rounded-t-lg"
        >
          <div className="flex items-center space-x-3">
            <div className={`p-1 rounded ${color}`}>
              {getStatusIcon(status)}
            </div>
            <span className="font-medium text-gray-900">
              {title} ({matches.length})
            </span>
          </div>
          {isExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
        </button>

        {isExpanded && (
          <div className="divide-y divide-gray-200">
            {matches.map((match) => {
              const sourceTrack = match.source_track_data;
              const matchedTrack = match.matched_track_data;

              return (
                <div key={match.id} className="p-4">
                  <div className="flex items-start space-x-3">
                    <Music size={16} className="text-gray-400 mt-1" />
                    <div className="flex-1 min-w-0">
                      <h4 className="text-sm font-medium text-gray-900 truncate">
                        {sourceTrack.title}
                      </h4>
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

                      {matchedTrack && status === 'synced' && (
                        <div className="flex items-center space-x-2 text-sm text-green-600">
                          <Check size={14} />
                          <span>
                            Synced as: {matchedTrack.name} by {' '}
                            {Array.isArray(matchedTrack.artists) 
                              ? matchedTrack.artists.map(a => a.name || a).join(', ')
                              : matchedTrack.artist || 'Unknown Artist'
                            }
                          </span>
                          {matchedTrack.external_urls?.spotify && (
                            <a
                              href={matchedTrack.external_urls.spotify}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center space-x-1 text-xs text-blue-600 hover:text-blue-700"
                            >
                              <ExternalLink size={12} />
                            </a>
                          )}
                        </div>
                      )}

                      {status === 'failed' && match.error_message && (
                        <div className="flex items-center space-x-2 text-sm text-red-600">
                          <X size={14} />
                          <span>{match.error_message}</span>
                        </div>
                      )}

                      {status === 'skipped' && (
                        <div className="flex items-center space-x-2 text-sm text-gray-600">
                          <Pause size={14} />
                          <span>Skipped during sync</span>
                        </div>
                      )}

                      {status === 'pending' && (
                        <div className="flex items-center space-x-2 text-sm text-blue-600">
                          <RefreshCw size={14} className="animate-spin" />
                          <span>Processing...</span>
                        </div>
                      )}

                      <div className="flex items-center space-x-4 mt-2 text-xs text-gray-500">
                        <span className={`inline-flex items-center space-x-1 px-2 py-1 rounded-full ${getStatusColor(match.confidence_level)}`}>
                          <span className="capitalize">{match.confidence_level}</span>
                        </span>
                        {match.confidence_score && (
                          <span>Score: {(match.confidence_score * 100).toFixed(1)}%</span>
                        )}
                        {match.processed_at && (
                          <span>
                            Processed: {new Date(match.processed_at).toLocaleTimeString()}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  if (loading) {
    return (
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
        <div className="flex items-center justify-center space-x-3">
          <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-blue-600"></div>
          <span className="text-gray-600">Loading sync progress...</span>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
        <div className="flex items-center space-x-3 text-red-600">
          <AlertTriangle size={20} />
          <div>
            <h3 className="font-medium">Error loading sync session</h3>
            <p className="text-sm text-red-500">{error}</p>
          </div>
        </div>
      </div>
    );
  }

  if (!session) {
    return null;
  }

  const matchGroups = getMatchesByStatus();
  const isCompleted = session.status === 'completed';
  const isFailed = session.status === 'failed';
  const isInProgress = session.status === 'in_progress';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-xl font-semibold text-gray-900">
              {isCompleted ? 'Sync Complete' : isFailed ? 'Sync Failed' : 'Sync in Progress'}
            </h2>
            <p className="text-gray-600 text-sm">
              {session.source_playlist_name} → {session.target_playlist_name}
            </p>
          </div>
          
          <div className={`p-2 rounded-lg ${
            isCompleted ? 'bg-green-100 text-green-600' :
            isFailed ? 'bg-red-100 text-red-600' :
            'bg-blue-100 text-blue-600'
          }`}>
            {isCompleted ? <Check size={24} /> :
             isFailed ? <X size={24} /> :
             <RefreshCw size={24} className="animate-spin" />
            }
          </div>
        </div>

        {/* Progress Bar */}
        <div className="mb-4">
          <div className="flex justify-between text-sm text-gray-600 mb-1">
            <span>Progress</span>
            <span>{Math.round(session.progress_percentage || 0)}%</span>
          </div>
          <div className="w-full bg-gray-200 rounded-full h-2">
            <div
              className={`h-2 rounded-full transition-all duration-300 ${
                isCompleted ? 'bg-green-600' :
                isFailed ? 'bg-red-600' :
                'bg-blue-600'
              }`}
              style={{ width: `${session.progress_percentage || 0}%` }}
            />
          </div>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-4 mb-4">
          <div className="text-center">
            <div className="text-lg font-bold text-gray-900">{session.total_tracks || 0}</div>
            <div className="text-sm text-gray-600">Total</div>
          </div>
          <div className="text-center">
            <div className="text-lg font-bold text-green-600">{session.successful_matches || 0}</div>
            <div className="text-sm text-gray-600">Synced</div>
          </div>
          <div className="text-center">
            <div className="text-lg font-bold text-red-600">{session.failed_matches || 0}</div>
            <div className="text-sm text-gray-600">Failed</div>
          </div>
          <div className="text-center">
            <div className="text-lg font-bold text-gray-600">{session.skipped_tracks || 0}</div>
            <div className="text-sm text-gray-600">Skipped</div>
          </div>
          <div className="text-center">
            <div className="text-lg font-bold text-blue-600">{session.processed_tracks || 0}</div>
            <div className="text-sm text-gray-600">Processed</div>
          </div>
        </div>

        {/* Timing */}
        <div className="flex items-center justify-between text-sm text-gray-600">
          <div className="flex items-center space-x-4">
            {session.started_at && (
              <span>Started: {new Date(session.started_at).toLocaleTimeString()}</span>
            )}
            {session.completed_at && (
              <span>Completed: {new Date(session.completed_at).toLocaleTimeString()}</span>
            )}
          </div>
          {session.error_message && (
            <span className="text-red-600">{session.error_message}</span>
          )}
        </div>
      </div>

      {/* Match Groups */}
      <div className="space-y-4">
        {renderMatchGroup(
          'Successfully Synced', 
          matchGroups.synced, 
          'synced', 
          'bg-green-100 text-green-600'
        )}
        
        {renderMatchGroup(
          'Currently Processing', 
          matchGroups.pending, 
          'pending', 
          'bg-blue-100 text-blue-600'
        )}
        
        {renderMatchGroup(
          'Failed to Sync', 
          matchGroups.failed, 
          'failed', 
          'bg-red-100 text-red-600'
        )}
        
        {renderMatchGroup(
          'Skipped', 
          matchGroups.skipped, 
          'skipped', 
          'bg-gray-100 text-gray-600'
        )}
      </div>

      {/* Actions */}
      {(isCompleted || isFailed) && (
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
          <div className="flex items-center justify-between">
            <div className="text-sm text-gray-600">
              {isCompleted ? 
                `Successfully synced ${session.successful_matches} of ${session.total_tracks} tracks` :
                `Sync failed after processing ${session.processed_tracks} of ${session.total_tracks} tracks`
              }
            </div>
            <div className="flex space-x-3">
              <button
                onClick={onComplete}
                className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700"
              >
                {isCompleted ? 'View Playlist' : 'Back to Dashboard'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cancel option for in-progress sync */}
      {isInProgress && (
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
          <div className="flex items-center justify-between">
            <div className="text-sm text-gray-600">
              Sync is currently running...
            </div>
            <button
              onClick={onCancel}
              className="px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200"
            >
              Cancel Sync
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default SyncProgress;