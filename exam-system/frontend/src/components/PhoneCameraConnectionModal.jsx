/**
 * Phone Camera Connection Modal
 * Shows session code and QR code for phone camera connection
 */

import React from 'react';
import { generateQRCode, getPhoneCameraURL, copyCodeToClipboard } from '../utils/qrCodeGenerator';

export default function PhoneCameraConnectionModal({
  sessionCode,
  onClose,
  isOpen = false,
}) {
  const [copied, setCopied] = React.useState(false);

  if (!isOpen || !sessionCode) return null;

  const handleCopyCode = async () => {
    const success = await copyCodeToClipboard(sessionCode);
    if (success) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const qrCodeUrl = generateQRCode(sessionCode, 300);
  const phoneUrl = getPhoneCameraURL(sessionCode);

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="glass-card max-w-md w-full p-6 rounded-xl">
        <div className="flex items-center justify-between mb-6">
          <h3 className="text-xl font-bold text-white">📱 Connect Phone Camera</h3>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-white text-2xl leading-none"
          >
            ×
          </button>
        </div>

        <div className="space-y-4">
          {/* QR Code */}
          <div className="bg-surface-800/50 border border-white/10 rounded-lg p-4">
            <p className="text-xs text-slate-400 mb-3 uppercase tracking-wider">
              Scan with Phone
            </p>
            <div className="flex justify-center bg-white p-3 rounded">
              <img
                src={qrCodeUrl}
                alt="Phone camera session QR code"
                className="w-64 h-64 object-contain"
              />
            </div>
          </div>

          {/* Session Code */}
          <div className="bg-surface-800/50 border border-white/10 rounded-lg p-4">
            <p className="text-xs text-slate-400 mb-2 uppercase tracking-wider">
              Or Enter Code Manually
            </p>
            <div className="flex gap-2">
              <div className="flex-1 bg-surface-900 border border-white/10 rounded px-4 py-3">
                <p className="text-2xl font-mono font-bold text-cyan-400 tracking-widest">
                  {sessionCode}
                </p>
              </div>
              <button
                onClick={handleCopyCode}
                className="px-4 py-3 bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-500/30 rounded text-cyan-400 font-semibold transition-colors"
              >
                {copied ? '✓ Copied' : 'Copy'}
              </button>
            </div>
          </div>

          {/* Instructions */}
          <div className="bg-blue-500/10 border border-blue-500/30 rounded-lg p-4">
            <p className="text-sm text-blue-300 font-semibold mb-2">📋 Instructions:</p>
            <ol className="text-xs text-blue-200 space-y-1">
              <li>1. Open this URL on your phone:</li>
              <li className="font-mono text-blue-300 break-all">{phoneUrl}</li>
              <li>2. Or scan the QR code above</li>
              <li>3. Or enter the code manually</li>
              <li>4. Phone camera will connect automatically</li>
            </ol>
          </div>

          {/* Info */}
          <div className="bg-surface-800/50 border border-white/10 rounded-lg p-4">
            <p className="text-xs text-slate-400">
              <span className="text-slate-300 font-semibold">⏱ Expires in:</span> 30 minutes
            </p>
            <p className="text-xs text-slate-400 mt-2">
              <span className="text-slate-300 font-semibold">🔒 Security:</span> Session-based only (no login needed on phone)
            </p>
          </div>

          {/* Close Button */}
          <button
            onClick={onClose}
            className="w-full px-4 py-2 bg-slate-700 hover:bg-slate-600 rounded text-white font-semibold transition-colors"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
