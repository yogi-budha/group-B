/**
 * ==================================================================================
 * QR CODE MODAL - Mobile Device Pairing
 * ==================================================================================
 * 
 * Purpose:
 *   - Display QR code for mobile device to scan
 *   - Allow student to pair mobile with exam session
 *   - Show success when mobile connects
 *   - Secure token-based connection
 * 
 * Features:
 *   - Generates secure pairing token
 *   - Displays QR code with exam info
 *   - Real-time connection status
 *   - Auto-close on successful connection
 *   - Timeout after 5 minutes
 * 
 * Props:
 *   @param {string} examId - Current exam ID
 *   @param {string} userId - Current student ID
 *   @param {boolean} isOpen - Modal visibility
 *   @param {Function} onClose - Callback when modal closes
 *   @param {Function} onMobileConnected - Callback on successful connection
 * 
 * Usage:
 *   <QRCodeModal 
 *     examId={examId} 
 *     userId={userId}
 *     isOpen={showQR}
 *     onClose={() => setShowQR(false)}
 *     onMobileConnected={() => setMobileReady(true)}
 *   />
 * 
 * ==================================================================================
 */

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { QRCodeCanvas } from 'qrcode.react';
import socketService from '../services/socketService';
import axios from 'axios';

const QRCodeModal = ({
  examId,
  userId,
  isOpen,
  onClose,
  onMobileConnected,
}) => {
  const [qrToken, setQrToken] = useState(null);
  const [qrValue, setQrValue] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [connectionStatus, setConnectionStatus] = useState('waiting'); // waiting | connected | timeout
  const [mobileInfo, setMobileInfo] = useState(null);
  const qrRef = useRef(null);
  const timeoutRef = useRef(null);

  /**
   * Generate secure mobile pairing token
   */
  const generateMobileToken = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const token = localStorage.getItem('token');
      if (!token) {
        setError('Authentication required. Please login again.');
        setLoading(false);
        return;
      }

      console.log('[QR] Generating mobile token for exam:', examId, 'user:', userId);

      const response = await axios.post(
        `/api/exams/${examId}/generate-mobile-token`,
        { userId },
        {
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          timeout: 10000, // 10 second timeout
        }
      );

      console.log('[QR] Token generated successfully:', response.data.token?.substring(0, 20) + '...');

      const { token: qrToken, expiresIn } = response.data;

      if (!qrToken) {
        setError('Server did not return a token. Please try again.');
        setLoading(false);
        return;
      }

      // Generate QR code value with mobile connection URL
      const baseUrl = window.location.origin;
      const mobileUrl = `${baseUrl}/mobile/connect?token=${qrToken}&examId=${examId}`;

      setQrToken(qrToken);
      setQrValue(mobileUrl);
      setLoading(false);

      // Set timeout for QR code (5 minutes)
      const timeoutMs = expiresIn * 1000 || 5 * 60 * 1000;
      timeoutRef.current = setTimeout(() => {
        if (connectionStatus === 'waiting') {
          setConnectionStatus('timeout');
          setError('QR code expired. Please close and try again.');
        }
      }, timeoutMs);

      console.log('[QR] QR code ready:', mobileUrl.substring(0, 50) + '...');
    } catch (err) {
      console.error('[QR] Error generating token:', err);
      
      let errorMsg = 'Failed to generate QR code. Please try again.';
      
      if (err.response) {
        const status = err.response.status;
        const data = err.response.data;
        
        console.error('[QR] API Error - Status:', status, 'Data:', data);
        
        if (status === 401) {
          errorMsg = 'Authentication failed. Please login again.';
        } else if (status === 403) {
          errorMsg = 'You do not have permission to pair a mobile device.';
        } else if (status === 404) {
          errorMsg = 'Exam not found. Please start a valid exam.';
        } else if (status === 500) {
          errorMsg = 'Server error. Please try again later.';
        } else {
          errorMsg = data?.error || `Server error (${status}). Please try again.`;
        }
      } else if (err.request) {
        console.error('[QR] No response from server:', err.request);
        errorMsg = 'Cannot reach server. Check your internet connection.';
      } else if (err.code === 'ECONNABORTED') {
        errorMsg = 'Request timeout. Server took too long to respond.';
      }
      
      setError(errorMsg);
      setLoading(false);
    }
  }, [examId, userId, connectionStatus]);

  /**
   * Handle mobile connection success
   */
  const handleMobileConnected = useCallback((data) => {
    console.log('[QR] Mobile connected:', data);
    setConnectionStatus('connected');
    setMobileInfo({
      deviceId: data.deviceId,
      connectedAt: new Date().toISOString(),
    });

    if (onMobileConnected) {
      onMobileConnected(data);
    }

    // Auto-close after 2 seconds
    setTimeout(() => {
      onClose();
    }, 2000);
  }, [onMobileConnected, onClose]);

  /**
   * Initialize: Generate QR code and listen for connection
   */
  useEffect(() => {
    if (!isOpen || !examId || !userId) return;

    // Generate token on modal open
    generateMobileToken();

    // Listen for mobile connection event
    const unsubscribe = socketService.on('mobile-connected', handleMobileConnected);

    return () => {
      unsubscribe?.();
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
    };
  }, [isOpen, examId, userId, generateMobileToken, handleMobileConnected]);

  /**
   * Download QR code as image
   */
  const downloadQRCode = () => {
    const canvas = qrRef.current?.querySelector('canvas');
    if (canvas) {
      const url = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      link.href = url;
      link.download = `exam-${examId}-mobile-qr.png`;
      link.click();
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg shadow-xl max-w-md w-full p-8">
        {/* Header */}
        <div className="text-center mb-6">
          <h2 className="text-2xl font-bold text-gray-800">Pair Mobile Device</h2>
          <p className="text-gray-600 text-sm mt-2">Scan QR code with your mobile device</p>
        </div>

        {/* Loading State */}
        {loading && (
          <div className="flex justify-center items-center py-12">
            <div className="animate-spin">
              <div className="w-8 h-8 border-4 border-blue-500 border-t-transparent rounded-full"></div>
            </div>
          </div>
        )}

        {/* Error State */}
        {error && !loading && (
          <div className="bg-red-50 border border-red-200 rounded-lg p-4 mb-6 text-center">
            <p className="text-red-700 text-sm font-medium">{error}</p>
            {connectionStatus === 'timeout' && (
              <button
                onClick={generateMobileToken}
                className="mt-3 px-4 py-2 bg-blue-600 text-white rounded-md text-sm font-medium hover:bg-blue-700 transition-colors"
              >
                Generate New QR Code
              </button>
            )}
          </div>
        )}

        {/* Waiting for Connection */}
        {!loading && !error && connectionStatus === 'waiting' && qrValue && (
          <>
            {/* QR Code */}
            <div
              ref={qrRef}
              className="bg-gray-100 p-6 rounded-lg flex justify-center items-center mb-6"
            >
              <QRCodeCanvas
                value={qrValue}
                size={256}
                level="H"
                includeMargin={true}
              />
            </div>

            {/* Instructions */}
            <div className="bg-blue-50 rounded-lg p-4 mb-6 text-center">
              <p className="text-sm text-gray-700">
                <span className="font-semibold text-blue-700">Step 1:</span> Open camera on your mobile device
              </p>
              <p className="text-sm text-gray-700 mt-2">
                <span className="font-semibold text-blue-700">Step 2:</span> Point at QR code
              </p>
              <p className="text-sm text-gray-700 mt-2">
                <span className="font-semibold text-blue-700">Step 3:</span> Tap notification to connect
              </p>
            </div>

            {/* Status Indicator */}
            <div className="flex items-center justify-center mb-6">
              <div className="w-3 h-3 bg-yellow-500 rounded-full animate-pulse mr-2"></div>
              <span className="text-sm text-gray-600">Waiting for mobile to connect...</span>
            </div>

            {/* Download Button */}
            <button
              onClick={downloadQRCode}
              className="w-full px-4 py-2 bg-gray-200 text-gray-800 rounded-md text-sm font-medium hover:bg-gray-300 transition-colors mb-4"
            >
              Download QR Code
            </button>
          </>
        )}

        {/* Connected State */}
        {connectionStatus === 'connected' && (
          <div className="text-center">
            <div className="mb-4">
              <div className="inline-flex items-center justify-center w-16 h-16 bg-green-100 rounded-full">
                <svg
                  className="w-8 h-8 text-green-600"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M5 13l4 4L19 7"
                  />
                </svg>
              </div>
            </div>
            <p className="text-lg font-semibold text-green-700 mb-2">
              Mobile Connected Successfully
            </p>
            <p className="text-sm text-gray-600">
              Your mobile device is now paired with this exam session.
            </p>
            <p className="text-xs text-gray-500 mt-3">
              Closing in a moment...
            </p>
          </div>
        )}

        {/* Close Button (only show in error/waiting state) */}
        {connectionStatus !== 'connected' && (
          <button
            onClick={onClose}
            className="w-full mt-6 px-4 py-2 border border-gray-300 text-gray-700 rounded-md text-sm font-medium hover:bg-gray-50 transition-colors"
          >
            Close
          </button>
        )}
      </div>
    </div>
  );
};

export default QRCodeModal;
