/**
 * ==================================================================================
 * MOBILE CONNECT PAGE - QR Code Scan Destination
 * ==================================================================================
 * 
 * Purpose:
 *   - Landing page for mobile device after scanning QR code
 *   - Validate pairing token
 *   - Connect mobile to exam session
 *   - Show connection status and instructions
 * 
 * Route:
 *   /mobile/connect?token=xxxxx&examId=yyyyy
 * 
 * Flow:
 *   1. Mobile device scans QR code
 *   2. Browser opens this page with token in URL
 *   3. Page validates token and connects to exam room
 *   4. Shows success/error status
 *   5. Mobile streams camera feed to main exam
 * 
 * ==================================================================================
 */

import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import socketService from '../services/socketService';
import MobileWebRTCCapture from '../components/MobileWebRTCCapture';
import axios from 'axios';

const MobileConnectPage = () => {
  const [searchParams] = useSearchParams();
  const [status, setStatus] = useState('connecting'); // connecting | success | error
  const [error, setError] = useState(null);
  const [examId, setExamId] = useState(null);
  const [token, setToken] = useState(null);
  const [userId, setUserId] = useState(null);

  useEffect(() => {
    const initiateMobileConnection = async () => {
      try {
        // Extract token and examId from URL
        const tokenParam = searchParams.get('token');
        const examIdParam = searchParams.get('examId');

        if (!tokenParam || !examIdParam) {
          setError('Invalid QR code. Missing token or exam ID.');
          setStatus('error');
          return;
        }

        setToken(tokenParam);
        setExamId(examIdParam);

        console.log('[MOBILE] Connecting with token:', tokenParam, 'examId:', examIdParam);

        // Step 1: Validate token with backend
        const validationResponse = await axios.post(
          '/api/mobile/validate-token',
          { token: tokenParam, examId: examIdParam }
        );

        if (!validationResponse.data.valid) {
          setError(validationResponse.data.error || 'Invalid pairing token.');
          setStatus('error');
          return;
        }

        const { userId: validatedUserId, role } = validationResponse.data;
        setUserId(validatedUserId);

        console.log('[MOBILE] Token validated. UserId:', validatedUserId);

        // Step 2: Connect Socket.IO with mobile role
        const socketToken = localStorage.getItem('token');
        if (!socketToken) {
          // For mobile, we might use a different auth method
          // Or get auth from validation response
          console.log('[MOBILE] Connecting socket with mobile token auth');
        }

        await socketService.connect(socketToken || tokenParam, userId);

        // Step 3: Emit mobile-connect event to notify exam
        socketService.emit('mobile-connect', {
          examId: examIdParam,
          token: tokenParam,
          userId,
          role: 'mobile',
          deviceInfo: {
            userAgent: navigator.userAgent,
            platform: navigator.platform,
            screenSize: `${window.innerWidth}x${window.innerHeight}`,
          },
        });

        setStatus('success');
        console.log('[MOBILE] Successfully connected to exam room');

        // Keep page open for 3 seconds then optionally redirect
        setTimeout(() => {
          // Could redirect to mobile exam interface or stay on success page
          console.log('[MOBILE] Connection complete');
        }, 3000);

      } catch (err) {
        console.error('[MOBILE] Connection error:', err);
        setError(
          err.response?.data?.error || 
          err.message || 
          'Failed to connect mobile device. Please try scanning the QR code again.'
        );
        setStatus('error');
      }
    };

    initiateMobileConnection();
  }, [searchParams]);

  /**
   * Retry connection
   */
  const handleRetry = () => {
    setStatus('connecting');
    setError(null);
    window.location.reload();
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-blue-100 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        {/* Connecting State */}
        {status === 'connecting' && (
          <div className="bg-white rounded-lg shadow-lg p-8 text-center">
            <div className="mb-6">
              <div className="inline-flex items-center justify-center w-16 h-16 bg-blue-100 rounded-full">
                <div className="animate-spin">
                  <div className="w-8 h-8 border-4 border-blue-500 border-t-transparent rounded-full"></div>
                </div>
              </div>
            </div>
            <h2 className="text-2xl font-bold text-gray-800 mb-2">
              Connecting Mobile Device
            </h2>
            <p className="text-gray-600 text-sm">
              Please wait while we pair your mobile device with the exam...
            </p>
            <div className="mt-6 space-y-2 text-left bg-gray-50 p-4 rounded-lg">
              <div className="flex items-center text-sm text-gray-600">
                <div className="w-2 h-2 bg-blue-500 rounded-full mr-3 animate-pulse"></div>
                <span>Validating pairing token</span>
              </div>
              <div className="flex items-center text-sm text-gray-600">
                <div className="w-2 h-2 bg-blue-500 rounded-full mr-3"></div>
                <span>Establishing secure connection</span>
              </div>
              <div className="flex items-center text-sm text-gray-600">
                <div className="w-2 h-2 bg-gray-300 rounded-full mr-3"></div>
                <span>Joining exam room</span>
              </div>
            </div>
          </div>
        )}

        {/* Success State */}
        {status === 'success' && (
          <div className="bg-white rounded-lg shadow-lg p-8 text-center">
            <div className="mb-6">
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
            <h2 className="text-2xl font-bold text-green-700 mb-2">
              Mobile Connected Successfully
            </h2>
            <p className="text-gray-600 text-sm mb-6">
              Your mobile device is now securely paired with the exam session.
            </p>
            <div className="bg-green-50 border border-green-200 rounded-lg p-4 mb-6 text-sm text-green-800">
              <p className="font-semibold mb-2">✓ Connection Details:</p>
              <p>Exam ID: <span className="font-mono text-xs">{examId?.slice(0, 8)}...</span></p>
              <p>Status: <span className="font-semibold">Active</span></p>
              <p>Connected at: <span className="font-mono text-xs">{new Date().toLocaleTimeString()}</span></p>
            </div>
            <div className="bg-blue-50 rounded-lg p-4 text-sm text-gray-700">
              <p className="font-semibold mb-2">Next Steps:</p>
              <ul className="text-left space-y-1 text-xs">
                <li>✓ Position device for clear camera view</li>
                <li>✓ Keep device screen on during exam</li>
                <li>✓ Ensure good lighting for camera feed</li>
                <li>✓ Monitor connection status</li>
              </ul>
            </div>

            {/* WebRTC Camera Streaming - Hidden from student */}
            {examId && userId && (
              <MobileWebRTCCapture
                examId={examId}
                studentId={userId}
                socketService={socketService}
                onConnected={() => console.log('[MOBILE] WebRTC streaming started')}
                onError={(err) => console.error('[MOBILE] WebRTC error:', err)}
              />
            )}
          </div>
        )}

        {/* Error State */}
        {status === 'error' && (
          <div className="bg-white rounded-lg shadow-lg p-8 text-center">
            <div className="mb-6">
              <div className="inline-flex items-center justify-center w-16 h-16 bg-red-100 rounded-full">
                <svg
                  className="w-8 h-8 text-red-600"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M6 18L18 6M6 6l12 12"
                  />
                </svg>
              </div>
            </div>
            <h2 className="text-2xl font-bold text-red-700 mb-2">
              Connection Failed
            </h2>
            <p className="text-gray-600 text-sm mb-6">
              {error || 'Unable to connect mobile device to exam.'}
            </p>
            <div className="bg-red-50 border border-red-200 rounded-lg p-4 mb-6 text-sm text-red-800">
              <p className="font-semibold mb-2">Troubleshooting:</p>
              <ul className="text-left space-y-1 text-xs">
                <li>• QR code may have expired (valid for 5 minutes)</li>
                <li>• Ask instructor to generate a new QR code</li>
                <li>• Check your internet connection</li>
                <li>• Ensure cookies are enabled in your browser</li>
              </ul>
            </div>
            <button
              onClick={handleRetry}
              className="w-full px-4 py-3 bg-blue-600 text-white rounded-md font-semibold hover:bg-blue-700 transition-colors"
            >
              Try Again
            </button>
            <button
              onClick={() => window.history.back()}
              className="w-full mt-3 px-4 py-2 border border-gray-300 text-gray-700 rounded-md font-medium hover:bg-gray-50 transition-colors"
            >
              Go Back
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default MobileConnectPage;
