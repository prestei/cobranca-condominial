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
import { Loader2, Save, X } from "lucide-react";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { TableCell } from "@/components/ui/table";
import { formatarMoeda, type Debito } from "@/data/catalogo";
import {
  codigoComposicaoDebito,
  competenciaComposicaoDebito,
  componentesComposicaoDebito,
  vencimentoComposicaoDebito,
} from "@/lib/minutas/composicao-anexo-debitos";
import { aplicarMascaraMoedaPtBr } from "@/lib/moeda-input";

export type ParteMoedaComposicaoDebito = "valor" | "juros" | "multa" | "atualiz" | "honor";

export type ParteTextoComposicaoDebito = "vencimento" | "competencia" | "codigo" | "descricao";

export type ParteEdicaoRelatorioDebito = ParteMoedaComposicaoDebito | ParteTextoComposicaoDebito;

type CampoMoedaDebito = "valorOriginal" | "juros" | "multa" | "correcao" | "honorarios";

type CampoTextoDebito = "dataVencimento" | "referencia" | "identificadorExterno" | "descricao";

type CampoEdicaoInline = CampoMoedaDebito | CampoTextoDebito;

export const PARTE_MOEDA_PARA_CAMPO_DEBITO: Record<ParteMoedaComposicaoDebito, CampoMoedaDebito> = {
  valor: "valorOriginal",
  juros: "juros",
  multa: "multa",
  atualiz: "correcao",
  honor: "honorarios",
};

const PARTE_TEXTO_PARA_CAMPO_DEBITO: Record<ParteTextoComposicaoDebito, CampoTextoDebito> = {
  vencimento: "dataVencimento",
  competencia: "referencia",
  codigo: "identificadorExterno",
  descricao: "descricao",
};

function parteParaCampoDebito(parte: ParteEdicaoRelatorioDebito): CampoEdicaoInline {
  if (parte in PARTE_MOEDA_PARA_CAMPO_DEBITO) {
    return PARTE_MOEDA_PARA_CAMPO_DEBITO[parte as ParteMoedaComposicaoDebito];
  }
  return PARTE_TEXTO_PARA_CAMPO_DEBITO[parte as ParteTextoComposicaoDebito];
}

function ehParteMoeda(parte: ParteEdicaoRelatorioDebito): parte is ParteMoedaComposicaoDebito {
  return parte in PARTE_MOEDA_PARA_CAMPO_DEBITO;
}

type ChaveEdicaoInline = `${number}:${CampoEdicaoInline}`;

export type AlteracaoInlineRelatorioDebito = {
  debitoId: number;
  debito: Debito;
};

export type EdicaoInlineRelatorioConfig = {
  debitos: Debito[];
  onSalvar: (alteracoes: AlteracaoInlineRelatorioDebito[]) => Promise<boolean>;
};

type ContextValue = {
  habilitada: boolean;
  ajustarDebito: (debito: Debito) => Debito;
  celulaAtiva: ChaveEdicaoInline | null;
  ativarCelula: (chave: ChaveEdicaoInline) => void;
  desativarCelula: () => void;
  confirmarRascunhoCelula: (debito: Debito, parte: ParteEdicaoRelatorioDebito, valor: string) => void;
  valorInicialCelula: (debito: Debito, parte: ParteEdicaoRelatorioDebito) => string;
  temAlteracoesPendentes: boolean;
  quantidadeAlteracoes: number;
  salvando: boolean;
  salvarPendentes: () => Promise<void>;
  descartarPendentes: () => void;
  celulaComRascunho: (debitoId: number, parte: ParteEdicaoRelatorioDebito) => boolean;
};

const EdicaoInlineRelatorioContext = createContext<ContextValue | null>(null);

function mascaraMoedaParaApi(valor: string): string {
  const limpo = valor.trim().replace(/\s/g, "").replace(/\./g, "").replace(",", ".");
  const numero = Number(limpo);
  if (!Number.isFinite(numero) || numero < 0) return "";
  return numero.toFixed(2);
}

