/**
 * ==================================================================================
 * WebRTC UTILITY FUNCTIONS - Mobile Camera Streaming
 * ==================================================================================
 * 
 * Purpose:
 *   - Helper functions for WebRTC peer connections
 *   - Handles offer/answer/ICE candidate logic
 *   - Manages peer connection state
 * 
 * Usage:
 *   // Mobile side
 *   const pc = await createPeerConnection(config);
 *   const offer = await pc.createOffer();
 *   socketService.emit('webrtc-offer', { examId, studentId, offer });
 * 
 *   // Teacher side
 *   socketService.on('webrtc-offer-from-mobile', async (data) => {
 *     const pc = await createPeerConnection(config);
 *     await pc.setRemoteDescription(new RTCSessionDescription(data.offer));
 *     const answer = await pc.createAnswer();
 *     socketService.emit('teacher-answer', { ...answer });
 *   });
 * 
 * ==================================================================================
 */

/**
 * Create RTCPeerConnection with standard configuration
 * Includes TURN servers for NAT traversal (production-ready)
 */
export const createPeerConnection = async (iceServers = []) => {
  // ✅ DEFAULT ICE SERVERS: Google STUN (free, works for most cases)
  // These are fallbacks when no custom servers are provided
  const defaultStunServers = [
    { urls: ['stun:stun.l.google.com:19302'] },
    { urls: ['stun:stun1.l.google.com:19302'] },
    { urls: ['stun:stun2.l.google.com:19302'] },
    { urls: ['stun:stun3.l.google.com:19302'] },
    { urls: ['stun:stun4.l.google.com:19302'] },
  ];

  // ✅ TURN SERVERS: Required for connections behind restrictive firewalls/NAT
  // These should be configured in production for reliable cross-network connectivity
  // Free TURN servers (demo): coturn, turns.services.mozilla.com, etc.
  // Production: Use paid services like metered.ca, relay.metered.ca, or self-hosted coturn
  const productionTurnServers = [
    // Metered.ca free tier (for development/testing - 100 connections/month limit)
    {
      urls: ['turn:openrelay.metered.ca:80'],
      username: 'openrelayproject',
      credential: 'openrelayproject',
    },
    {
      urls: ['turn:openrelay.metered.ca:443'],
      username: 'openrelayproject',
      credential: 'openrelayproject',
    },
    {
      urls: ['turn:openrelay.metered.ca:80?transport=tcp'],
      username: 'openrelayproject',
      credential: 'openrelayproject',
    },
    {
      urls: ['turn:openrelay.metered.ca:443?transport=tcp'],
      username: 'openrelayproject',
      credential: 'openrelayproject',
    },
  ];

  // Check for custom TURN config from environment or props
  const envTurnServers = [];
  if (process.env.REACT_APP_TURN_URLS) {
    try {
      const customTurn = JSON.parse(process.env.REACT_APP_TURN_URLS);
      envTurnServers.push(customTurn);
    } catch (e) {
      console.warn('[WebRTC] Failed to parse custom TURN config from env:', e);
    }
  }

  // ✅ Combine: Custom > Production > Default STUN
  const finalIceServers = iceServers.length > 0 
    ? iceServers 
    : [...productionTurnServers, ...envTurnServers, ...defaultStunServers];

  const config = {
    iceServers: finalIceServers,
    iceTransportPolicy: 'all', // Try all candidates (both host and server reflexive)
    bundlePolicy: 'max-bundle', // Use single ICE component for audio+video
    rtcpMuxPolicy: 'require', // Require RTCP multiplexing
  };

  console.log('[WebRTC] Creating peer connection with ICE servers:', config.iceServers.map(s => s.urls || s));

  const pc = new RTCPeerConnection(config);

  pc.oniceconnectionstatechange = () => {
    console.log('[WebRTC] ICE connection state:', pc.iceConnectionState);
  };

  pc.onconnectionstatechange = () => {
    console.log('[WebRTC] Connection state:', pc.connectionState);
  };

  pc.onsignalingstatechange = () => {
    console.log('[WebRTC] Signaling state:', pc.signalingState);
  };

  return pc;
};

/**
 * Get media stream from device camera
 * @param {Object} constraints - Media constraints (audio, video)
 * @returns {Promise<MediaStream>}
 */
export const getMediaStream = async (constraints = { audio: false, video: { facingMode: 'user' } }) => {
  // Try a sequence of fallbacks to improve compatibility across devices/browsers
  const attempts = [
    constraints,
    { audio: false, video: true },
    { audio: false, video: { facingMode: 'environment' } },
    { audio: false, video: { width: { ideal: 640 }, height: { ideal: 480 } } },
  ];

  // Warn if not served over HTTPS (getUserMedia often requires secure context)
  try {
    if (window && window.location && window.location.protocol && window.location.protocol !== 'https:' && window.location.hostname !== 'localhost') {
      console.warn('[WebRTC] getUserMedia may require HTTPS. Current protocol:', window.location.protocol);
    }
  } catch (e) {
    // ignore
  }

  let lastError = null;
  for (const c of attempts) {
    try {
      console.log('[WebRTC] Requesting media stream with constraints:', c);
      const stream = await navigator.mediaDevices.getUserMedia(c);
      console.log('[WebRTC] Media stream obtained:', stream.getTracks());
      return stream;
    } catch (error) {
      console.warn('[WebRTC] getUserMedia attempt failed for constraints', c, error.name || error.message || error);
      lastError = error;
      // Try next constraints
    }
  }

  console.error('[WebRTC] All getUserMedia attempts failed:', lastError);
  throw lastError;
};

