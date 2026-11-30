import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Download, Monitor, CheckCircle, Sparkles, Loader2 } from 'lucide-react';

const InstallAppModal = ({ isOpen, onClose }) => {
  const [deferredPrompt, setDeferredPrompt] = useState(window.deferredInstallPrompt || null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState(null);

  useEffect(() => {
    if (window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true) {
      setIsInstalled(true);
    }

    if ('getInstalledRelatedApps' in navigator) {
      navigator.getInstalledRelatedApps().then((apps) => {
        if (apps && apps.length > 0) {
          setIsInstalled(true);
        }
      }).catch(() => {});
    }

    if (window.deferredInstallPrompt) {
      setDeferredPrompt(window.deferredInstallPrompt);
    }

    const handlePromptReady = (e) => {
      const prompt = e.detail || window.deferredInstallPrompt;
      setDeferredPrompt(prompt);
    };

    const handleBeforeInstallPrompt = (e) => {
      e.preventDefault();
      window.deferredInstallPrompt = e;
      setDeferredPrompt(e);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setInstalling(false);
      setFeedbackMsg('Campo App successfully installed!');
      setDeferredPrompt(null);
      window.deferredInstallPrompt = null;
      setTimeout(() => {
        onClose();
        setFeedbackMsg(null);
      }, 2000);
    };

    window.addEventListener('pwa-prompt-available', handlePromptReady);
    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('pwa-prompt-available', handlePromptReady);
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, [isOpen]);

  const handleInstallClick = async () => {
    const promptEvent = deferredPrompt || window.deferredInstallPrompt;

    if (promptEvent) {
      try {
        setInstalling(true);
        await promptEvent.prompt();
        const choiceResult = await promptEvent.userChoice;
        if (choiceResult && choiceResult.outcome === 'accepted') {
          setIsInstalled(true);
          setFeedbackMsg('Installation accepted! Adding Campo to device...');
          setDeferredPrompt(null);
          window.deferredInstallPrompt = null;
          setTimeout(() => {
            onClose();
            setFeedbackMsg(null);
          }, 2000);
        } else {
          setInstalling(false);
          setFeedbackMsg('Installation prompt dismissed.');
          setTimeout(() => setFeedbackMsg(null), 3000);
        }
      } catch (err) {
        console.error('Install prompt error:', err);
        setInstalling(false);
      }
    } else {
      const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;
      const isAndroid = /Android/.test(navigator.userAgent);

      if (isIOS) {
        setFeedbackMsg('On iOS Safari: Tap Share (⎋), then choose "Add to Home Screen".');
      } else if (isAndroid) {
        setFeedbackMsg('On Android Chrome: Tap menu (⋮), then tap "Install app" or "Add to Home screen".');
      } else {
        setFeedbackMsg('Please refresh (Ctrl + F5) or click the Install icon in your browser address bar.');
      }
      setTimeout(() => setFeedbackMsg(null), 6000);
    }
  };

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-6 font-['Plus_Jakarta_Sans',sans-serif]">
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 bg-[#0A1128]/60 backdrop-blur-sm transition-opacity"
        />

        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 15 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 15 }}
          transition={{ type: 'spring', damping: 25, stiffness: 350 }}
          className="relative w-full max-w-[420px] bg-white rounded-3xl shadow-2xl border border-slate-200 text-slate-800 overflow-hidden z-10 p-6 sm:p-8"
        >
          {/* Top Teal Accent */}
          <div className="absolute top-0 left-0 right-0 h-1.5 bg-[#00C49F]" />

          <button
            onClick={onClose}
            className="absolute top-4 right-4 w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-400 hover:text-slate-700 flex items-center justify-center transition-colors cursor-pointer z-20"
            aria-label="Close modal"
          >
            <X size={16} />
          </button>

          <div className="flex flex-col items-center text-center">
            {/* Campo App Logo */}
            <div className="relative mb-4">
              <div className="w-20 h-20 rounded-3xl bg-slate-50 border border-slate-200/90 shadow-sm flex items-center justify-center p-3">
                <img
                  src="/campo-logos/campo-logo-dark-text.png"
                  alt="Campo Logo"
                  className="w-full h-full object-contain"
                />
              </div>
              <div className="absolute -bottom-1 -right-1 text-white text-[10px] font-extrabold px-2 py-0.5 rounded-full shadow-md uppercase tracking-wider bg-[#00C49F]">
                APP
              </div>
            </div>

            <h3 className="font-extrabold text-[#0A1128] tracking-tight text-xl mb-3">
              Install Campo App
            </h3>

            <div className="flex flex-wrap items-center justify-center gap-1.5 mb-6">
              <span className="rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center gap-1 font-semibold px-2.5 py-1 text-[11px]">
                <Sparkles size={12} className="text-emerald-600" />
                <span>Offline Ready</span>
              </span>
              <span className="rounded-full bg-sky-50 border border-sky-200 text-sky-700 flex items-center gap-1 font-semibold px-2.5 py-1 text-[11px]">
                <Monitor size={12} className="text-sky-600" />
                <span>Desktop & Mobile</span>
              </span>
              <span className="rounded-full bg-slate-100 border border-slate-200 text-[#0A1128] flex items-center gap-1 font-semibold px-2.5 py-1 text-[11px]">
                <CheckCircle size={12} className="text-[#00C49F]" />
                <span>Instant SSO</span>
              </span>
            </div>
          </div>

          <div>
            {isInstalled ? (
              <div className="rounded-2xl bg-emerald-50 border border-emerald-200 text-center p-4">
                <CheckCircle size={24} className="text-emerald-600 mx-auto mb-1.5" />
                <p className="font-bold text-emerald-800 text-sm">Campo App Is Already Installed!</p>
                <p className="text-emerald-600 text-xs mt-1">
                  Launch it anytime directly from your desktop or home screen.
                </p>
              </div>
            ) : (
              <button
                onClick={handleInstallClick}
                disabled={installing}
                className="w-full rounded-2xl font-bold flex items-center justify-center gap-2 p-3.5 text-sm bg-[#0A1128] hover:bg-[#15233e] text-white shadow-lg shadow-slate-900/15 cursor-pointer transition-all active:scale-[0.98]"
              >
                {installing ? (
                  <>
                    <Loader2 size={18} className="animate-spin text-white" />
                    <span>Installing Campo App...</span>
                  </>
                ) : (
                  <>
                    <Download size={18} className="text-[#00C49F]" />
                    <span>Install Campo App</span>
                  </>
                )}
              </button>
            )}

            {feedbackMsg && (
              <div className="rounded-xl bg-slate-50 border border-slate-200 text-center font-medium text-slate-700 mt-3 p-2.5 text-xs">
                {feedbackMsg}
              </div>
            )}
          </div>

          <div className="text-center text-slate-400 font-medium mt-5 text-[11px]">
            Campo Campus Intelligence &bull; Secure Progressive Web App
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};

export default InstallAppModal;