function decimalApiParaMascaraMoeda(valor: string | undefined): string {
  const bruto = (valor ?? "").trim();
  if (!bruto) return "";
  const numero = Number(bruto.replace(",", "."));
  if (!Number.isFinite(numero)) return bruto;
  return aplicarMascaraMoedaPtBr(String(Math.round(numero * 100)));
}

function canonMoedaDebito(valor: string | undefined): string {
  const bruto = (valor ?? "").trim();
  if (!bruto) return "";
  return bruto.replace(",", ".");
}

function chaveEdicaoCampo(debitoId: number, campo: CampoEdicaoInline): ChaveEdicaoInline {
  return `${debitoId}:${campo}`;
}

function chaveEdicaoParte(debitoId: number, parte: ParteEdicaoRelatorioDebito): ChaveEdicaoInline {
  return chaveEdicaoCampo(debitoId, parteParaCampoDebito(parte));
}

function aplicarMascaraReferenciaMesAno(valor: string): string {
  const digitos = valor.replace(/\D/g, "").slice(0, 6);
  if (digitos.length <= 2) return digitos;
  return `${digitos.slice(0, 2)}/${digitos.slice(2)}`;
}

function aplicarMascaraVencimentoDdMmAa(valor: string): string {
  const digitos = valor.replace(/\D/g, "").slice(0, 8);
  if (digitos.length <= 2) return digitos;
  if (digitos.length <= 4) return `${digitos.slice(0, 2)}/${digitos.slice(2)}`;
  return `${digitos.slice(0, 2)}/${digitos.slice(2, 4)}/${digitos.slice(4)}`;
}

function vencimentoMascaraParaApi(mascara: string): string | null {
  const match = mascara.trim().match(/^(\d{2})\/(\d{2})\/(\d{2}|\d{4})$/);
  if (!match) return null;
  const dia = match[1]!;
  const mes = match[2]!;
  let ano = match[3]!;
  if (ano.length === 2) {
    const dois = Number(ano);
    ano = dois >= 70 ? `19${ano}` : `20${ano.padStart(2, "0")}`;
  }
  return `${ano}-${mes}-${dia}`;
}

function valorInicialParteEdicao(debito: Debito, parte: ParteEdicaoRelatorioDebito): string {
  if (ehParteMoeda(parte)) {
    const campo = PARTE_MOEDA_PARA_CAMPO_DEBITO[parte];
    return decimalApiParaMascaraMoeda(debito[campo]);
  }
  switch (parte) {
    case "vencimento": {
      const texto = vencimentoComposicaoDebito(debito);
      return texto === "—" ? "" : texto;
    }
    case "competencia": {
      const texto = competenciaComposicaoDebito(debito);
      return texto === "—" ? "" : texto;
    }
    case "codigo":
      return codigoComposicaoDebito(debito);
    case "descricao":
      return debito.descricao?.trim() ?? "";
    default:
      return "";
  }
}

function normalizarRascunhoParte(parte: ParteEdicaoRelatorioDebito, valor: string): string {
  const bruto = valor.trim();
  if (!bruto) return "";
  if (ehParteMoeda(parte)) return aplicarMascaraMoedaPtBr(bruto);
  if (parte === "competencia") return aplicarMascaraReferenciaMesAno(bruto);
  if (parte === "vencimento") return aplicarMascaraVencimentoDdMmAa(bruto);
  return bruto;
}

function aplicarMascaraDuranteEdicao(parte: ParteEdicaoRelatorioDebito, valor: string): string {
  return normalizarRascunhoParte(parte, valor);
}

function valorRascunhoParaCampoDebito(campo: CampoEdicaoInline, rascunho: string, anterior: string): string {
  const bruto = rascunho.trim();
  if (!bruto) {
    if (campo === "identificadorExterno" || campo === "descricao") return "";
    return anterior;
  }
  if (
    campo === "valorOriginal" ||
    campo === "juros" ||
    campo === "multa" ||
    campo === "correcao" ||
    campo === "honorarios"
  ) {
    return mascaraMoedaParaApi(bruto) || "0.00";
  }
  if (campo === "dataVencimento") {
    return vencimentoMascaraParaApi(bruto) ?? anterior;
  }
  if (campo === "referencia") return bruto;
  return bruto;
}

