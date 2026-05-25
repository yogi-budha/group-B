/**
 * SIDE CAMERA RELOAD FIX - COMPLETE IMPLEMENTATION GUIDE
 * 
 * Problem Solved:
 * ✅ Infinite re-render/reload issue FIXED
 * ✅ MJPEG stream stability improved with <img> tag
 * ✅ URL only updates on button click (no re-render loops)
 * ✅ Clean loading and error states
 * ✅ Full TypeScript-ready React hooks implementation
 */

// ============================================================
// STEP 1: INSTALL THE NEW COMPONENT
// ============================================================
// 
// Copy these 2 files to your project:
// 
// 1. frontend/src/components/SideCameraStream.jsx
//    - Standalone component for side camera MJPEG streaming
//    - Use <img> instead of <video> (fixes infinite reload)
//    - Only updates URL on button click
//    - Full error handling and loading states
//
// 2. frontend/src/components/WebcamMonitorImproved.jsx
//    - Optional: Improved version without side camera
//    - Separates concerns (front camera only)
//    - Deprecates sideCameraUrl parameter
//    - Better performance

// ============================================================
// STEP 2: BASIC USAGE (SIMPLEST)
// ============================================================

import React, { useState } from 'react';
import SideCameraStream from '../components/SideCameraStream';

function MyExamPage() {
  const [sideCameraUrl, setSideCameraUrl] = useState('');

  return (
    <div style={{ height: '400px' }}>
      <SideCameraStream
        onStreamChange={setSideCameraUrl}
        defaultUrl=""
        label="Side Camera"
      />
    </div>
  );
}

// ============================================================
// STEP 3: ADVANCED USAGE (FULL INTEGRATION)
// ============================================================

import React, { useState, useCallback, useEffect } from 'react';
import SideCameraStream from '../components/SideCameraStream';
import WebcamMonitor from '../components/WebcamMonitor';

