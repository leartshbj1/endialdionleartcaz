import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  MoreVertical,
  PlusSquare,
  Share,
  Smartphone,
  X,
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWA_TUTO_STORAGE_KEY = 'salon21_pwa_tuto_v1';

export const PWAInstallTutorial: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [visible, setVisible] = useState(false);
  const [platformTab, setPlatformTab] = useState<'ios' | 'android'>('ios');

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') return;

    const alreadySeen = window.localStorage.getItem(PWA_TUTO_STORAGE_KEY) === '1';
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;

    if (!alreadySeen && !isStandalone) {
      setVisible(true);
    }
  }, []);

  useEffect(() => {
    setPlatformTab(isIOS ? 'ios' : 'android');
  }, [isIOS]);

  const dismissForever = () => {
    try {
      window.localStorage.setItem(PWA_TUTO_STORAGE_KEY, '1');
    } catch {
      // Ignore storage errors in restricted modes
    }
    setVisible(false);
  };

  const handleNativeInstall = async () => {
    const accepted = await install();
    if (accepted) {
      dismissForever();
    }
  };

  if (!visible || isInstalled) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pwa-tuto-title"
    >
      <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-[#0B241C] border border-[#D4AF37]/30 shadow-2xl p-6 text-[#F5F2EB]">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-[#113B2D] border border-[#D4AF37]/35 flex items-center justify-center shrink-0">
              <Smartphone className="w-5 h-5 text-[#E5C158]" />
            </div>
            <div>
              <h2
                id="pwa-tuto-title"
                className="font-display text-xl font-semibold text-[#FFFDF8]"
              >
                Ajouter sur l'écran d'accueil
              </h2>
              <p className="text-xs text-[#A7BDB3] mt-0.5">
                Astuce affichée une seule fois · Accès plein écran
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={dismissForever}
            aria-label="Fermer le tutoriel d'installation"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-[#A7BDB3] hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="mt-4 text-sm text-[#D6E3DC] leading-relaxed">
          Installez <strong>Albanian Caz</strong> sur votre téléphone pour ouvrir la table
          en un geste, sans barre de navigateur.
        </p>

        {isInstallable && (
          <button
            type="button"
            onClick={handleNativeInstall}
            className="mt-4 w-full min-h-[48px] rounded-xl bg-[#D4AF37] hover:bg-[#E2BF4E] text-[#071D15] font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            Installer l'application maintenant
          </button>
        )}

        <div
          className="mt-5 grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#071913] border border-white/10"
          role="tablist"
          aria-label="Choisir le type d'appareil"
        >
          <button
            type="button"
            role="tab"
            aria-selected={platformTab === 'ios'}
            onClick={() => setPlatformTab('ios')}
            className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              platformTab === 'ios'
                ? 'bg-[#144333] text-[#FFF8E1]'
                : 'text-[#9BB5AA] hover:text-white'
            }`}
          >
            iPhone / iPad (Safari)
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={platformTab === 'android'}
            onClick={() => setPlatformTab('android')}
            className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              platformTab === 'android'
                ? 'bg-[#144333] text-[#FFF8E1]'
                : 'text-[#9BB5AA] hover:text-white'
            }`}
          >
            Android (Chrome)
          </button>
        </div>

        {platformTab === 'ios' ? (
          <ol className="mt-4 space-y-3 text-sm text-[#DCE7E1]">
            <li className="flex items-start gap-3">
              <span className="w-6 h-6 rounded-full bg-[#144333] text-[#E5C158] font-mono-num text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                1
              </span>
              <span>
                Touchez l'icône <strong className="inline-flex items-center gap-1 text-white"><Share className="w-3.5 h-3.5 inline" /> Partager</strong> en bas de l'écran Safari.
              </span>
            </li>
            <li className="flex items-start gap-3">
              <span className="w-6 h-6 rounded-full bg-[#144333] text-[#E5C158] font-mono-num text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                2
              </span>
              <span>
                Faites défiler et choisissez <strong className="inline-flex items-center gap-1 text-white"><PlusSquare className="w-3.5 h-3.5 inline" /> Sur l'écran d'accueil</strong>.
              </span>
            </li>
            <li className="flex items-start gap-3">
              <span className="w-6 h-6 rounded-full bg-[#144333] text-[#E5C158] font-mono-num text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                3
              </span>
              <span>
                Appuyez sur <strong className="text-white">Ajouter</strong> en haut à droite.
              </span>
            </li>
          </ol>
        ) : (
          <ol className="mt-4 space-y-3 text-sm text-[#DCE7E1]">
            <li className="flex items-start gap-3">
              <span className="w-6 h-6 rounded-full bg-[#144333] text-[#E5C158] font-mono-num text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                1
              </span>
              <span>
                Touchez le menu <strong className="inline-flex items-center gap-0.5 text-white"><MoreVertical className="w-3.5 h-3.5 inline" /> (3 points)</strong> en haut à droite de Chrome.
              </span>
            </li>
            <li className="flex items-start gap-3">
              <span className="w-6 h-6 rounded-full bg-[#144333] text-[#E5C158] font-mono-num text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                2
              </span>
              <span>
                Sélectionnez <strong className="text-white">Ajouter à l'écran d'accueil</strong> ou <strong className="text-white">Installer l'application</strong>.
              </span>
            </li>
            <li className="flex items-start gap-3">
              <span className="w-6 h-6 rounded-full bg-[#144333] text-[#E5C158] font-mono-num text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                3
              </span>
              <span>
                Validez avec <strong className="text-white">Installer</strong> pour créer le raccourci.
              </span>
            </li>
          </ol>
        )}

        <button
          type="button"
          onClick={dismissForever}
          className="mt-6 w-full min-h-[46px] rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
        >
          <CheckCircle2 className="w-4 h-4 text-[#E5C158]" />
          J'ai compris, ne plus afficher
        </button>
      </div>
    </div>
  );
};
