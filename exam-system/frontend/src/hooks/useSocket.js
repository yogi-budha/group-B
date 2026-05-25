import { useEffect, useRef, useState, useCallback } from 'react';
import { socketService } from '../services/socketService';

/**
 * ==================================================================================
 * useSocket HOOK - Easy Socket.IO Integration in React Components
 * ==================================================================================
 * 
 * Purpose:
 *   - Simplify Socket.IO integration in React components
 *   - Handle connection lifecycle automatically
 *   - Prevent memory leaks from event listeners
 *   - Provide connection state to UI
 *   - Auto-cleanup on component unmount
 * 
 * How it works:
 *   1. Component mounts → connect to socket (if not already connected)
 *   2. useSocket(token, userId) initializes connection
 *   3. Return value includes socket reference, connection status, methods to emit/listen
 *   4. Component unmounts → automatically cleanup listeners
 * 
 * Usage Example:
 *   const { socket, isConnected, emit, on } = useSocket(token, userId);
 *   
 *   useEffect(() => {
 *     if (!isConnected) return;
 *     
 *     // Setup listeners
 *     const cleanup = on('new-violation', (data) => {
 *       console.log('Violation detected:', data);
 *     });
 *     
 *     // Component unmount cleanup
 *     return cleanup;
 *   }, [isConnected, on]);
 * 
 * ==================================================================================
 */

export const useSocket = (token, userId) => {
  // Track if socket is connected
  const [isConnected, setIsConnected] = useState(false);
  
  // Track if component is mounted (prevents state updates after unmount)
  const isMountedRef = useRef(true);
  
  // Track active listeners for cleanup
  const listenersRef = useRef([]);

  // Initialize socket connection
  useEffect(() => {
    // Skip if no token or already connected
    if (!token || !userId) {
      return;
    }

    let unsubscribe = null;
    let isMounted = true;

    const initializeSocket = async () => {
      try {
        // Connect to socket service (singleton pattern)
        // If already connected, this returns existing connection
        await socketService.connect(token, userId);
        
        // Update state if component still mounted
        if (isMounted) {
          setIsConnected(true);
        }

        // Listen for connection state changes
        const unsub = socketService.onConnectionStateChange((state) => {
          if (!isMounted) return;
          
          setIsConnected(state === 'connected' || state === 'reconnected');
        });

        if (isMounted) {
          unsubscribe = unsub;
        } else if (unsub) {
          // If component unmounted before this completed, cleanup immediately
          unsub();
        }

      } catch (error) {
        console.error('[SOCKET] Failed to initialize socket:', error);
        if (isMounted) {
          setIsConnected(false);
        }
      }
    };

    initializeSocket();
    
    // Cleanup on unmount
    return () => {
      isMounted = false;
      if (unsubscribe && typeof unsubscribe === 'function') {
        unsubscribe();
      }
    };

  }, [token, userId]);

  // Cleanup on component unmount
  useEffect(() => {
    // Setup: No setup needed for unmount cleanup
    // Cleanup: Remove all listeners and mark component as unmounted
    return () => {
      isMountedRef.current = false;
      
      // Remove all listeners registered through this hook
      listenersRef.current.forEach(cleanup => {
        try {
          cleanup();
        } catch (error) {
          console.error('[SOCKET] Error cleaning up listener:', error);
        }
      });
      listenersRef.current = [];
    };
  }, []);

  // Memoized emit function
  const emit = useCallback((eventName, data, callback) => {
    if (!isMountedRef.current) return;
    socketService.emit(eventName, data, callback);
  }, []);

  // Memoized on function with automatic cleanup tracking
  const on = useCallback((eventName, callback) => {
    if (!isMountedRef.current) {
      console.warn('[SOCKET] Cannot register listener - component unmounted');
      return () => {};
    }

    // Register listener
    const cleanup = socketService.on(eventName, callback);
    
    // Track for later cleanup
    listenersRef.current.push(cleanup);

    // Return cleanup function
    return () => {
      if (listenersRef.current.includes(cleanup)) {
        listenersRef.current = listenersRef.current.filter(c => c !== cleanup);
      }
      cleanup();
    };
  }, []);

  // Memoized off function
  const off = useCallback((eventName, callback) => {
    if (!isMountedRef.current) return;
    socketService.off(eventName, callback);
  }, []);

  // Memoized joinRoom function
  const joinRoom = useCallback((roomName) => {
    if (!isMountedRef.current) return;
    socketService.joinRoom(roomName);
  }, []);

  // Memoized leaveRoom function
  const leaveRoom = useCallback((roomName) => {
    if (!isMountedRef.current) return;
    socketService.leaveRoom(roomName);
  }, []);

  return {
    // Socket reference
    socket: socketService.socket,
    
    // Connection status
    isConnected,
    
    // Methods to interact with socket
    emit,
    on,
    off,
    joinRoom,
    leaveRoom,
    
    // Utilities
    getStatus: () => socketService.getStatus(),
    getSocketId: () => socketService.getSocketId(),
    getJoinedRooms: () => socketService.getJoinedRooms(),
  };
};

export default useSocket;