function debitoOriginalPorId(debitos: Debito[], id: number): Debito | undefined {
  return debitos.find((item) => item.id === id);
}

function aplicarRascunhosNoDebito(debito: Debito, rascunhos: Record<ChaveEdicaoInline, string>): Debito {
  let proximo: Debito = { ...debito };
  let alterouMoeda = false;

  for (const [chave, rascunho] of Object.entries(rascunhos) as [ChaveEdicaoInline, string][]) {
    const [idStr, campoRaw] = chave.split(":") as [string, CampoEdicaoInline];
    if (Number(idStr) !== debito.id) continue;
    const valorCampo = valorRascunhoParaCampoDebito(campoRaw, rascunho, String(proximo[campoRaw as keyof Debito] ?? ""));
    proximo = { ...proximo, [campoRaw]: valorCampo };
    if (
      campoRaw === "valorOriginal" ||
      campoRaw === "juros" ||
      campoRaw === "multa" ||
      campoRaw === "correcao" ||
      campoRaw === "honorarios"
    ) {
      alterouMoeda = true;
    }
  }

  const alterouTexto = Object.keys(rascunhos).some((chave) => chave.startsWith(`${debito.id}:`));
  if (!alterouTexto && !alterouMoeda) return debito;

  if (rascunhos[chaveEdicaoCampo(debito.id, "valorOriginal")] !== undefined) {
    const apiValor = mascaraMoedaParaApi(rascunhos[chaveEdicaoCampo(debito.id, "valorOriginal")] ?? "");
    if (apiValor) proximo = { ...proximo, valor: apiValor };
  }

  if (alterouMoeda) {
    const partes = componentesComposicaoDebito(proximo);
    proximo = { ...proximo, valorAtualizado: partes.total.toFixed(2) };
  }

  return proximo;
}

function textoCampoDebito(debito: Debito, campo: CampoTextoDebito): string {
  return (debito[campo] ?? "").trim();
}

function debitoDivergeDoOriginal(original: Debito, ajustado: Debito): boolean {
  const camposMoeda: CampoMoedaDebito[] = ["valorOriginal", "juros", "multa", "correcao", "honorarios"];
  const camposTexto: CampoTextoDebito[] = ["dataVencimento", "referencia", "identificadorExterno", "descricao"];
  return (
    camposMoeda.some((campo) => canonMoedaDebito(original[campo]) !== canonMoedaDebito(ajustado[campo])) ||
    camposTexto.some((campo) => textoCampoDebito(original, campo) !== textoCampoDebito(ajustado, campo)) ||
    canonMoedaDebito(original.valorAtualizado) !== canonMoedaDebito(ajustado.valorAtualizado)
  );
}

