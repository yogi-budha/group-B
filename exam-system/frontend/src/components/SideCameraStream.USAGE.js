/**
 * SIDE CAMERA INTEGRATION GUIDE
 * 
 * This file shows how to use the new SideCameraStream component
 * in your exam proctoring application
 */

// ============================================================
// OPTION 1: Standalone Side Camera Component
// ============================================================
// Use this if you want just the side camera in a separate panel

import React, { useState } from 'react';
import SideCameraStream from '../components/SideCameraStream';

function StudentExamSetup() {
  const [sideCameraUrl, setSideCameraUrl] = useState('');

  const handleSideCameraChange = (url) => {
    setSideCameraUrl(url);
    console.log('Side camera connected:', url);
    
    // Save to localStorage or send to backend
    if (url) {
      localStorage.setItem('sideCameraUrl', url);
    }
  };

  return (
    <div className="min-h-screen bg-surface-900 p-4">
      <div className="max-w-4xl mx-auto">
        <h1 className="text-2xl font-bold text-white mb-6">Exam Setup</h1>
        
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Main content */}
          <div className="space-y-4">
            <div className="glass-card p-6">
              <h2 className="text-lg font-semibold text-white mb-4">Main Camera</h2>
              <p className="text-slate-300 text-sm">
                Your laptop camera is your main exam camera.
                Make sure it's enabled and has good lighting.
              </p>
            </div>
          </div>

          {/* Side camera panel */}
          <div className="h-96">
            <SideCameraStream
              onStreamChange={handleSideCameraChange}
              defaultUrl={localStorage.getItem('sideCameraUrl') || ''}
              label="Side Camera (Dual Proctoring)"
            />
          </div>
        </div>
      </div>
    </div>
  );
}

export default StudentExamSetup;


// ============================================================
// OPTION 2: Dual Camera Layout (Front + Side)
// ============================================================
// Use this for the actual exam page with both cameras

import React, { useState, useCallback } from 'react';
import WebcamMonitor from '../components/WebcamMonitor';
import SideCameraStream from '../components/SideCameraStream';

function ExamPageDualCamera() {
  const [sideCameraUrl, setSideCameraUrl] = useState(
    localStorage.getItem('sideCameraUrl') || ''
  );

  const handleViolation = useCallback((event) => {
    console.log('Violation detected:', event);
    // Send to your backend proctoring system
  }, []);

  const handleSideCameraChange = (url) => {
    setSideCameraUrl(url);
    localStorage.setItem('sideCameraUrl', url);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 p-4">
      {/* Main exam content */}
      <div className="lg:col-span-2 space-y-4">
        <h1 className="text-2xl font-bold text-white">Exam</h1>
        {/* Your exam questions and content here */}
      </div>

      {/* Dual Camera Monitoring */}
      <div className="space-y-4">
        {/* Front camera (main proctoring) */}
        <div className="glass-card p-0 h-64 overflow-hidden">
          <WebcamMonitor
            onViolation={handleViolation}
            active={true}
            sideCameraUrl=""
            permissionDenied={false}
          />
        </div>

        {/* Side camera (supplementary proctoring) */}
        <div className="h-64">
          <SideCameraStream
            onStreamChange={handleSideCameraChange}
            defaultUrl={sideCameraUrl}
            label="Side Camera"
          />
        </div>
      </div>
    </div>
  );
}

export default ExamPageDualCamera;


// ============================================================
// OPTION 3: Phone Camera Integration
// ============================================================
// Use phone as side camera for dual proctoring

import React, { useState, useEffect } from 'react';
import SideCameraStream from '../components/SideCameraStream';

function ExamWithPhoneCamera() {
  const [phoneSessionCode, setPhoneSessionCode] = useState('');
  const [sideCameraUrl, setSideCameraUrl] = useState('');

  // When exam starts, you'll get a phone session code
  // Use it to construct the camera URL
  useEffect(() => {
    if (phoneSessionCode) {
      // Example: convert session code to phone camera URL
      // Your backend provides the mobile camera stream endpoint
      const phoneCameraUrl = `http://${window.location.hostname}:5000/phone-camera/${phoneSessionCode}`;
      // Note: adjust this based on your actual phone camera API endpoint
    }
  }, [phoneSessionCode]);

  const handlePhoneCameraConnected = (url) => {
    setSideCameraUrl(url);
    console.log('Phone camera connected as side camera:', url);
  };

  return (
    <div className="space-y-4">
      <div className="glass-card p-4">
        <h2 className="text-white font-semibold mb-2">📱 Phone Camera Setup</h2>
        <p className="text-slate-400 text-sm">
          Use your phone as a side camera for 360° proctoring coverage.
        </p>
      </div>

      <div className="h-96">
        <SideCameraStream
          onStreamChange={handlePhoneCameraConnected}
          defaultUrl={sideCameraUrl}
          label="Phone Camera (Side View)"
        />
      </div>
    </div>
  );
}

export default ExamWithPhoneCamera;


// ============================================================
// CONFIGURATION EXAMPLES
// ============================================================

// Example 1: IP Webcam Android App
const IP_WEBCAM_EXAMPLES = {
  android: 'http://192.168.1.100:8080/video',
  description: 'IP Webcam Android app with HTTP streaming'
};

// Example 2: Raspberrypi + PiCamera
const PI_CAMERA_EXAMPLES = {
  mjpg_streamer: 'http://192.168.1.50:8081/?action=stream',
  motion: 'http://192.168.1.50:8081/stream',
  description: 'Raspberry Pi with mjpg-streamer or motion'
};

// Example 3: USB Webcam on Linux (with mjpg-streamer)
const USB_WEBCAM_EXAMPLES = {
  linux: 'http://localhost:8081/?action=stream',
  docker: 'http://172.17.0.2:8080/video',
  description: 'USB Webcam with mjpg-streamer daemon'
};

// Example 4: Local Network Camera
const NETWORK_CAMERA_EXAMPLES = {
  foscam: 'http://192.168.1.60/cgi-bin/CGIStream.cgi?cmd=GetMJStream',
  hikvision: 'http://192.168.1.70:8000/ISAPI/Stream/Channels/101/httppreview',
  dahua: 'http://192.168.1.80/cgi-bin/mjpg/video.cgi',
};


// ============================================================
// TROUBLESHOOTING CHECKLIST
// ============================================================

/*
ISSUE: "Failed to load image" error
SOLUTIONS:
1. Check camera URL is correct: http://camera-ip:port/path
2. Verify camera is on same network as your computer
3. Check firewall - allow port 8080, 8081, etc
4. Test URL in browser first: open in new tab
5. Some cameras need authentication - add to URL

ISSUE: Slow/Delayed stream
SOLUTIONS:
1. Reduce image refresh rate (change interval from 100ms to 200ms)
2. Lower camera resolution in camera settings
3. Check network bandwidth - run speedtest.net
4. Use wired ethernet if possible (better than WiFi)

ISSUE: No video on phone camera URL
SOLUTIONS:
1. Make sure phone is connected to same WiFi network
2. Run IP Webcam app on phone (Android: Google Play)
3. Copy exact stream URL from app (usually ends with /video)
4. Test in browser before adding to exam system

ISSUE: Camera keeps disconnecting
SOLUTIONS:
1. Check WiFi signal strength
2. Reduce refresh interval (might be too aggressive)
3. Add error handling/auto-reconnect logic
4. Use stable IP - set static IP on camera
5. Reduce resolution if bandwidth is limited
*/
