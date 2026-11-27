"use client";

import React, { createContext, useContext, useEffect, useState, useCallback } from "react";

type Theme = "dark" | "light";

interface ThemeContextType {
  theme: Theme;
  setTheme: (next: Theme) => void;
  toggleTheme: () => void;
  bakhoorEnabled: boolean;
  toggleBakhoor: () => void;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

function applyThemeToDOM(nextTheme: Theme) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  if (nextTheme === "dark") {
    root.classList.add("dark");
    root.classList.remove("light");
    root.dataset.theme = "dark";
    root.style.colorScheme = "dark";
  } else {
    root.classList.remove("dark");
    root.classList.add("light");
    root.dataset.theme = "light";
    root.style.colorScheme = "light";
  }

  // Keep mobile browser status bar / PWA theme-color synced with active theme
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute("content", nextTheme === "dark" ? "#0A0D0B" : "#F8F6F1");
  }
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<Theme>("dark");
  const [bakhoorEnabled, setBakhoorEnabled] = useState<boolean>(true);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    let initial: Theme = "dark";
    try {
      const stored = localStorage.getItem("app-theme");
      if (stored === "light" || stored === "dark") {
        initial = stored;
      } else {
        // Respect pre-applied class from head inline script or OS preference
        initial = document.documentElement.classList.contains("dark") ? "dark" : "light";
      }
      const storedBakhoor = localStorage.getItem("yaqeen-bakhoor-ambient");
      if (storedBakhoor === "off") setBakhoorEnabled(false);
    } catch {
      initial = "dark";
    }

    setThemeState(initial);
    applyThemeToDOM(initial);
    setMounted(true);

    // Cross-tab theme sync
    const onStorage = (e: StorageEvent) => {
      if (e.key === "app-theme" && (e.newValue === "dark" || e.newValue === "light")) {
        setThemeState(e.newValue);
        applyThemeToDOM(e.newValue);
      }
      if (e.key === "yaqeen-bakhoor-ambient") {
        setBakhoorEnabled(e.newValue !== "off");
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  useEffect(() => {
    if (!mounted) return;
    try {
      localStorage.setItem("app-theme", theme);
      // Also mirror for legacy /download page key so all pages stay in sync
      localStorage.setItem("yaqeen_dl_theme", theme);
    } catch {}
    applyThemeToDOM(theme);
  }, [theme, mounted]);

  const setTheme = useCallback((next: Theme) => {
    setThemeState(next);
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => (prev === "dark" ? "light" : "dark"));
  }, []);

  const toggleBakhoor = useCallback(() => {
    setBakhoorEnabled((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("yaqeen-bakhoor-ambient", next ? "on" : "off");
      } catch {}
      return next;
    });
  }, []);

  return (
    <ThemeContext.Provider value={{ theme, setTheme, toggleTheme, bakhoorEnabled, toggleBakhoor }}>
      {children}
    </ThemeContext.Provider>
  );
}

export const useTheme = () => {
  const context = useContext(ThemeContext);
  if (!context) throw new Error("useTheme must be used within ThemeProvider");
  return context;
};
