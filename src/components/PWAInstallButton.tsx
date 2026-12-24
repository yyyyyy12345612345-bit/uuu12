"use client";

import React, { useEffect, useState } from "react";
import { Download } from "lucide-react";

export function PWAInstallButton() {
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [isStandalone, setIsStandalone] = useState(false);

  useEffect(() => {
    const isCapacitor = (window as any).Capacitor !== undefined;
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as any).standalone ||
      isCapacitor;
    setIsStandalone(standalone);
    if (standalone) setIsInstalled(true);

    const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) && !(window as any).MSStream;
    setIsIOS(ios);

    if ((window as any).__deferredPWAInstallPrompt) {
      setDeferredPrompt((window as any).__deferredPWAInstallPrompt);
    }

    const handleBeforeInstall = (e: any) => {
      try {
        e.preventDefault();
        (window as any).__deferredPWAInstallPrompt = e;
        setDeferredPrompt(e);
      } catch (error) {
        console.error("[PWAInstallButton] Error handling beforeinstallprompt:", error);
      }
    };

    const handlePromptAvailable = () => {
      if ((window as any).__deferredPWAInstallPrompt) {
        setDeferredPrompt((window as any).__deferredPWAInstallPrompt);
      }
    };

    const handleInstalled = () => {
      try {
        setIsInstalled(true);
        setDeferredPrompt(null);
        (window as any).__deferredPWAInstallPrompt = null;
        // @ts-ignore
        window.gtag?.("event", "app_installed_final_success");
      } catch (error) {
        console.error("[PWAInstallButton] Error in handleInstalled:", error);
      }
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    window.addEventListener("pwa-prompt-available", handlePromptAvailable);
    window.addEventListener("appinstalled", handleInstalled);
    window.addEventListener("pwa-installed", handleInstalled);

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      window.removeEventListener("pwa-prompt-available", handlePromptAvailable);
      window.removeEventListener("appinstalled", handleInstalled);
      window.removeEventListener("pwa-installed", handleInstalled);
    };
  }, []);

  const handleInstallClick = async () => {
    try {
      // @ts-ignore
      window.gtag?.("event", "pwa_install_button_click", {
        is_ios: isIOS,
        is_standalone: isStandalone,
      });

      const promptEvent = deferredPrompt || (window as any).__deferredPWAInstallPrompt;
      if (promptEvent) {
        await promptEvent.prompt();
        const { outcome } = await promptEvent.userChoice;

        // @ts-ignore
        window.gtag?.("event", "pwa_prompt_result", { outcome });

        if (outcome === "accepted") {
          setIsInstalled(true);
        }
        setDeferredPrompt(null);
        (window as any).__deferredPWAInstallPrompt = null;
        return;
      }

      window.location.assign("/download/");
    } catch (error) {
      console.error("[PWAInstallButton] Error in handleInstallClick:", error);
      window.location.assign("/download/");
    }
  };

  if (isInstalled || isStandalone) return null;

  return (
    <>
      <button
        type="button"
        onClick={handleInstallClick}
        className="group relative flex items-center gap-2 bg-primary/10 hover:bg-primary text-primary hover:text-primary-foreground border border-primary/20 hover:border-primary px-5 py-2.5 rounded-2xl transition-all duration-500 shadow-xl overflow-hidden cursor-pointer"
      >
        <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent -translate-x-full group-hover:animate-shimmer" />
        <Download className="w-4 h-4 group-hover:scale-110 transition-transform" />
        <span className="font-bold text-xs font-arabic">تثبيت التطبيق</span>
      </button>

      <style jsx>{`
        @keyframes shimmer {
          100% { transform: translateX(100%); }
        }
        .animate-shimmer {
          animation: shimmer 2s infinite;
        }
      `}</style>
    </>
  );
}
