"use client";

import React, { useEffect, useState } from "react";
import { Download, Check, Share } from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

interface InstallPwaButtonProps {
  manifestPath: string;
  appName: string;
}

export const InstallPwaButton: React.FC<InstallPwaButtonProps> = ({
  manifestPath,
  appName,
}) => {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [showIosGuide, setShowIosGuide] = useState(false);
  const [isIos, setIsIos] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;

    // 1. Lier dynamiquement le manifeste dédié à cette application mobile (Cellco ou Membre)
    let link = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
    if (!link) {
      link = document.createElement("link");
      link.rel = "manifest";
      document.head.appendChild(link);
    }
    link.href = manifestPath;

    // 2. Enregistrer le Service Worker pour activer l'installation native PWA
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch((err) => {
        console.warn("Service Worker registration skipped:", err);
      });
    }

    // 3. Détecter si l'app est déjà installée (mode standalone)
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as any).standalone === true;
    setIsInstalled(standalone);

    const ua = window.navigator.userAgent.toLowerCase();
    setIsIos(/iphone|ipad|ipod/.test(ua));

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    window.addEventListener("appinstalled", handleAppInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      window.removeEventListener("appinstalled", handleAppInstalled);
    };
  }, [manifestPath]);

  const handleInstallClick = async () => {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === "accepted") {
        setIsInstalled(true);
      }
      setDeferredPrompt(null);
      return;
    }
    setShowIosGuide((prev) => !prev);
  };

  if (isInstalled) {
    return (
      <span
        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-500/20 text-emerald-200 text-[10px] font-semibold"
        title={`${appName} est installée`}
      >
        <Check className="w-3 h-3" />
        Installée
      </span>
    );
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={handleInstallClick}
        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 text-[11px] font-bold transition-colors shadow-xs"
        title={`Installer ${appName} sur votre téléphone`}
      >
        <Download className="w-3.5 h-3.5" />
        <span className="hidden xs:inline">Installer</span>
      </button>

      {showIosGuide && (
        <div className="absolute right-0 mt-2 w-64 rounded-2xl bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-700 p-3 shadow-xl text-left text-xs text-gray-700 dark:text-slate-200 z-50">
          <p className="font-bold text-gray-900 dark:text-white mb-1 flex items-center gap-1.5">
            <Share className="w-3.5 h-3.5 text-blue-600" />
            Installer {appName}
          </p>
          {isIos ? (
            <p className="text-[11px] leading-relaxed">
              Dans Safari, appuyez sur <strong>Partager</strong> puis sur{" "}
              <strong>« Sur l&apos;écran d&apos;accueil »</strong>.
            </p>
          ) : (
            <p className="text-[11px] leading-relaxed">
              Ouvrez le menu <strong>⋮</strong> de Chrome puis appuyez sur{" "}
              <strong>« Installer l&apos;application »</strong> ou{" "}
              <strong>« Ajouter à l&apos;écran d&apos;accueil »</strong>.
            </p>
          )}
        </div>
      )}
    </div>
  );
};
