/**
 * ==================================================================================
 * MOBILE WebRTC CAMERA CAPTURE - Background Video Streaming
 * ==================================================================================
 * 
 * Purpose:
 *   - Capture mobile camera and stream via WebRTC
 *   - NO preview shown to student (hidden component)
 *   - Handles offer/answer/ICE signaling
 *   - Auto-reconnect on connection loss
 * 
 * Props:
 *   @param {string} examId - Exam ID
 *   @param {string} studentId - Student ID
 *   @param {Object} socketService - Socket.IO service
 *   @param {Function} onConnected - Callback on successful connection
 *   @param {Function} onError - Callback on error
 * 
 * Usage:
 *   <MobileWebRTCCapture 
 *     examId={examId}
 *     studentId={userId}
 *     socketService={socketService}
 *     onConnected={() => console.log('streaming')}
 *     onError={(err) => console.error(err)}
 *   />
 * 
 * ==================================================================================
 */

import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  createPeerConnection,
  getMediaStream,
  addStreamToPeerConnection,
  createOffer,
  handleIceCandidates,
  addIceCandidate,
  setRemoteAnswer,
  closePeerConnection,
} from '../services/webrtcUtils';

const MobileWebRTCCapture = ({
  examId,
  studentId,
  socketService,
  onConnected,
  onError,
}) => {
  const peerConnectionRef = useRef(null);
  const mediaStreamRef = useRef(null);
  const [isStreaming, setIsStreaming] = useState(false);
  const [error, setError] = useState(null);
  const reconnectTimeoutRef = useRef(null);
  const connectionAttemptRef = useRef(0);
  const maxReconnectAttempts = 5;

  /**
   * Initialize WebRTC streaming
   */
  const initializeStreaming = useCallback(async () => {
    try {
      console.log('[MOBILE-WEBRTC] Initializing streaming...');
      setError(null);

      // Step 1: Get media stream from camera
      console.log('[MOBILE-WEBRTC] Getting camera access...');
      const stream = await getMediaStream({
        audio: false,
        video: {
          width: { ideal: 1280 },
          height: { ideal: 720 },
          facingMode: 'user',
        },
      });

      mediaStreamRef.current = stream;
      console.log('[MOBILE-WEBRTC] Camera access granted');

      // Step 2: Create peer connection
      if (peerConnectionRef.current && peerConnectionRef.current.connectionState !== 'closed') {
        console.log('[MOBILE-WEBRTC] Existing peer connection active, skipping new offer');
        return;
      }

      console.log('[MOBILE-WEBRTC] Creating peer connection...');
      const pc = await createPeerConnection();
      peerConnectionRef.current = pc;

      // Step 3: Add media stream to peer connection
      console.log('[MOBILE-WEBRTC] Adding media stream...');
      addStreamToPeerConnection(pc, stream);

      // Monitor connection state for auto-reconnect
      pc.onconnectionstatechange = () => {
        console.log('[MOBILE-WEBRTC] PC connectionState:', pc.connectionState);
        if (pc.connectionState === 'failed' || pc.connectionState === 'disconnected') {
          console.warn('[MOBILE-WEBRTC] Connection state failed/disconnected, attempting reconnect');
          attemptReconnect();
        }
      };

      pc.oniceconnectionstatechange = () => {
        console.log('[MOBILE-WEBRTC] PC iceConnectionState:', pc.iceConnectionState);
        if (pc.iceConnectionState === 'failed' || pc.iceConnectionState === 'disconnected') {
          attemptReconnect();
        }
      };

      // Step 4: Handle ICE candidates
      console.log('[MOBILE-WEBRTC] Setting up ICE candidate handler...');
      handleIceCandidates(pc, (candidate) => {
        socketService.emit('webrtc-ice-candidate', {
          examId,
          studentId,
          candidate,
          role: 'mobile',
        });
      });

      // Step 5: Listen for answer from teacher
      console.log('[MOBILE-WEBRTC] Setting up signaling listeners...');

      const onAnswer = async (data) => {
        try {
          console.log('[MOBILE-WEBRTC] Received teacher-answer', data);
          if (!data || !data.answer) {
            throw new Error('Missing answer payload from teacher');
          }
          await setRemoteAnswer(pc, data.answer);
          console.log('[MOBILE-WEBRTC] Remote description applied from teacher answer');
          setIsStreaming(true);
          connectionAttemptRef.current = 0; // Reset retry counter
          if (onConnected) onConnected();
        } catch (err) {
          console.error('[MOBILE-WEBRTC] Error setting teacher answer:', err);
          setError('Failed to establish connection');
          if (onError) onError(err);
        }
      };

      const onTeacherIce = async (data) => {
        try {
          console.log('[MOBILE-WEBRTC] Received ICE candidate from teacher');
          await addIceCandidate(pc, data.candidate);
        } catch (err) {
          console.error('[MOBILE-WEBRTC] Error adding ICE candidate:', err);
        }
      };

      const onMobileDisconnect = () => {
        console.log('[MOBILE-WEBRTC] Disconnect received from backend');
        cleanup();
      };

      socketService.on('teacher-answer', onAnswer);
      socketService.on('webrtc-ice-candidate', onTeacherIce);
      socketService.on('webrtc-mobile-disconnected', onMobileDisconnect);

      // Ensure socket is connected before sending offer
      try {
        if (typeof socketService.waitForConnection === 'function') {
          await socketService.waitForConnection(10000);
        }
      } catch (connErr) {
        console.warn('[MOBILE-WEBRTC] Socket not connected before sending offer:', connErr);
      }

      // Step 8: Create and send offer
      console.log('[MOBILE-WEBRTC] Creating offer...');
      const offer = await createOffer(pc);
      console.log('[MOBILE-WEBRTC] Offer created and local description set', offer);

      // Step 9: Send offer to teacher via Socket.IO
      console.log('[MOBILE-WEBRTC] Sending offer to teacher...');
      socketService.emit('webrtc-offer', {
        examId,
        studentId,
        offer,
        socketId: socketService.getSocketId(),
      });

      console.log('[MOBILE-WEBRTC] Streaming initialized, waiting for teacher connection...');
    } catch (err) {
      console.error('[MOBILE-WEBRTC] Error initializing streaming:', err);
      
      let errorMsg = 'Failed to initialize camera streaming';
      if (err.name === 'NotAllowedError') {
        errorMsg = 'Camera permission denied. Please allow camera access.';
      } else if (err.name === 'NotFoundError') {
        errorMsg = 'Camera not found on this device.';
      } else if (err.name === 'NotReadableError') {
        errorMsg = 'Camera is in use by another application.';
      }

      setError(errorMsg);
      if (onError) onError(err);

      // Attempt reconnection
      attemptReconnect();
    }
  }, [examId, studentId, socketService, onConnected, onError]);

  /**
   * Cleanup resources
   */
  const cleanup = useCallback(() => {
    console.log('[MOBILE-WEBRTC] Cleaning up resources...');

    // Remove listeners
    socketService.off('teacher-answer');
    socketService.off('webrtc-ice-candidate');
    socketService.off('webrtc-mobile-disconnected');

    // Close peer connection
    if (peerConnectionRef.current) {
      closePeerConnection(peerConnectionRef.current, mediaStreamRef.current);
      peerConnectionRef.current = null;
    }

    // Stop media stream
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }

    setIsStreaming(false);
    console.log('[MOBILE-WEBRTC] Cleanup complete');
  }, [socketService]);

  /**
   * Attempt reconnection with exponential backoff
   */
  const attemptReconnect = useCallback(() => {
    if (connectionAttemptRef.current >= maxReconnectAttempts) {
      console.error('[MOBILE-WEBRTC] Max reconnection attempts reached');
      setError('Connection failed. Please refresh the page.');
      return;
    }

    connectionAttemptRef.current += 1;
    const backoffDelay = Math.min(1000 * Math.pow(2, connectionAttemptRef.current), 10000);

    console.log(
      `[MOBILE-WEBRTC] Attempting reconnection ${connectionAttemptRef.current}/${maxReconnectAttempts} in ${backoffDelay}ms`
    );

    reconnectTimeoutRef.current = setTimeout(() => {
      cleanup();
      initializeStreaming();
    }, backoffDelay);
  }, [initializeStreaming, cleanup]);

  /**
   * Initialize on mount
   */
  useEffect(() => {
    if (!examId || !studentId || !socketService) {
      console.warn('[MOBILE-WEBRTC] Missing required props');
      return;
    }

    initializeStreaming();

    return () => {
      cleanup();
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
      }
    };
  }, [examId, studentId, socketService, initializeStreaming, cleanup]);

  // This component does not render anything - it's a background service
  // Student should NOT see camera preview
  return (
    <div style={{ display: 'none' }}>
      {/* Hidden component - used for streaming only */}
      {error && (
        <div style={{ position: 'fixed', bottom: 10, right: 10, padding: '10px', background: '#ff6b6b', color: 'white', borderRadius: '4px', zIndex: 9999 }}>
          <p style={{ margin: 0, fontSize: '12px' }}>{error}</p>
        </div>
      )}
    </div>
  );
};

export default MobileWebRTCCapture;
