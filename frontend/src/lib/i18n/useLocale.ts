"use client";

import { useCallback, useSyncExternalStore } from "react";
import { DEFAULT_LOCALE, isLocale, LOCALE_STORAGE_KEY, messages, type Locale, type Messages } from "./index";

function readLocale(): Locale {
  const lang = document.documentElement.lang;
  return isLocale(lang) ? lang : DEFAULT_LOCALE;
}

function subscribe(onChange: () => void): () => void {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
  return () => observer.disconnect();
}

/**
 * Current locale, read from <html lang> (set before paint by BOOT_SCRIPT),
 * its dictionary, and a setter that saves the choice and updates `lang`.
 * The server renders English; the client switches right after hydration.
 */
export function useLocale(): { locale: Locale; t: Messages; setLocale: (locale: Locale) => void } {
  const locale = useSyncExternalStore(subscribe, readLocale, () => DEFAULT_LOCALE);
  const setLocale = useCallback((next: Locale) => {
    try {
      localStorage.setItem(LOCALE_STORAGE_KEY, next);
    } catch {
      // Storage blocked: the choice still applies to this page view.
    }
    document.documentElement.lang = next;
  }, []);
  return { locale, t: messages[locale], setLocale };
}
