/**
 * QR Code Generation Utility
 * Creates QR codes for phone camera connection
 */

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
  // Use computer's IP for QR code
  const text = `http://192.168.100.5:3000/phone-camera?code=${sessionCode}`;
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
  const text = `http://192.168.100.5:3000/phone-camera?code=${sessionCode}`;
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
  return `http://192.168.100.5:3000/phone-camera?code=${sessionCode}`;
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
