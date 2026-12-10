"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { Cadastros } from "@/data/catalogo";
import { useAuth } from "@/context/auth-context";
import {
  fetchModuloDadosOperacionais,
  fetchReferenciasOperacionais,
  type ModuloDadosOperacionais,
} from "@/lib/client/dados-operacionais-fetch";

export const cadastrosVazios: Cadastros = {
  condominios: [],
  cargos: [],
  usuarios: [],
  unidades: [],
  responsaveis: [],
  vinculos: [],
  debitos: [],
  atendimentos: [],
  propostasNegociacao: [],
  encaminhamentosJuridicos: [],
  documentosJuridicos: [],
  parcelasAcordo: [],
  pagamentosAcordo: [],
  atribuicoesCobranca: [],
  importacoes: [],
  auditoria: [],
  notificacoesInternas: [],
  notificacaoFalhas: [],
};

type CadastrosContextValue = {
  cadastros: Cadastros;
  /** Referência de escopo (condomínios, unidades, atribuições) pronta. */
  loading: boolean;
  error: string | null;
  modulosCarregados: ReadonlySet<ModuloDadosOperacionais>;
  moduloCarregando: (modulo: ModuloDadosOperacionais) => boolean;
  /** Recarrega referências e todos os módulos já carregados nesta sessão. */
  refetch: () => Promise<void>;
  /** Atualiza só condomínios, unidades e atribuições (sem módulos pesados). */
  refetchReferencias: () => Promise<void>;
  /** Recarrega apenas os módulos informados (evita baixar o catálogo inteiro de novo). */
  refetchModulos: (modulos: ModuloDadosOperacionais[]) => Promise<void>;
  ensureModulo: (modulo: ModuloDadosOperacionais) => Promise<void>;
  ensureModulos: (modulos: ModuloDadosOperacionais[]) => Promise<void>;
};

const CadastrosContext = createContext<CadastrosContextValue | null>(null);

function mesclarCadastros(base: Cadastros, parcial: Partial<Cadastros>): Cadastros {
  return { ...base, ...parcial };
}