function ExamPageWithDualCamera() {
  const [sideCameraUrl, setSideCameraUrl] = useState(() => {
    // Load saved URL from localStorage
    return localStorage.getItem('sideCameraUrl') || '';
  });

  const [examState, setExamState] = useState('setup'); // setup | running | submitted

  // Handle side camera URL change
  const handleSideCameraChange = useCallback((url) => {
    setSideCameraUrl(url);
    // Save to localStorage for persistence
    if (url) {
      localStorage.setItem('sideCameraUrl', url);
    } else {
      localStorage.removeItem('sideCameraUrl');
    }
    // Optionally send to backend
    console.log('Side camera URL updated:', url);
  }, []);

  // Handle violations from both cameras
  const handleViolation = useCallback((event) => {
    console.log('Violation detected:', {
      type: event.event_type,
      camera: event.camera_source,
      confidence: event.confidence,
      timestamp: event.timestamp,
    });

    // Send to backend proctoring system
    // await proctoringAPI.logViolation(event);
  }, []);

  return (
    <div className="min-h-screen bg-surface-900 p-4">
      <div className="max-w-7xl mx-auto">
        {/* Exam Content + Cameras Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          
          {/* Main Exam Area (2 columns) */}
          <div className="lg:col-span-2 space-y-4">
            <div className="glass-card p-6">
              <h1 className="text-2xl font-bold text-white mb-4">
                Exam Questions
              </h1>
              {/* Your exam content here */}
            </div>
          </div>

          {/* Camera Monitoring Panel (1 column) */}
          <div className="space-y-4">
            <h2 className="text-sm font-semibold text-slate-400 uppercase">Proctoring</h2>
            
            {/* Front Camera - Laptop webcam */}
            <div className="glass-card p-0 h-48 overflow-hidden">
              <WebcamMonitor
                onViolation={handleViolation}
                active={examState === 'running'}
                permissionDenied={false}
              />
            </div>

            {/* Side Camera - IP/Mobile camera */}
            <div className="h-48">
              <SideCameraStream
                onStreamChange={handleSideCameraChange}
                defaultUrl={sideCameraUrl}
                label="Side Camera"
              />
            </div>

            {/* Camera Status Info */}
            <div className="glass-card p-3 text-xs">
              <div className="space-y-2">
                <div className="flex justify-between">
                  <span className="text-slate-400">Front Camera:</span>
                  <span className="text-emerald-400">Active</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Side Camera:</span>
                  <span className={sideCameraUrl ? 'text-emerald-400' : 'text-slate-400'}>
                    {sideCameraUrl ? 'Connected' : 'Not connected'}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default ExamPageWithDualCamera;

// ============================================================
// STEP 4: KEY FEATURES EXPLAINED
// ============================================================

/**
 * WHY <img> IS BETTER THAN <video> FOR MJPEG:
 * 
 * MJPEG = Motion JPEG (stream of individual JPEG frames)
 * 
 * ❌ <video> Problems:
 *    - Browser caches video stream
 *    - Reloads entire video on URL change
 *    - Complex error handling
 *    - Higher memory usage
 *    - Not ideal for frame-by-frame processing
 * 
 * ✅ <img> Benefits:
 *    - Each frame loaded independently
 *    - Cache busting with timestamp (?t=...)
 *    - Simple error handling (onload, onerror)
 *    - Lower memory footprint
 *    - Perfect for MJPEG refresh rate
 *    - Can easily extract frame for analysis
 * 
 * Cache Busting Implementation:
 * const timestamp = Date.now();
 * const cacheBusterUrl = `${baseUrl}?t=${timestamp}`;
 * img.src = cacheBusterUrl; // Forces new frame load
 */

/**
 * WHY URL UPDATES ONLY ON BUTTON CLICK:
 * 
 * ❌ Old Pattern (Causes infinite reload):
 *    useEffect(() => {
 *      video.src = sideCameraUrl; // ← runs on every change
 *    }, [sideCameraUrl]); // ← re-renders on props change
 *    
 *    Result: Parent passes new URL → useEffect sets video.src →
 *    Component re-renders → Parent updates prop → Loop!
 * 
 * ✅ New Pattern (Stable):
 *    const [inputUrl, setInputUrl] = useState('');
 *    const [activeUrl, setActiveUrl] = useState('');
 *    
 *    <input value={inputUrl} onChange={...} />
 *    <button onClick={() => setActiveUrl(inputUrl)}>Apply</button>
 *    
 *    useEffect(() => {
 *      // Only runs when activeUrl changes (button click)
 *    }, [activeUrl]);
 *    
 *    Result: Stable streaming, only updates on user action
 */

/**
 * ERROR HANDLING STATES:
 * 
 * 1. IDLE - No camera connected
 *    Shows: "No camera connected" + "Connect Camera" button
 * 
 * 2. LOADING - Attempting connection
 *    Shows: Spinner + "Connecting to camera..."
 * 
 * 3. CONNECTED - Stream active
 *    Shows: Live video + "LIVE" indicator
 * 
 * 4. ERROR - Connection failed
 *    Shows: Error message + "Retry / Change URL" button
 */

// ============================================================
// STEP 5: TESTING YOUR SETUP
// ============================================================

/**
 * TEST WITH LOCAL STREAM (Docker):
 * 
 * 1. Create a test MJPEG stream locally:
 *    docker run -p 8081:8081 \\
 *      -e STREAM_URL=http://...real-camera... \\
 *      -e STREAM_PORT=8081 \\
 *      mjpeg/mjpeg-streamer
 * 
 * 2. Test in browser:
 *    Open http://localhost:8081/stream in new tab
 *    You should see MJPEG stream
 * 
 * 3. Add to exam:
 *    URL: http://localhost:8081/stream
 *    Click "Apply" button
 *    Should see live stream, no reload issues
 */

/**
 * TEST WITH IP WEBCAM (Android):
 * 
 * 1. Install "IP Webcam" app from Google Play
 * 
 * 2. On phone:
 *    - Open app
 *    - Tap "Start server"
 *    - Note the URL shown (usually http://192.168.x.x:8080)
 * 
 * 3. On computer:
 *    URL: http://192.168.1.XXX:8080/video
 *    Click "Apply"
 *    Stream should appear immediately
 * 
 * 4. Monitor:
 *    - Check browser console for errors
 *    - Open DevTools Network tab to see requests
 *    - Verify "LIVE" indicator appears
 */

/**
 * TEST WITH RASPBERRY PI:
 * 
 * 1. SSH into Pi:
 *    ssh pi@raspberrypi.local
 * 
 * 2. Install mjpg-streamer:
 *    sudo apt install -y mjpg-streamer
 * 
 * 3. Start stream:
 *    mjpg_streamer -i "input_uvc.so -d /dev/video0" \\
 *                  -o "output_http.so -p 8081"
 * 
 * 4. Access stream:
 *    URL: http://raspberrypi.local:8081/?action=stream
 *    Add to exam
 */

// ============================================================
// STEP 6: PRODUCTION CHECKLIST
// ============================================================

/**
 * BEFORE DEPLOYING:
 * 
 * ✅ Test with actual camera/device
 * ✅ Test on different networks (WiFi, wired)
 * ✅ Test error cases (camera offline, bad URL)
 * ✅ Test on mobile devices (if applicable)
 * ✅ Verify camera URL format is correct
 * ✅ Check firewall rules allow camera port
 * ✅ Test with instructor machine + student machine
 * ✅ Verify no infinite reload issues
 * ✅ Check browser console for warnings
 * ✅ Test URL persistence (localStorage)
 * ✅ Test with multiple students simultaneously
 * ✅ Verify violations are logged correctly
 */

// ============================================================
// STEP 7: TROUBLESHOOTING
// ============================================================

/**
 * Problem: "Failed to load image" error
 * Solution:
 *   1. Open camera URL directly in browser
 *   2. Verify MJPEG stream is working
 *   3. Check URL format: http://ip:port/path
 *   4. Verify network connectivity
 *   5. Check camera firewall settings
 * 
 * Problem: Stream starts then stops
 * Solution:
 *   1. Check network stability (ping camera)
 *   2. Check camera resource usage
 *   3. Reduce refresh interval (100ms → 200ms)
 *   4. Check camera logs for errors
 *   5. Verify port is not blocked
 * 
 * Problem: Camera disconnects during exam
 * Solution:
 *   1. Use static IP for camera
 *   2. Check WiFi signal strength
 *   3. Add auto-reconnect logic
 *   4. Monitor camera uptime
 *   5. Use wired connection if possible
 * 
 * Problem: High latency/delay
 * Solution:
 *   1. Reduce camera resolution
 *   2. Increase frame interval (100ms → 200ms)
 *   3. Check network bandwidth
 *   4. Move camera closer to router
 *   5. Use wired ethernet
 */

// ============================================================
// MIGRATION FROM OLD SYSTEM
// ============================================================

/**
 * IF UPGRADING FROM OLD WebcamMonitor:
 * 
 * BEFORE:
 *   <WebcamMonitor
 *     sideCameraUrl={url}
 *     onViolation={...}
 *   />
 * 
 * AFTER:
 *   <WebcamMonitor onViolation={...} />
 *   <SideCameraStream
 *     onStreamChange={setUrl}
 *     defaultUrl={url}
 *   />
 * 
 * Benefits:
 * - Separates concerns (front vs side camera)
 * - Fixes infinite reload bug
 * - Better error handling
 * - More maintainable code
 * - Can disable side camera independently
 */

export { ExamPageWithDualCamera };