export function EdicaoInlineRelatorioProvider({
  config,
  children,
}: {
  config?: EdicaoInlineRelatorioConfig;
  children: ReactNode;
}) {
  const habilitada = Boolean(config);
  const debitos = config?.debitos ?? [];
  const onSalvar = config?.onSalvar;

  const [rascunhos, setRascunhos] = useState<Record<ChaveEdicaoInline, string>>({});
  const [celulaAtiva, setCelulaAtiva] = useState<ChaveEdicaoInline | null>(null);
  const [salvando, setSalvando] = useState(false);
  const assinaturaDebitos = useMemo(
    () => debitos.map((item) => item.id).sort((a, b) => a - b).join(","),
    [debitos],
  );

  useEffect(() => {
    setRascunhos({});
    setCelulaAtiva(null);
  }, [assinaturaDebitos]);

  const ajustarDebito = useCallback(
    (debito: Debito) => {
      if (!habilitada || Object.keys(rascunhos).length === 0) return debito;
      return aplicarRascunhosNoDebito(debito, rascunhos);
    },
    [habilitada, rascunhos],
  );

  const valorInicialCelula = useCallback(
    (debito: Debito, parte: ParteEdicaoRelatorioDebito) => {
      const chave = chaveEdicaoParte(debito.id, parte);
      if (rascunhos[chave] !== undefined) return rascunhos[chave]!;
      return valorInicialParteEdicao(debito, parte);
    },
    [rascunhos],
  );

  const confirmarRascunhoCelula = useCallback(
    (debito: Debito, parte: ParteEdicaoRelatorioDebito, valor: string) => {
      if (!habilitada) return;
      const chave = chaveEdicaoParte(debito.id, parte);
      const inicial = valorInicialParteEdicao(debito, parte);
      const proximo = normalizarRascunhoParte(parte, valor);
      setRascunhos((atual) => {
        const next = { ...atual };
        if (!proximo || proximo === inicial) {
          delete next[chave];
        } else {
          next[chave] = proximo;
        }
        return next;
      });
      setCelulaAtiva((atual) => (atual === chave ? null : atual));
    },
    [habilitada],
  );

  const alteracoesPendentes = useMemo(() => {
    if (!habilitada) return [];
    const ids = new Set<number>();
    for (const chave of Object.keys(rascunhos) as ChaveEdicaoInline[]) {
      const id = Number(chave.split(":")[0]);
      if (Number.isFinite(id)) ids.add(id);
    }
    const saida: AlteracaoInlineRelatorioDebito[] = [];
    for (const debitoId of ids) {
      const original = debitoOriginalPorId(debitos, debitoId);
      if (!original) continue;
      const ajustado = aplicarRascunhosNoDebito(original, rascunhos);
      if (debitoDivergeDoOriginal(original, ajustado)) {
        saida.push({ debitoId, debito: ajustado });
      }
    }
    return saida;
  }, [habilitada, debitos, rascunhos]);

  const valorPadrao: ContextValue = useMemo(
    () => ({
      habilitada: false,
      ajustarDebito: (debito) => debito,
      celulaAtiva: null,
      ativarCelula: () => undefined,
      desativarCelula: () => undefined,
      confirmarRascunhoCelula: () => undefined,
      valorInicialCelula: (debito, parte) => valorInicialParteEdicao(debito, parte),
      temAlteracoesPendentes: false,
      quantidadeAlteracoes: 0,
      salvando: false,
      salvarPendentes: async () => undefined,
      descartarPendentes: () => undefined,
      celulaComRascunho: () => false,
    }),
    [],
  );

  const valor: ContextValue = habilitada
    ? {
        habilitada: true,
        ajustarDebito,
        celulaAtiva,
        ativarCelula: setCelulaAtiva,
        desativarCelula: () => setCelulaAtiva(null),
        confirmarRascunhoCelula,
        valorInicialCelula,
        temAlteracoesPendentes: alteracoesPendentes.length > 0,
        quantidadeAlteracoes: alteracoesPendentes.length,
        salvando,
        salvarPendentes: async () => {
          if (!onSalvar || alteracoesPendentes.length === 0 || salvando) return;
          setSalvando(true);
          try {
            const ok = await onSalvar(alteracoesPendentes);
            if (ok) {
              setRascunhos({});
              setCelulaAtiva(null);
            }
          } finally {
            setSalvando(false);
          }
        },
        descartarPendentes: () => {
          setRascunhos({});
          setCelulaAtiva(null);
        },
        celulaComRascunho: (debitoId, parte) =>
          rascunhos[chaveEdicaoParte(debitoId, parte)] !== undefined,
      }
    : valorPadrao;

  return (
    <EdicaoInlineRelatorioContext.Provider value={valor}>
      {children}
      {habilitada ? <BarraSalvarEdicaoInlineRelatorio /> : null}
    </EdicaoInlineRelatorioContext.Provider>
  );
}

export function useEdicaoInlineRelatorio() {
  const ctx = useContext(EdicaoInlineRelatorioContext);
  if (!ctx) {
    throw new Error("useEdicaoInlineRelatorio deve ser usado dentro de EdicaoInlineRelatorioProvider");
  }
  return ctx;
}