export function CadastrosProvider({ children }: { children: ReactNode }) {
  const { user, loading: sessaoCarregando } = useAuth();
  const [cadastros, setCadastros] = useState<Cadastros>(cadastrosVazios);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [modulosCarregados, setModulosCarregados] = useState<Set<ModuloDadosOperacionais>>(() => new Set());
  const [modulosEmCarga, setModulosEmCarga] = useState<Set<ModuloDadosOperacionais>>(() => new Set());
  const referenciasEmAndamento = useRef<Promise<void> | null>(null);
  const modulosEmAndamento = useRef<Map<ModuloDadosOperacionais, Promise<void>>>(new Map());
  const modulosCarregadosRef = useRef<Set<ModuloDadosOperacionais>>(new Set());

  const carregarReferencias = useCallback(async () => {
    if (!user?.userId) {
      setCadastros(cadastrosVazios);
      setModulosCarregados(new Set());
      modulosCarregadosRef.current = new Set();
      setError(null);
      setLoading(false);
      return;
    }
    if (referenciasEmAndamento.current) {
      await referenciasEmAndamento.current;
      return;
    }
    setError(null);
    const promessa = (async () => {
      try {
        const parcial = await fetchReferenciasOperacionais();
        setCadastros((atual) => mesclarCadastros(atual, parcial));
      } catch {
        setError("Não foi possível carregar os dados de referência.");
      } finally {
        setLoading(false);
      }
    })();
    referenciasEmAndamento.current = promessa;
    try {
      await promessa;
    } finally {
      if (referenciasEmAndamento.current === promessa) {
        referenciasEmAndamento.current = null;
      }
    }
  }, [user?.userId]);

  const ensureModulo = useCallback(
    async (modulo: ModuloDadosOperacionais) => {
      if (!user?.userId) return;
      if (modulosCarregadosRef.current.has(modulo)) return;
      const existente = modulosEmAndamento.current.get(modulo);
      if (existente) {
        await existente;
        return;
      }
      setModulosEmCarga((prev) => new Set(prev).add(modulo));
      const promessa = (async () => {
        try {
          const parcial = await fetchModuloDadosOperacionais(modulo);
          setCadastros((atual) => mesclarCadastros(atual, parcial));
          modulosCarregadosRef.current.add(modulo);
          setModulosCarregados(new Set(modulosCarregadosRef.current));
        } catch {
          setError(`Não foi possível carregar o módulo "${modulo}".`);
        } finally {
          setModulosEmCarga((prev) => {
            const next = new Set(prev);
            next.delete(modulo);
            return next;
          });
        }
      })();
      modulosEmAndamento.current.set(modulo, promessa);
      try {
        await promessa;
      } finally {
        if (modulosEmAndamento.current.get(modulo) === promessa) {
          modulosEmAndamento.current.delete(modulo);
        }
      }
    },
    [user?.userId],
  );

  const ensureModulos = useCallback(
    async (modulos: ModuloDadosOperacionais[]) => {
      await Promise.all(modulos.map((modulo) => ensureModulo(modulo)));
    },
    [ensureModulo],
  );

  const refetchReferencias = useCallback(async () => {
    if (!user?.userId) return;
    await carregarReferencias();
  }, [carregarReferencias, user?.userId]);

  const refetchModulos = useCallback(
    async (modulos: ModuloDadosOperacionais[]) => {
      if (!user?.userId || modulos.length === 0) return;
      await Promise.all(
        modulos.map(async (modulo) => {
          const parcial = await fetchModuloDadosOperacionais(modulo);
          setCadastros((atual) => mesclarCadastros(atual, parcial));
          modulosCarregadosRef.current.add(modulo);
        }),
      );
      setModulosCarregados(new Set(modulosCarregadosRef.current));
    },
    [user?.userId],
  );

  const refetch = useCallback(async () => {
    if (!user?.userId) return;
    const modulos = [...modulosCarregadosRef.current];
    modulosCarregadosRef.current = new Set();
    setModulosCarregados(new Set());
    modulosEmAndamento.current.clear();
    await carregarReferencias();
    await Promise.all(
      modulos.map(async (modulo) => {
        const parcial = await fetchModuloDadosOperacionais(modulo);
        setCadastros((atual) => mesclarCadastros(atual, parcial));
        modulosCarregadosRef.current.add(modulo);
      }),
    );
    setModulosCarregados(new Set(modulosCarregadosRef.current));
  }, [carregarReferencias, user?.userId]);

  useEffect(() => {
    if (sessaoCarregando) return;
    void carregarReferencias();
  }, [carregarReferencias, sessaoCarregando]);

  const moduloCarregando = useCallback(
    (modulo: ModuloDadosOperacionais) => modulosEmCarga.has(modulo),
    [modulosEmCarga],
  );

  const value = useMemo(
    () => ({
      cadastros,
      loading,
      error,
      modulosCarregados,
      moduloCarregando,
      refetch,
      refetchReferencias,
      refetchModulos,
      ensureModulo,
      ensureModulos,
    }),
    [
      cadastros,
      loading,
      error,
      modulosCarregados,
      moduloCarregando,
      refetch,
      refetchReferencias,
      refetchModulos,
      ensureModulo,
      ensureModulos,
    ],
  );

  return <CadastrosContext.Provider value={value}>{children}</CadastrosContext.Provider>;
}

/**
 * Snapshot em memória para helpers de domínio (`escopoCondominios`, etc.).
 * Dados pesados entram via `ensureModulo` / carregamento por rota — não há `/api/catalog`.
 */
export function useCadastros(): Cadastros {
  const ctx = useContext(CadastrosContext);
  if (!ctx) {
    throw new Error("useCadastros deve ser usado dentro de CadastrosProvider.");
  }
  return ctx.cadastros;
}

export function useCadastrosStatus() {
  const ctx = useContext(CadastrosContext);
  if (!ctx) {
    throw new Error("useCadastrosStatus deve ser usado dentro de CadastrosProvider.");
  }
  return ctx;
}

/** Fora do provider (ex.: design-system) — retorna `null`. */
export function useCadastrosContextOptional() {
  return useContext(CadastrosContext);
}