/**
 * Add media stream tracks to peer connection
 */
export const addStreamToPeerConnection = (pc, stream) => {
  try {
    console.log('[WebRTC] Adding stream tracks to peer connection');
    stream.getTracks().forEach((track) => {
      console.log(`[WebRTC] Adding ${track.kind} track:`, track);
      pc.addTrack(track, stream);
    });
  } catch (error) {
    console.error('[WebRTC] Failed to add stream:', error);
    throw error;
  }
};

/**
 * Create WebRTC offer (mobile side)
 */
export const createOffer = async (pc) => {
  try {
    console.log('[WebRTC] Creating offer');
    const offer = await pc.createOffer({
      offerToReceiveAudio: false,
      offerToReceiveVideo: false,
    });
    await pc.setLocalDescription(offer);
    console.log('[WebRTC] Offer created and local description set');
    return offer;
  } catch (error) {
    console.error('[WebRTC] Failed to create offer:', error);
    throw error;
  }
};

/**
 * Set remote offer and create answer (teacher side)
 */
export const createAnswer = async (pc, offer) => {
  try {
    console.log('[WebRTC] Setting remote description from offer');
    await pc.setRemoteDescription(new RTCSessionDescription(offer));
    
    console.log('[WebRTC] Creating answer');
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    console.log('[WebRTC] Answer created and local description set');
    return answer;
  } catch (error) {
    console.error('[WebRTC] Failed to create answer:', error);
    throw error;
  }
};

/**
 * Set remote answer (mobile side)
 */
export const setRemoteAnswer = async (pc, answer) => {
  try {
    console.log('[WebRTC] Setting remote description from answer');
    await pc.setRemoteDescription(new RTCSessionDescription(answer));
    console.log('[WebRTC] Remote description set');
  } catch (error) {
    console.error('[WebRTC] Failed to set remote answer:', error);
    throw error;
  }
};

/**
 * Handle ICE candidate
 */
export const addIceCandidate = async (pc, candidate) => {
  try {
    if (!candidate) return;
    
    console.log('[WebRTC] Adding ICE candidate:', candidate);
    await pc.addIceCandidate(new RTCIceCandidate(candidate));
  } catch (error) {
    console.error('[WebRTC] Failed to add ICE candidate:', error);
    // Don't throw - ICE candidate failures are not fatal
  }
};

/**
 * Handle peer connection ICE candidates (emit via Socket.IO)
 */
export const handleIceCandidates = (pc, onCandidate) => {
  pc.onicecandidate = (event) => {
    if (event.candidate) {
      console.log('[WebRTC] ICE candidate generated:', event.candidate);
      onCandidate(event.candidate);
    } else {
      console.log('[WebRTC] ICE candidate gathering completed');
    }
  };
};

/**
 * Handle remote stream (teacher side)
 */
export const handleRemoteStream = (pc, onStream) => {
  // Modern approach: track events
  pc.ontrack = (event) => {
    console.log('[WebRTC] Remote track received:', event.track.kind);
    
    if (event.streams && event.streams[0]) {
      onStream(event.streams[0]);
    } else {
      // Create new stream if not provided
      const stream = new MediaStream();
      stream.addTrack(event.track);
      onStream(stream);
    }
  };

  // Legacy approach: stream events
  if (typeof pc.onaddstream !== 'undefined') {
    pc.onaddstream = (event) => {
      console.log('[WebRTC] Remote stream added (legacy):', event.stream);
      onStream(event.stream);
    };
  }
};

/**
 * Close peer connection and cleanup
 */
export const closePeerConnection = (pc, stream = null) => {
  try {
    console.log('[WebRTC] Closing peer connection');
    
    // Stop all tracks
    if (stream) {
      stream.getTracks().forEach((track) => {
        console.log(`[WebRTC] Stopping ${track.kind} track`);
        track.stop();
      });
    }

    // Close peer connection
    if (pc) {
      pc.close();
      console.log('[WebRTC] Peer connection closed');
    }
  } catch (error) {
    console.error('[WebRTC] Error closing peer connection:', error);
  }
};

/**
 * Get peer connection stats for debugging
 */
export const getPeerConnectionStats = async (pc) => {
  try {
    const stats = await pc.getStats();
    const report = {
      inbound: [],
      outbound: [],
      candidates: [],
      connection: [],
    };

    stats.forEach((stat) => {
      if (stat.type === 'inbound-rtp') {
        report.inbound.push({
          kind: stat.kind,
          bytesReceived: stat.bytesReceived,
          packetsLost: stat.packetsLost,
        });
      } else if (stat.type === 'outbound-rtp') {
        report.outbound.push({
          kind: stat.kind,
          bytesSent: stat.bytesSent,
          framesSent: stat.framesSent,
        });
      } else if (stat.type === 'candidate-pair' && stat.state === 'succeeded') {
        report.connection.push({
          availableOutgoingBitwidth: stat.availableOutgoingBitwidth,
          currentRoundTripTime: stat.currentRoundTripTime,
        });
      }
    });

    return report;
  } catch (error) {
    console.error('[WebRTC] Failed to get stats:', error);
    return null;
  }
};
