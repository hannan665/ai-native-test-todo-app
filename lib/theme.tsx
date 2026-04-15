"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useSyncExternalStore,
} from "react";

type Theme = "light" | "dark" | "system";

interface ThemeContextValue {
  theme: Theme;
  setTheme: (t: Theme) => void;
  resolved: "light" | "dark";
  mounted: boolean;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme must be used inside <ThemeProvider>");
  return ctx;
}

function applyDomTheme(resolved: "light" | "dark") {
  const root = document.documentElement;
  root.classList.toggle("dark", resolved === "dark");
  root.style.colorScheme = resolved;
}

// ─── Theme store (localStorage) — via useSyncExternalStore for SSR-safety ───
const THEME_KEY = "theme";
const listeners = new Set<() => void>();

function subscribeStore(cb: () => void) {
  listeners.add(cb);
  const onStorage = (e: StorageEvent) => {
    if (e.key === THEME_KEY) cb();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", onStorage);
  };
}

function getThemeSnapshot(): Theme {
  const v = localStorage.getItem(THEME_KEY);
  return v === "light" || v === "dark" || v === "system" ? v : "system";
}

function getServerSnapshot(): Theme {
  return "system";
}

function writeTheme(t: Theme) {
  localStorage.setItem(THEME_KEY, t);
  listeners.forEach((cb) => cb());
}

// ─── Media-query store for system preference ────────────────────────────────
function subscribeMql(cb: () => void) {
  const mql = window.matchMedia("(prefers-color-scheme: dark)");
  mql.addEventListener("change", cb);
  return () => mql.removeEventListener("change", cb);
}

function getMqlSnapshot(): "light" | "dark" {
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function getMqlServerSnapshot(): "light" | "dark" {
  return "light";
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const theme = useSyncExternalStore(subscribeStore, getThemeSnapshot, getServerSnapshot);
  const systemResolved = useSyncExternalStore(subscribeMql, getMqlSnapshot, getMqlServerSnapshot);
  const resolved: "light" | "dark" = theme === "system" ? systemResolved : theme;

  // After mount, the pre-paint script has already applied the correct class.
  // Here we just keep the DOM in sync if the user changes the setting at
  // runtime — legitimate "sync React state → external system" per the rule.
  useEffect(() => {
    applyDomTheme(resolved);
  }, [resolved]);

  const setTheme = useCallback((t: Theme) => writeTheme(t), []);
  const mounted = typeof window !== "undefined";

  const value = useMemo<ThemeContextValue>(
    () => ({ theme, setTheme, resolved, mounted }),
    [theme, setTheme, resolved, mounted]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function ThemeToggle() {
  const { theme, setTheme } = useTheme();
  const next: Record<Theme, Theme> = { light: "dark", dark: "system", system: "light" };
  const label = { light: "☀️ Light", dark: "🌙 Dark", system: "🖥 System" }[theme];
  return (
    <button
      type="button"
      onClick={() => setTheme(next[theme])}
      suppressHydrationWarning
      className="text-xs px-2 py-1 rounded border border-gray-300 dark:border-gray-700 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
      aria-label={`Switch theme (currently ${theme})`}
    >
      {label}
    </button>
  );
}
