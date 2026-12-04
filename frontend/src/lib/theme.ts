import { DEFAULT_LOCALE, LOCALE_STORAGE_KEY, LOCALES } from "./i18n/locale";

export type Theme = "light" | "dark";

export const THEME_STORAGE_KEY = "nexus-theme";

/** A valid stored choice wins; otherwise the system preference. */
export function resolveTheme(stored: string | null, prefersDark: boolean): Theme {
  if (stored === "light" || stored === "dark") return stored;
  return prefersDark ? "dark" : "light";
}

/**
 * Inline script for the first child of <head>. It runs before the first
 * paint and sets `data-theme` and `lang` on <html>, so a visitor never sees
 * the wrong theme or language flash. Plain ES5; every storage read is
 * guarded because localStorage can throw (privacy mode, blocked cookies).
 * The rules mirror `resolveTheme` and `resolveLocale` (unit tested).
 */
export const BOOT_SCRIPT = `(function(){var d=document.documentElement;function g(k){try{return localStorage.getItem(k)}catch(e){return null}}var t=g(${JSON.stringify(
  THEME_STORAGE_KEY,
)});if(t!=="light"&&t!=="dark"){var m=false;try{m=matchMedia("(prefers-color-scheme: dark)").matches}catch(e){}t=m?"dark":"light"}d.dataset.theme=t;var L=${JSON.stringify(
  LOCALES,
)},l=g(${JSON.stringify(LOCALE_STORAGE_KEY)});if(L.indexOf(l)<0){l=${JSON.stringify(
  DEFAULT_LOCALE,
)};var n=[];try{n=navigator.languages||[navigator.language]}catch(e){}for(var i=0;i<n.length;i++){var p=String(n[i]).split("-")[0].toLowerCase();if(L.indexOf(p)>=0){l=p;break}}}d.lang=l})();`;
