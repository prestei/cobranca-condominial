"use client";

import { useCallback, useEffect, useState } from "react";
import { useToast } from "@/components/ui/toast";
import {
  clearDeferredInstallPrompt,
  ensureInstallPromptListener,
  getDeferredInstallPrompt,
  subscribeInstallPrompt,
  waitForInstallPrompt,
} from "@/shared/lib/pwa/install-prompt-store";
import { registerPwaServiceWorker } from "@/shared/lib/pwa/register-service-worker";

function isStandaloneDisplayMode() {
  if (typeof window === "undefined") return false;
  const nav = navigator as Navigator & { standalone?: boolean };
  return window.matchMedia("(display-mode: standalone)").matches || nav.standalone === true;
}

function isIosNotInStandalone() {
  if (typeof navigator === "undefined") return false;
  if (isStandaloneDisplayMode()) return false;
  return /iphone|ipad|ipod/i.test(navigator.userAgent);
}

function browserSuportaInstalacaoPwa() {
  if (typeof window === "undefined") return false;
  return "onbeforeinstallprompt" in window;
}

/** Captura o prompt de instalação PWA no menu do usuário. */
export function usePwaInstall() {
  const { toast } = useToast();
  const [canInstall, setCanInstall] = useState(false);
  const [isInstalled, setIsInstalled] = useState(false);
  const [iosShortcutHint, setIosShortcutHint] = useState(false);
  const [isPreparingInstall, setIsPreparingInstall] = useState(false);

  useEffect(() => {
    ensureInstallPromptListener();
    setIsInstalled(isStandaloneDisplayMode());
    setIosShortcutHint(isIosNotInStandalone());
    setCanInstall(Boolean(getDeferredInstallPrompt()));

    const unsubscribe = subscribeInstallPrompt(() => {
      setCanInstall(Boolean(getDeferredInstallPrompt()));
    });

    const onAppInstalled = () => {
      setIsInstalled(true);
      setCanInstall(false);
    };

    const onDisplayModeChange = () => {
      setIsInstalled(isStandaloneDisplayMode());
      if (isStandaloneDisplayMode()) setCanInstall(false);
    };

    window.addEventListener("appinstalled", onAppInstalled);
    window.matchMedia("(display-mode: standalone)").addEventListener("change", onDisplayModeChange);

    return () => {
      unsubscribe();
      window.removeEventListener("appinstalled", onAppInstalled);
      window.matchMedia("(display-mode: standalone)").removeEventListener("change", onDisplayModeChange);
    };
  }, []);

  const install = useCallback(async () => {
    if (iosShortcutHint) {
      toast({
        title: "Atalho no iPhone ou iPad",
        description:
          'No Safari, toque em Compartilhar e escolha "Adicionar à Tela de Início". Depois abra pelo ícone na tela inicial.',
        variant: "info",
        duration: 12_000,
      });
      return false;
    }

    if (!browserSuportaInstalacaoPwa()) {
      toast({
        title: "Use Chrome ou Edge",
        description: "A instalação direta na área de trabalho funciona no Chrome ou no Edge para computador.",
        variant: "warning",
        duration: 10_000,
      });
      return false;
    }

    setIsPreparingInstall(true);
    try {
      await registerPwaServiceWorker();

      let prompt = getDeferredInstallPrompt() ?? (await waitForInstallPrompt(8_000));
      if (!prompt && !navigator.serviceWorker.controller) {
        sessionStorage.setItem("pwa-open-install-after-reload", "1");
        window.location.reload();
        return false;
      }

      prompt = prompt ?? (await waitForInstallPrompt(5_000));
      if (!prompt) {
        toast({
          title: "Preparando instalador",
          description:
            "O Chrome libera a instalação após alguns segundos de uso. Continue nesta página e toque em Instalar aplicativo novamente em instantes.",
          variant: "info",
          duration: 10_000,
        });
        return false;
      }

      await prompt.prompt();
      const { outcome } = await prompt.userChoice;
      if (outcome === "accepted") {
        clearDeferredInstallPrompt();
        setIsInstalled(true);
        setCanInstall(false);
        toast({
          title: "Aplicativo instalado",
          description: "O atalho foi criado na área de trabalho.",
          variant: "success",
        });
        return true;
      }

      return false;
    } finally {
      setIsPreparingInstall(false);
    }
  }, [iosShortcutHint, toast]);

  useEffect(() => {
    if (sessionStorage.getItem("pwa-open-install-after-reload") !== "1") return;
    sessionStorage.removeItem("pwa-open-install-after-reload");

    void (async () => {
      const prompt = getDeferredInstallPrompt() ?? (await waitForInstallPrompt(6_000));
      if (!prompt) return;

      await prompt.prompt();
      const { outcome } = await prompt.userChoice;
      if (outcome === "accepted") {
        clearDeferredInstallPrompt();
        setIsInstalled(true);
        setCanInstall(false);
        toast({
          title: "Aplicativo instalado",
          description: "O atalho foi criado na área de trabalho.",
          variant: "success",
        });
      }
    })();
  }, [toast]);

  const showInstallAction = !isInstalled;

  return {
    showInstallAction,
    isInstalled,
    canInstall,
    isPreparingInstall,
    install,
  };
}