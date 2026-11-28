import { Download, Loader2, Share, Smartphone, WifiOff, X } from 'lucide-react';
import { useToast } from '../context/ToastContext';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { Modal } from './Modal';

export function PWAInstallPrompt() {
  const {
    isInstalled,
    isInstalling,
    isIOS,
    showPopup,
    dismissPopup,
    markAlreadyInstalled,
    showGuideModal,
    closeGuideModal,
    install,
  } = usePWAInstall();
  const { showToast } = useToast();

  const handleInstallClick = async () => {
    const result = await install();
    if (result === 'accepted') {
      showToast('অ্যাপটি সফলভাবে ইনস্টল হয়েছে!');
    }
  };

  // Never render anything once installed on this device
  if (isInstalled) {
    return null;
  }

  return (
    <>
      {/* Automatic Native Browser Install Popup (hidden forever once installed) */}
      {showPopup && (
        <div
          role="dialog"
          aria-label="অ্যাপ ডাউনলোড ও ইনস্টল"
          className="no-print fixed bottom-20 lg:bottom-5 left-4 right-4 sm:left-auto sm:right-5 sm:w-[360px] z-40 bg-white border border-slate-200 rounded-xl shadow-lg p-4 animate-in fade-in slide-in-from-bottom-4 duration-200"
        >
          <div className="flex items-start gap-3">
            <img
              src="/pwa-192x192.png"
              alt="এমব্রয়ডারি হিসাব"
              className="w-11 h-11 rounded-xl shrink-0 border border-slate-100"
            />
            <div className="flex-1 min-w-0">
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-sm font-bold text-slate-900 leading-snug">
                  অ্যাপ হিসেবে ইনস্টল করুন
                </h3>
                <button
                  type="button"
                  onClick={dismissPopup}
                  aria-label="পপ-আপ বন্ধ করুন"
                  className="p-1 -mr-1 -mt-1 rounded-md text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                এক ক্লিকেই আপনার ফোনে অ্যাপ হিসেবে ডাউনলোড ও ইনস্টল করুন।
              </p>

              <div className="flex items-center gap-2 mt-3">
                <button
                  type="button"
                  disabled={isInstalling}
                  onClick={() => void handleInstallClick()}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 disabled:opacity-70 text-white text-xs font-semibold transition-colors"
                >
                  {isInstalling ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ইনস্টল হচ্ছে...
                    </>
                  ) : (
                    <>
                      <Download className="w-3.5 h-3.5" />
                      অ্যাপ ইনস্টল করুন
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={dismissPopup}
                  className="px-3 py-2 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-100 transition-colors"
                >
                  পরে
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* iOS Safari Guided Install Modal (only for iPhone/iPad where Apple blocks auto-prompt) */}
      {isIOS && (
        <Modal
          open={showGuideModal}
          onClose={closeGuideModal}
          title="আইফোনে অ্যাপ ইনস্টল করুন"
          subtitle="মাত্র ২টি ধাপে হোম স্ক্রিনে অ্যাপ যুক্ত করুন"
          maxWidthClass="max-w-sm"
        >
          <div className="space-y-4">
            <ol className="space-y-3 text-sm text-slate-700">
              <li className="flex items-start gap-2.5">
                <span className="w-5 h-5 rounded-full bg-teal-50 text-teal-800 text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                  ১
                </span>
                <span>
                  Safari ব্রাউজারের নিচের{' '}
                  <strong className="inline-flex items-center gap-0.5 text-slate-900">
                    <Share className="w-3.5 h-3.5 inline" /> Share
                  </strong>{' '}
                  বাটনে ট্যাপ করুন।
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="w-5 h-5 rounded-full bg-teal-50 text-teal-800 text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                  ২
                </span>
                <span>
                  নিচে স্ক্রল করে <strong className="text-slate-900">Add to Home Screen</strong>{' '}
                  নির্বাচন করে <strong className="text-slate-900">Add</strong> চাপুন।
                </span>
              </li>
            </ol>

            <div className="space-y-2 pt-1">
              <button
                type="button"
                onClick={markAlreadyInstalled}
                className="w-full py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold transition-colors"
              >
                ইনস্টল সম্পন্ন হয়েছে (আর দেখাবেন না)
              </button>
              <button
                type="button"
                onClick={closeGuideModal}
                className="w-full py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-medium transition-colors"
              >
                বন্ধ করুন
              </button>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}

interface PWAInstallButtonProps {
  compact?: boolean;
}

export function PWAInstallButton({ compact = false }: PWAInstallButtonProps) {
  const { showButton, isInstalling, isIOS, showGuideModal, closeGuideModal, markAlreadyInstalled, install } =
    usePWAInstall();
  const { showToast } = useToast();

  // Hidden automatically if already installed or native install is not pending
  if (!showButton) {
    return null;
  }

  const handleClick = async () => {
    const res = await install();
    if (res === 'accepted') {
      showToast('অ্যাপটি সফলভাবে ইনস্টল হয়েছে!');
    }
  };

  return (
    <>
      <button
        type="button"
        disabled={isInstalling}
        onClick={() => void handleClick()}
        aria-label="অ্যাপ ডাউনলোড ও ইনস্টল করুন"
        className={
          compact
            ? 'inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-teal-200 bg-teal-50/70 hover:bg-teal-100/80 disabled:opacity-60 text-teal-800 text-xs font-medium transition-colors whitespace-nowrap'
            : 'w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-teal-200 bg-teal-50/70 hover:bg-teal-100/80 disabled:opacity-60 text-teal-800 text-xs font-semibold transition-colors whitespace-nowrap'
        }
      >
        {isInstalling ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
        ) : compact ? (
          <Download className="w-3.5 h-3.5" />
        ) : (
          <Smartphone className="w-3.5 h-3.5" />
        )}
        <span>{isInstalling ? 'ইনস্টল হচ্ছে...' : compact ? 'অ্যাপ ইনস্টল' : 'অ্যাপ ইনস্টল করুন'}</span>
      </button>

      {isIOS && showGuideModal && (
        <Modal
          open={showGuideModal}
          onClose={closeGuideModal}
          title="আইফোনে অ্যাপ ইনস্টল করুন"
          maxWidthClass="max-w-sm"
        >
          <p className="text-sm text-slate-600 leading-relaxed">
            Safari-এর <strong className="text-slate-900">Share</strong> বাটনে ট্যাপ করে{' '}
            <strong className="text-slate-900">Add to Home Screen</strong> নির্বাচন করুন।
          </p>
          <div className="mt-4 space-y-2">
            <button
              type="button"
              onClick={markAlreadyInstalled}
              className="w-full py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold"
            >
              ইনস্টল সম্পন্ন হয়েছে (আর দেখাবেন না)
            </button>
            <button
              type="button"
              onClick={closeGuideModal}
              className="w-full py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-medium"
            >
              বন্ধ করুন
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="no-print fixed bottom-20 lg:bottom-4 left-4 z-50 flex items-center gap-2 rounded-lg bg-amber-600 px-3 py-2 text-xs font-medium text-white shadow-md"
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>অফলাইন মোড — সংরক্ষিত ডেটা দেখানো হচ্ছে</span>
    </div>
  );
}
