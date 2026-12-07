"use client";

import type { ReactNode } from "react";
import { AssistenteFlutuante } from "@/components/ajuda/assistente-flutuante";
import { PwaBootstrap } from "@/components/pwa-bootstrap";
import { ToastProvider } from "@/components/toast";
import { AgendarAtendimentoProvider } from "@/context/agendar-atendimento-context";
import { AuthProvider } from "@/context/auth-context";
import { ContaProfileProvider } from "@/context/conta-profile-context";
import { CadastrosProvider } from "@/hooks/use-cadastros";

export function Providers({ children }: { children: ReactNode }) {
  return (
    <AuthProvider>
      <CadastrosProvider>
        <ToastProvider>
          <ContaProfileProvider>
            <AgendarAtendimentoProvider>
              <PwaBootstrap />
              {children}
              <AssistenteFlutuante />
            </AgendarAtendimentoProvider>
          </ContaProfileProvider>
        </ToastProvider>
      </CadastrosProvider>
    </AuthProvider>
  );
}