const fabFlutuanteBaseClassName = [
  "pointer-events-auto group flex h-12 cursor-pointer items-center gap-sm rounded-full border-2",
  "shadow-popover transition-all duration-300 ease-out",
  "hover:-translate-y-0.5 hover:shadow-button-hover",
  "focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brass",
  "active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0",
].join(" ");

const fabFlutuantePrimarioClassName = [
  fabFlutuanteBaseClassName,
  "border-on-primary/20 bg-gradient-to-br from-primary-container to-tertiary-container pl-3 pr-4 text-on-primary",
].join(" ");

const fabFlutuanteNeutroClassName = [
  fabFlutuanteBaseClassName,
  "border-border-subtle bg-surface-card pl-3 pr-4 text-on-surface",
].join(" ");

function BarraSalvarEdicaoInlineRelatorio() {
  const { temAlteracoesPendentes, quantidadeAlteracoes, salvando, salvarPendentes, descartarPendentes } =
    useEdicaoInlineRelatorio();

  if (!temAlteracoesPendentes) return null;

  const rotuloQuantidade =
    quantidadeAlteracoes === 1 ? "1 lançamento alterado" : `${quantidadeAlteracoes} lançamentos alterados`;

  return (
    <div
      className="pointer-events-none fixed bottom-[4.25rem] left-1/2 z-[70] w-max max-w-[calc(100vw-2rem)] -translate-x-1/2 min-[480px]:bottom-[3.25rem]"
      role="region"
      aria-label="Salvar alterações na tabela"
    >
      <div className="pointer-events-auto flex flex-col items-center gap-sm rounded-xl border border-border-subtle bg-surface-card/95 px-md py-sm shadow-card backdrop-blur-sm min-[640px]:flex-row min-[640px]:gap-md">
        <p className="text-center text-body-sm font-medium text-on-surface-variant">{rotuloQuantidade}</p>
        <div className="flex flex-wrap items-center justify-center gap-sm">
          <button
            type="button"
            disabled={salvando}
            className={fabFlutuanteNeutroClassName}
            onClick={() => descartarPendentes()}
          >
            <span className="flex size-9 items-center justify-center rounded-full bg-surface-subtle">
              <Icon icon={X} size="lg" className="text-on-surface-variant" aria-hidden />
            </span>
            <span className="text-label-md font-semibold">Descartar</span>
          </button>
          <button
            type="button"
            disabled={salvando}
            className={fabFlutuantePrimarioClassName}
            onClick={() => void salvarPendentes()}
          >
            <span className="flex size-9 items-center justify-center rounded-full bg-on-primary/15">
              {salvando ? (
                <Icon icon={Loader2} size="lg" className="animate-spin text-brass" aria-hidden />
              ) : (
                <Icon icon={Save} size="lg" className="text-brass" aria-hidden />
              )}
            </span>
            <span className="text-label-md font-semibold">Salvar alterações</span>
          </button>
        </div>
      </div>
    </div>
  );
}

type CelulaMoedaEditavelProps = {
  debito: Debito;
  parte: ParteMoedaComposicaoDebito;
  valorNumerico: number;
  destaque?: boolean;
  rotulo: string;
};

export function CelulaMoedaEditavelRelatorio({
  debito,
  parte,
  valorNumerico,
  destaque = false,
  rotulo,
}: CelulaMoedaEditavelProps) {
  const texto = formatarMoeda(String(valorNumerico));
  return (
    <CelulaEditavelRelatorio
      debito={debito}
      parte={parte}
      textoExibido={texto}
      rotulo={rotulo}
      alinhamento="right"
      destaque={destaque}
      className={`tabular-nums whitespace-nowrap ${destaque ? "font-semibold" : ""}`}
      inputMode="decimal"
      inputClassName="h-8 min-w-[5.5rem] px-xs py-0 text-right text-body-sm tabular-nums"
    />
  );
}

type CelulaEditavelRelatorioProps = {
  debito: Debito;
  parte: ParteEdicaoRelatorioDebito;
  textoExibido: string;
  rotulo: string;
  alinhamento: "left" | "right";
  destaque?: boolean;
  className?: string;
  inputMode?: "decimal" | "text" | "numeric";
  inputClassName?: string;
};

