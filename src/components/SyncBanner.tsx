import { useEffect, useState } from 'react';
import { WifiOff, RefreshCw, X } from 'lucide-react';
import {
  getSyncStatus,
  STATUS_EVENT,
  flushOfflineQueue,
  type SyncStatus,
} from '../services/remoteStore';

/** Oflayn rejimda foydalanuvchiga aniq va ixcham bildirishnoma ko'rsatadi. */
export function SyncBanner() {
  const [status, setStatus] = useState<SyncStatus>(getSyncStatus());
  const [reconnecting, setReconnecting] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    const onChange = (e: Event) => {
      const next = (e as CustomEvent<SyncStatus>).detail;
      setStatus(next);
      if (next === 'online') {
        setDismissed(false);
      }
    };
    window.addEventListener(STATUS_EVENT, onChange);
    return () => window.removeEventListener(STATUS_EVENT, onChange);
  }, []);

  if (status !== 'offline' || dismissed) return null;

  const handleReconnect = async () => {
    setReconnecting(true);
    try {
      await flushOfflineQueue();
    } finally {
      setReconnecting(false);
    }
  };

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-[76px] sm:bottom-4 left-3 right-3 sm:left-auto sm:right-4 sm:max-w-md z-[80] rounded-2xl bg-[#1d1830]/95 backdrop-blur-md text-white px-3.5 py-2.5 text-xs font-semibold flex items-center gap-2.5 shadow-2xl border border-[#ff8a3d]/50"
    >
      <div className="w-8 h-8 rounded-xl bg-[#ff8a3d]/20 text-[#ff8a3d] flex items-center justify-center shrink-0">
        <WifiOff className="w-4 h-4" />
      </div>
      <div className="flex-1 min-w-0 leading-snug">
        <span className="font-display font-bold text-[#ffd23f] block">
          Oflayn rejim faol
        </span>
        <span className="text-[11px] opacity-85 block">
          Darslar, testlar va o&apos;yinlar ishlaydi. Serverga saqlash va AI internet ulanganda avtomatik ishlaydi.
        </span>
      </div>
      <button
        type="button"
        onClick={handleReconnect}
        disabled={reconnecting}
        title="Qayta ulanish"
        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#3ee6c4]/20 hover:bg-[#3ee6c4]/30 text-[#3ee6c4] text-[11px] font-bold transition-all cursor-pointer disabled:opacity-50 shrink-0"
      >
        <RefreshCw className={`w-3.5 h-3.5 ${reconnecting ? 'animate-spin' : ''}`} />
        <span className="hidden xs:inline">Ulanish</span>
      </button>
      <button
        type="button"
        onClick={() => setDismissed(true)}
        aria-label="Yopish"
        className="p-1 rounded-lg hover:bg-white/10 opacity-70 hover:opacity-100 cursor-pointer shrink-0"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}
