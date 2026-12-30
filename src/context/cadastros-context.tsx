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
import type { Atendimento, Cadastros, PropostaNegociacao } from "@/data/catalogo";
import { useAuth } from "@/context/auth-context";
import {
  fetchDadosAtendimentoPorCondominio,
  fetchDebitosPorCondominio,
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
  /** Condomínios cujo `/api/debitos?condominioId=` já foi mesclado (carga incremental). */
  debitosCondominiosCarregados: ReadonlySet<number>;
  debitosCondominioCarregado: (condominioId: number) => boolean;
  /** Enfileira condomínios em série; `prioridadeId` vai para o início da fila. */
  enfileirarDebitosCondominios: (ids: number[], prioridadeId?: number) => void;
  refetchDebitosCondominio: (condominioId: number) => Promise<void>;
  /** Condomínios com palitagem/propostas já mesclados (carga incremental do painel de atendimento). */
  dadosAtendimentoCondominiosCarregados: ReadonlySet<number>;
  enfileirarDadosAtendimentoCondominios: (ids: number[], prioridadeId?: number) => void;
  refetchDadosAtendimentoCondominio: (condominioId: number) => Promise<void>;
};

const CadastrosContext = createContext<CadastrosContextValue | null>(null);

const CadastrosAtendimentosContext = createContext<readonly Atendimento[]>([]);

export type CadastrosReferenciasSlice = Pick<
  Cadastros,
  "condominios" | "unidades" | "vinculos" | "responsaveis" | "atribuicoesCobranca"
>;

const CadastrosReferenciasContext = createContext<CadastrosReferenciasSlice>({
  condominios: [],
  unidades: [],
  vinculos: [],
  responsaveis: [],
  atribuicoesCobranca: [],
});

const CadastrosPropostasContext = createContext<readonly PropostaNegociacao[]>([]);

function CadastrosAtendimentosProvider({
  atendimentos,
  children,
}: {
  atendimentos: Atendimento[];
  children: ReactNode;
}) {
  const value = useMemo(() => atendimentos, [atendimentos]);
  return (
    <CadastrosAtendimentosContext.Provider value={value}>{children}</CadastrosAtendimentosContext.Provider>
  );
}

function CadastrosReferenciasProvider({
  cadastros,
  children,
}: {
  cadastros: Cadastros;
  children: ReactNode;
}) {
  const value = useMemo(
    () => ({
      condominios: cadastros.condominios,
      unidades: cadastros.unidades,
      vinculos: cadastros.vinculos,
      responsaveis: cadastros.responsaveis,
      atribuicoesCobranca: cadastros.atribuicoesCobranca,
    }),
    [
      cadastros.atribuicoesCobranca,
      cadastros.condominios,
      cadastros.responsaveis,
      cadastros.unidades,
      cadastros.vinculos,
    ],
  );
  return (
    <CadastrosReferenciasContext.Provider value={value}>{children}</CadastrosReferenciasContext.Provider>
  );
}

function CadastrosPropostasProvider({
  propostas,
  children,
}: {
  propostas: PropostaNegociacao[];
  children: ReactNode;
}) {
  const value = useMemo(() => propostas, [propostas]);
  return <CadastrosPropostasContext.Provider value={value}>{children}</CadastrosPropostasContext.Provider>;
}

function mesclarCadastros(base: Cadastros, parcial: Partial<Cadastros>): Cadastros {
  return { ...base, ...parcial };
}

const CHAVES_REFERENCIA_OPERACIONAL: (keyof Cadastros)[] = [
  "condominios",
  "unidades",
  "responsaveis",
  "vinculos",
  "atribuicoesCobranca",
  "usuarios",
  "cargos",
];

/** Atualiza só o escopo compartilhado; não zera débitos, atendimentos nem negociações já em cache. */
function mesclarReferenciasOperacionais(base: Cadastros, parcial: Partial<Cadastros>): Cadastros {
  const next = { ...base };
  for (const chave of CHAVES_REFERENCIA_OPERACIONAL) {
    const valor = parcial[chave];
    if (valor !== undefined) {
      Object.assign(next, { [chave]: valor });
    }
  }
  return next;
}

