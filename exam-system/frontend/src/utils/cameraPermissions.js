/**
 * Camera Permissions Utility
 * Handles automatic permission requests, checks, and retry logic
 */

export const CAMERA_PERMISSION_STATUS = {
  UNKNOWN: 'unknown',
  GRANTED: 'granted',
  DENIED: 'denied',
  PROMPT: 'prompt',
};

/**
 * Check if the browser supports permissions API
 */
export const supportsPermissionsAPI = () => {
  return !!(navigator && navigator.permissions && navigator.permissions.query);
};

/**
 * Query camera permission status without requesting it
 */
export const checkCameraPermissionStatus = async () => {
  if (!supportsPermissionsAPI()) {
    return CAMERA_PERMISSION_STATUS.UNKNOWN;
  }

  try {
    const result = await navigator.permissions.query({ name: 'camera' });
    return result.state; // 'granted', 'denied', or 'prompt'
  } catch (err) {
    console.warn('Permission query failed:', err);
    return CAMERA_PERMISSION_STATUS.UNKNOWN;
  }
};

/**
 * Request camera permission explicitly
 * Returns true if granted, false if denied
 */
export const requestCameraPermission = async () => {
  try {
    // Use getUserMedia to request permission
    const stream = await navigator.mediaDevices.getUserMedia({ 
      video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' },
      audio: false 
    });

    // Stop the stream immediately - we just needed the permission
    stream.getTracks().forEach(track => track.stop());
    
    return true;
  } catch (err) {
    const errorName = err?.name || '';
    
    // NotAllowedError = user denied, NotFoundError = no camera hardware
    if (errorName === 'NotAllowedError') {
      console.warn('Camera permission denied by user');
      return false;
    }
    
    if (errorName === 'NotFoundError') {
      console.warn('No camera device found');
      return false;
    }
    
    console.warn('Camera permission request error:', err);
    return false;
  }
};

/**
 * Check if user has explicitly denied camera permission
 */
export const isCameraPermissionDenied = async () => {
  const status = await checkCameraPermissionStatus();
  return status === CAMERA_PERMISSION_STATUS.DENIED;
};

/**
 * Attempt camera permission with automatic retry
 * @param {number} maxAttempts - Maximum retry attempts
 * @param {number} delayMs - Delay between retries
 */
export const attemptCameraPermissionWithRetry = async (maxAttempts = 1, delayMs = 100) => {
  let lastError = null;
  
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const granted = await requestCameraPermission();
      if (granted) {
        return { success: true, attempt, denied: false };
      }
      return { success: false, attempt, denied: true, lastError };
    } catch (err) {
      lastError = err;
      if (attempt < maxAttempts) {
        await new Promise(resolve => setTimeout(resolve, delayMs));
      }
    }
  }
  
  return { success: false, attempt: maxAttempts, denied: true, lastError };
};

/**
 * Watch camera permission changes (if supported)
 */
export const watchCameraPermission = (callback) => {
  if (!supportsPermissionsAPI()) {
    callback(CAMERA_PERMISSION_STATUS.UNKNOWN);
    return () => {};
  }

  const checkAndNotify = async () => {
    const status = await checkCameraPermissionStatus();
    callback(status);
  };

  checkAndNotify();

  // Poll for permission changes since permissions.onchange is not well supported
  const interval = setInterval(checkAndNotify, 2000);

  return () => clearInterval(interval);
};