export function CelulaTextoEditavelRelatorio({
  debito,
  parte,
  textoExibido,
  rotulo,
  alinhamento = "left",
  className = "whitespace-nowrap",
}: {
  debito: Debito;
  parte: ParteTextoComposicaoDebito;
  textoExibido: string;
  rotulo: string;
  alinhamento?: "left" | "right";
  className?: string;
}) {
  const inputMode = parte === "vencimento" || parte === "competencia" ? "numeric" : "text";
  return (
    <CelulaEditavelRelatorio
      debito={debito}
      parte={parte}
      textoExibido={textoExibido}
      rotulo={rotulo}
      alinhamento={alinhamento}
      className={className}
      inputMode={inputMode}
      inputClassName={[
        "h-8 min-w-[4.5rem] px-xs py-0 text-body-sm",
        alinhamento === "right" ? "text-right tabular-nums" : "text-left",
        parte === "descricao" ? "min-w-[6rem] max-w-full" : "",
      ]
        .filter(Boolean)
        .join(" ")}
    />
  );
}

function CelulaEditavelRelatorio({
  debito,
  parte,
  textoExibido,
  rotulo,
  alinhamento,
  destaque = false,
  className = "",
  inputMode = "text",
  inputClassName = "h-8 min-w-[4.5rem] px-xs py-0 text-body-sm",
}: CelulaEditavelRelatorioProps) {
  const edicao = useEdicaoInlineRelatorio();
  const texto = textoExibido.trim() || "—";
  const chave = chaveEdicaoParte(debito.id, parte);

  if (!edicao.habilitada) {
    return <TableCell className={className}>{textoExibido.trim() || "—"}</TableCell>;
  }

  return (
    <CelulaEditavelRelatorioInterna
      debito={debito}
      parte={parte}
      chave={chave}
      texto={texto}
      destaque={destaque}
      rotulo={rotulo}
      alinhamento={alinhamento}
      className={className}
      inputMode={inputMode}
      inputClassName={inputClassName}
    />
  );
}

function CelulaEditavelRelatorioInterna({
  debito,
  parte,
  chave,
  texto,
  destaque,
  rotulo,
  alinhamento,
  className,
  inputMode,
  inputClassName,
}: {
  debito: Debito;
  parte: ParteEdicaoRelatorioDebito;
  chave: ChaveEdicaoInline;
  texto: string;
  destaque?: boolean;
  rotulo: string;
  alinhamento: "left" | "right";
  className?: string;
  inputMode?: "decimal" | "text" | "numeric";
  inputClassName?: string;
}) {
  const edicao = useEdicaoInlineRelatorio();
  const ativa = edicao.celulaAtiva === chave;
  const comRascunho = edicao.celulaComRascunho(debito.id, parte);
  const [rascunho, setRascunho] = useState("");
  const ignorarBlurAteRef = useRef(0);

  useEffect(() => {
    if (ativa) ignorarBlurAteRef.current = performance.now() + 250;
  }, [ativa]);

  const botaoAlinhamento = alinhamento === "right" ? "text-right" : "text-left";

  if (ativa) {
    const valorCampo = rascunho || edicao.valorInicialCelula(debito, parte);
    return (
      <TableCell className={`p-xs ${className ?? ""} ${destaque ? "font-semibold" : ""}`}>
        <Input
          type="text"
          inputMode={inputMode}
          autoFocus
          value={valorCampo}
          className={inputClassName}
          aria-label={`Editar ${rotulo}`}
          onChange={(event) => setRascunho(aplicarMascaraDuranteEdicao(parte, event.target.value))}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              edicao.confirmarRascunhoCelula(debito, parte, valorCampo);
              setRascunho("");
            }
            if (event.key === "Escape") {
              event.preventDefault();
              edicao.desativarCelula();
              setRascunho("");
            }
          }}
          onBlur={() => {
            if (performance.now() < ignorarBlurAteRef.current) return;
            edicao.confirmarRascunhoCelula(debito, parte, valorCampo);
            setRascunho("");
          }}
        />
      </TableCell>
    );
  }

  return (
    <TableCell className={`p-xs ${className ?? ""} ${destaque ? "font-semibold" : ""}`}>
      <button
        type="button"
        className={[
          "block w-full min-h-8 cursor-text whitespace-nowrap rounded-sm border border-transparent px-xs py-1 transition-colors",
          botaoAlinhamento,
          "hover:border-border-subtle hover:bg-surface-subtle focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-brass",
          comRascunho ? "border-brass/40 bg-gold-subtle/40" : "",
        ]
          .filter(Boolean)
          .join(" ")}
        title={`Editar ${rotulo}: ${texto}`}
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => {
          setRascunho(edicao.valorInicialCelula(debito, parte));
          edicao.ativarCelula(chave);
        }}
      >
        {texto}
      </button>
    </TableCell>
  );
}

