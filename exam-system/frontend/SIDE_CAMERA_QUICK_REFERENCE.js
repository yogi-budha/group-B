/**
 * SIDE CAMERA QUICK REFERENCE
 * Copy-paste ready snippets for common scenarios
 */

// ============================================================
// SNIPPET 1: Minimal Setup
// ============================================================

import React, { useState } from 'react';
import SideCameraStream from '../components/SideCameraStream';

function MyApp() {
  const [url, setUrl] = useState('');
  
  return (
    <div style={{ height: '400px' }}>
      <SideCameraStream onStreamChange={setUrl} />
    </div>
  );
}

export default MyApp;

// ============================================================
// SNIPPET 2: With Persistence
// ============================================================

import React, { useState, useEffect } from 'react';
import SideCameraStream from '../components/SideCameraStream';

function PersistentCamera() {
  const [url, setUrl] = useState(() => {
    return localStorage.getItem('sideCameraUrl') || '';
  });

  useEffect(() => {
    localStorage.setItem('sideCameraUrl', url);
  }, [url]);

  return (
    <div style={{ height: '400px' }}>
      <SideCameraStream 
        onStreamChange={setUrl} 
        defaultUrl={url}
      />
    </div>
  );
}

export default PersistentCamera;

// ============================================================
// SNIPPET 3: With Backend Sync
// ============================================================

import React, { useState } from 'react';
import SideCameraStream from '../components/SideCameraStream';

function BackendSyncCamera({ examId }) {
  const handleStreamChange = async (url) => {
    // Save to backend
    if (url) {
      await fetch(`/api/exams/${examId}/side-camera`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sideCameraUrl: url }),
      });
    }
  };

  return (
    <div style={{ height: '400px' }}>
      <SideCameraStream onStreamChange={handleStreamChange} />
    </div>
  );
}

export default BackendSyncCamera;

// ============================================================
// SNIPPET 4: Dual Camera with Violations
// ============================================================

import React, { useState } from 'react';
import WebcamMonitor from '../components/WebcamMonitor';
import SideCameraStream from '../components/SideCameraStream';

function ExamWithCameras() {
  const [sideCameraUrl, setSideCameraUrl] = useState('');

  const handleViolation = (event) => {
    console.log('Violation:', event.event_type, event.camera_source);
    // Send to your proctoring API
  };

  return (
    <div className="grid grid-cols-2 gap-4">
      <div className="h-96">
        <WebcamMonitor onViolation={handleViolation} active />
      </div>
      <div className="h-96">
        <SideCameraStream onStreamChange={setSideCameraUrl} />
      </div>
    </div>
  );
}

export default ExamWithCameras;

// ============================================================
// SNIPPET 5: With URL Validation
// ============================================================

import React, { useState } from 'react';
import SideCameraStream from '../components/SideCameraStream';

function ValidatedCamera() {
  const [isValid, setIsValid] = useState(false);
  const [url, setUrl] = useState('');

  const handleStreamChange = (newUrl) => {
    setUrl(newUrl);
    // Validate URL
    try {
      new URL(newUrl);
      setIsValid(true);
    } catch {
      setIsValid(false);
    }
  };

  return (
    <div>
      <SideCameraStream onStreamChange={handleStreamChange} />
      {url && (
        <p style={{ marginTop: '1rem' }}>
          URL: <strong>{url}</strong>
          <br />
          Valid: {isValid ? '✅' : '❌'}
        </p>
      )}
    </div>
  );
}

export default ValidatedCamera;

// ============================================================
// SNIPPET 6: With Status Display
// ============================================================

import React, { useState } from 'react';
import SideCameraStream from '../components/SideCameraStream';

function CameraWithStatus() {
  const [status, setStatus] = useState('disconnected'); // disconnected | connecting | connected | error

  const handleStreamChange = (url) => {
    if (url) {
      setStatus('connecting');
      // Simulate connection
      setTimeout(() => setStatus('connected'), 2000);
    } else {
      setStatus('disconnected');
    }
  };

  return (
    <div>
      <div className="mb-4">
        <span style={{
          padding: '4px 8px',
          borderRadius: '4px',
          backgroundColor: status === 'connected' ? '#10b981' : 
                           status === 'connecting' ? '#f59e0b' : '#ef4444',
          color: 'white',
          fontSize: '12px'
        }}>
          {status.toUpperCase()}
        </span>
      </div>
      <div style={{ height: '400px' }}>
        <SideCameraStream onStreamChange={handleStreamChange} />
      </div>
    </div>
  );
}

export default CameraWithStatus;

// ============================================================
// SNIPPET 7: Shared Config
// ============================================================

// config/cameraStreams.js
export const CAMERA_PRESETS = {
  ipWebcam: {
    label: 'IP Webcam (Android)',
    urlTemplate: 'http://{ip}:8080/video',
    example: 'http://192.168.1.100:8080/video',
  },
  mjpgStreamer: {
    label: 'MJPG-Streamer (Raspberry Pi)',
    urlTemplate: 'http://{ip}:8081/?action=stream',
    example: 'http://192.168.1.50:8081/?action=stream',
  },
  motionStreamer: {
    label: 'Motion (Linux)',
    urlTemplate: 'http://{ip}:8081/stream',
    example: 'http://192.168.1.60:8081/stream',
  },
  foscam: {
    label: 'Foscam Camera',
    urlTemplate: 'http://{ip}/cgi-bin/CGIStream.cgi?cmd=GetMJStream',
    example: 'http://192.168.1.70/cgi-bin/CGIStream.cgi?cmd=GetMJStream',
  },
};

