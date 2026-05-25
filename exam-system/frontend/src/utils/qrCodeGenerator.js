/**
 * QR Code Generation Utility
 * Creates QR codes for phone camera connection
 */

const getFrontendUrl = () => {
  if (process.env.REACT_APP_FRONTEND_URL) {
    return process.env.REACT_APP_FRONTEND_URL.replace(/\/$/, '');
  }
  if (typeof window !== 'undefined' && window.location && window.location.origin) {
    return window.location.origin.replace(/\/$/, '');
  }
  return 'http://localhost:3000';
};

const buildPhoneCameraUrl = (sessionCode) => {
  const frontendUrl = getFrontendUrl();
  return `${frontendUrl}/phone-camera?code=${encodeURIComponent(sessionCode)}`;
};

/**
 * Generate QR code data URL using QR Server API
 * This is a simple solution that works in browser without dependencies
 * @param {string} sessionCode - Session code to encode
 * @param {number} size - QR code size in pixels (default: 300)
 * @returns {string} QR code image URL
 */
export const generateQRCode = (sessionCode, size = 300) => {
  if (!sessionCode) {
    throw new Error('Session code is required');
  }
  const text = buildPhoneCameraUrl(sessionCode);
  const encodedText = encodeURIComponent(text);
  return `https://api.qrserver.com/v1/create-qr-code/?size=${size}x${size}&data=${encodedText}`;
};

/**
 * Generate alternative QR code (backup option)
 * Using a different provider for redundancy
 */
export const generateQRCodeAlt = (sessionCode, size = 300) => {
  if (!sessionCode) {
    throw new Error('Session code is required');
  }
  const text = buildPhoneCameraUrl(sessionCode);
  const encodedText = encodeURIComponent(text);
  return `https://barcode.tec-it.com/barcode.ashx?data=${encodedText}&code=QRCode&multiplebarcodes=false&translate-esc=false`;
};

/**
 * Copy session code to clipboard
 */
export const copyCodeToClipboard = async (code) => {
  try {
    await navigator.clipboard.writeText(code);
    return true;
  } catch (err) {
    console.error('Failed to copy code:', err);
    return false;
  }
};

/**
 * Get direct phone camera URL
 */
export const getPhoneCameraURL = (sessionCode) => {
  return buildPhoneCameraUrl(sessionCode);
};

/**
 * Generate shareable link for phone camera
 */
export const generateShareableLink = (sessionCode) => {
  const url = getPhoneCameraURL(sessionCode);
  return {
    url,
    qrCode: generateQRCode(sessionCode),
    shortCode: sessionCode,
  };
};
