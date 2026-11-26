import React, { useState } from 'react';
import {
  X,
  Download,
  Smartphone,
  Monitor,
  Tablet,
  Wifi,
  WifiOff,
  CheckCircle2,
  Share,
  PlusSquare,
  Sparkles,
  HardDrive,
  Cloud,
  Laptop,
  Terminal,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import { usePWAInstall, useOnlineStatus, usePlatformInfo } from '../hooks/usePWAInstall';
import { DetectedOS, getApiUrl } from '../utils/platformDetect';

interface AppDownloadModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface PlatformCardMeta {
  id: 'windows' | 'macos' | 'linux' | 'android' | 'ios';
  title: string;
  subtitle: string;
  badge: string;
  fileName: string;
  highlights: string[];
  installHint: string;
  downloadKey?: 'windows' | 'macos' | 'linux' | 'android';
}

const PLATFORM_CARDS: PlatformCardMeta[] = [
  {
    id: 'windows',
    title: 'Windows (10 / 11)',
    subtitle: 'EXE / Oflayn Ilova paketi',
    badge: 'DevMaster.cmd + .EXE Kit',
    fileName: 'DevMaster-Academy-Windows.zip',
    downloadKey: 'windows',
    highlights: [
      "Qo'shimcha dastur o'rnatmasdan ishlaydi (PowerShell + Edge/Chrome ilova oynasi)",
      "Desktopga yorliq qo'shish va mustaqil .EXE yig'ish to'plami ichida",
      "Barcha 250 ta dars, IDE, testlar va o'yinlar to'liq oflayn",
    ],
    installHint:
      "ZIP faylni oching va «DevMaster.cmd» ni ikki marta bosing. Ish stoliga yorliq qo'shish uchun «Desktopga-Yorliq-Qoshish.vbs» ni bosing.",
  },
  {
    id: 'macos',
    title: 'macOS (M1–M4 & Intel)',
    subtitle: 'DevMaster.app ilova paketi',
    badge: 'DevMaster.app (.zip)',
    fileName: 'DevMaster-Academy-macOS.zip',
    downloadKey: 'macos',
    highlights: [
      'Apple Silicon (M1/M2/M3/M4) va Intel Mac kompyuterlariga mos',
      'Tayyor DevMaster.app va DevMaster.command ishga tushirgich',
      "Barcha 250 ta dars, IDE, testlar va o'yinlar to'liq oflayn",
    ],
    installHint:
      "ZIP arxivni oching, «DevMaster.app» ustiga o'ng tugmani bosib «Open» (Ochish) ni tanlang.",
  },
  {
    id: 'linux',
    title: 'Linux (Universal)',
    subtitle: 'Barcha Linux distributivlari uchun',
    badge: '.tar.gz (Ubuntu, Arch, Fedora...)',
    fileName: 'DevMaster-Academy-Linux-Universal.tar.gz',
    downloadKey: 'linux',
    highlights: [
      'Ubuntu, Debian, Mint, Fedora, Arch, Manjaro, openSUSE, Kali, Alpine da ishlaydi',
      "sudo talab qilmaydigan ./install.sh (tizim menyusiga ikonka qo'shadi)",
      'python3, node, php yoki busybox dan avtomatik foydalanadi',
    ],
    installHint:
      'Arxivni oching: tar -xzf DevMaster-Academy-Linux-Universal.tar.gz && cd DevMaster-Academy-linux && ./install.sh',
  },
  {
    id: 'android',
    title: 'Android (Telefon / Planshet)',
    subtitle: "WebAPK (1 bosish) + APK Kit",
    badge: 'Android Ilova / APK',
    fileName: 'DevMaster-Academy-Android-APK-Kit.zip',
    downloadKey: 'android',
    highlights: [
      "Chrome orqali 1 bosishda haqiqiy Android ilova (WebAPK) bo'lib o'rnatiladi",
      "Ekran o'lchamiga (telefon va planshet) avtomatik moslashadi",
      "Qo'shimcha sifatida mustaqil .APK yig'ish uchun tayyor Capacitor APK Kit",
    ],
    installHint:
      "Eng oson usul: yuqoridagi «Ilovani O'rnatish» tugmasini bosing (yoki Chrome menyusi -> «Ilovani o'rnatish»). Mustaqil APK uchun APK Kit ni yuklab oling.",
  },
  {
    id: 'ios',
    title: 'iOS / iPadOS (iPhone & iPad)',
    subtitle: 'Safari Oflayn Ilova (PWA)',
    badge: 'Home Screen Ilova',
    fileName: 'Safari Add to Home Screen',
    highlights: [
      "iPhone va iPad ekranlariga (Notch / Dynamic Island bilan) to'liq moslashadi",
      "Bosh ekranga ikonka bo'lib qo'shiladi va oflayn ishlaydi",
      'Internet ulanganda natijalar avtomatik markaziy bazaga saqlanadi',
    ],
    installHint:
      "Safari pastki qismidagi «Ulashish» (Share) belgisini bosing -> «Asosiy ekranga qo'shish» (Add to Home Screen) -> «Qo'shish».",
  },
];

function mapDetectedToCardId(os: DetectedOS): PlatformCardMeta['id'] {
  if (os === 'windows' || os === 'macos' || os === 'linux' || os === 'android' || os === 'ios') {
    return os;
  }
  return 'linux';
}

export const AppDownloadModal: React.FC<AppDownloadModalProps> = ({ isOpen, onClose }) => {
  const platform = usePlatformInfo();
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const isOnline = useOnlineStatus();

  const detectedCardId = mapDetectedToCardId(platform.os);
  const [selectedId, setSelectedId] = useState<PlatformCardMeta['id']>(detectedCardId);
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [installSuccessMsg, setInstallSuccessMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const activeCard =
    PLATFORM_CARDS.find((c) => c.id === selectedId) || PLATFORM_CARDS[0];

  const DeviceIcon =
    platform.deviceType === 'mobile'
      ? Smartphone
      : platform.deviceType === 'tablet'
      ? Tablet
      : Monitor;

  const handlePwaInstall = async () => {
    setDownloadError(null);
    const outcome = await install();
    if (outcome === 'accepted') {
      setInstallSuccessMsg("DevMaster Academy qurilmangizga muvaffaqiyatli o'rnatildi!");
    } else if (outcome === 'unavailable') {
      setInstallSuccessMsg(
        "Brauzer menyusidan «Ilovani o'rnatish» (Install App) tugmasini bosing yoki pastdan oflayn paketni yuklab oling."
      );
    }
  };

  const handleDownloadPackage = async (
    downloadKey: 'windows' | 'macos' | 'linux' | 'android',
    expectedFileName: string
  ) => {
    setDownloadError(null);
    if (!isOnline) {
      setDownloadError("Paketni yuklab olish uchun internet aloqasi kerak.");
      return;
    }

    setDownloadingKey(downloadKey);
    try {
      const url = getApiUrl(`/api/download-app/${downloadKey}`);
      const res = await fetch(url);
      if (!res.ok) {
        let msg = "Yuklab olishda xato yuz berdi";
        try {
          const data = await res.json();
          if (data?.error) msg = data.error;
        } catch {}
        throw new Error(msg);
      }

      const blob = await res.blob();
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = expectedFileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(blobUrl), 15000);
    } catch (err: any) {
      setDownloadError(err?.message || "Ilova paketini yuklab bo'lmadi.");
    } finally {
      setDownloadingKey(null);
    }
  };

  const renderPlatformIcon = (id: PlatformCardMeta['id']) => {
    if (id === 'android' || id === 'ios') return <Smartphone className="w-4 h-4 shrink-0" />;
    if (id === 'linux') return <Terminal className="w-4 h-4 shrink-0" />;
    if (id === 'macos') return <Laptop className="w-4 h-4 shrink-0" />;
    return <Monitor className="w-4 h-4 shrink-0" />;
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-5 bg-black/75 backdrop-blur-md"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="aurora-card w-full max-w-3xl max-h-[92vh] overflow-y-auto overflow-x-hidden p-4 sm:p-7 relative animate-aurora-pop">
        {/* Close Button */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Yopish"
          className="absolute top-3.5 right-3.5 p-2 rounded-xl aurora-surface-2 hover:border-[#ff6b86] transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Header & Auto-Detected Device/OS Banner */}
        <div className="pr-10 space-y-2">
          <div className="inline-flex flex-wrap items-center gap-2 text-xs font-bold">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-[#3ee6c4]/15 text-[#3ee6c4] border border-[#3ee6c4]/30">
              <DeviceIcon className="w-3.5 h-3.5" />
              <span>
                Aniqlangan tizim: {platform.osShort} ({platform.deviceLabel})
              </span>
            </span>
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border ${
                isOnline
                  ? 'bg-[#b6f03c]/15 text-[#b6f03c] border-[#b6f03c]/30'
                  : 'bg-[#ff8a3d]/15 text-[#ff8a3d] border-[#ff8a3d]/30'
              }`}
            >
              {isOnline ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
              <span>{isOnline ? 'Onlayn' : 'Oflayn rejim'}</span>
            </span>
          </div>

          <h2 className="font-display text-xl sm:text-2xl font-bold bg-gradient-to-r from-[#ff6b86] via-[#ff8a3d] to-[#ffd23f] bg-clip-text text-transparent">
            DevMaster Academy — Oflayn Ilova Yuklab Olish
          </h2>
          <p className="text-xs sm:text-sm opacity-80 leading-relaxed">
            Sayt har qanday telefon, planshet va kompyuter ekraniga avtomatik moslashadi. Quyidan
            o&apos;z qurilmangizga mos oflayn ilovani o&apos;rnating yoki yuklab oling.
          </p>
        </div>

        {/* Offline vs Online Capabilities Strip */}
        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div className="p-3 rounded-2xl aurora-surface-2 border border-[#3ee6c4]/30 flex items-start gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[#3ee6c4]/15 text-[#3ee6c4] flex items-center justify-center shrink-0">
              <HardDrive className="w-4 h-4" />
            </div>
            <div className="text-xs leading-snug">
              <div className="font-display font-bold text-[#3ee6c4]">
                Oflayn (Internetsiz) ishlaydi
              </div>
              <div className="opacity-80 mt-0.5">
                250 ta dars, Jonli Kod Muhiti (IDE), testlar, o&apos;yinlar, profil va do&apos;kon.
              </div>
            </div>
          </div>

          <div className="p-3 rounded-2xl aurora-surface-2 border border-[#ff8a3d]/30 flex items-start gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[#ff8a3d]/15 text-[#ff8a3d] flex items-center justify-center shrink-0">
              <Cloud className="w-4 h-4" />
            </div>
            <div className="text-xs leading-snug">
              <div className="font-display font-bold text-[#ffd23f]">
                Faqat Onlayn (Internet bilan)
              </div>
              <div className="opacity-80 mt-0.5">
                Markaziy serverga saqlash (internet ulanganda avtomatik) va CMDbek / Groq AI.
              </div>
            </div>
          </div>
        </div>

        {/* 1-Click Native PWA Install Banner (Android WebAPK / Desktop Chrome & Edge) */}
        <div className="mt-4 p-3.5 sm:p-4 rounded-2xl bg-gradient-to-r from-[#ff6b86]/15 via-[#ff8a3d]/15 to-[#3ee6c4]/15 border border-[#ff6b86]/35">
          {isInstalled ? (
            <div className="flex items-center gap-2.5 text-xs sm:text-sm font-bold text-[#3ee6c4]">
              <CheckCircle2 className="w-5 h-5 shrink-0" />
              <span>
                DevMaster Academy ushbu qurilmada mustaqil ilova sifatida o&apos;rnatilgan va oflayn ishlashga tayyor!
              </span>
            </div>
          ) : isIOS ? (
            <div className="space-y-2 text-xs sm:text-sm">
              <div className="font-display font-bold text-[#ffd23f] flex items-center gap-2">
                <Smartphone className="w-4 h-4" />
                <span>iPhone / iPad uchun oflayn ilova o&apos;rnatish:</span>
              </div>
              <div className="flex flex-wrap items-center gap-2 opacity-90 text-xs">
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-white/10">
                  1. <Share className="w-3.5 h-3.5 text-[#3ee6c4]" /> Ulashish tugmasi
                </span>
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-white/10">
                  2. <PlusSquare className="w-3.5 h-3.5 text-[#ffd23f]" /> Asosiy ekranga qo&apos;shish
                </span>
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-white/10">
                  3. Qo&apos;shish (Add)
                </span>
              </div>
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-0.5">
                <div className="font-display font-bold text-sm flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-[#ffd23f]" />
                  <span>
                    {platform.os === 'android'
                      ? "Android uchun 1 bosishda ilova o'rnatish (Tavsiya etiladi)"
                      : `${platform.osShort} ga 1 bosishda tezkor o'rnatish (PWA)`}
                  </span>
                </div>
                <p className="text-xs opacity-80">
                  Fayl yuklamasdan darhol qurilma ekraniga haqiqiy oflayn ilova sifatida qo&apos;shiladi.
                </p>
              </div>
              <button
                type="button"
                onClick={handlePwaInstall}
                className="duo-btn duo-btn-mint text-xs sm:text-sm !px-4 !py-2.5 shrink-0"
              >
                <Download className="w-4 h-4" />
                <span>{isInstallable ? "Hozir O'rnatish" : "Ilovani O'rnatish"}</span>
              </button>
            </div>
          )}

          {installSuccessMsg && (
            <p className="mt-2 text-xs text-[#3ee6c4] font-semibold">{installSuccessMsg}</p>
          )}
        </div>

        {/* Platform Switcher Tabs */}
        <div className="mt-5">
          <div className="text-xs font-bold opacity-75 mb-2">
            Operatsion tizimni tanlang (sizniki avtomatik belgilangan):
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            {PLATFORM_CARDS.map((item) => {
              const isSelected = item.id === activeCard.id;
              const isDetected = item.id === detectedCardId;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(item.id);
                    setDownloadError(null);
                  }}
                  className={`relative px-2.5 py-2.5 rounded-xl text-xs font-display font-bold transition-all flex flex-col items-center gap-1 cursor-pointer border ${
                    isSelected
                      ? 'bg-gradient-to-r from-[#ff6b86] to-[#ff8a3d] text-[#0a0912] border-[#ffa3b5] shadow-lg'
                      : 'aurora-surface-2 hover:border-[#ff8a3d]/60'
                  }`}
                >
                  {isDetected && (
                    <span
                      className={`text-[9px] px-1.5 py-0.5 rounded-md font-mono font-bold ${
                        isSelected
                          ? 'bg-[#0a0912]/20 text-[#0a0912]'
                          : 'bg-[#3ee6c4]/20 text-[#3ee6c4]'
                      }`}
                    >
                      SIZNIKI
                    </span>
                  )}
                  <div className="flex items-center gap-1.5">
                    {renderPlatformIcon(item.id)}
                    <span>{item.id === 'macos' ? 'macOS' : item.id === 'ios' ? 'iOS' : item.id.charAt(0).toUpperCase() + item.id.slice(1)}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Selected OS Package Details & Download Action */}
        <div className="mt-4 p-4 sm:p-5 rounded-2xl aurora-surface-2 border border-white/10 space-y-3.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-display text-base sm:text-lg font-bold">
                  {activeCard.title}
                </h3>
                <span className="text-[11px] font-mono px-2 py-0.5 rounded-lg bg-[#ffd23f]/15 text-[#ffd23f] border border-[#ffd23f]/30">
                  {activeCard.badge}
                </span>
              </div>
              <p className="text-xs opacity-75 mt-0.5">{activeCard.subtitle}</p>
            </div>

            {activeCard.downloadKey && (
              <button
                type="button"
                disabled={downloadingKey !== null}
                onClick={() =>
                  handleDownloadPackage(activeCard.downloadKey!, activeCard.fileName)
                }
                className="duo-btn duo-btn-coral text-xs sm:text-sm !px-4 !py-2.5 shrink-0 disabled:opacity-60"
              >
                {downloadingKey === activeCard.downloadKey ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Tayyorlanmoqda...</span>
                  </>
                ) : (
                  <>
                    <Download className="w-4 h-4" />
                    <span>Yuklab olish ({activeCard.id === 'linux' ? '.tar.gz' : '.zip'})</span>
                  </>
                )}
              </button>
            )}
          </div>

          <ul className="space-y-1.5 text-xs sm:text-sm opacity-90">
            {activeCard.highlights.map((h, i) => (
              <li key={i} className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#3ee6c4] shrink-0 mt-0.5" />
                <span>{h}</span>
              </li>
            ))}
          </ul>

          <div className="p-3 rounded-xl bg-black/25 border border-white/10 text-xs leading-relaxed">
            <span className="font-bold text-[#ffd23f]">Ishga tushirish tartibi: </span>
            <span className="opacity-90 font-mono text-[11px] sm:text-xs">
              {activeCard.installHint}
            </span>
          </div>

          {downloadError && (
            <div className="p-3 rounded-xl bg-[#ff4d6d]/15 border border-[#ff4d6d]/40 text-xs text-[#ff6b86] flex items-center gap-2 font-semibold">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{downloadError}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