export function CadastrosProvider({ children }: { children: ReactNode }) {
  const { user, permissoes, loading: sessaoCarregando } = useAuth();
  const [cadastros, setCadastros] = useState<Cadastros>(cadastrosVazios);
  const cadastrosRef = useRef<Cadastros>(cadastrosVazios);
  cadastrosRef.current = cadastros;
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [modulosCarregados, setModulosCarregados] = useState<Set<ModuloDadosOperacionais>>(() => new Set());
  const [modulosEmCarga, setModulosEmCarga] = useState<Set<ModuloDadosOperacionais>>(() => new Set());
  const referenciasEmAndamento = useRef<Promise<void> | null>(null);
  const modulosEmAndamento = useRef<Map<ModuloDadosOperacionais, Promise<void>>>(new Map());
  const modulosCarregadosRef = useRef<Set<ModuloDadosOperacionais>>(new Set());
  const [debitosCondominiosCarregados, setDebitosCondominiosCarregados] = useState<Set<number>>(
    () => new Set(),
  );
  const debitosCondominiosRef = useRef<Set<number>>(new Set());
  const filaDebitosCondominioRef = useRef<number[]>([]);
  const processandoFilaDebitosRef = useRef(false);
  const forcarDebitosCondominioRef = useRef<Set<number>>(new Set());
  const refetchDebitosPendentesRef = useRef<Map<number, Array<() => void>>>(new Map());
  const enfileirarDebitosCondominiosRef = useRef<(ids: number[], prioridadeId?: number) => void>(
    () => undefined,
  );
  const refetchDebitosCondominioRef = useRef<(condominioId: number) => Promise<void>>(async () => {});
  const [dadosAtendimentoCondominiosCarregados, setDadosAtendimentoCondominiosCarregados] =
    useState<Set<number>>(() => new Set());
  const dadosAtendimentoCondominiosRef = useRef<Set<number>>(new Set());
  const filaDadosAtendimentoCondominioRef = useRef<number[]>([]);
  const processandoFilaDadosAtendimentoRef = useRef(false);
  const forcarDadosAtendimentoCondominioRef = useRef<Set<number>>(new Set());
  const refetchDadosAtendimentoPendentesRef = useRef<Map<number, Array<() => void>>>(new Map());
  const enfileirarDadosAtendimentoCondominiosRef = useRef<(ids: number[], prioridadeId?: number) => void>(
    () => undefined,
  );

  const carregarReferencias = useCallback(async () => {
    if (!user?.userId) {
      setCadastros(cadastrosVazios);
      setModulosCarregados(new Set());
      modulosCarregadosRef.current = new Set();
      debitosCondominiosRef.current = new Set();
      setDebitosCondominiosCarregados(new Set());
      filaDebitosCondominioRef.current = [];
      dadosAtendimentoCondominiosRef.current = new Set();
      setDadosAtendimentoCondominiosCarregados(new Set());
      filaDadosAtendimentoCondominioRef.current = [];
      for (const pendentes of refetchDebitosPendentesRef.current.values()) {
        for (const resolver of pendentes) resolver();
      }
      refetchDebitosPendentesRef.current.clear();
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
        const parcial = await fetchReferenciasOperacionais(
          user?.userId
            ? {
                user: {
                  userId: user.userId,
                  cargoId: user.cargoId,
                  nome: user.nome,
                  email: user.email,
                },
                permissoes,
              }
            : null,
        );
        setCadastros((atual) => mesclarReferenciasOperacionais(atual, parcial));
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
  }, [permissoes, user?.cargoId, user?.email, user?.nome, user?.userId]);

  const ensureModulo = useCallback(
    async (modulo: ModuloDadosOperacionais) => {
      if (!user?.userId) return;
      if (modulo === "debitos") {
        const ids = cadastrosRef.current.condominios.map((item) => item.id).filter((id) => id > 0);
        enfileirarDebitosCondominiosRef.current(ids);
        return;
      }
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

  const concluirRefetchDebitosCondominio = useCallback((condominioId: number) => {
    const pendentes = refetchDebitosPendentesRef.current.get(condominioId);
    if (!pendentes || pendentes.length === 0) return;
    refetchDebitosPendentesRef.current.delete(condominioId);
    for (const resolver of pendentes) resolver();
  }, []);

  const marcarDebitosCondominioCarregado = useCallback((condominioId: number) => {
    debitosCondominiosRef.current.add(condominioId);
    setDebitosCondominiosCarregados(new Set(debitosCondominiosRef.current));
    concluirRefetchDebitosCondominio(condominioId);
    const ids = cadastrosRef.current.condominios.map((item) => item.id).filter((id) => id > 0);
    if (ids.length > 0 && ids.every((id) => debitosCondominiosRef.current.has(id))) {
      modulosCarregadosRef.current.add("debitos");
      setModulosCarregados(new Set(modulosCarregadosRef.current));
    }
  }, [concluirRefetchDebitosCondominio]);

  const carregarDebitosCondominio = useCallback(
    async (condominioId: number, forcar = false) => {
      if (!user?.userId) return;
      if (modulosCarregadosRef.current.has("debitos") && !forcar) {
        concluirRefetchDebitosCondominio(condominioId);
        return;
      }
      if (!forcar && debitosCondominiosRef.current.has(condominioId)) {
        concluirRefetchDebitosCondominio(condominioId);
        return;
      }
      try {
        const parcial = await fetchDebitosPorCondominio(condominioId);
        if (!parcial) {
          throw new Error(`fetch_debitos_condominio_${condominioId}_falhou`);
        }
        const debitosNovos = parcial.debitos ?? [];
        setCadastros((atual) => ({
          ...atual,
          debitos: [
            ...atual.debitos.filter((item) => item.condominioId !== condominioId),
            ...debitosNovos,
          ],
        }));
      } catch {
        setError((atual) => atual ?? "Não foi possível carregar os débitos do condomínio.");
      } finally {
        marcarDebitosCondominioCarregado(condominioId);
      }
    },
    [concluirRefetchDebitosCondominio, marcarDebitosCondominioCarregado, user?.userId],
  );

  const processarFilaDebitosCondominio = useCallback(async () => {
    if (processandoFilaDebitosRef.current) return;
    processandoFilaDebitosRef.current = true;
    try {
      while (filaDebitosCondominioRef.current.length > 0) {
        const condominioId = filaDebitosCondominioRef.current[0];
        const forcarFila =
          condominioId != null && forcarDebitosCondominioRef.current.has(condominioId);
        if (modulosCarregadosRef.current.has("debitos") && !forcarFila) {
          const restantes = filaDebitosCondominioRef.current;
          filaDebitosCondominioRef.current = [];
          for (const id of restantes) concluirRefetchDebitosCondominio(id);
          break;
        }
        filaDebitosCondominioRef.current.shift();
        if (condominioId == null) break;
        const forcar = forcarDebitosCondominioRef.current.delete(condominioId);
        await carregarDebitosCondominio(condominioId, forcar);
      }
    } finally {
      processandoFilaDebitosRef.current = false;
      if (filaDebitosCondominioRef.current.length > 0) {
        void processarFilaDebitosCondominio();
      }
    }
  }, [carregarDebitosCondominio, concluirRefetchDebitosCondominio]);

  const enfileirarDebitosCondominios = useCallback(
    (ids: number[], prioridadeId?: number) => {
      if (!user?.userId) return;
      if (modulosCarregadosRef.current.has("debitos")) {
        const precisaRecarregarPrioridade =
          prioridadeId != null &&
          prioridadeId > 0 &&
          !cadastrosRef.current.debitos.some((item) => item.condominioId === prioridadeId);
        if (precisaRecarregarPrioridade) {
          void refetchDebitosCondominioRef.current(prioridadeId);
        }
        return;
      }
      const validos = [...new Set(ids.filter((id) => Number.isFinite(id) && id > 0))];
      const fila = filaDebitosCondominioRef.current.filter(
        (id) => !validos.includes(id) && id !== prioridadeId,
      );
      const resto = validos.filter(
        (id) => id !== prioridadeId && !debitosCondominiosRef.current.has(id),
      );
      const frente =
        prioridadeId &&
        prioridadeId > 0 &&
        !debitosCondominiosRef.current.has(prioridadeId)
          ? [prioridadeId]
          : [];
      filaDebitosCondominioRef.current = [...frente, ...fila, ...resto];
      void processarFilaDebitosCondominio();
    },
    [processarFilaDebitosCondominio, user?.userId],
  );
  enfileirarDebitosCondominiosRef.current = enfileirarDebitosCondominios;

  const refetchDebitosCondominio = useCallback(
    async (condominioId: number) => {
      if (!user?.userId || !Number.isFinite(condominioId) || condominioId <= 0) return;
      debitosCondominiosRef.current.delete(condominioId);
      setDebitosCondominiosCarregados(new Set(debitosCondominiosRef.current));
      forcarDebitosCondominioRef.current.add(condominioId);
      filaDebitosCondominioRef.current = filaDebitosCondominioRef.current.filter(
        (id) => id !== condominioId,
      );
      const espera = new Promise<void>((resolver) => {
        const lista = refetchDebitosPendentesRef.current.get(condominioId) ?? [];
        lista.push(resolver);
        refetchDebitosPendentesRef.current.set(condominioId, lista);
      });
      filaDebitosCondominioRef.current.unshift(condominioId);
      void processarFilaDebitosCondominio();
      await espera;
    },
    [processarFilaDebitosCondominio, user?.userId],
  );
  refetchDebitosCondominioRef.current = refetchDebitosCondominio;

  const debitosCondominioCarregado = useCallback(
    (condominioId: number) =>
      modulosCarregados.has("debitos") || debitosCondominiosCarregados.has(condominioId),
    [debitosCondominiosCarregados, modulosCarregados],
  );

  const concluirRefetchDadosAtendimentoCondominio = useCallback((condominioId: number) => {
    const pendentes = refetchDadosAtendimentoPendentesRef.current.get(condominioId);
    if (!pendentes || pendentes.length === 0) return;
    refetchDadosAtendimentoPendentesRef.current.delete(condominioId);
    for (const resolver of pendentes) resolver();
  }, []);

  const marcarDadosAtendimentoCondominioCarregado = useCallback(
    (condominioId: number) => {
      dadosAtendimentoCondominiosRef.current.add(condominioId);
      setDadosAtendimentoCondominiosCarregados(new Set(dadosAtendimentoCondominiosRef.current));
      concluirRefetchDadosAtendimentoCondominio(condominioId);
    },
    [concluirRefetchDadosAtendimentoCondominio],
  );

  const mesclarDadosAtendimentoCondominio = useCallback(
    (atual: Cadastros, condominioId: number, parcial: Partial<Cadastros>): Cadastros => {
      const unidadeIds = new Set(
        atual.unidades.filter((item) => item.condominioId === condominioId).map((item) => item.id),
      );
      const atendimentosNovos = parcial.atendimentos ?? [];
      const propostasNovas = parcial.propostasNegociacao ?? [];
      return {
        ...atual,
        atendimentos: [
          ...atual.atendimentos.filter((item) => !unidadeIds.has(Number(item.unidadeId))),
          ...atendimentosNovos,
        ],
        propostasNegociacao: [
          ...atual.propostasNegociacao.filter((item) => item.condominioId !== condominioId),
          ...propostasNovas,
        ],
      };
    },
    [],
  );

  const carregarDadosAtendimentoCondominio = useCallback(
    async (condominioId: number, forcar = false) => {
      if (!user?.userId) return;
      if (
        (modulosCarregadosRef.current.has("atendimentos") &&
          modulosCarregadosRef.current.has("negociacoes")) &&
        !forcar
      ) {
        concluirRefetchDadosAtendimentoCondominio(condominioId);
        return;
      }
      if (!forcar && dadosAtendimentoCondominiosRef.current.has(condominioId)) {
        concluirRefetchDadosAtendimentoCondominio(condominioId);
        return;
      }
      try {
        const parcial = await fetchDadosAtendimentoPorCondominio(condominioId);
        if (!parcial) {
          throw new Error(`fetch_dados_atendimento_condominio_${condominioId}_falhou`);
        }
        setCadastros((atual) => mesclarDadosAtendimentoCondominio(atual, condominioId, parcial));
      } catch {
        setError((atual) => atual ?? "Não foi possível carregar os dados de atendimento do condomínio.");
      } finally {
        marcarDadosAtendimentoCondominioCarregado(condominioId);
      }
    },
    [
      concluirRefetchDadosAtendimentoCondominio,
      marcarDadosAtendimentoCondominioCarregado,
      mesclarDadosAtendimentoCondominio,
      user?.userId,
    ],
  );

  const processarFilaDadosAtendimentoCondominio = useCallback(async () => {
    if (processandoFilaDadosAtendimentoRef.current) return;
    processandoFilaDadosAtendimentoRef.current = true;
    try {
      while (filaDadosAtendimentoCondominioRef.current.length > 0) {
        if (
          modulosCarregadosRef.current.has("atendimentos") &&
          modulosCarregadosRef.current.has("negociacoes")
        ) {
          const restantes = filaDadosAtendimentoCondominioRef.current;
          filaDadosAtendimentoCondominioRef.current = [];
          for (const id of restantes) concluirRefetchDadosAtendimentoCondominio(id);
          break;
        }
        const condominioId = filaDadosAtendimentoCondominioRef.current.shift();
        if (condominioId == null) break;
        const forcar = forcarDadosAtendimentoCondominioRef.current.delete(condominioId);
        await carregarDadosAtendimentoCondominio(condominioId, forcar);
      }
    } finally {
      processandoFilaDadosAtendimentoRef.current = false;
      if (filaDadosAtendimentoCondominioRef.current.length > 0) {
        void processarFilaDadosAtendimentoCondominio();
      }
    }
  }, [carregarDadosAtendimentoCondominio, concluirRefetchDadosAtendimentoCondominio]);

  const enfileirarDadosAtendimentoCondominios = useCallback(
    (ids: number[], prioridadeId?: number) => {
      if (!user?.userId) return;
      if (
        modulosCarregadosRef.current.has("atendimentos") &&
        modulosCarregadosRef.current.has("negociacoes")
      ) {
        return;
      }
      const validos = [...new Set(ids.filter((id) => Number.isFinite(id) && id > 0))];
      const fila = filaDadosAtendimentoCondominioRef.current.filter(
        (id) => !validos.includes(id) && id !== prioridadeId,
      );
      const resto = validos.filter(
        (id) => id !== prioridadeId && !dadosAtendimentoCondominiosRef.current.has(id),
      );
      const frente =
        prioridadeId &&
        prioridadeId > 0 &&
        !dadosAtendimentoCondominiosRef.current.has(prioridadeId)
          ? [prioridadeId]
          : [];
      filaDadosAtendimentoCondominioRef.current = [...frente, ...fila, ...resto];
      void processarFilaDadosAtendimentoCondominio();
    },
    [processarFilaDadosAtendimentoCondominio, user?.userId],
  );
  enfileirarDadosAtendimentoCondominiosRef.current = enfileirarDadosAtendimentoCondominios;

  const refetchDadosAtendimentoCondominio = useCallback(
    async (condominioId: number) => {
      if (!user?.userId || !Number.isFinite(condominioId) || condominioId <= 0) return;
      dadosAtendimentoCondominiosRef.current.delete(condominioId);
      setDadosAtendimentoCondominiosCarregados(new Set(dadosAtendimentoCondominiosRef.current));
      forcarDadosAtendimentoCondominioRef.current.add(condominioId);
      filaDadosAtendimentoCondominioRef.current = filaDadosAtendimentoCondominioRef.current.filter(
        (id) => id !== condominioId,
      );
      const espera = new Promise<void>((resolver) => {
        const lista = refetchDadosAtendimentoPendentesRef.current.get(condominioId) ?? [];
        lista.push(resolver);
        refetchDadosAtendimentoPendentesRef.current.set(condominioId, lista);
      });
      filaDadosAtendimentoCondominioRef.current.unshift(condominioId);
      void processarFilaDadosAtendimentoCondominio();
      await espera;
    },
    [processarFilaDadosAtendimentoCondominio, user?.userId],
  );

  const refetchReferencias = useCallback(async () => {
    if (!user?.userId) return;
    await carregarReferencias();
  }, [carregarReferencias, user?.userId]);

  const refetchModulos = useCallback(
    async (modulos: ModuloDadosOperacionais[]) => {
      if (!user?.userId || modulos.length === 0) return;
      const demais: ModuloDadosOperacionais[] = [];
      for (const modulo of modulos) {
        if (modulo === "debitos") {
          const ids = cadastrosRef.current.condominios.map((item) => item.id).filter((id) => id > 0);
          for (const id of ids) {
            debitosCondominiosRef.current.delete(id);
            forcarDebitosCondominioRef.current.add(id);
          }
          setDebitosCondominiosCarregados(new Set());
          modulosCarregadosRef.current.delete("debitos");
          setModulosCarregados(new Set(modulosCarregadosRef.current));
          enfileirarDebitosCondominiosRef.current(ids);
          continue;
        }
        modulosCarregadosRef.current.delete(modulo);
        modulosEmAndamento.current.delete(modulo);
        demais.push(modulo);
      }
      setModulosCarregados(new Set(modulosCarregadosRef.current));
      for (const modulo of demais) {
        await ensureModulo(modulo);
      }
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
    for (const modulo of modulos) {
      if (modulo === "debitos") {
        enfileirarDebitosCondominiosRef.current(
          cadastrosRef.current.condominios.map((item) => item.id).filter((id) => id > 0),
        );
        continue;
      }
      const parcial = await fetchModuloDadosOperacionais(modulo);
      if (parcial) {
        setCadastros((atual) => mesclarCadastros(atual, parcial));
        modulosCarregadosRef.current.add(modulo);
      }
    }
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
      debitosCondominiosCarregados,
      debitosCondominioCarregado,
      enfileirarDebitosCondominios,
      refetchDebitosCondominio,
      dadosAtendimentoCondominiosCarregados,
      enfileirarDadosAtendimentoCondominios,
      refetchDadosAtendimentoCondominio,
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
      debitosCondominiosCarregados,
      debitosCondominioCarregado,
      enfileirarDebitosCondominios,
      refetchDebitosCondominio,
      dadosAtendimentoCondominiosCarregados,
      enfileirarDadosAtendimentoCondominios,
      refetchDadosAtendimentoCondominio,
    ],
  );

  return (
    <CadastrosContext.Provider value={value}>
      <CadastrosReferenciasProvider cadastros={cadastros}>
        <CadastrosAtendimentosProvider atendimentos={cadastros.atendimentos}>
          <CadastrosPropostasProvider propostas={cadastros.propostasNegociacao}>
            {children}
          </CadastrosPropostasProvider>
        </CadastrosAtendimentosProvider>
      </CadastrosReferenciasProvider>
    </CadastrosContext.Provider>
  );
}

/** Assina só `cadastros.atendimentos` — evita re-render quando outros módulos (ex.: débitos) atualizam. */
export function useCadastrosAtendimentos(): readonly Atendimento[] {
  return useContext(CadastrosAtendimentosContext);
}

/** Condomínios, unidades, vínculos, responsáveis e atribuições — estável entre cargas de módulos pesados. */
export function useCadastrosReferencias(): CadastrosReferenciasSlice {
  return useContext(CadastrosReferenciasContext);
}

export function useCadastrosPropostasNegociacao(): readonly PropostaNegociacao[] {
  return useContext(CadastrosPropostasContext);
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