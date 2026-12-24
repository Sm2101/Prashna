/**
 * Centralized app version & copyright metadata.
 * Bump APP_VERSION on every major update:
 * - v1.0.0: Initial Prashna release (Daily practice, PYQ Archive, Analytics, Notebook)
 * - v1.5.0: Installable PWA, multi-theme mode, Leaderboard, and Help tab
 * - v2.0.0: 13-feature upgrade (KaTeX math, Community votes/Best Solution, Admin Inbox, Offline Pack, PDF sheet)
 * - v2.1.0: Dark/Midnight contrast overhaul, LaTeX sanitizer, and minimal-thinking fast start
 * - v2.2.0: Android PWA launch stability fix & global credit/version/copyright footer
 * - v2.3.0: NTA-style CBT Exam Simulator & 10-year paper presets in Tests tab
 * - v2.3.1: Exact full-length CBT blueprints (75Q JEE Main, 180Q NEET 720M, 150Q CUET) & 3-exit fullscreen lock
 * - v2.4.0: Vector SVG diagrams (ray optics, graphs, FBDs, cis/trans structures) & true exam-caliber rigor
 * - v2.5.0: Guided 6-step Practice wizard, Firestore cloud paperBank directory, animated StudyLoader, Profile tab, 8 themes, redesigned Overview & Smart Analytics
 */
export const APP_VERSION = 'v2.5.0';
export const APP_CREATED_YEAR = 2026;
export const APP_CREDIT_TEXT = 'Made with ❣️ by SUMIT in INDIA';

/**
 * Direct download URL for the signed Android APK (e.g. from GitHub Releases or '/prashna.apk').
 * Leave empty to show browser PWA install instructions only.
 */
export const ANDROID_APK_URL =
  'https://github.com/Sm2101/Prashna/releases/download/v2.2.0/Prashna.apk';

export function getCopyrightLabel(now: Date = new Date()): string {
  const currentYear = now.getFullYear();
  if (currentYear <= APP_CREATED_YEAR) {
    return `© ${APP_CREATED_YEAR} Prashna`;
  }
  return `© ${APP_CREATED_YEAR}–${currentYear} Prashna`;
}
