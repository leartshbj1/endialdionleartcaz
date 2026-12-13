import React, { useState } from 'react';
import { Download, Share, PlusSquare, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className="min-h-[40px] px-3 py-1.5 rounded-lg bg-[#D4AF37] hover:bg-[#E2BF4E] text-[#071D15] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
      >
        <Download className="w-3.5 h-3.5" />
        Installer
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="min-h-[40px] px-3 py-1.5 rounded-lg border border-[#D4AF37]/40 bg-[#0D2E23] hover:bg-[#134031] text-[#F5E6B3] text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Download className="w-3.5 h-3.5" />
          Écran d'accueil
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-guide-title"
          >
            <div className="w-full max-w-sm rounded-2xl bg-[#0B241C] border border-[#D4AF37]/30 p-5 text-[#F5F2EB] shadow-2xl">
              <div className="flex items-center justify-between">
                <h3 id="ios-guide-title" className="font-display text-lg font-semibold">
                  Installer sur iPhone / iPad
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Fermer le guide iOS"
                  className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-[#A7BDB3] hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="mt-3 text-sm text-[#DCE7E1] leading-relaxed">
                1. Touchez <Share className="w-3.5 h-3.5 inline mx-0.5" /> <strong>Partager</strong> dans Safari.
                <br />
                2. Touchez <PlusSquare className="w-3.5 h-3.5 inline mx-0.5" /> <strong>Sur l'écran d'accueil</strong>.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-4 w-full min-h-[44px] rounded-xl bg-white/10 hover:bg-white/15 text-sm font-semibold text-white cursor-pointer"
              >
                Fermer
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-lg bg-amber-600 px-3 py-2 text-xs font-semibold text-white shadow-lg"
    >
      <WifiOff className="w-3.5 h-3.5" />
      Hors ligne — Reconnexion en attente
    </div>
  );
};
