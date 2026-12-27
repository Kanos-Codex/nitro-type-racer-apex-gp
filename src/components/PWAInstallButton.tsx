import React, { useState } from 'react';
import { usePWAInstall } from './usePWAInstall';
import { Download, Smartphone, X } from 'lucide-react';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  // If already installed as standalone PWA, hide
  if (isInstalled) {
    return null;
  }

  // Chromium / Android / Desktop flow
  if (isInstallable) {
    return (
      <button
        onClick={install}
        data-testid="pwa-install-btn"
        className="flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-950/60 px-3 py-1.5 text-xs font-bold text-cyan-300 shadow-lg shadow-cyan-500/10 hover:bg-cyan-900/60 transition"
      >
        <Smartphone className="h-3.5 w-3.5" />
        Install App (APK)
      </button>
    );
  }

  // iOS Safari flow
  if (isIOS) {
    return (
      <>
        <button
          onClick={() => setShowIOSGuide(true)}
          className="flex items-center gap-1.5 rounded-lg border border-pink-500/40 bg-pink-950/60 px-3 py-1.5 text-xs font-bold text-pink-300 hover:bg-pink-900/60 transition"
        >
          <Download className="h-3.5 w-3.5" />
          Install on iOS
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
            <div className="w-full max-w-sm rounded-xl border border-gray-700 bg-[#161828] p-5 shadow-2xl text-white">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-bold text-cyan-400">Install Nitro Racer on iOS</h3>
                <button
                  onClick={() => setShowIOSGuide(false)}
                  className="text-gray-400 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <p className="text-xs text-gray-300 leading-relaxed">
                1. Tap the <strong className="text-cyan-300">Share</strong> icon in Safari toolbar.<br />
                2. Scroll down and tap <strong className="text-cyan-300">Add to Home Screen</strong>.<br />
                3. Enjoy fullscreen standalone racing!
              </p>
              <button
                onClick={() => setShowIOSGuide(false)}
                className="mt-4 w-full rounded-lg bg-gray-800 py-2 text-xs font-semibold text-gray-200 hover:bg-gray-700"
              >
                Got it
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
