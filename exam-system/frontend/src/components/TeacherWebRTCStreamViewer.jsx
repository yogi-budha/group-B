/**
 * ==================================================================================
 * TEACHER WebRTC STREAM VIEWER - Display Mobile Camera
 * ==================================================================================
 * 
 * Purpose:
 *   - Display mobile camera stream received via WebRTC
 *   - Only visible to teachers/admins
 *   - Handles connection to mobile camera via WebRTC offer/answer
 *   - Shows connection status and stream stats
 * 
 * Props:
 *   @param {string} examId - Exam ID
 *   @param {string} studentId - Student ID (optional, filters offers)
 *   @param {Object} socketService - Socket.IO service
 *   @param {string} className - Additional CSS classes
 * 
 * Usage:
 *   <TeacherWebRTCStreamViewer examId={examId} studentId={studentId} socketService={socketService} />
 * 
 * ==================================================================================
 */

import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  createPeerConnection,
  createAnswer,
  handleRemoteStream,
  handleIceCandidates,
  addIceCandidate,
  closePeerConnection,
  getPeerConnectionStats,
} from '../services/webrtcUtils';

const TeacherWebRTCStreamViewer = ({ examId, studentId, socketService, className = '' }) => {
  const videoRef = useRef(null);
  const peerConnectionRef = useRef(null);
  const streamRef = useRef(null);
  const [connectionStatus, setConnectionStatus] = useState('idle'); // idle | connecting | connected | error
  const [error, setError] = useState(null);
  const [connectedStudent, setConnectedStudent] = useState(null);
  const [stats, setStats] = useState(null);
  const statsIntervalRef = useRef(null);
  const peerConnectionsRef = useRef(new Map()); // Map of studentId -> peerConnection
  const isConnectingRef = useRef(false); // Prevent multiple concurrent connection attempts
  const socketListenerRef = useRef({}); // Track socket listeners for cleanup

  /**
   * Start monitoring connection stats
   */
  const startStatsMonitoring = useCallback((pc) => {
    stopStatsMonitoring(); // Clear any existing interval
    
    statsIntervalRef.current = setInterval(async () => {
      try {
        const statsReport = await getPeerConnectionStats(pc);
        if (statsReport) {
          setStats(statsReport);
        }
      } catch (err) {
        console.warn('[TEACHER-WEBRTC] Stats collection error:', err);
      }
    }, 1000);
  }, []);

  /**
   * Stop stats monitoring
   */
  const stopStatsMonitoring = useCallback(() => {
    if (statsIntervalRef.current) {
      clearInterval(statsIntervalRef.current);
      statsIntervalRef.current = null;
    }
  }, []);

  /**
   * Cleanup peer connection and stream for a specific student
   */
  const cleanupPeerConnection = useCallback((studentId) => {
    console.log('[TEACHER-WEBRTC] Cleaning up peer connection for:', studentId);

    stopStatsMonitoring();

    // Clear video srcObject
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }

    // Close peer connection
    const pc = peerConnectionsRef.current.get(studentId);
    if (pc) {
      closePeerConnection(pc);
      peerConnectionsRef.current.delete(studentId);
    }

    // Stop media tracks
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => {
        console.log(`[TEACHER-WEBRTC] Stopping ${track.kind} track`);
        track.stop();
      });
      streamRef.current = null;
    }

    if (peerConnectionRef.current) {
      peerConnectionRef.current = null;
    }

    setStats(null);
    console.log('[TEACHER-WEBRTC] Cleanup complete for:', studentId);
  }, [stopStatsMonitoring]);

  /**
   * Setup connection monitoring (track connection state changes)
   */
  const setupConnectionMonitoring = useCallback((pc, studentId) => {
    // Monitor ICE connection state
    pc.oniceconnectionstatechange = () => {
      console.log('[TEACHER-WEBRTC] ICE connection state:', pc.iceConnectionState);
      
      if (pc.iceConnectionState === 'connected' || pc.iceConnectionState === 'completed') {
        setConnectionStatus('connected');
        setError(null);
      } else if (pc.iceConnectionState === 'failed' || pc.iceConnectionState === 'disconnected') {
        console.error('[TEACHER-WEBRTC] ICE connection failed/disconnected');
        setConnectionStatus('error');
        setError('Connection lost');
        cleanupPeerConnection(studentId);
      }
    };

    // Monitor connection state
    pc.onconnectionstatechange = () => {
      console.log('[TEACHER-WEBRTC] PC connection state:', pc.connectionState);
      
      if (pc.connectionState === 'connected') {
        setConnectionStatus('connected');
      } else if (pc.connectionState === 'failed' || pc.connectionState === 'disconnected' || pc.connectionState === 'closed') {
        cleanupPeerConnection(studentId);
        setConnectionStatus('idle');
      }
    };

    // Monitor signaling state
    pc.onsignalingstatechange = () => {
      console.log('[TEACHER-WEBRTC] Signaling state:', pc.signalingState);
    };
  }, [cleanupPeerConnection]);

  /**
   * Handle WebRTC offer from mobile
   * ✅ FIX: Prevent concurrent connection attempts, proper cleanup, filter by studentId
   */
  const handleWebRTCOffer = useCallback(
    async (data) => {
      try {
        const { studentId: offerStudentId, offer, mobileSocketId } = data;

        console.log('[TEACHER-WEBRTC] Received offer from student:', offerStudentId);

        // If a specific studentId was provided as prop, only accept offers from that student
        if (studentId && offerStudentId !== studentId) {
          console.log('[TEACHER-WEBRTC] Ignoring offer from', offerStudentId, '(waiting for', studentId + ')');
          return;
        }

        // ✅ PREVENT CONCURRENT: Only allow one connection attempt at a time
        if (isConnectingRef.current) {
          console.warn('[TEACHER-WEBRTC] Connection already in progress, ignoring new offer');
          return;
        }

        isConnectingRef.current = true;
        setConnectionStatus('connecting');
        setError(null);
        setConnectedStudent(offerStudentId);

        // Close existing connection if present
        if (peerConnectionRef.current && connectedStudent !== offerStudentId) {
          cleanupPeerConnection(connectedStudent || 'previous');
        }

        // Create peer connection
        console.log('[TEACHER-WEBRTC] Creating peer connection...');
        const pc = await createPeerConnection();
        peerConnectionRef.current = pc;
        peerConnectionsRef.current.set(offerStudentId, pc);

        // ✅ FIX: Setup connection monitoring BEFORE setting remote description
        setupConnectionMonitoring(pc, offerStudentId);

        // Handle remote stream
        console.log('[TEACHER-WEBRTC] Setting up remote stream handler...');
        handleRemoteStream(pc, (stream) => {
          console.log('[TEACHER-WEBRTC] Remote stream received:', stream.getTracks());
          streamRef.current = stream;

          // ✅ FIX: Safer video attachment with proper error handling
          if (videoRef.current) {
            try {
              videoRef.current.srcObject = stream;
              
              // Wait for metadata to load before playing
              const playVideo = async () => {
                try {
                  console.log('[TEACHER-WEBRTC] Attempting to play video...');
                  await videoRef.current.play();
                  console.log('[TEACHER-WEBRTC] Video playing successfully');
                } catch (playErr) {
                  console.warn('[TEACHER-WEBRTC] Autoplay failed (might be browser policy):', playErr.message);
                  // Browser may block autoplay - user might need to click to play
                }
              };

              // Try to play when metadata is available
              if (videoRef.current.readyState >= 2) {
                // Metadata already loaded
                playVideo();
              } else {
                // Wait for metadata
                videoRef.current.addEventListener('loadedmetadata', playVideo, { once: true });
              }

              setConnectionStatus('connected');
              setError(null);
            } catch (attachErr) {
              console.error('[TEACHER-WEBRTC] Error attaching stream to video:', attachErr);
              setError('Failed to display video');
            }
          }
        });

        // Handle ICE candidates
        console.log('[TEACHER-WEBRTC] Setting up ICE candidate handler...');
        handleIceCandidates(pc, (candidate) => {
          socketService.emit('webrtc-ice-candidate', {
            examId,
            studentId: offerStudentId,
            candidate,
            mobileSocketId: mobileSocketId,
            role: 'teacher',
          });
        });

        // Create answer
        console.log('[TEACHER-WEBRTC] Creating answer...');
        const answer = await createAnswer(pc, offer);
        console.log('[TEACHER-WEBRTC] Answer created for student:', offerStudentId, answer);

        // Send answer back to mobile
        console.log('[TEACHER-WEBRTC] Sending teacher-answer to mobile socket:', mobileSocketId);
        socketService.emit('teacher-answer', {
          examId,
          studentId: offerStudentId,
          answer,
          mobileSocketId,
        });

        // Start monitoring connection stats
        startStatsMonitoring(pc);

        console.log('[TEACHER-WEBRTC] WebRTC connection established with student:', offerStudentId);
        isConnectingRef.current = false;
      } catch (err) {
        console.error('[TEACHER-WEBRTC] Error handling offer:', err);
        setConnectionStatus('error');
        setError(err.message || 'Failed to establish WebRTC connection');
        isConnectingRef.current = false;
      }
    },
    [examId, socketService, connectedStudent, studentId, cleanupPeerConnection, setupConnectionMonitoring, startStatsMonitoring]
  );

  /**
   * Handle mobile disconnect
   */
  const handleMobileDisconnect = useCallback((data) => {
    console.log('[TEACHER-WEBRTC] Mobile disconnect received for:', data.studentId);
    if (data.studentId === connectedStudent) {
      cleanupPeerConnection(connectedStudent);
      setConnectionStatus('idle');
      setConnectedStudent(null);
    }
  }, [connectedStudent, cleanupPeerConnection]);

  /**
   * Handle socket disconnect
   */
  const handleSocketDisconnect = useCallback((data) => {
    console.log('[TEACHER-WEBRTC] Socket disconnected:', data?.socketId);
    if (connectedStudent) {
      cleanupPeerConnection(connectedStudent);
      setConnectionStatus('idle');
      setConnectedStudent(null);
    }
  }, [connectedStudent, cleanupPeerConnection]);

  /**
   * Setup socket listeners on mount
   * ✅ FIX: Proper listener management and cleanup
   */
  useEffect(() => {
    if (!examId || !socketService) {
      console.warn('[TEACHER-WEBRTC] Missing required props');
      return;
    }

    console.log('[TEACHER-WEBRTC] Setting up listeners for exam:', examId);

    // ✅ Create listener callbacks that will be stored for cleanup
    const listeners = {
      offer: handleWebRTCOffer,
      disconnect: handleMobileDisconnect,
      socketDisconnect: handleSocketDisconnect,
      iceCandidate: async (data) => {
        if (data.studentId === connectedStudent && peerConnectionRef.current) {
          try {
            console.log('[TEACHER-WEBRTC] Received ICE candidate from mobile');
            await addIceCandidate(peerConnectionRef.current, data.candidate);
          } catch (err) {
            console.error('[TEACHER-WEBRTC] Error adding ICE candidate:', err);
            // Don't throw - ICE candidate failures are not fatal
          }
        }
      },
    };

    // Register all listeners
    socketService.on('webrtc-offer-from-mobile', listeners.offer);
    socketService.on('webrtc-mobile-disconnected', listeners.disconnect);
    socketService.on('mobile-socket-disconnected', listeners.socketDisconnect);
    socketService.on('webrtc-ice-candidate-from-mobile', listeners.iceCandidate);

    // Store for cleanup
    socketListenerRef.current = listeners;

    // Cleanup on unmount
    return () => {
      console.log('[TEACHER-WEBRTC] Removing listeners and cleaning up');
      socketService.off('webrtc-offer-from-mobile', listeners.offer);
      socketService.off('webrtc-mobile-disconnected', listeners.disconnect);
      socketService.off('mobile-socket-disconnected', listeners.socketDisconnect);
      socketService.off('webrtc-ice-candidate-from-mobile', listeners.iceCandidate);

      // Clean up all peer connections
      if (connectedStudent) {
        cleanupPeerConnection(connectedStudent);
      }
      stopStatsMonitoring();
    };
  }, [examId, socketService, handleWebRTCOffer, handleMobileDisconnect, handleSocketDisconnect, connectedStudent, cleanupPeerConnection, stopStatsMonitoring]);

  return (
    <div className={`bg-gray-900 rounded-lg overflow-hidden ${className}`}>
      {/* Video Stream */}
      <div className="relative bg-black aspect-video flex items-center justify-center">
        <div className="w-full h-full flex items-center justify-center bg-black">
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className="max-w-full max-h-full object-cover"
            style={{ display: connectionStatus === 'connected' ? 'block' : 'none', objectPosition: 'center' }}
          />
        </div>

        {/* Status Overlays */}
        {connectionStatus === 'idle' && (
          <div className="absolute inset-0 flex items-center justify-center bg-gray-800/80">
            <div className="text-center">
              <div className="w-12 h-12 rounded-full bg-gray-700 mx-auto mb-3 flex items-center justify-center">
                <svg className="w-6 h-6 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
                </svg>
              </div>
              <p className="text-gray-400 text-sm">Waiting for mobile camera...</p>
            </div>
          </div>
        )}

        {connectionStatus === 'connecting' && (
          <div className="absolute inset-0 flex items-center justify-center bg-gray-800/80">
            <div className="text-center">
              <div className="w-12 h-12 rounded-full bg-blue-500 mx-auto mb-3 flex items-center justify-center animate-spin">
                <div className="w-8 h-8 border-2 border-blue-300 border-t-blue-500 rounded-full"></div>
              </div>
              <p className="text-gray-300 text-sm">Establishing connection...</p>
            </div>
          </div>
        )}

        {connectionStatus === 'error' && (
          <div className="absolute inset-0 flex items-center justify-center bg-gray-800/80">
            <div className="text-center">
              <div className="w-12 h-12 rounded-full bg-red-500 mx-auto mb-3 flex items-center justify-center">
                <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </div>
              <p className="text-red-300 text-sm">{error || 'Connection failed'}</p>
            </div>
          </div>
        )}

        {connectionStatus === 'connected' && (
          <div className="absolute top-3 left-3 flex items-center gap-2 bg-green-500/20 border border-green-500/50 rounded-full px-3 py-1.5">
            <div className="w-2 h-2 bg-green-400 rounded-full animate-pulse"></div>
            <span className="text-xs text-green-300 font-medium">Live</span>
          </div>
        )}
      </div>

      {/* Stats Footer */}
      {connectionStatus === 'connected' && stats && (
        <div className="bg-gray-800 px-4 py-2 text-xs text-gray-400 space-y-1">
          {connectedStudent && (
            <p>
              <span className="text-gray-500">Student:</span> <span className="text-gray-300">{connectedStudent}</span>
            </p>
          )}
          {stats.connection.length > 0 && (
            <>
              <p>
                <span className="text-gray-500">Bitrate:</span>{' '}
                <span className="text-gray-300">
                  {Math.round(stats.connection[0].availableOutgoingBitwidth / 1000000)} Mbps
                </span>
              </p>
              <p>
                <span className="text-gray-500">RTT:</span>{' '}
                <span className="text-gray-300">{Math.round(stats.connection[0].currentRoundTripTime * 1000)} ms</span>
              </p>
            </>
          )}
          {stats.inbound.length > 0 && (
            <p>
              <span className="text-gray-500">Packets Lost:</span>{' '}
              <span className="text-gray-300">{stats.inbound[0].packetsLost || 0}</span>
            </p>
          )}
        </div>
      )}
    </div>
  );
};

export default TeacherWebRTCStreamViewer;
