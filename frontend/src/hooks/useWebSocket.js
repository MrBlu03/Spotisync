import { useState, useEffect, useRef, useCallback } from 'react';
import { io } from 'socket.io-client';
import { useAuth } from './useAuth';
import { useSync } from './useSync';

const WEBSOCKET_URL = process.env.REACT_APP_WS_URL || 'ws://localhost:5000';

export const useWebSocket = () => {
  const [isConnected, setIsConnected] = useState(false);
  const [connectionError, setConnectionError] = useState(null);
  const socketRef = useRef(null);
  const { token, isAuthenticated } = useAuth();
  const { updateSyncProgress } = useSync();

  const connect = useCallback(() => {
    if (!isAuthenticated || !token) {
      return;
    }

    try {
      // Create socket connection with auth
      socketRef.current = io(WEBSOCKET_URL, {
        auth: {
          token: token
        },
        transports: ['websocket', 'polling'],
        timeout: 10000,
      });

      // Connection event handlers
      socketRef.current.on('connect', () => {
        console.log('WebSocket connected');
        setIsConnected(true);
        setConnectionError(null);
      });

      socketRef.current.on('disconnect', (reason) => {
        console.log('WebSocket disconnected:', reason);
        setIsConnected(false);
        
        // Attempt to reconnect if not disconnected by client
        if (reason !== 'io client disconnect') {
          setTimeout(() => {
            if (socketRef.current) {
              socketRef.current.connect();
            }
          }, 5000);
        }
      });

      socketRef.current.on('connect_error', (error) => {
        console.error('WebSocket connection error:', error);
        setConnectionError(error.message);
        setIsConnected(false);
      });

      // Sync-related event handlers
      socketRef.current.on('sync_progress', (data) => {
        updateSyncProgress(data);
      });

      socketRef.current.on('sync_complete', (data) => {
        updateSyncProgress({
          ...data,
          completed: true,
        });
      });

      socketRef.current.on('sync_error', (data) => {
        updateSyncProgress({
          error: data.error,
          failed: true,
        });
      });

      // Health check ping/pong
      socketRef.current.on('ping', () => {
        socketRef.current.emit('pong');
      });

    } catch (error) {
      console.error('Failed to create WebSocket connection:', error);
      setConnectionError(error.message);
    }
  }, [isAuthenticated, token, updateSyncProgress]);

  const disconnect = useCallback(() => {
    if (socketRef.current) {
      socketRef.current.disconnect();
      socketRef.current = null;
      setIsConnected(false);
      setConnectionError(null);
    }
  }, []);

  const emit = useCallback((event, data) => {
    if (socketRef.current && isConnected) {
      socketRef.current.emit(event, data);
      return true;
    }
    console.warn('WebSocket not connected, cannot emit event:', event);
    return false;
  }, [isConnected]);

  const subscribeToSyncProgress = useCallback((sessionId) => {
    if (socketRef.current && isConnected) {
      socketRef.current.emit('subscribe_sync', { sessionId });
      return true;
    }
    return false;
  }, [isConnected]);

  const unsubscribeFromSyncProgress = useCallback((sessionId) => {
    if (socketRef.current && isConnected) {
      socketRef.current.emit('unsubscribe_sync', { sessionId });
      return true;
    }
    return false;
  }, [isConnected]);

  // Connect/disconnect based on auth status
  useEffect(() => {
    if (isAuthenticated && token) {
      connect();
    } else {
      disconnect();
    }

    return () => {
      disconnect();
    };
  }, [isAuthenticated, token, connect, disconnect]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      disconnect();
    };
  }, [disconnect]);

  return {
    isConnected,
    connectionError,
    connect,
    disconnect,
    emit,
    subscribeToSyncProgress,
    unsubscribeFromSyncProgress,
  };
};