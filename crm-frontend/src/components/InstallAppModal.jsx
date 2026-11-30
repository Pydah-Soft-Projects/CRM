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
      }).catch(() => { });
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
          className="relative w-full max-w-[538px] bg-white rounded-3xl shadow-2xl border border-slate-200 text-slate-800 overflow-hidden z-10 flex flex-col items-center justify-center text-center"
          style={{
            minHeight: '500px',
            padding: '3rem 3rem 2.5rem 3rem',
            boxSizing: 'border-box'
          }}
        >
          {/* Top Teal Accent */}
          <div className="absolute top-0 left-0 right-0 h-2 bg-[#00C49F]" />

          <button
            onClick={onClose}
            className="absolute top-5 right-5 w-10 h-10 rounded-full flex items-center justify-center transition-colors cursor-pointer z-20"
            style={{
              backgroundColor: '#f1f5f9',
              color: '#64748b'
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.backgroundColor = '#e2e8f0';
              e.currentTarget.style.color = '#334155';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.backgroundColor = '#f1f5f9';
              e.currentTarget.style.color = '#64748b';
            }}
            aria-label="Close modal"
          >
            <X size={18} />
          </button>

          {/* Campo App Logo */}
          <div className="relative mb-5 mt-1">
            <div className="w-24 h-24 rounded-3xl bg-slate-50 border border-slate-200/90 shadow-xs flex items-center justify-center p-3.5">
              <img
                src="/campo-logos/campo-logo-dark-text.png"
                alt="Campo Logo"
                className="w-full h-full object-contain"
              />
            </div>
            <div className="absolute -bottom-1 -right-1 text-white text-[11px] font-extrabold px-3 py-1 rounded-full shadow-xs uppercase tracking-wider bg-[#00C49F]">
              APP
            </div>
          </div>

          <h3 className="font-extrabold text-[#0A1128] tracking-tight text-3xl mb-5">
            Install Campo App
          </h3>

          {/* Feature Pills - Evenly Sized & Matching Full Button Width */}
          <div className="grid grid-cols-3 gap-2.5 w-full mb-8">
            <div className="rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center gap-2 font-semibold py-2.5 px-2 text-xs whitespace-nowrap shadow-2xs">
              <Sparkles size={14} className="text-emerald-600 shrink-0" />
              <span>Offline Ready</span>
            </div>
            <div className="rounded-full bg-sky-50 border border-sky-200 text-sky-700 flex items-center justify-center gap-2 font-semibold py-2.5 px-2 text-xs whitespace-nowrap shadow-2xs">
              <Monitor size={14} className="text-sky-600 shrink-0" />
              <span>Desktop & Mobile</span>
            </div>
            <div className="rounded-full bg-slate-100 border border-slate-200 text-[#0A1128] flex items-center justify-center gap-2 font-semibold py-2.5 px-2 text-xs whitespace-nowrap shadow-2xs">
              <CheckCircle size={14} className="text-[#00C49F] shrink-0" />
              <span>Instant SSO</span>
            </div>
          </div>

          <div className="w-full flex flex-col items-center mb-6">
            {isInstalled ? (
              <div
                className="w-full rounded-2xl border text-center p-4"
                style={{
                  backgroundColor: '#ecfdf5',
                  borderColor: '#a7f3d0'
                }}
              >
                <CheckCircle size={26} className="mx-auto mb-1.5" style={{ color: '#059669' }} />
                <p className="font-bold text-base" style={{ color: '#065f46' }}>Campo App Is Already Installed!</p>
                <p className="text-xs mt-1" style={{ color: '#059669' }}>
                  Launch it anytime directly from your desktop or home screen.
                </p>
              </div>
            ) : (
              <button
                onClick={handleInstallClick}
                disabled={installing}
                className="w-full rounded-2xl font-bold flex items-center justify-center gap-2.5 py-4 px-6 text-base cursor-pointer transition-all active:scale-[0.98]"
                style={{
                  backgroundColor: '#0a1128',
                  color: '#ffffff',
                  boxShadow: '0 10px 25px -5px rgba(10, 17, 40, 0.35)'
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.backgroundColor = '#15233e';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.backgroundColor = '#0a1128';
                }}
              >
                {installing ? (
                  <>
                    <Loader2 size={19} className="animate-spin" style={{ color: '#ffffff' }} />
                    <span style={{ color: '#ffffff' }}>Installing Campo App...</span>
                  </>
                ) : (
                  <>
                    <Download size={20} style={{ color: '#00C49F' }} />
                    <span style={{ color: '#ffffff', fontWeight: '700' }}>Install Campo App</span>
                  </>
                )}
              </button>
            )}

            {feedbackMsg && (
              <div className="w-full rounded-xl bg-slate-50 border border-slate-200 text-center font-medium text-slate-700 mt-3 p-2.5 text-xs">
                {feedbackMsg}
              </div>
            )}
          </div>

          <div className="text-center text-slate-400 font-medium text-xs tracking-wide">
            Campo Campus Intelligence &bull; Secure Progressive Web App
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};

export default InstallAppModal;
