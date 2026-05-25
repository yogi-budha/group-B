/**
 * ==================================================================================
 * NETWORK CONFIGURATION UTILITY
 * ==================================================================================
 * 
 * Purpose:
 *   - Provide dynamic URL resolution for Socket.IO and API calls
 *   - Detect whether running on localhost or local network
 *   - Support both development and production environments
 *   - Allow environment variable overrides for flexibility
 * 
 * How It Works:
 *   1. Check process.env for REACT_APP_SOCKET_URL and REACT_APP_API_URL
 *   2. If not set, use window.location.hostname and window.location.port
 *   3. Construct URLs dynamically based on current connection
 *   4. Support different ports for different environments (3000 for frontend, 5000 for backend)
 * 
 * Usage:
 *   import { getSocketUrl, getApiUrl } from '../config/networkConfig';
 *   
 *   const socketUrl = getSocketUrl();  // e.g., 'http://192.168.1.100:5000'
 *   const apiUrl = getApiUrl();        // e.g., 'http://192.168.1.100:5000/api'
 * 
 * Environment Variables:
 *   REACT_APP_SOCKET_URL  - Override default Socket.IO URL
 *   REACT_APP_API_URL     - Override default API URL
 *   REACT_APP_BACKEND_PORT - Custom backend port (default: 5000)
 * 
 * ==================================================================================
 */

/**
 * Get the Socket.IO server URL
 * @returns {string} - Socket.IO server URL (e.g., 'http://192.168.1.100:5000')
 */
export const getSocketUrl = () => {
  // 1. Check for environment variable override
  if (process.env.REACT_APP_SOCKET_URL) {
    console.log('[CONFIG] Using REACT_APP_SOCKET_URL:', process.env.REACT_APP_SOCKET_URL);
    return process.env.REACT_APP_SOCKET_URL;
  }

  // 2. Build URL from current location
  const hostname = window.location.hostname;
  const backendPort = process.env.REACT_APP_BACKEND_PORT || '5000';
  const protocol = window.location.protocol;
  
  const socketUrl = `${protocol}//${hostname}:${backendPort}`;
  console.log('[CONFIG] Using dynamic socket URL:', socketUrl);
  
  return socketUrl;
};

/**
 * Get the API base URL
 * @returns {string} - API base URL (e.g., 'http://192.168.1.100:5000/api')
 */
export const getApiUrl = () => {
  // 1. Check for environment variable override
  if (process.env.REACT_APP_API_URL) {
    console.log('[CONFIG] Using REACT_APP_API_URL:', process.env.REACT_APP_API_URL);
    return process.env.REACT_APP_API_URL;
  }

  // 2. Build URL from current location
  const hostname = window.location.hostname;
  const backendPort = process.env.REACT_APP_BACKEND_PORT || '5000';
  const protocol = window.location.protocol;
  
  const apiUrl = `${protocol}//${hostname}:${backendPort}/api`;
  console.log('[CONFIG] Using dynamic API URL:', apiUrl);
  
  return apiUrl;
};

/**
 * Get the current frontend URL
 * @returns {string} - Frontend URL (e.g., 'http://192.168.1.100:3000')
 */
export const getFrontendUrl = () => {
  return window.location.origin;
};

/**
 * Check if running on localhost
 * @returns {boolean}
 */
export const isLocalhost = () => {
  return window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
};

/**
 * Check if running on local network (192.168.x.x, 10.x.x.x, etc)
 * @returns {boolean}
 */
export const isLocalNetwork = () => {
  const hostname = window.location.hostname;
  return /^(192\.168\.|10\.|172\.(1[6-9]|2[0-9]|3[01])\.)/.test(hostname);
};

/**
 * Get network type string for logging/debugging
 * @returns {string} - 'localhost', 'local-network', or 'remote'
 */
export const getNetworkType = () => {
  if (isLocalhost()) return 'localhost';
  if (isLocalNetwork()) return 'local-network';
  return 'remote';
};

/**
 * Log network configuration (useful for debugging)
 */
export const logNetworkConfig = () => {
  console.log('[CONFIG] ==================== NETWORK CONFIGURATION ====================');
  console.log('[CONFIG] Frontend URL:', getFrontendUrl());
  console.log('[CONFIG] Socket.IO URL:', getSocketUrl());
  console.log('[CONFIG] API URL:', getApiUrl());
  console.log('[CONFIG] Network Type:', getNetworkType());
  console.log('[CONFIG] Hostname:', window.location.hostname);
  console.log('[CONFIG] Port:', window.location.port);
  console.log('[CONFIG] Protocol:', window.location.protocol);
  console.log('[CONFIG] ====================================================================');
};

export default {
  getSocketUrl,
  getApiUrl,
  getFrontendUrl,
  isLocalhost,
  isLocalNetwork,
  getNetworkType,
  logNetworkConfig,
};
