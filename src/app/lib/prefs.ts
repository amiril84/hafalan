import { useCallback, useEffect, useState } from "react";
import { DEFAULT_TAFSIR, isTafsirSource, type TafsirSourceId } from "../../shared/tafsir";

/** Preferensi tampilan per perangkat (localStorage), §10.3. */
export type ArabicSize = "S" | "M" | "L" | "XL";
export const ARABIC_SIZES: ArabicSize[] = ["S", "M", "L", "XL"];
export const ARABIC_PX: Record<ArabicSize, number> = { S: 24, M: 28, L: 34, XL: 40 };

export interface ViewPrefs {
  translation: boolean;
  latin: boolean;
  arabicSize: ArabicSize;
}

const KEY = "hafalanku:view";
const EVENT = "hafalanku:view-change";

function defaults(): ViewPrefs {
  const wide = typeof window !== "undefined" && window.matchMedia("(min-width: 640px)").matches;
  return { translation: true, latin: false, arabicSize: wide ? "L" : "M" };
}

export function readViewPrefs(): ViewPrefs {
  const d = defaults();
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<ViewPrefs>;
    return {
      translation: typeof raw.translation === "boolean" ? raw.translation : d.translation,
      latin: typeof raw.latin === "boolean" ? raw.latin : d.latin,
      arabicSize: ARABIC_SIZES.includes(raw.arabicSize as ArabicSize) ? (raw.arabicSize as ArabicSize) : d.arabicSize,
    };
  } catch {
    return d;
  }
}

/** Hook preferensi tampilan; perubahan disimpan dan disebarkan ke komponen lain. */
export function useViewPrefs(): [ViewPrefs, (patch: Partial<ViewPrefs>) => void] {
  const [prefs, setPrefs] = useState<ViewPrefs>(readViewPrefs);
  useEffect(() => {
    const on = () => setPrefs(readViewPrefs());
    window.addEventListener(EVENT, on);
    window.addEventListener("storage", on);
    return () => {
      window.removeEventListener(EVENT, on);
      window.removeEventListener("storage", on);
    };
  }, []);
  const update = useCallback((patch: Partial<ViewPrefs>) => {
    const next = { ...readViewPrefs(), ...patch };
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      /* abaikan */
    }
    setPrefs(next);
    window.dispatchEvent(new Event(EVENT));
  }, []);
  return [prefs, update];
}

/* Sumber tafsir terakhir dipilih (§4.7), per perangkat. */
const TAFSIR_KEY = "hafalanku:tafsir";

export function useTafsirSource(): [TafsirSourceId, (s: TafsirSourceId) => void] {
  const [source, setSource] = useState<TafsirSourceId>(() => {
    try {
      const v = localStorage.getItem(TAFSIR_KEY);
      return isTafsirSource(v) ? v : DEFAULT_TAFSIR;
    } catch {
      return DEFAULT_TAFSIR;
    }
  });
  const update = useCallback((s: TafsirSourceId) => {
    try {
      localStorage.setItem(TAFSIR_KEY, s);
    } catch {
      /* abaikan */
    }
    setSource(s);
  }, []);
  return [source, update];
}
