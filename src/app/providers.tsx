"use client";

import type { ReactNode } from "react";
import { AssistenteFlutuante } from "@/components/ajuda/assistente-flutuante";
import { PwaBootstrap } from "@/components/layout/pwa-bootstrap";
import { ToastProvider } from "@/components/ui/toast";
import { AgendarAtendimentoProvider } from "@/context/agendar-atendimento-context";
import { AuthProvider } from "@/context/auth-context";
import { ContaProfileProvider } from "@/context/conta-profile-context";
import { CadastrosProvider } from "@/context/cadastros-context";
import { NotificacoesProvider } from "@/context/notificacoes-context";
import { DadosOperacionaisRota } from "@/components/layout/dados-operacionais-rota";

export function Providers({ children }: { children: ReactNode }) {
  return (
    <AuthProvider>
      <NotificacoesProvider>
        <CadastrosProvider>
          <DadosOperacionaisRota />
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
      </NotificacoesProvider>
    </AuthProvider>
  );
}
