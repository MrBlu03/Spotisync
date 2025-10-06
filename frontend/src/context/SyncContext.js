import React, { createContext, useContext, useReducer, useCallback } from 'react';
import { syncService } from '../services/api';

const SyncContext = createContext();

const initialState = {
  // Current sync session
  currentSession: null,
  sessionId: null,
  
  // Sync configuration
  sourcePlaylist: null,
  targetPlaylist: null,
  syncDirection: null, // 'spotify-to-youtube' | 'youtube-to-spotify'
  
  // Preview data
  previewData: null,
  previewLoading: false,
  previewError: null,
  
  // Match results
  perfectMatches: [],
  goodMatches: [],
  uncertainMatches: [],
  noMatches: [],
  duplicates: [],
  
  // User decisions
  approvedMatches: [],
  rejectedMatches: [],
  manualMatches: [],
  
  // Sync progress
  syncInProgress: false,
  syncProgress: {
    total: 0,
    processed: 0,
    successful: 0,
    failed: 0,
    currentTrack: null,
  },
  
  // Results
  syncResults: null,
  syncError: null,
  
  // Settings
  settings: {
    autoApprovePercent: 80,
    autoApproveGood: true,
    autoApprovePerfect: true,
    maxSearchResults: 10,
    skipDuplicates: true,
  },
  
  // History
  syncHistory: [],
  historyLoading: false,
  historyError: null,
};

const syncReducer = (state, action) => {
  switch (action.type) {
    case 'SET_SYNC_CONFIGURATION':
      return {
        ...state,
        sourcePlaylist: action.payload.sourcePlaylist,
        targetPlaylist: action.payload.targetPlaylist,
        syncDirection: action.payload.syncDirection,
      };

    case 'SET_PREVIEW_LOADING':
      return {
        ...state,
        previewLoading: action.payload,
        previewError: null,
      };

    case 'SET_PREVIEW_SUCCESS':
      return {
        ...state,
        previewLoading: false,
        previewError: null,
        previewData: action.payload.previewData,
        sessionId: action.payload.sessionId,
        perfectMatches: action.payload.perfectMatches || [],
        goodMatches: action.payload.goodMatches || [],
        uncertainMatches: action.payload.uncertainMatches || [],
        noMatches: action.payload.noMatches || [],
        duplicates: action.payload.duplicates || [],
      };

    case 'SET_PREVIEW_ERROR':
      return {
        ...state,
        previewLoading: false,
        previewError: action.payload,
      };

    case 'APPROVE_MATCH':
      return {
        ...state,
        approvedMatches: [...state.approvedMatches, action.payload],
        rejectedMatches: state.rejectedMatches.filter(
          match => match.id !== action.payload.id
        ),
      };

    case 'REJECT_MATCH':
      return {
        ...state,
        rejectedMatches: [...state.rejectedMatches, action.payload],
        approvedMatches: state.approvedMatches.filter(
          match => match.id !== action.payload.id
        ),
      };

    case 'APPROVE_BATCH':
      const batchToApprove = action.payload;
      return {
        ...state,
        approvedMatches: [
          ...state.approvedMatches,
          ...batchToApprove.filter(
            match => !state.approvedMatches.some(approved => approved.id === match.id)
          )
        ],
        rejectedMatches: state.rejectedMatches.filter(
          rejected => !batchToApprove.some(approved => approved.id === rejected.id)
        ),
      };

    case 'SET_MANUAL_MATCH':
      const updatedManualMatches = state.manualMatches.filter(
        match => match.originalTrackId !== action.payload.originalTrackId
      );
      return {
        ...state,
        manualMatches: [...updatedManualMatches, action.payload],
        approvedMatches: [...state.approvedMatches, action.payload],
      };

    case 'START_SYNC':
      return {
        ...state,
        syncInProgress: true,
        syncError: null,
        syncResults: null,
        syncProgress: {
          total: action.payload.total,
          processed: 0,
          successful: 0,
          failed: 0,
          currentTrack: null,
        },
      };

    case 'UPDATE_SYNC_PROGRESS':
      return {
        ...state,
        syncProgress: {
          ...state.syncProgress,
          ...action.payload,
        },
      };

    case 'SYNC_SUCCESS':
      return {
        ...state,
        syncInProgress: false,
        syncResults: action.payload,
        syncError: null,
      };

    case 'SYNC_ERROR':
      return {
        ...state,
        syncInProgress: false,
        syncError: action.payload,
      };

    case 'SET_SYNC_SETTINGS':
      return {
        ...state,
        settings: {
          ...state.settings,
          ...action.payload,
        },
      };

    case 'SET_HISTORY_LOADING':
      return {
        ...state,
        historyLoading: action.payload,
        historyError: null,
      };

    case 'SET_HISTORY_SUCCESS':
      return {
        ...state,
        historyLoading: false,
        historyError: null,
        syncHistory: action.payload,
      };

    case 'SET_HISTORY_ERROR':
      return {
        ...state,
        historyLoading: false,
        historyError: action.payload,
      };

    case 'CLEAR_SYNC_DATA':
      return {
        ...initialState,
        settings: state.settings,
        syncHistory: state.syncHistory,
      };

    case 'RESET_SYNC':
      return {
        ...state,
        currentSession: null,
        sessionId: null,
        sourcePlaylist: null,
        targetPlaylist: null,
        syncDirection: null,
        previewData: null,
        previewError: null,
        perfectMatches: [],
        goodMatches: [],
        uncertainMatches: [],
        noMatches: [],
        duplicates: [],
        approvedMatches: [],
        rejectedMatches: [],
        manualMatches: [],
        syncInProgress: false,
        syncProgress: initialState.syncProgress,
        syncResults: null,
        syncError: null,
      };

    default:
      return state;
  }
};

