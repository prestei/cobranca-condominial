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
import type { Cadastros, PropostaNegociacao } from "@/data/catalogo";
import { useAuth } from "@/context/auth-context";
import {
  fetchModuloDadosOperacionais,
  fetchReferenciasOperacionais,
  type ModuloDadosOperacionais,
} from "@/lib/client/dados-operacionais-fetch";
import { mesclarIdentidadeSessaoNoCadastros } from "@/lib/client/cadastros-identidade-sessao";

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
  /** Atualiza a proposta em memória enquanto o servidor sincroniza (resposta imediata na UI). */
  mesclarPropostaNegociacaoLocal: (proposta: PropostaNegociacao) => void;
  /** Após mutação de negociação: só débitos, negociações e atribuições — sem recarregar o catálogo inteiro. */
  sincronizarAposNegociacao: () => Promise<void>;
  ensureModulo: (modulo: ModuloDadosOperacionais) => Promise<void>;
  ensureModulos: (modulos: ModuloDadosOperacionais[]) => Promise<void>;
};

const CadastrosContext = createContext<CadastrosContextValue | null>(null);

function mesclarCadastros(base: Cadastros, parcial: Partial<Cadastros>): Cadastros {
  return { ...base, ...parcial };
}

export function CadastrosProvider({ children }: { children: ReactNode }) {
  const { user, permissoes, loading: sessaoCarregando } = useAuth();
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
      if (modulosCarregadosRef.current.has(modulo)) {
        return;
      }
      const existente = modulosEmAndamento.current.get(modulo);
      if (existente) {
        await existente;
        return;
      }
      setModulosEmCarga((prev) => new Set(prev).add(modulo));
      const promessa = (async () => {
        try {
          const parcial = await fetchModuloDadosOperacionais(modulo);
          if (!parcial) {
            throw new Error(`fetch_modulo_${modulo}_falhou`);
          }
          setCadastros((atual) => mesclarCadastros(atual, parcial));
          modulosCarregadosRef.current.add(modulo);
          setModulosCarregados(new Set(modulosCarregadosRef.current));
        } catch {
          // Evita loop de retentativa quando a API nega acesso (403) ou falha de rede.
          modulosCarregadosRef.current.add(modulo);
          setModulosCarregados(new Set(modulosCarregadosRef.current));
          setError((atual) =>
            atual ?? `Não foi possível carregar o módulo "${modulo}".`,
          );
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
      for (const modulo of modulos) {
        modulosCarregadosRef.current.delete(modulo);
        modulosEmAndamento.current.delete(modulo);
      }
      setModulosCarregados(new Set(modulosCarregadosRef.current));
      await Promise.all(modulos.map((modulo) => ensureModulo(modulo)));
    },
    [ensureModulo, user?.userId],
  );

  const mesclarPropostaNegociacaoLocal = useCallback((proposta: PropostaNegociacao) => {
    setCadastros((atual) => {
      const indice = atual.propostasNegociacao.findIndex((item) => item.id === proposta.id);
      const propostasNegociacao =
        indice >= 0
          ? atual.propostasNegociacao.map((item, i) => (i === indice ? proposta : item))
          : [...atual.propostasNegociacao, proposta];
      return { ...atual, propostasNegociacao };
    });
  }, []);

  const sincronizarAposNegociacao = useCallback(async () => {
    if (!user?.userId) return;
    await Promise.all([refetchModulos(["negociacoes", "debitos"]), refetchReferencias()]);
  }, [refetchModulos, refetchReferencias, user?.userId]);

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
        if (parcial) {
          setCadastros((atual) => mesclarCadastros(atual, parcial));
          modulosCarregadosRef.current.add(modulo);
        }
      }),
    );
    setModulosCarregados(new Set(modulosCarregadosRef.current));
  }, [carregarReferencias, user?.userId]);

  useEffect(() => {
    if (sessaoCarregando) return;
    void carregarReferencias();
  }, [carregarReferencias, sessaoCarregando]);

  useEffect(() => {
    if (!user?.userId) return;
    setCadastros((atual) =>
      mesclarIdentidadeSessaoNoCadastros(
        atual,
        {
          userId: user.userId,
          cargoId: user.cargoId,
          nome: user.nome,
          email: user.email,
        },
        permissoes,
      ),
    );
  }, [permissoes, user?.cargoId, user?.email, user?.nome, user?.userId]);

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
      mesclarPropostaNegociacaoLocal,
      sincronizarAposNegociacao,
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
      mesclarPropostaNegociacaoLocal,
      sincronizarAposNegociacao,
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