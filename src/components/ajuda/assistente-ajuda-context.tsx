"use client";

import { createContext, useContext } from "react";

export type AssistenteAjudaContextValue = {
  disponivel: boolean;
  aberto: boolean;
  setAberto: (aberto: boolean) => void;
  toggleAssistente: () => void;
};

export const AssistenteAjudaContext = createContext<AssistenteAjudaContextValue | null>(null);

/** Abre/fecha o assistente (ex.: botão no header mobile). Fora do provider retorna `null`. */
export function useAssistenteAjudaOpcional() {
  return useContext(AssistenteAjudaContext);
}