export const SyncProvider = ({ children }) => {
  const [state, dispatch] = useReducer(syncReducer, initialState);

  const configureSyncSetup = useCallback((sourcePlaylist, targetPlaylist, syncDirection) => {
    dispatch({
      type: 'SET_SYNC_CONFIGURATION',
      payload: {
        sourcePlaylist,
        targetPlaylist,
        syncDirection,
      },
    });
  }, []);

  const generatePreview = useCallback(async (sourcePlaylistId, targetPlaylistId, options = {}) => {
    try {
      dispatch({ type: 'SET_PREVIEW_LOADING', payload: true });

      const response = await syncService.generatePreview({
        sourcePlaylistId,
        targetPlaylistId,
        ...options,
      });

      dispatch({
        type: 'SET_PREVIEW_SUCCESS',
        payload: response.data,
      });

      return { success: true, data: response.data };
    } catch (error) {
      const errorMessage = error.response?.data?.error || error.message;
      dispatch({ type: 'SET_PREVIEW_ERROR', payload: errorMessage });
      return { success: false, error: errorMessage };
    }
  }, []);

  const approveMatch = useCallback((match) => {
    dispatch({ type: 'APPROVE_MATCH', payload: match });
  }, []);

  const rejectMatch = useCallback((match) => {
    dispatch({ type: 'REJECT_MATCH', payload: match });
  }, []);

  const approveBatch = useCallback((matches) => {
    dispatch({ type: 'APPROVE_BATCH', payload: matches });
  }, []);

  const setManualMatch = useCallback((originalTrackId, selectedTrack) => {
    const manualMatch = {
      id: `manual-${originalTrackId}`,
      originalTrackId,
      selectedTrack,
      confidence: 'manual',
      isManual: true,
    };
    dispatch({ type: 'SET_MANUAL_MATCH', payload: manualMatch });
  }, []);

  const executeSync = useCallback(async (sessionId, approvedMatches) => {
    try {
      dispatch({
        type: 'START_SYNC',
        payload: { total: approvedMatches.length },
      });

      const response = await syncService.executeSync(sessionId, approvedMatches);

      dispatch({
        type: 'SYNC_SUCCESS',
        payload: response.data,
      });

      return { success: true, data: response.data };
    } catch (error) {
      const errorMessage = error.response?.data?.error || error.message;
      dispatch({ type: 'SYNC_ERROR', payload: errorMessage });
      return { success: false, error: errorMessage };
    }
  }, []);

  const updateSyncProgress = useCallback((progressData) => {
    dispatch({ type: 'UPDATE_SYNC_PROGRESS', payload: progressData });
  }, []);

  const updateSettings = useCallback((newSettings) => {
    dispatch({ type: 'SET_SYNC_SETTINGS', payload: newSettings });
  }, []);

  const loadSyncHistory = useCallback(async () => {
    try {
      dispatch({ type: 'SET_HISTORY_LOADING', payload: true });

      const response = await syncService.getSyncHistory();
      dispatch({
        type: 'SET_HISTORY_SUCCESS',
        payload: response.data.history,
      });

      return { success: true, data: response.data.history };
    } catch (error) {
      const errorMessage = error.response?.data?.error || error.message;
      dispatch({ type: 'SET_HISTORY_ERROR', payload: errorMessage });
      return { success: false, error: errorMessage };
    }
  }, []);

  const clearSyncData = useCallback(() => {
    dispatch({ type: 'CLEAR_SYNC_DATA' });
  }, []);

  const resetSync = useCallback(() => {
    dispatch({ type: 'RESET_SYNC' });
  }, []);

  // Auto-approval logic based on settings
  const getAutoApprovedMatches = useCallback(() => {
    const autoApproved = [];
    
    if (state.settings.autoApprovePerfect) {
      autoApproved.push(...state.perfectMatches);
    }
    
    if (state.settings.autoApproveGood) {
      autoApproved.push(...state.goodMatches);
    }

    return autoApproved;
  }, [state.perfectMatches, state.goodMatches, state.settings]);

  // Get matches that need manual review
  const getManualReviewMatches = useCallback(() => {
    const needsReview = [];
    
    if (!state.settings.autoApprovePerfect) {
      needsReview.push(...state.perfectMatches);
    }
    
    if (!state.settings.autoApproveGood) {
      needsReview.push(...state.goodMatches);
    }
    
    needsReview.push(...state.uncertainMatches);
    
    return needsReview;
  }, [state.perfectMatches, state.goodMatches, state.uncertainMatches, state.settings]);

  const value = {
    // State
    ...state,
    
    // Computed values
    autoApprovedMatches: getAutoApprovedMatches(),
    manualReviewMatches: getManualReviewMatches(),
    
    // Actions
    configureSyncSetup,
    generatePreview,
    approveMatch,
    rejectMatch,
    approveBatch,
    setManualMatch,
    executeSync,
    updateSyncProgress,
    updateSettings,
    loadSyncHistory,
    clearSyncData,
    resetSync,
  };

  return (
    <SyncContext.Provider value={value}>
      {children}
    </SyncContext.Provider>
  );
};

export const useSyncContext = () => {
  const context = useContext(SyncContext);
  if (!context) {
    throw new Error('useSyncContext must be used within a SyncProvider');
  }
  return context;
};