// Component usage:
import { CAMERA_PRESETS } from '../config/cameraStreams';
import SideCameraStream from '../components/SideCameraStream';

function CameraWithPresets() {
  return (
    <div>
      <h3>Camera Presets:</h3>
      <ul>
        {Object.entries(CAMERA_PRESETS).map(([key, preset]) => (
          <li key={key}>
            <strong>{preset.label}</strong>
            <br />
            Example: {preset.example}
          </li>
        ))}
      </ul>
      <div style={{ height: '400px', marginTop: '1rem' }}>
        <SideCameraStream />
      </div>
    </div>
  );
}

// ============================================================
// SNIPPET 8: Context for Exam State
// ============================================================

// context/ExamContext.js
import React, { createContext, useState } from 'react';

export const ExamContext = createContext();

export function ExamProvider({ children }) {
  const [sideCameraUrl, setSideCameraUrl] = useState('');
  const [examId, setExamId] = useState('');

  return (
    <ExamContext.Provider value={{ sideCameraUrl, setSideCameraUrl, examId, setExamId }}>
      {children}
    </ExamContext.Provider>
  );
}

// Usage in component:
import { useContext } from 'react';
import { ExamContext } from '../context/ExamContext';
import SideCameraStream from '../components/SideCameraStream';

function CameraWithContext() {
  const { sideCameraUrl, setSideCameraUrl } = useContext(ExamContext);

  return (
    <div style={{ height: '400px' }}>
      <SideCameraStream 
        onStreamChange={setSideCameraUrl}
        defaultUrl={sideCameraUrl}
      />
    </div>
  );
}

// ============================================================
// SNIPPET 9: Custom Hook
// ============================================================

// hooks/useSideCamera.js
import { useState, useCallback, useEffect } from 'react';

export function useSideCamera(persistKey = 'sideCameraUrl') {
  const [url, setUrl] = useState(() => {
    return localStorage.getItem(persistKey) || '';
  });

  const [isConnected, setIsConnected] = useState(false);

  const updateUrl = useCallback((newUrl) => {
    setUrl(newUrl);
    localStorage.setItem(persistKey, newUrl);
    setIsConnected(!!newUrl);
  }, [persistKey]);

  const clearUrl = useCallback(() => {
    setUrl('');
    localStorage.removeItem(persistKey);
    setIsConnected(false);
  }, [persistKey]);

  return { url, updateUrl, clearUrl, isConnected };
}

// Usage:
import { useSideCamera } from '../hooks/useSideCamera';
import SideCameraStream from '../components/SideCameraStream';

function CameraWithHook() {
  const { url, updateUrl, clearUrl, isConnected } = useSideCamera();

  return (
    <div>
      <p>Connected: {isConnected ? '✅' : '❌'}</p>
      <div style={{ height: '400px' }}>
        <SideCameraStream onStreamChange={updateUrl} defaultUrl={url} />
      </div>
      {isConnected && (
        <button onClick={clearUrl} style={{ marginTop: '1rem' }}>
          Disconnect
        </button>
      )}
    </div>
  );
}

// ============================================================
// SNIPPET 10: TypeScript Types (if using TypeScript)
// ============================================================

/*
// types/camera.ts
export interface CameraStream {
  url: string;
  label?: string;
  lastUpdate?: number;
  isActive: boolean;
  errorMessage?: string;
}

export interface SideCameraStreamProps {
  onStreamChange?: (url: string) => void;
  defaultUrl?: string;
  width?: number;
  height?: number;
  label?: string;
}

// component.tsx
import React from 'react';
import SideCameraStream from '../components/SideCameraStream';
import { SideCameraStreamProps } from '../types/camera';

const CameraComponent: React.FC<SideCameraStreamProps> = ({
  onStreamChange,
  defaultUrl,
  label,
}) => {
  return (
    <div style={{ height: '400px' }}>
      <SideCameraStream
        onStreamChange={onStreamChange}
        defaultUrl={defaultUrl}
        label={label}
      />
    </div>
  );
};

export default CameraComponent;
*/

// ============================================================
// QUICK COPY-PASTE CHEAT SHEET
// ============================================================

/*
1. JUST SHOW CAMERA:
   <SideCameraStream />

2. WITH URL HANDLER:
   <SideCameraStream onStreamChange={(url) => console.log(url)} />

3. WITH PERSISTENCE:
   const [url, setUrl] = useState(() => localStorage.getItem('cam') || '');
   useEffect(() => localStorage.setItem('cam', url), [url]);
   <SideCameraStream onStreamChange={setUrl} defaultUrl={url} />

4. WITH CUSTOM LABEL:
   <SideCameraStream label="Study Room Camera" />

5. WITH SIZE:
   <div style={{ height: '500px' }}>
     <SideCameraStream />
   </div>

6. COMMON CAMERA URLS:
   - http://192.168.1.100:8080/video (IP Webcam)
   - http://192.168.1.50:8081/?action=stream (Raspberry Pi)
   - http://192.168.1.60:8081/stream (Motion)
*/
