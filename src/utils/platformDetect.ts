export type DetectedOS = 'windows' | 'macos' | 'linux' | 'android' | 'ios' | 'unknown';
export type DeviceFormFactor = 'mobile' | 'tablet' | 'desktop';

export interface PlatformInfo {
  os: DetectedOS;
  osLabel: string;
  osShort: string;
  packageFormat: string;
  downloadPlatformKey: 'windows' | 'macos' | 'linux' | 'android';
  deviceType: DeviceFormFactor;
  deviceLabel: string;
  isStandalone: boolean;
  isOfflinePackage: boolean;
  isTouch: boolean;
  screenWidth: number;
  screenHeight: number;
}

declare global {
  interface Window {
    __DEVMASTER_SERVER_URL__?: string;
    __DEVMASTER_OFFLINE_PACKAGE__?: boolean;
  }
}

export function getRemoteServerBaseUrl(): string {
  if (typeof window === 'undefined') return '';
  const configured = window.__DEVMASTER_SERVER_URL__;
  if (typeof configured === 'string' && configured.trim()) {
    return configured.trim().replace(/\/+$/, '');
  }
  return '';
}

export function getApiUrl(path: string): string {
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  const base = getRemoteServerBaseUrl();
  return base ? `${base}${cleanPath}` : cleanPath;
}

export function isRunningOfflinePackage(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean(window.__DEVMASTER_OFFLINE_PACKAGE__ || getRemoteServerBaseUrl());
}

export function detectOS(): DetectedOS {
  if (typeof navigator === 'undefined') return 'unknown';

  const uaDataPlatform = (navigator as unknown as { userAgentData?: { platform?: string } })
    .userAgentData?.platform?.toLowerCase();
  const ua = (navigator.userAgent || '').toLowerCase();
  const platform = (navigator.platform || '').toLowerCase();
  const maxTouch = navigator.maxTouchPoints || 0;

  if (/android/.test(ua) || uaDataPlatform === 'android') {
    return 'android';
  }

  if (
    /iphone|ipad|ipod/.test(ua) ||
    (platform === 'macintel' && maxTouch > 1) ||
    uaDataPlatform === 'ios'
  ) {
    return 'ios';
  }

  if (
    uaDataPlatform === 'windows' ||
    /win32|win64|windows|wow64/.test(platform) ||
    /windows/.test(ua)
  ) {
    return 'windows';
  }

  if (
    uaDataPlatform === 'macos' ||
    /macintel|macppc|mac68k|macintosh|mac os x/.test(platform) ||
    /mac os x|macintosh/.test(ua)
  ) {
    return 'macos';
  }

  if (
    uaDataPlatform === 'linux' ||
    uaDataPlatform === 'chrome os' ||
    /linux|x11|ubuntu|debian|fedora|arch|manjaro|mint|opensuse|centos|rhel|kali|cros/.test(ua) ||
    /linux/.test(platform)
  ) {
    return 'linux';
  }

  return 'unknown';
}

export function detectDeviceFormFactor(width?: number): DeviceFormFactor {
  const w = width ?? (typeof window !== 'undefined' ? window.innerWidth : 1280);
  if (w < 640) return 'mobile';
  if (w < 1024) return 'tablet';
  return 'desktop';
}

export function isStandaloneDisplay(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: minimal-ui)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

export function detectPlatform(): PlatformInfo {
  const os = detectOS();
  const screenWidth = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const screenHeight = typeof window !== 'undefined' ? window.innerHeight : 800;
  const deviceType = detectDeviceFormFactor(screenWidth);
  const isTouch =
    typeof window !== 'undefined' &&
    ('ontouchstart' in window || (navigator.maxTouchPoints || 0) > 0);

  const metaMap: Record<
    DetectedOS,
    {
      osLabel: string;
      osShort: string;
      packageFormat: string;
      downloadPlatformKey: 'windows' | 'macos' | 'linux' | 'android';
    }
  > = {
    windows: {
      osLabel: 'Windows (10 / 11)',
      osShort: 'Windows',
      packageFormat: 'EXE / Oflayn Ilova (.zip)',
      downloadPlatformKey: 'windows',
    },
    macos: {
      osLabel: 'macOS (Apple Silicon & Intel)',
      osShort: 'macOS',
      packageFormat: 'DevMaster.app (.zip)',
      downloadPlatformKey: 'macos',
    },
    linux: {
      osLabel: 'Linux (Barcha distributivlar)',
      osShort: 'Linux',
      packageFormat: 'Universal Linux (.tar.gz)',
      downloadPlatformKey: 'linux',
    },
    android: {
      osLabel: 'Android (Telefon / Planshet)',
      osShort: 'Android',
      packageFormat: 'Ilova / APK Kit',
      downloadPlatformKey: 'android',
    },
    ios: {
      osLabel: 'iOS / iPadOS (iPhone & iPad)',
      osShort: 'iOS',
      packageFormat: 'Safari Ilova (Oflayn)',
      downloadPlatformKey: 'android',
    },
    unknown: {
      osLabel: 'Universal Qurilma',
      osShort: 'Universal',
      packageFormat: 'Oflayn Ilova',
      downloadPlatformKey: 'linux',
    },
  };

  const deviceLabels: Record<DeviceFormFactor, string> = {
    mobile: 'Telefon',
    tablet: 'Planshet',
    desktop: 'Kompyuter',
  };

  const m = metaMap[os];
  return {
    os,
    osLabel: m.osLabel,
    osShort: m.osShort,
    packageFormat: m.packageFormat,
    downloadPlatformKey: m.downloadPlatformKey,
    deviceType,
    deviceLabel: deviceLabels[deviceType],
    isStandalone: isStandaloneDisplay(),
    isOfflinePackage: isRunningOfflinePackage(),
    isTouch,
    screenWidth,
    screenHeight,
  };
}
