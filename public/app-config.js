// DevMaster Academy runtime config.
// On the live web origin this stays empty (same-origin /api/* calls).
// Inside downloaded offline desktop/mobile packages this is injected with the live server URL
// so cloud database sync and AI mentor connect seamlessly when internet is available.
window.__DEVMASTER_SERVER_URL__ = window.__DEVMASTER_SERVER_URL__ || '';
window.__DEVMASTER_OFFLINE_PACKAGE__ = window.__DEVMASTER_OFFLINE_PACKAGE__ || false;