export function CampoMoedaMobileEditavel({
  rotulo,
  debito,
  parte,
  valorNumerico,
  compacto = false,
}: CelulaMoedaEditavelProps & { compacto?: boolean }) {
  const edicao = useEdicaoInlineRelatorio();
  const chave = chaveEdicaoParte(debito.id, parte);
  const texto = formatarMoeda(String(valorNumerico));
  const comRascunho = edicao.celulaComRascunho(debito.id, parte);
  const ativa = edicao.celulaAtiva === chave;
  const [rascunho, setRascunho] = useState("");
  const ignorarBlurAteRef = useRef(0);

  useEffect(() => {
    if (ativa) ignorarBlurAteRef.current = performance.now() + 250;
  }, [ativa]);

  const valorNode = !edicao.habilitada ? (
    <span className="tabular-nums">{texto}</span>
  ) : ativa ? (
        <Input
          type="text"
          inputMode="decimal"
          autoFocus
          value={rascunho || edicao.valorInicialCelula(debito, parte)}
          className="h-8 px-xs py-0 text-right text-body-sm tabular-nums"
          aria-label={`Editar ${rotulo}`}
          onChange={(event) => setRascunho(aplicarMascaraDuranteEdicao(parte, event.target.value))}
          onKeyDown={(event) => {
            const valorCampo = rascunho || edicao.valorInicialCelula(debito, parte);
            if (event.key === "Enter") {
              event.preventDefault();
              edicao.confirmarRascunhoCelula(debito, parte, valorCampo);
              setRascunho("");
            }
            if (event.key === "Escape") {
              event.preventDefault();
              edicao.desativarCelula();
              setRascunho("");
            }
          }}
          onBlur={() => {
            if (performance.now() < ignorarBlurAteRef.current) return;
            const valorCampo = rascunho || edicao.valorInicialCelula(debito, parte);
            edicao.confirmarRascunhoCelula(debito, parte, valorCampo);
            setRascunho("");
          }}
        />
      ) : (
        <button
          type="button"
          className={[
            "min-h-8 cursor-text whitespace-nowrap rounded-sm border border-transparent px-xs py-1 text-right tabular-nums transition-colors",
            "hover:border-border-subtle hover:bg-surface-subtle focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-brass",
            comRascunho ? "border-brass/40 bg-gold-subtle/40" : "",
          ]
            .filter(Boolean)
            .join(" ")}
          title={`Editar ${rotulo}: ${texto}`}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => {
            setRascunho(edicao.valorInicialCelula(debito, parte));
            edicao.ativarCelula(chave);
          }}
        >
          {texto}
        </button>
      );

  if (compacto) {
    return valorNode;
  }

  return (
    <>
      <span className="text-on-surface-variant">{rotulo}</span>
      {valorNode}
    </>
  );
}

export function CelulaMoedaSomenteLeitura({
  valor,
  destaque = false,
}: {
  valor: number | string;
  destaque?: boolean;
}) {
  const texto = typeof valor === "number" ? formatarMoeda(String(valor)) : formatarMoeda(valor);
  return (
    <TableCell className={`tabular-nums whitespace-nowrap ${destaque ? "font-semibold" : ""}`}>{texto}</TableCell>
  );
}