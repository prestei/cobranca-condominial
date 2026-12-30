"use client";

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { createPortal } from "react-dom";
import {
  Building2,
  ChevronDown,
  DoorOpen,
  Info,
  ListChecks,
  ListX,
  Loader2,
  RefreshCw,
  Save,
  Send,
  X,
} from "lucide-react";
import { WorkspaceShell } from "@/components/layout/workspace-shell";
import { PageContent, PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { WhatsAppIcon } from "@/components/icons/whatsapp-icon";
import { Icon } from "@/components/ui/icon";
import { Input, Switch } from "@/components/ui/input";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  listGroupAccordionChevronClassName,
  listGroupAccordionChevronDesktopClassName,
  listGroupAccordionCondominiumIconClassName,
  listGroupAccordionDesktopHeaderGridClassName,
  listGroupAccordionDesktopToggleSubgridClassName,
  listGroupAccordionActionColumn12,
  listGroupAccordionPanelClassName,
  listGroupAccordionToggleClassName,
  listGroupEmbeddedTableContainerContentLastClassName,
  listGroupEmbeddedTableHeaderClassName,
  inadimplenciaDebitoRowClassName,
  inadimplenciaRelatorioUnitIconClassName,
} from "@/components/ui/list-group-accordion";
import { useToast } from "@/components/ui/toast";
import { useAuth } from "@/context/auth-context";
import { usePermissao } from "@/hooks/use-permissao";
import { BotaoWhatsappManualDisparo } from "@/components/integracao-whatsapp-externa/botao-whatsapp-manual-disparo";
import {
  chaveConexaoDisparoWhatsapp,
  chavesConexaoDisparoWhatsappNaConfig,
  connectionIdParaCondominioDisparo,
  connectionIdQueryTemplatesApi,
  montarTextoWhatsappManualDisparoItem,
} from "@/shared/lib/mensagem-disparo-whatsapp-manual";
import { corpoMetaParaMensagemDisparo } from "@/shared/constants/disparo-whatsapp-mensagem";
import { hrefWhatsApp } from "@/lib/contato-responsavel";
import {
  digitosTelefone,
  formatarTelefoneComCursor,
  formatarTelefoneParaExibicao,
} from "@/lib/telefone";
import { Skeleton, SkeletonDisparoWhatsapp } from "@/components/ui/skeleton";
import { Pagination, paginacaoUmCondominio } from "@/components/ui/pagination";
import { useDebitosIncrementais } from "@/hooks/use-debitos-incrementais";
import { usePaginaUmGrupo } from "@/hooks/use-pagina-um-grupo";
import {
  ConfigDisparoWhatsappBotaoSheet,
  type ConfigDisparoWhatsappForm,
  type MensagemDisparoSalva,
} from "@/components/integracao-whatsapp-externa/config-disparo-botao-sheet";
import { DisparoHistoricoEnvioPainel } from "@/components/integracao-whatsapp-externa/disparo-historico-envio-painel";
import {
  DisparoWhatsappVisaoTabs,
  type DisparoWhatsappVisaoId,
} from "@/components/integracao-whatsapp-externa/disparo-whatsapp-visao-tabs";
import {
  CATALOGO_PROCESSOS_DISPARO_WHATSAPP,
  PROCESSO_DISPARO_USADO_NA_FILA,
  primeiroNomeColaboradorExibidoDisparoWhatsapp,
  type MensagemStatusDisparoWhatsapp,
} from "@/shared/constants/disparo-whatsapp-mensagem";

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

type VinculoDisparo = {
  responsavelId: number;
  tipo: string;
  nome: string;
  principal: boolean;
  telefone: string;
  whatsapp: string;
  email: string;
};

type ItemDisparo = {
  id: number;
  unidadeId: number;
  condominioId: number;
  incluido: boolean;
  status: string;
  telefone: string;
  email: string;
  responsavelId: number | null;
  vinculos: VinculoDisparo[];
  nomeTitular: string;
  nomeCondominio: string;
  rotuloUnidade: string;
  diasAtraso: number;
  referenciaDebito: string;
  erro: string | null;
  variaveisTemplate?: Record<string, string>;
};

function rotuloTipoVinculoDisparo(tipo: string) {
  switch (tipo) {
    case "Proprietario":
      return "Proprietário";
    case "Inquilino":
      return "Inquilino";
    case "Administrador":
      return "Administrador";
    case "Sindico":
      return "Síndico";
    default:
      return tipo.trim() || "—";
  }
}

function variantBadgeTipoVinculoDisparo(
  tipo: string,
): "primary" | "secondary" | "neutral" | "success" | "error" {
  switch (tipo) {
    case "Proprietario":
      return "primary";
    case "Inquilino":
      return "secondary";
    case "Administrador":
    case "Sindico":
      return "neutral";
    default:
      return "neutral";
  }
}

function digitosContatoVinculoDisparo(vinculo: Pick<VinculoDisparo, "telefone" | "whatsapp">) {
  return digitosTelefone(vinculo.whatsapp || vinculo.telefone);
}

function faltasContatoVinculoDisparo(vinculo: Pick<VinculoDisparo, "telefone" | "whatsapp" | "email">) {
  const faltas: string[] = [];
  if (digitosContatoVinculoDisparo(vinculo).length < 10) faltas.push("sem número");
  if (!(vinculo.email ?? "").includes("@")) faltas.push("sem e-mail");
  return faltas;
}

/** Vínculos da unidade já deduplicados no backend; proprietário vem primeiro. */
function candidatosContatoDisparo(item: ItemDisparo) {
  return item.vinculos ?? [];
}

function rotuloOpcaoInquilinoDisparo(vinculo: VinculoDisparo, selecionado: boolean) {
  if (selecionado) return vinculo.nome;
  const faltas = faltasContatoVinculoDisparo(vinculo);
  if (faltas.length === 0) return vinculo.nome;
  return `${vinculo.nome} (${faltas.join(", ")})`;
}

function vinculoSelecionadoDisparo(item: ItemDisparo, responsavelId: number | null | undefined) {
  if (responsavelId == null) return null;
  return candidatosContatoDisparo(item).find((vinculo) => vinculo.responsavelId === responsavelId) ?? null;
}

function CelulaTextoEditavelDisparo({
  valor,
  placeholder,
  ariaLabel,
  disabled,
  ativa,
  comRascunho,
  type = "text",
  inputMode,
  autoComplete,
  onAtivar,
  onDesativar,
  onChange,
}: {
  valor: string;
  placeholder: string;
  ariaLabel: string;
  disabled?: boolean;
  ativa: boolean;
  comRascunho?: boolean;
  type?: "text" | "email" | "tel";
  inputMode?: "tel" | "email" | "text";
  autoComplete?: string;
  onAtivar: () => void;
  onDesativar: () => void;
  onChange: (valor: string) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const cursorTelefoneRef = useRef<number | null>(null);
  const mascaraTelefone = type === "tel" || inputMode === "tel";

  useEffect(() => {
    if (!ativa) return;
    const frame = requestAnimationFrame(() => {
      inputRef.current?.focus();
      if (!mascaraTelefone) {
        inputRef.current?.select();
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [ativa, mascaraTelefone]);

  useLayoutEffect(() => {
    if (cursorTelefoneRef.current == null || !inputRef.current) return;
    const pos = cursorTelefoneRef.current;
    cursorTelefoneRef.current = null;
    inputRef.current.setSelectionRange(pos, pos);
  }, [valor]);

  if (disabled) {
    return <span className="block truncate">{valor || "—"}</span>;
  }

  if (ativa) {
    return (
      <Input
        ref={inputRef}
        type={type}
        inputMode={inputMode}
        autoComplete={autoComplete}
        placeholder={placeholder}
        value={valor}
        className="h-8 min-w-[8rem] max-w-full px-xs py-0 text-body-sm"
        onChange={(event) => {
          if (mascaraTelefone) {
            const { valor: formatado, cursor } = formatarTelefoneComCursor(
              event.target.value,
              event.target.selectionStart,
            );
            cursorTelefoneRef.current = cursor;
            onChange(formatado);
            return;
          }
          onChange(event.target.value);
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === "Escape") {
            event.preventDefault();
            onDesativar();
          }
        }}
        onBlur={() => onDesativar()}
        aria-label={ariaLabel}
      />
    );
  }

  const texto = valor.trim() || "—";
  const vazio = !valor.trim();

  return (
    <button
      type="button"
      className={[
        "block w-full min-h-8 max-w-full truncate rounded-sm border border-transparent px-xs py-1 text-left transition-colors",
        "hover:border-border-subtle hover:bg-surface-subtle focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-brass",
        "cursor-text",
        vazio ? "text-on-surface-variant" : undefined,
        comRascunho ? "border-brass/40 bg-gold-subtle/40" : undefined,
      ]
        .filter(Boolean)
        .join(" ")}
      title={`Editar: ${valor.trim() || placeholder}`}
      onMouseDown={(event) => event.preventDefault()}
      onClick={() => onAtivar()}
      aria-label={ariaLabel}
    >
      {texto}
    </button>
  );
}

function SeletorInquilinoDisparo({
  inquilinos,
  valor,
  disabled,
  ariaLabel,
  onChange,
}: {
  inquilinos: VinculoDisparo[];
  valor: number | null;
  disabled?: boolean;
  ariaLabel: string;
  onChange: (responsavelId: string) => void;
}) {
  const raizRef = useRef<HTMLDivElement>(null);
  const botaoRef = useRef<HTMLButtonElement>(null);
  const listaRef = useRef<HTMLDivElement>(null);
  const listaId = useId();
  const [aberto, setAberto] = useState(false);
  const isClient = useSyncExternalStore(
    () => () => undefined,
    () => true,
    () => false,
  );
  const selecionado =
    inquilinos.find((vinculo) => vinculo.responsavelId === valor) ?? inquilinos[0] ?? null;

  useLayoutEffect(() => {
    if (!aberto) return;
    const botao = botaoRef.current;
    const lista = listaRef.current;
    if (!botao || !lista) return;

    function posicionar() {
      if (!botao || !lista) return;
      const rect = botao.getBoundingClientRect();
      const folga = 4;
      const margem = 8;
      const larguraMin = 192;
      const larguraMax = Math.min(320, window.innerWidth * 0.7);
      const largura = Math.min(larguraMax, Math.max(larguraMin, rect.width));
      let esquerda = rect.left;
      const esquerdaMax = window.innerWidth - largura - margem;
      if (esquerda < margem) esquerda = margem;
      if (esquerda > esquerdaMax) esquerda = Math.max(margem, esquerdaMax);
      lista.style.width = `${largura}px`;
      lista.style.left = `${esquerda}px`;

      const espacoAbaixo = window.innerHeight - rect.bottom - folga - margem;
      const espacoAcima = rect.top - folga - margem;
      const abrirParaCima = espacoAbaixo < 160 && espacoAcima > espacoAbaixo;
      lista.style.maxHeight = `${Math.max(120, abrirParaCima ? espacoAcima : espacoAbaixo)}px`;
      if (abrirParaCima) {
        lista.style.top = "auto";
        lista.style.bottom = `${window.innerHeight - rect.top + folga}px`;
      } else {
        lista.style.bottom = "auto";
        lista.style.top = `${rect.bottom + folga}px`;
      }
    }

    posicionar();
    window.addEventListener("resize", posicionar);
    window.addEventListener("scroll", posicionar, true);
    return () => {
      window.removeEventListener("resize", posicionar);
      window.removeEventListener("scroll", posicionar, true);
    };
  }, [aberto]);

  useEffect(() => {
    if (!aberto) return;
    function fecharSeFora(event: PointerEvent) {
      const alvo = event.target;
      if (!(alvo instanceof Node)) return;
      if (raizRef.current?.contains(alvo) || listaRef.current?.contains(alvo)) return;
      setAberto(false);
    }
    function fecharComEscape(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      setAberto(false);
    }
    document.addEventListener("pointerdown", fecharSeFora);
    document.addEventListener("keydown", fecharComEscape);
    return () => {
      document.removeEventListener("pointerdown", fecharSeFora);
      document.removeEventListener("keydown", fecharComEscape);
    };
  }, [aberto]);

  if (!selecionado) {
    return <span className="text-on-surface-variant">—</span>;
  }

  if (disabled || inquilinos.length <= 1) {
    return <span>{selecionado.nome}</span>;
  }

  const painelLista = (
    <div
      ref={listaRef}
      id={listaId}
      role="listbox"
      aria-label={ariaLabel}
      className="fixed z-[200] overflow-x-hidden overflow-y-auto overscroll-contain rounded-lg border border-border-subtle bg-surface-card py-xs shadow-popover"
    >
      {inquilinos.map((vinculo) => {
        const ativo = vinculo.responsavelId === selecionado.responsavelId;
        return (
          <button
            key={vinculo.responsavelId}
            type="button"
            role="option"
            aria-selected={ativo}
            className={`block w-full px-md py-sm text-left text-body-md text-on-surface hover:bg-surface-subtle ${ativo ? "bg-surface-subtle font-semibold" : ""}`}
            onClick={() => {
              onChange(String(vinculo.responsavelId));
              setAberto(false);
            }}
          >
            {rotuloOpcaoInquilinoDisparo(vinculo, ativo)}
          </button>
        );
      })}
    </div>
  );

  return (
    <div ref={raizRef} className="relative inline-flex max-w-full min-w-0">
      <button
        ref={botaoRef}
        type="button"
        className="inline-flex max-w-full min-w-0 items-center gap-xs rounded-sm text-left text-body-md text-on-surface hover:text-primary focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brass"
        aria-haspopup="listbox"
        aria-expanded={aberto}
        aria-controls={aberto ? listaId : undefined}
        aria-label={ariaLabel}
        onClick={() => setAberto((atual) => !atual)}
      >
        <span className="truncate">{selecionado.nome}</span>
        <Icon
          icon={ChevronDown}
          size="sm"
          className={`shrink-0 text-on-surface-variant transition-transform ${aberto ? "rotate-180" : ""}`}
          aria-hidden
        />
      </button>
      {aberto && isClient ? createPortal(painelLista, document.body) : null}
    </div>
  );
}

type GrupoDisparoCondominio = {
  chave: string;
  nome: string;
  itens: ItemDisparo[];
  qtdUnidades: number;
  qtdIncluidos: number;
};

type ResumoFilaDisparo = {
  totalItens: number;
  totalIncluidos: number;
  grupos: Array<{
    nome: string;
    qtdUnidades: number;
    qtdIncluidos: number;
  }>;
};

/** Mesma regra do backend em `alterarInclusaoMassaItensDisparoWhatsapp` (telefone do item ou do contato da unidade). */
function digitosTelefoneParaInclusaoMassaDisparo(
  item: ItemDisparo,
  rascunhosTelefone: Record<number, string>,
  rascunhosResponsavelId: Record<number, number>,
): string {
  let tel =
    item.id in rascunhosTelefone
      ? digitosTelefone(rascunhosTelefone[item.id] ?? "")
      : digitosTelefone(item.telefone);
  if (tel.length >= 10) return tel;

  const candidatos = candidatosContatoDisparo(item);
  let responsavelId = item.responsavelId;
  if (item.id in rascunhosResponsavelId) {
    const rascunho = rascunhosResponsavelId[item.id];
    if (rascunho != null && candidatos.some((vinculo) => vinculo.responsavelId === rascunho)) {
      responsavelId = rascunho;
    }
  }
  const vinculo =
    (responsavelId != null
      ? candidatos.find((c) => c.responsavelId === responsavelId)
      : undefined) ?? candidatos[0];
  if (vinculo) tel = digitosContatoVinculoDisparo(vinculo);
  return tel;
}

function aplicarSelecaoMassaItensDisparoLocais(
  itens: ItemDisparo[],
  modo: "incluir" | "excluir",
  opcoes: {
    rascunhosTelefone: Record<number, string>;
    rascunhosResponsavelId: Record<number, number>;
  },
  nomeCondominio?: string,
): ItemDisparo[] {
  const noEscopo = (item: ItemDisparo) => {
    if (!nomeCondominio?.trim()) return true;
    return (item.nomeCondominio.trim() || "Sem condomínio") === nomeCondominio.trim();
  };
  if (modo === "excluir") {
    return itens.map((item) =>
      noEscopo(item) && item.status === "pendente_revisao" && item.incluido
        ? { ...item, incluido: false }
        : item,
    );
  }
  return itens.map((item) => {
    if (!noEscopo(item) || item.status !== "pendente_revisao" || item.incluido) return item;
    const tel = digitosTelefoneParaInclusaoMassaDisparo(
      item,
      opcoes.rascunhosTelefone,
      opcoes.rascunhosResponsavelId,
    );
    return tel.length >= 10 ? { ...item, incluido: true } : item;
  });
}

function mesclarPainelDisparoItens(
  anterior: PainelDisparo | null,
  novo: PainelDisparo,
  nomeCondominioEnriquecido?: string,
): PainelDisparo {
  if (!anterior?.lote?.itens?.length) return novo;
  const nomeFiltro = nomeCondominioEnriquecido?.trim();
  const itensNovos = novo.lote?.itens ?? [];
  if (nomeFiltro) {
    const restantes = anterior.lote.itens.filter((item) => item.nomeCondominio.trim() !== nomeFiltro);
    return {
      ...novo,
      lote: novo.lote
        ? { ...novo.lote, itens: [...restantes, ...itensNovos] }
        : null,
    };
  }
  const idsNovos = new Set(itensNovos.map((item) => item.id));
  const restantes = anterior.lote.itens.filter((item) => !idsNovos.has(item.id));
  return {
    ...novo,
    lote: novo.lote ? { ...novo.lote, itens: [...restantes, ...itensNovos] } : null,
  };
}

function identificacaoUnidadeDisparo(item: ItemDisparo) {
  if (item.rotuloUnidade.includes(" · ")) {
    return item.rotuloUnidade.slice(item.rotuloUnidade.indexOf(" · ") + 3);
  }
  return item.rotuloUnidade.trim() || "—";
}

function agruparItensDisparoPorCondominio(itens: ItemDisparo[]): GrupoDisparoCondominio[] {
  const mapa = new Map<string, ItemDisparo[]>();
  for (const item of itens) {
    const nome = item.nomeCondominio.trim() || "Sem condomínio";
    const lista = mapa.get(nome) ?? [];
    lista.push(item);
    mapa.set(nome, lista);
  }

  return [...mapa.entries()]
    .map(([nome, lista]) => {
      const ordenados = [...lista].sort((a, b) =>
        identificacaoUnidadeDisparo(a).localeCompare(identificacaoUnidadeDisparo(b), "pt-BR"),
      );
      return {
        chave: nome,
        nome,
        itens: ordenados,
        qtdUnidades: ordenados.length,
        qtdIncluidos: ordenados.filter((item) => item.incluido).length,
      };
    })
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
}

function rotuloStatusItemDisparoWhatsapp(
  status: string,
  opcoes?: { enviandoPacote?: boolean },
): string {
  switch (status) {
    case "pendente_revisao":
      return opcoes?.enviandoPacote ? "Enviando" : "Aguardando envio";
    case "enviado":
      return "Enviado";
    case "falha":
      return "Falha no envio";
    case "excluido":
      return "Fora da fila";
    default:
      return "—";
  }
}

function rotuloStatusLoteDisparoWhatsapp(status: string): string {
  switch (status) {
    case "em_revisao":
      return "Em revisão";
    case "enviando":
      return "Enviando";
    case "concluido":
      return "Concluído";
    case "cancelado":
      return "Cancelado";
    default:
      return "—";
  }
}

function variantBadgeStatusLoteDisparoWhatsapp(
  status: string,
): "primary" | "secondary" | "neutral" | "success" | "error" {
  switch (status) {
    case "em_revisao":
      return "primary";
    case "enviando":
      return "secondary";
    case "concluido":
      return "success";
    case "cancelado":
      return "neutral";
    default:
      return "neutral";
  }
}

function variantBadgeStatusItemDisparoWhatsapp(
  status: string,
  enviandoPacote?: boolean,
): "primary" | "secondary" | "neutral" | "success" | "error" {
  switch (status) {
    case "pendente_revisao":
      return enviandoPacote ? "primary" : "secondary";
    case "enviado":
      return "success";
    case "falha":
      return "error";
    case "excluido":
      return "neutral";
    default:
      return "neutral";
  }
}

type PainelDisparo = {
  config: {
    ativo: boolean;
    templateName: string;
    mensagem: string;
    languageCode: string;
    variaveisOrdem: string[];
    condominiosAtivos: number[];
    conexoesPorCondominio?: Record<string, string>;
    processoMensagemAtivo?: string;
    mensagemStatus?: "aprovada" | "em_aprovacao" | "rascunho" | "recusada";
    mensagensPorProcesso?: Record<
      string,
      { mensagem: string; templateName: string; mensagemStatus: string }
    >;
    mensagensPorConexao?: Record<
      string,
      Record<string, { mensagem: string; templateName: string; mensagemStatus: string }>
    >;
  };
  integracaoConfigurada: boolean;
  resumoFila?: ResumoFilaDisparo | null;
  lote: {
    id: number;
    status: string;
    geradoEm: string;
    itens: ItemDisparo[];
  } | null;
};

function normalizarMensagensConfigPainel(config: PainelDisparo["config"]): Record<string, MensagemDisparoSalva> {
  const mapa: Record<string, MensagemDisparoSalva> = {};
  for (const item of CATALOGO_PROCESSOS_DISPARO_WHATSAPP) {
    const row = config.mensagensPorProcesso?.[item.id];
    let mensagemStatus: MensagemStatusDisparoWhatsapp = "rascunho";
    if (
      row?.mensagemStatus === "aprovada" ||
      row?.mensagemStatus === "em_aprovacao" ||
      row?.mensagemStatus === "recusada"
    ) {
      mensagemStatus = row.mensagemStatus;
    } else if (item.id === PROCESSO_DISPARO_USADO_NA_FILA && config.templateName?.trim()) {
      mensagemStatus = "aprovada";
    }
    mapa[item.id] = {
      mensagem:
        row?.mensagem ??
        (item.id === PROCESSO_DISPARO_USADO_NA_FILA ? (config.mensagem ?? "") : ""),
      templateName:
        row?.templateName ??
        (item.id === PROCESSO_DISPARO_USADO_NA_FILA ? (config.templateName ?? "") : ""),
      mensagemStatus,
    };
  }
  return mapa;
}

type DisparoWhatsappHeaderActionsProps = {
  podeEditar: boolean;
  sincronizandoCandidatos: boolean;
  atualizandoResumoFila: boolean;
  refreshFilaAnimado: boolean;
  onSincronizar: () => void;
  config: Parameters<typeof ConfigDisparoWhatsappBotaoSheet>[0]["config"];
  salvandoConfig: boolean;
  onSalvarConfig: (form: ConfigDisparoWhatsappForm) => void | Promise<void>;
  onConexaoAlterada: () => void;
};

/** Toolbar única no mobile: ícone de atualizar compacto + botões com rótulo curto na mesma linha. */
function DisparoWhatsappHeaderActions({
  podeEditar,
  sincronizandoCandidatos,
  atualizandoResumoFila,
  refreshFilaAnimado,
  onSincronizar,
  config,
  salvandoConfig,
  onSalvarConfig,
  onConexaoAlterada,
}: DisparoWhatsappHeaderActionsProps) {
  return (
    <div className="flex w-full min-w-0 flex-nowrap items-stretch gap-sm min-[768px]:w-auto min-[768px]:items-center">
      <ConfigDisparoWhatsappBotaoSheet
        podeEditar={podeEditar}
        config={config}
        salvando={salvandoConfig}
        onSalvar={onSalvarConfig}
        onConexaoAlterada={onConexaoAlterada}
      />
      {podeEditar ?
        <Button
          type="button"
          variant="ghost"
          size="md"
          className="shrink-0 !w-auto !px-sm"
          aria-label="Atualizar candidatos"
          title="Atualizar candidatos"
          onClick={onSincronizar}
          disabled={sincronizandoCandidatos || atualizandoResumoFila}
          aria-busy={refreshFilaAnimado}
        >
          <RefreshCw className={`size-4 ${refreshFilaAnimado ? "animate-spin" : ""}`} aria-hidden />
        </Button>
      : null}
    </div>
  );
}

export default function DisparosWhatsappPage() {
  const { toast, dismiss } = useToast();
  const { user } = useAuth();
  const { pode } = usePermissao();
  const primeiroNomeColaborador = useMemo(
    () => primeiroNomeColaboradorExibidoDisparoWhatsapp(user?.nome),
    [user?.nome],
  );
  const podeEditar = pode("disparos_whatsapp", "editar");

  const [carregando, setCarregando] = useState(true);
  const [carregandoCondominio, setCarregandoCondominio] = useState<string | null>(null);
  const [erroCargaCondominio, setErroCargaCondominio] = useState<Record<string, string>>({});
  const [painel, setPainel] = useState<PainelDisparo | null>(null);
  const [confirmarEnvio, setConfirmarEnvio] = useState(false);
  const [acao, setAcao] = useState<string | null>(null);
  const [rascunhosTelefone, setRascunhosTelefone] = useState<Record<number, string>>({});
  const [rascunhosEmail, setRascunhosEmail] = useState<Record<number, string>>({});
  const [rascunhosResponsavelId, setRascunhosResponsavelId] = useState<Record<number, number>>({});
  const [celulaAtiva, setCelulaAtiva] = useState<string | null>(null);
  const [salvandoAlteracoes, setSalvandoAlteracoes] = useState(false);
  const [condominiosAbertos, setCondominiosAbertos] = useState<Set<string>>(() => new Set());
  const autoCargaCondominioRef = useRef("");
  const filaListaRef = useRef<HTMLDivElement>(null);
  const [visao, setVisao] = useState<DisparoWhatsappVisaoId>("fila");
  const [historicoVersao, setHistoricoVersao] = useState(0);
  const envioManualEmAndamentoRef = useRef<Set<number>>(new Set());
  const [envioManualDialog, setEnvioManualDialog] = useState<{
    item: ItemDisparo;
    fase: "abrir" | "confirmar";
    mensagem: string;
    rotuloDestino: string;
  } | null>(null);
  const [corpoEditorMetaPorChaveConexao, setCorpoEditorMetaPorChaveConexao] = useState<
    Record<string, Record<string, string>>
  >({});

  const pacoteDisparoRodando =
    painel?.lote?.status === "enviando" &&
    (painel.lote.itens?.some((item) => item.incluido && item.status === "pendente_revisao") ?? false);
  const bloqueioBotaoEnviar = acao === "enviar" || pacoteDisparoRodando;
  const sincronizandoCandidatos = acao === "sync";
  const atualizandoResumoFila = carregando && painel != null;
  const filaEmAtualizacao =
    sincronizandoCandidatos || atualizandoResumoFila || carregandoCondominio != null;
  const mensagemAtualizacaoFila = sincronizandoCandidatos
    ? "Buscando candidatos elegíveis na base…"
    : atualizandoResumoFila
      ? "Atualizando a fila…"
      : carregandoCondominio
        ? `Carregando destinos de ${carregandoCondominio}…`
        : null;
  const refreshFilaAnimado = filaEmAtualizacao;
  const itens = useMemo(
    () => painel?.lote?.itens.filter((item) => item.status === "pendente_revisao") ?? [],
    [painel?.lote?.itens],
  );
  const gruposCondominio = useMemo((): GrupoDisparoCondominio[] => {
    if (painel?.resumoFila?.grupos?.length) {
      return painel.resumoFila.grupos.map((grupo) => {
        const itensGrupo = itens
          .filter((item) => (item.nomeCondominio.trim() || "Sem condomínio") === grupo.nome)
          .sort((a, b) =>
            identificacaoUnidadeDisparo(a).localeCompare(identificacaoUnidadeDisparo(b), "pt-BR"),
          );
        return {
          chave: grupo.nome,
          nome: grupo.nome,
          itens: itensGrupo,
          qtdUnidades: grupo.qtdUnidades,
          qtdIncluidos: grupo.qtdIncluidos,
        };
      });
    }
    return agruparItensDisparoPorCondominio(itens);
  }, [itens, painel?.resumoFila]);
  const paginaCondominio = usePaginaUmGrupo(gruposCondominio);
  const gruposCondominioPagina = paginaCondominio.visiveis;
  const totalItensFila = painel?.resumoFila?.totalItens ?? itens.length;
  const chavesCondominios = useMemo(
    () => gruposCondominioPagina.map((grupo) => grupo.chave).join("\u0000"),
    [gruposCondominioPagina],
  );
  useDebitosIncrementais(
    gruposCondominioPagina.flatMap((grupo) => grupo.itens.map((item) => item.condominioId)),
    gruposCondominioPagina[0]?.itens[0]?.condominioId,
  );
  const condominioPaginaAtual = gruposCondominioPagina[0];
  const condominioIdPaginaAtual = condominioPaginaAtual?.itens[0]?.condominioId;
  const selecionadosCondominioPagina = condominioPaginaAtual?.qtdIncluidos ?? 0;
  const totalUnidadesCondominioPagina = condominioPaginaAtual?.qtdUnidades ?? 0;
  const primeiroPacoteCondominio = Math.min(selecionadosCondominioPagina, 25);

  const configSheetDisparo = useMemo(
    () =>
      painel
        ? {
            condominiosAtivos: painel.config.condominiosAtivos ?? [],
            conexoesPorCondominio: painel.config.conexoesPorCondominio ?? {},
            mensagensPorProcesso: normalizarMensagensConfigPainel(painel.config),
            mensagensPorConexao: painel.config.mensagensPorConexao ?? {},
          }
        : null,
    [painel],
  );

  const corpoEditorMetaParaCondominio = useCallback(
    (condominioId: number) => {
      if (!painel) return {};
      const connectionId = connectionIdParaCondominioDisparo(painel.config, condominioId);
      const chave = chaveConexaoDisparoWhatsapp(connectionId);
      return corpoEditorMetaPorChaveConexao[chave] ?? {};
    },
    [painel, corpoEditorMetaPorChaveConexao],
  );

  const chavesTemplatesPainel = painel?.integracaoConfigurada
    ? chavesConexaoDisparoWhatsappNaConfig(painel.config).slice().sort().join("\u0000")
    : "";

  useEffect(() => {
    if (!chavesTemplatesPainel) {
      setCorpoEditorMetaPorChaveConexao({});
      return;
    }
    const chaves = chavesTemplatesPainel.split("\u0000");
    let cancelado = false;
    void (async () => {
      const acumulado: Record<string, Record<string, string>> = {};
      for (const chave of chaves) {
        const connectionQuery = connectionIdQueryTemplatesApi(chave);
        const params = new URLSearchParams({ sync: "0" });
        if (connectionQuery) params.set("connectionId", connectionQuery);
        try {
          const response = await fetch(`/api/integracao-whatsapp/templates?${params.toString()}`, {
            credentials: "same-origin",
          });
          if (!response.ok) continue;
          const data = (await response.json()) as {
            templates?: Array<{ name: string; body: string }>;
          };
          for (const template of data.templates ?? []) {
            const body = template.body?.trim();
            if (!body) continue;
            acumulado[chave] ??= {};
            acumulado[chave][template.name] = corpoMetaParaMensagemDisparo(body);
          }
        } catch {
          /* ignora — envio manual ainda usa texto salvo */
        }
      }
      if (!cancelado) setCorpoEditorMetaPorChaveConexao(acumulado);
    })();
    return () => {
      cancelado = true;
    };
  }, [chavesTemplatesPainel]);

  useEffect(() => {
    if (!chavesCondominios) {
      setCondominiosAbertos((atual) => (atual.size === 0 ? atual : new Set()));
      return;
    }
    const chaves = chavesCondominios.split("\u0000");
    setCondominiosAbertos((atual) => {
      const primeira = chaves[0];
      if (primeira && atual.size === 1 && atual.has(primeira)) return atual;
      return primeira ? new Set([primeira]) : new Set();
    });
  }, [chavesCondominios]);

  function irParaPaginaCondominio(novaPagina: number) {
    paginaCondominio.setPage(novaPagina);
    const reduzirMovimento = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    filaListaRef.current?.scrollIntoView({
      behavior: reduzirMovimento ? "auto" : "smooth",
      block: "start",
    });
  }

  function alternarCondominio(grupo: GrupoDisparoCondominio) {
    const abria = condominiosAbertos.has(grupo.chave);
    setCondominiosAbertos((atual) => {
      const proximo = new Set(atual);
      if (proximo.has(grupo.chave)) proximo.delete(grupo.chave);
      else proximo.add(grupo.chave);
      return proximo;
    });
    if (!abria && grupo.itens.length < grupo.qtdUnidades) {
      autoCargaCondominioRef.current = "";
      void carregarItensCondominio(grupo.nome, { silencioso: true });
    }
  }

  const alteracoesPendentes = useMemo(() => {
    const updates: Array<{
      id: number;
      telefone?: string;
      email?: string;
      responsavelId?: number;
    }> = [];
    for (const item of itens) {
      const patch: {
        id: number;
        telefone?: string;
        email?: string;
        responsavelId?: number;
      } = { id: item.id };
      if (item.id in rascunhosResponsavelId) {
        const responsavelId = rascunhosResponsavelId[item.id];
        if (responsavelId != null && responsavelId !== item.responsavelId) {
          patch.responsavelId = responsavelId;
        }
      }
      if (item.id in rascunhosTelefone) {
        const telefone = rascunhosTelefone[item.id] ?? "";
        if (digitosTelefone(telefone) !== digitosTelefone(item.telefone)) {
          patch.telefone = telefone;
        }
      }
      if (item.id in rascunhosEmail) {
        const email = (rascunhosEmail[item.id] ?? "").trim();
        const atual = (item.email ?? "").trim();
        if (email.toLocaleLowerCase("pt-BR") !== atual.toLocaleLowerCase("pt-BR")) {
          patch.email = email;
        }
      }
      if (
        patch.telefone !== undefined ||
        patch.email !== undefined ||
        patch.responsavelId !== undefined
      ) {
        updates.push(patch);
      }
    }
    return updates;
  }, [itens, rascunhosTelefone, rascunhosEmail, rascunhosResponsavelId]);

  const carregarItensCondominio = useCallback(
    async (nomeCondominio: string, opcoes?: { silencioso?: boolean }) => {
      const nome = nomeCondominio.trim();
      if (!nome) return;
      setCarregandoCondominio(nome);
      setErroCargaCondominio((atual) => {
        if (!atual[nome]) return atual;
        const proximo = { ...atual };
        delete proximo[nome];
        return proximo;
      });
      try {
        const resDisparos = await fetch(
          `/api/integracao-whatsapp/disparos?condominio=${encodeURIComponent(nome)}`,
          { credentials: "same-origin" },
        );
        const data = (await resDisparos.json()) as PainelDisparo & { error?: string };
        if (!resDisparos.ok) {
          throw new Error(data.error ?? "Não foi possível carregar os destinos do condomínio.");
        }
        const qtdRetornada = data.lote?.itens?.length ?? 0;
        if (qtdRetornada === 0) {
          autoCargaCondominioRef.current = "";
        }
        setPainel((atual) => mesclarPainelDisparoItens(atual, data, nome));
      } catch (error) {
        autoCargaCondominioRef.current = "";
        const mensagem =
          error instanceof Error ? error.message : "Falha ao carregar destinos.";
        setErroCargaCondominio((atual) => ({ ...atual, [nome]: mensagem }));
        if (!opcoes?.silencioso) {
          toast({
            variant: "error",
            title: "Disparo de cobrança",
            description: mensagem,
          });
        }
      } finally {
        setCarregandoCondominio((atual) => (atual === nome ? null : atual));
      }
    },
    [toast],
  );

  const carregar = useCallback(
    async (opcoes?: { silencioso?: boolean; manterItens?: boolean }) => {
      if (!opcoes?.silencioso) setCarregando(true);
      try {
        const resDisparos = await fetch("/api/integracao-whatsapp/disparos?resumo=1", {
          credentials: "same-origin",
        });
        const data = (await resDisparos.json()) as PainelDisparo & { error?: string };
        if (!resDisparos.ok) {
          throw new Error(data.error ?? "Não foi possível carregar os disparos.");
        }
        setPainel((atual) => ({
          ...data,
          lote: data.lote
            ? {
                ...data.lote,
                itens:
                  opcoes?.manterItens || opcoes?.silencioso ? (atual?.lote?.itens ?? []) : [],
              }
            : null,
        }));
        if (!opcoes?.silencioso) {
          setRascunhosTelefone({});
          setRascunhosEmail({});
          setRascunhosResponsavelId({});
        }
      } catch (error) {
        toast({
          variant: "error",
          title: "Disparo de cobrança",
          description: error instanceof Error ? error.message : "Falha ao carregar a tela.",
        });
      } finally {
        if (!opcoes?.silencioso) setCarregando(false);
      }
    },
    [toast],
  );

  useEffect(() => {
    void carregar();
  }, [carregar]);

  useEffect(() => {
    if (carregando || !condominioPaginaAtual) return;
    const { nome, qtdUnidades, itens } = condominioPaginaAtual;
    if (itens.length === qtdUnidades) return;
    const chaveAutoCarga = `${nome}\u0000${qtdUnidades}\u0000${itens.length}`;
    if (autoCargaCondominioRef.current === chaveAutoCarga) return;
    autoCargaCondominioRef.current = chaveAutoCarga;
    void carregarItensCondominio(nome, { silencioso: true });
  }, [
    carregando,
    carregarItensCondominio,
    condominioPaginaAtual,
    condominioPaginaAtual?.itens.length,
    condominioPaginaAtual?.nome,
    condominioPaginaAtual?.qtdUnidades,
  ]);

  useEffect(() => {
    if (painel?.lote?.status !== "enviando") return;
    const intervalo = window.setInterval(() => {
      void carregar({ silencioso: true, manterItens: true });
      setHistoricoVersao((atual) => atual + 1);
    }, 3000);
    return () => window.clearInterval(intervalo);
  }, [painel?.lote?.status, painel?.lote?.id, carregar]);

  async function salvarConfig(form: ConfigDisparoWhatsappForm) {
    setAcao("config");
    try {
      const response = await fetch("/api/integracao-whatsapp/disparos/config", {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Falha ao salvar");
      const processo =
        (typeof form.processoEdicaoMensagem === "string" && form.processoEdicaoMensagem.trim()) ||
        PROCESSO_DISPARO_USADO_NA_FILA;
      const statusSalvo = data.config?.mensagensPorProcesso?.[processo]?.mensagemStatus;
      const vinculouTemplate =
        typeof form.templateName === "string" && form.templateName.trim() !== "" && form.mensagem === undefined;
      const tituloToast = vinculouTemplate
        ? statusSalvo === "aprovada"
          ? "Template vinculado"
          : statusSalvo === "em_aprovacao"
            ? "Template vinculado (em análise na Meta)"
            : "Template vinculado"
        : statusSalvo === "em_aprovacao"
          ? "Enviado para aprovação na Meta"
          : statusSalvo === "aprovada"
            ? "Mensagem aprovada"
            : statusSalvo === "recusada"
              ? "Modelo recusado pela Meta"
              : "Configuração salva";
      toast({
        variant: statusSalvo === "recusada" ? "error" : "success",
        title: tituloToast,
        description:
          statusSalvo === "em_aprovacao"
            ? "A Meta pode levar até 24 horas. Você ainda pode editar o texto e enviar um novo modelo."
            : statusSalvo === "aprovada"
              ? "O texto já pode ser usado nos disparos da fila."
              : statusSalvo === "recusada"
                ? "Ajuste o texto em Configuração e envie novamente para aprovação."
                : undefined,
      });
      await carregar();
    } catch (error) {
      toast({
        variant: "error",
        title: "Configuração",
        description: error instanceof Error ? error.message : "Não foi possível salvar.",
      });
      throw error;
    } finally {
      setAcao(null);
    }
  }

  async function sincronizar() {
    setAcao("sync");
    try {
      const response = await fetch("/api/integracao-whatsapp/disparos/sincronizar", {
        method: "POST",
        credentials: "same-origin",
      });
      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error ?? "Falha ao atualizar");
      }
      await carregar();
      toast({ variant: "success", title: "Candidatos atualizados" });
    } catch (error) {
      toast({
        variant: "error",
        title: "Atualização",
        description: error instanceof Error ? error.message : "Não foi possível atualizar.",
      });
    } finally {
      setAcao(null);
    }
  }

  async function patchItens(
    updates: Array<{
      id: number;
      incluido?: boolean;
      telefone?: string;
      email?: string;
      responsavelId?: number;
    }>,
  ) {
    const response = await fetch("/api/integracao-whatsapp/disparos/itens", {
      method: "PATCH",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ itens: updates }),
    });
    if (!response.ok) {
      const data = await response.json();
      throw new Error(data.error ?? "Falha ao atualizar item");
    }
    const data = (await response.json()) as PainelDisparo;
    const nomeCondominioPatch =
      painel?.lote?.itens.find((item) => updates.some((patch) => patch.id === item.id))
        ?.nomeCondominio ??
      condominioPaginaAtual?.nome ??
      "";
    setPainel((atual) =>
      mesclarPainelDisparoItens(atual, data, nomeCondominioPatch.trim() || undefined),
    );
  }

  async function alternarInclusaoMassa(selecaoMassa: "incluir" | "excluir", condominioId?: number) {
    const response = await fetch("/api/integracao-whatsapp/disparos/itens", {
      method: "PATCH",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        selecaoMassa,
        ...(condominioId != null ? { condominioId } : {}),
      }),
    });
    if (!response.ok) {
      const data = await response.json();
      throw new Error(data.error ?? "Falha ao atualizar seleção");
    }
    const data = (await response.json()) as PainelDisparo;
    setPainel((atual) => {
      const itensLocais = atual?.lote?.itens ?? [];
      const itensAtualizados = aplicarSelecaoMassaItensDisparoLocais(
        itensLocais,
        selecaoMassa,
        {
          rascunhosTelefone,
          rascunhosResponsavelId,
        },
        condominioPaginaAtual?.nome,
      );
      const loteBase = data.lote ?? atual?.lote;
      return {
        ...data,
        lote: loteBase ? { ...loteBase, itens: itensAtualizados } : null,
      };
    });
    return data;
  }

  async function alternarInclusaoTodos() {
    if (
      !podeEditar ||
      pacoteDisparoRodando ||
      totalUnidadesCondominioPagina === 0 ||
      condominioIdPaginaAtual == null
    ) {
      return;
    }

    setAcao("incluir-massa");
    try {
      if (selecionadosCondominioPagina > 0) {
        await alternarInclusaoMassa("excluir", condominioIdPaginaAtual);
        return;
      }
      const incluidosAntes = selecionadosCondominioPagina;
      const data = await alternarInclusaoMassa("incluir", condominioIdPaginaAtual);
      const incluidosDepois =
        data?.resumoFila?.grupos?.find((grupo) => grupo.nome === condominioPaginaAtual?.nome)
          ?.qtdIncluidos ?? selecionadosCondominioPagina;
      const ignorados = totalUnidadesCondominioPagina - incluidosDepois;
      if (incluidosDepois === incluidosAntes) {
        toast({
          variant: "error",
          title: "WhatsApp",
          description: "Nenhum destino com WhatsApp válido para incluir neste condomínio.",
        });
      } else if (ignorados > 0) {
        toast({
          variant: "error",
          title: "Seleção parcial",
          description: `${ignorados} destino(s) sem WhatsApp válido foram ignorados.`,
        });
      }
    } catch (error) {
      toast({
        variant: "error",
        title: "Seleção",
        description:
          error instanceof Error ? error.message : "Não foi possível atualizar a seleção.",
      });
    } finally {
      setAcao(null);
    }
  }

  function responsavelIdExibido(item: ItemDisparo) {
    const candidatos = candidatosContatoDisparo(item);
    if (item.id in rascunhosResponsavelId) {
      const rascunho = rascunhosResponsavelId[item.id];
      if (rascunho != null && candidatos.some((vinculo) => vinculo.responsavelId === rascunho)) {
        return rascunho;
      }
    }
    if (item.responsavelId != null && candidatos.some((vinculo) => vinculo.responsavelId === item.responsavelId)) {
      return item.responsavelId;
    }
    return candidatos[0]?.responsavelId ?? null;
  }

  function telefoneExibido(item: ItemDisparo) {
    if (item.id in rascunhosTelefone) return rascunhosTelefone[item.id] ?? "";
    return formatarTelefoneParaExibicao(item.telefone);
  }

  function emailExibido(item: ItemDisparo) {
    if (item.id in rascunhosEmail) return rascunhosEmail[item.id] ?? "";
    return item.email ?? "";
  }

  function digitosTelefoneEfetivos(item: ItemDisparo) {
    return digitosTelefone(telefoneExibido(item));
  }

  function selecionarInquilinoDisparo(item: ItemDisparo, responsavelIdRaw: string) {
    const responsavelId = Number(responsavelIdRaw);
    const vinculo = vinculoSelecionadoDisparo(item, responsavelId);
    if (!vinculo) return;
    setRascunhosResponsavelId((atual) => ({ ...atual, [item.id]: responsavelId }));
    setRascunhosTelefone((atual) => ({
      ...atual,
      [item.id]: formatarTelefoneParaExibicao(vinculo.whatsapp || vinculo.telefone),
    }));
    setRascunhosEmail((atual) => ({ ...atual, [item.id]: vinculo.email ?? "" }));
  }

  function descartarAlteracoesPendentes() {
    setRascunhosTelefone({});
    setRascunhosEmail({});
    setRascunhosResponsavelId({});
    setCelulaAtiva(null);
  }

  async function salvarAlteracoesPendentes() {
    if (alteracoesPendentes.length === 0) return;

    for (const update of alteracoesPendentes) {
      if (
        update.telefone !== undefined &&
        update.telefone.trim() !== "" &&
        digitosTelefone(update.telefone).length < 10
      ) {
        toast({
          variant: "error",
          title: "Telefone",
          description: "Informe um WhatsApp válido (DDD + número) antes de salvar.",
        });
        return;
      }
      if (update.email !== undefined && update.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(update.email)) {
        toast({
          variant: "error",
          title: "E-mail",
          description: "Informe um e-mail válido antes de salvar.",
        });
        return;
      }
    }

    setSalvandoAlteracoes(true);
    try {
      await patchItens(alteracoesPendentes);
      setRascunhosTelefone({});
      setRascunhosEmail({});
      setRascunhosResponsavelId({});
      toast({
        variant: "success",
        title: "Alterações salvas",
        description:
          alteracoesPendentes.length === 1
            ? "1 contato atualizado."
            : `${alteracoesPendentes.length} contatos atualizados.`,
      });
    } catch (error) {
      toast({
        variant: "error",
        title: "Contato",
        description: error instanceof Error ? error.message : "Erro ao atualizar.",
      });
    } finally {
      setSalvandoAlteracoes(false);
    }
  }

  function iniciarFluxoEnvioManual(item: ItemDisparo, mensagem: string, rotuloDestino: string) {
    if (!podeEditar) return;
    if (!mensagem.trim()) {
      toast({
        variant: "error",
        title: "WhatsApp",
        description: "Não há texto de template para este condomínio. Configure em Configuração → Mensagens.",
      });
      return;
    }
    if (digitosTelefoneEfetivos(item).length < 10) {
      toast({
        variant: "error",
        title: "WhatsApp",
        description: "Informe um número válido antes de abrir o envio manual.",
      });
      return;
    }
    setEnvioManualDialog({ item, fase: "abrir", mensagem, rotuloDestino });
  }

  function abrirJanelaWhatsappEnvioManual() {
    if (!envioManualDialog) return;
    const link = hrefWhatsApp(telefoneExibido(envioManualDialog.item), envioManualDialog.mensagem);
    if (!link) return;
    window.open(link, "_blank", "noopener,noreferrer");
    setEnvioManualDialog((atual) => (atual ? { ...atual, fase: "confirmar" } : null));
  }

  async function registrarEnvioManual(item: ItemDisparo) {
    if (!podeEditar) return;
    if (envioManualEmAndamentoRef.current.has(item.id)) return;
    envioManualEmAndamentoRef.current.add(item.id);
    try {
      const response = await fetch("/api/integracao-whatsapp/disparos/envio-manual", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: item.id,
          telefone: telefoneExibido(item),
          confirmado: true,
        }),
      });
      const data = (await response.json()) as PainelDisparo & { error?: string };
      if (!response.ok) throw new Error(data.error ?? "Falha ao registrar o envio manual.");
      setPainel(data);
      setHistoricoVersao((atual) => atual + 1);
      setRascunhosTelefone((atual) => {
        if (!(item.id in atual)) return atual;
        const proximo = { ...atual };
        delete proximo[item.id];
        return proximo;
      });
    } catch (error) {
      toast({
        variant: "error",
        title: "Envio manual",
        description:
          error instanceof Error ? error.message : "Não foi possível registrar o envio no atendimento.",
      });
    } finally {
      envioManualEmAndamentoRef.current.delete(item.id);
    }
  }

  async function enviarSelecionados() {
    setConfirmarEnvio(false);
    setAcao("enviar");
    const toastId = toast({
      variant: "info",
      title: "Enviando mensagens",
      description:
        selecionadosCondominioPagina <= 25
          ? `Processando ${selecionadosCondominioPagina} destino(s) pelo assistente. Isso pode levar alguns minutos.`
          : `Processando o primeiro grupo de até ${primeiroPacoteCondominio} destino(s). Isso pode levar alguns minutos.`,
      loading: true,
      duration: 0,
    });
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 45_000);
    try {
      if (condominioIdPaginaAtual == null) {
        throw new Error("Selecione um condomínio na fila antes de enviar.");
      }
      const response = await fetch("/api/integracao-whatsapp/disparos/aprovar", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ condominioId: condominioIdPaginaAtual }),
        signal: controller.signal,
      });
      const data = (await response.json()) as {
        error?: string;
        iniciado?: boolean;
        destinos?: number;
        enviados?: number;
        falhas?: number;
        restantes?: number;
      };
      if (!response.ok) throw new Error(data.error ?? "Falha no envio");
      const destinos = Number(data.destinos ?? 0);
      const restantes = Number(data.restantes ?? 0);
      const iniciado = data.iniciado === true;
      dismiss(toastId);
      if (iniciado) {
        toast({
          variant: "success",
          title: "Envio iniciado",
          description:
            destinos > 25
              ? `Primeiro grupo de até 25 em processamento (${restantes} ainda aguardam o próximo envio). Acompanhe em Histórico de envio.`
              : `${destinos} destino(s) com o assistente. Acompanhe em Histórico de envio; a fila atualiza a cada poucos segundos.`,
        });
      } else {
        toast({
          variant: "success",
          title: restantes > 0 ? "Envio iniciado" : "Envio concluído",
          description:
            restantes > 0
              ? `${data.enviados ?? 0} mensagem(ns) no primeiro grupo. Atualize o painel após 5 minutos para o próximo grupo de até 25 (${restantes} ainda na fila).`
              : `${data.enviados ?? 0} enviada(s), ${data.falhas ?? 0} falha(s).`,
        });
      }
      await carregar({ silencioso: true, manterItens: true });
      setHistoricoVersao((atual) => atual + 1);
    } catch (error) {
      dismiss(toastId);
      const abortado = error instanceof DOMException && error.name === "AbortError";
      toast({
        variant: "error",
        title: "Envio",
        description: abortado
          ? "A requisição demorou demais. Atualize o painel (ícone ao lado de Configuração) para ver se o envio foi registrado ou tente novamente."
          : error instanceof Error
            ? error.message
            : "Não foi possível enviar.",
      });
      await carregar({ silencioso: true, manterItens: true });
    } finally {
      window.clearTimeout(timeoutId);
      setAcao(null);
    }
  }

  if (carregando && !painel) {
    return (
      <WorkspaceShell>
        <PageHeader
          title="Disparo de cobrança"
          description="Dispare régua de cobrança para unidades inadeimplentes"
          icon={WhatsAppIcon}
          actions={
            <div className="flex flex-wrap items-center gap-sm" aria-hidden="true">
              <Skeleton className="size-10 rounded-md" />
              <Skeleton className="h-10 w-44 rounded-md" />
              <Skeleton className="h-10 w-36 rounded-md" />
            </div>
          }
        />
        <PageContent className="flex flex-col gap-lg">
          <div className="flex flex-col gap-sm border-b border-border-subtle min-[768px]:flex-row min-[768px]:items-end min-[768px]:justify-between">
            <DisparoWhatsappVisaoTabs
              className="min-w-0 w-full flex-1"
              value={visao}
              onValueChange={setVisao}
            />
          </div>
          {visao === "fila" ? (
            <SkeletonDisparoWhatsapp label="Carregando disparos" />
          ) : (
            <DisparoHistoricoEnvioPainel
              ativo
              atualizarVersao={historicoVersao}
              podeEditar={podeEditar}
              onReversaoEnvioManual={() => void carregar()}
            />
          )}
        </PageContent>
      </WorkspaceShell>
    );
  }

  const emptyState = (
    <EmptyState
      icon={<Icon icon={WhatsAppIcon} size="lg" className="text-[#25D366]" />}
      title={painel?.config.ativo ? "Nenhum destino elegível" : "Nenhum candidato na fila"}
      description={
        painel?.config.ativo
          ? "Confira se há débitos vencidos após o prazo do condomínio e unidades em cobrança ativa."
          : "Ative condomínios em Condomínios no disparo."
      }
    />
  );

  return (
    <WorkspaceShell>
      <PageHeader
        title="Disparo de cobrança"
        description="Dispare régua de cobrança para unidades inadeimplentes"
        icon={WhatsAppIcon}
        actions={
          <DisparoWhatsappHeaderActions
            podeEditar={podeEditar}
            sincronizandoCandidatos={sincronizandoCandidatos}
            atualizandoResumoFila={atualizandoResumoFila}
            refreshFilaAnimado={refreshFilaAnimado}
            onSincronizar={() => void sincronizar()}
            config={configSheetDisparo}
            salvandoConfig={acao === "config"}
            onSalvarConfig={salvarConfig}
            onConexaoAlterada={() => {
              void carregar();
            }}
          />
        }
      />
      <PageContent className="flex flex-col gap-lg">
        <div className="flex flex-col gap-sm border-b border-border-subtle min-[768px]:flex-row min-[768px]:items-end min-[768px]:justify-between">
          <DisparoWhatsappVisaoTabs
            className="min-w-0 w-full flex-1"
            value={visao}
            onValueChange={setVisao}
          />
        </div>

        {visao === "historico" ? (
          <DisparoHistoricoEnvioPainel
            ativo
            atualizarVersao={historicoVersao}
            podeEditar={podeEditar}
            onReversaoEnvioManual={() => void carregar()}
          />
        ) : null}

        {visao === "fila" ? (
        <>
        {mensagemAtualizacaoFila ? (
          <div
            role="status"
            aria-live="polite"
            className="flex items-center gap-sm rounded-lg border border-border-subtle bg-surface-subtle px-md py-sm text-body-sm text-on-surface-variant"
          >
            <Loader2 className="size-4 shrink-0 animate-spin text-brass" aria-hidden />
            <span>{mensagemAtualizacaoFila}</span>
          </div>
        ) : null}
        {totalItensFila > 0 ? (
          <div className="flex flex-wrap items-center justify-between gap-md rounded-xl border border-border-subtle bg-surface-subtle px-md py-sm">
            <div className="flex flex-wrap items-center gap-sm">
              {podeEditar && totalUnidadesCondominioPagina > 0 ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => void alternarInclusaoTodos()}
                  disabled={pacoteDisparoRodando || acao === "incluir-massa"}
                >
                  {selecionadosCondominioPagina > 0 ? (
                    <>
                      <ListX className="size-4" aria-hidden />
                      Desmarcar tudo
                    </>
                  ) : (
                    <>
                      <ListChecks className="size-4" aria-hidden />
                      Selecionar tudo
                    </>
                  )}
                </Button>
              ) : null}
              {painel?.lote ? (
                <Badge
                  variant={variantBadgeStatusLoteDisparoWhatsapp(painel.lote.status)}
                  className="gap-1"
                >
                  {painel.lote.status === "em_revisao" ? <Icon icon={Info} size="sm" /> : null}
                  {rotuloStatusLoteDisparoWhatsapp(painel.lote.status)}
                </Badge>
              ) : null}
            </div>
            {podeEditar ? (
              <Button
                type="button"
                onClick={() => setConfirmarEnvio(true)}
                disabled={selecionadosCondominioPagina === 0 || bloqueioBotaoEnviar}
                aria-busy={acao === "enviar"}
              >
                {acao === "enviar" ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden />
                ) : (
                  <Send className="size-4" aria-hidden />
                )}
                {acao === "enviar" ? "Enviando…" : "Enviar selecionados"}
              </Button>
            ) : null}
          </div>
        ) : null}

        {totalItensFila === 0 ? (
          emptyState
        ) : (
          <div
            ref={filaListaRef}
            className="flex flex-col gap-lg"
            aria-label="Fila de disparos por condomínio"
            aria-busy={filaEmAtualizacao}
          >
            {gruposCondominioPagina.map((grupo) => {
              const aberto = condominiosAbertos.has(grupo.chave);
              const painelId = `disparo-condo-${grupo.chave.replace(/\s+/g, "-").toLowerCase()}`;
              const qtdUnidades = grupo.qtdUnidades;
              const qtdIncluidos = grupo.qtdIncluidos;
              const filaIncompleta = grupo.itens.length < qtdUnidades;
              const carregandoGrupo = carregandoCondominio === grupo.nome;
              const erroGrupo = erroCargaCondominio[grupo.nome];
              const exibirSkeletonUnidades =
                filaIncompleta &&
                (carregandoGrupo || (grupo.itens.length === 0 && !erroGrupo));

              return (
                <section
                  key={grupo.chave}
                  className="overflow-hidden rounded-lg border border-border-subtle bg-surface-card shadow-card"
                >
                  <h3 className="text-label-lg text-on-surface">
                    <div className="hidden md:block">
                      <div
                        className={listGroupAccordionDesktopHeaderGridClassName(
                          listGroupAccordionActionColumn12,
                        )}
                      >
                        <button
                          type="button"
                          className={listGroupAccordionDesktopToggleSubgridClassName}
                          aria-expanded={aberto}
                          aria-controls={painelId}
                          onClick={() => alternarCondominio(grupo)}
                        >
                          <span className="flex min-w-0 items-center gap-sm">
                            <span className={listGroupAccordionCondominiumIconClassName} aria-hidden>
                              <Icon icon={Building2} size="sm" />
                            </span>
                            <span className="min-w-0">
                              <span className="block truncate font-semibold text-on-surface">
                                {grupo.nome}
                              </span>
                              <span className="mt-xs block text-body-sm font-normal text-on-surface-variant">
                                {qtdUnidades} unidade{qtdUnidades === 1 ? "" : "s"}
                                {qtdIncluidos > 0
                                  ? ` · ${qtdIncluidos} selecionada${qtdIncluidos === 1 ? "" : "s"}`
                                  : ""}
                                {filaIncompleta && carregandoGrupo ? (
                                  <span className="mt-xs flex items-center gap-1 text-on-surface-variant">
                                    <Loader2 className="size-3.5 animate-spin" aria-hidden />
                                    Carregando destinos…
                                  </span>
                                ) : null}
                              </span>
                            </span>
                          </span>
                          <span
                            className={`${listGroupAccordionChevronClassName} ${listGroupAccordionChevronDesktopClassName}`}
                            aria-hidden
                          >
                            <Icon
                              icon={ChevronDown}
                              size="sm"
                              className={`transition-transform duration-200 ${aberto ? "rotate-180" : ""}`}
                            />
                          </span>
                        </button>
                      </div>
                    </div>
                    <button
                      type="button"
                      className={`${listGroupAccordionToggleClassName} md:hidden`}
                      aria-expanded={aberto}
                      aria-controls={painelId}
                      onClick={() => alternarCondominio(grupo)}
                    >
                      <span className="flex min-w-0 items-center gap-sm">
                        <span className={listGroupAccordionCondominiumIconClassName} aria-hidden>
                          <Icon icon={Building2} size="sm" />
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate font-semibold text-on-surface">{grupo.nome}</span>
                          <span className="mt-xs block text-body-sm font-normal text-on-surface-variant">
                            {qtdUnidades} unidade{qtdUnidades === 1 ? "" : "s"}
                            {filaIncompleta && carregandoGrupo ? (
                              <span className="mt-xs flex items-center gap-1">
                                <Loader2 className="size-3.5 animate-spin" aria-hidden />
                                Carregando destinos…
                              </span>
                            ) : null}
                          </span>
                        </span>
                      </span>
                      <span className={listGroupAccordionChevronClassName} aria-hidden>
                        <Icon
                          icon={ChevronDown}
                          size="sm"
                          className={`transition-transform duration-200 ${aberto ? "rotate-180" : ""}`}
                        />
                      </span>
                    </button>
                  </h3>

                  {aberto ? (
                    <div
                      id={painelId}
                      role="region"
                      aria-label={`Destinos de ${grupo.nome}`}
                      className={listGroupAccordionPanelClassName}
                    >
                      {exibirSkeletonUnidades ? (
                        <div className="px-md pb-md">
                          <SkeletonDisparoWhatsapp label={`Carregando unidades de ${grupo.nome}`} />
                        </div>
                      ) : null}
                      {grupo.itens.length > 0 ? (
                      <Table
                        aria-label={`Unidades de ${grupo.nome}`}
                        showExport={false}
                        containerClassName={listGroupEmbeddedTableContainerContentLastClassName}
                      >
                        <TableHeader className={listGroupEmbeddedTableHeaderClassName}>
                          <TableRow className="border-border-subtle/50 hover:bg-transparent">
                            <TableHead align="center">Incluir</TableHead>
                            <TableHead>Unidade</TableHead>
                            <TableHead>Proprietário</TableHead>
                            <TableHead>Vínculo</TableHead>
                            <TableHead>WhatsApp</TableHead>
                            <TableHead>E-mail</TableHead>
                            <TableHead>Atraso</TableHead>
                            <TableHead>Débito</TableHead>
                            <TableHead>Status</TableHead>
                            <TableHead align="center">Manual</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {grupo.itens.map((item) => {
                            const unidade = identificacaoUnidadeDisparo(item);
                            const inquilinos = candidatosContatoDisparo(item);
                            const responsavelIdAtual = responsavelIdExibido(item);
                            const vinculoAtual =
                              inquilinos.find((vinculo) => vinculo.responsavelId === responsavelIdAtual) ??
                              inquilinos[0] ??
                              null;
                            const nomeCondomino =
                              vinculoAtual?.nome?.trim() || item.nomeTitular.trim();
                            const mensagemWhatsappManual = painel
                              ? montarTextoWhatsappManualDisparoItem({
                                  config: painel.config,
                                  condominioId: item.condominioId,
                                  corpoEditorPorTemplateName: corpoEditorMetaParaCondominio(
                                    item.condominioId,
                                  ),
                                  variaveisTemplate: item.variaveisTemplate,
                                  nomeColaborador: primeiroNomeColaborador,
                                  overrides: {
                                    nome: nomeCondomino.split(/\s+/)[0] || "condômino",
                                    unidade,
                                    condominio: item.nomeCondominio.trim(),
                                    referencia_debito: item.referenciaDebito.trim(),
                                    dias_atraso: String(item.diasAtraso),
                                  },
                                })
                              : "";
                            return (
                              <TableRow key={item.id} className={inadimplenciaDebitoRowClassName}>
                                <TableCell align="center">
                                  <div className="flex justify-center">
                                    <Switch
                                      id={`incluir-disparo-${item.id}`}
                                      checked={item.incluido}
                                      disabled={!podeEditar || acao === "enviar"}
                                      onChange={(event) => {
                                        const incluir = event.target.checked;
                                        if (incluir && digitosTelefoneEfetivos(item).length < 10) {
                                          toast({
                                            variant: "error",
                                            title: "WhatsApp",
                                            description:
                                              "Informe o número do WhatsApp antes de incluir este condômino.",
                                          });
                                          return;
                                        }
                                        const patch: {
                                          id: number;
                                          incluido: boolean;
                                          telefone?: string;
                                        } = {
                                          id: item.id,
                                          incluido: incluir,
                                        };
                                        if (incluir && item.id in rascunhosTelefone) {
                                          patch.telefone = rascunhosTelefone[item.id];
                                        }
                                        void patchItens([patch])
                                          .then(() => {
                                            if (patch.telefone === undefined) return;
                                            setRascunhosTelefone((atual) => {
                                              if (!(item.id in atual)) return atual;
                                              const proximo = { ...atual };
                                              delete proximo[item.id];
                                              return proximo;
                                            });
                                          })
                                          .catch((error) => {
                                            toast({
                                              variant: "error",
                                              title: "Item",
                                              description:
                                                error instanceof Error
                                                  ? error.message
                                                  : "Erro ao atualizar.",
                                            });
                                          });
                                      }}
                                      aria-label={`Incluir unidade ${unidade}`}
                                    />
                                  </div>
                                </TableCell>
                                <TableCell className="align-middle font-medium whitespace-nowrap">
                                  <div className="flex items-center gap-sm">
                                    <span
                                      className={inadimplenciaRelatorioUnitIconClassName}
                                      aria-hidden
                                    >
                                      <Icon icon={DoorOpen} size="sm" />
                                    </span>
                                    <span>{unidade}</span>
                                  </div>
                                </TableCell>
                                <TableCell>
                                  <SeletorInquilinoDisparo
                                    inquilinos={inquilinos}
                                    valor={responsavelIdAtual}
                                    disabled={!podeEditar || acao === "enviar"}
                                    ariaLabel={`Proprietário da unidade ${unidade}`}
                                    onChange={(responsavelId) => {
                                      selecionarInquilinoDisparo(item, responsavelId);
                                    }}
                                  />
                                </TableCell>
                                <TableCell>
                                  {!vinculoAtual ? (
                                    <span className="text-on-surface-variant">—</span>
                                  ) : (
                                    <Badge variant={variantBadgeTipoVinculoDisparo(vinculoAtual.tipo)}>
                                      {rotuloTipoVinculoDisparo(vinculoAtual.tipo)}
                                    </Badge>
                                  )}
                                </TableCell>
                                <TableCell>
                                  <CelulaTextoEditavelDisparo
                                    valor={telefoneExibido(item)}
                                    placeholder="(00) 00000-0000"
                                    ariaLabel={`WhatsApp da unidade ${unidade}`}
                                    disabled={!podeEditar || acao === "enviar"}
                                    ativa={celulaAtiva === `${item.id}:telefone`}
                                    comRascunho={item.id in rascunhosTelefone}
                                    type="tel"
                                    inputMode="tel"
                                    autoComplete="tel"
                                    onAtivar={() => setCelulaAtiva(`${item.id}:telefone`)}
                                    onDesativar={() => setCelulaAtiva(null)}
                                    onChange={(valor) => {
                                      setRascunhosTelefone((atual) => ({
                                        ...atual,
                                        [item.id]: valor,
                                      }));
                                    }}
                                  />
                                </TableCell>
                                <TableCell>
                                  <CelulaTextoEditavelDisparo
                                    valor={emailExibido(item)}
                                    placeholder="nome@email.com"
                                    ariaLabel={`E-mail da unidade ${unidade}`}
                                    disabled={!podeEditar || acao === "enviar"}
                                    ativa={celulaAtiva === `${item.id}:email`}
                                    comRascunho={item.id in rascunhosEmail}
                                    type="email"
                                    inputMode="email"
                                    autoComplete="email"
                                    onAtivar={() => setCelulaAtiva(`${item.id}:email`)}
                                    onDesativar={() => setCelulaAtiva(null)}
                                    onChange={(valor) => {
                                      setRascunhosEmail((atual) => ({
                                        ...atual,
                                        [item.id]: valor,
                                      }));
                                    }}
                                  />
                                </TableCell>
                                <TableCell>{item.diasAtraso}d</TableCell>
                                <TableCell>{item.referenciaDebito || "—"}</TableCell>
                                <TableCell>
                                  <Badge
                                    variant={variantBadgeStatusItemDisparoWhatsapp(
                                      item.status,
                                      painel?.lote?.status === "enviando" && item.incluido,
                                    )}
                                  >
                                    {rotuloStatusItemDisparoWhatsapp(item.status, {
                                      enviandoPacote:
                                        painel?.lote?.status === "enviando" && item.incluido,
                                    })}
                                  </Badge>
                                </TableCell>
                                <TableCell align="center">
                                  <div className="flex justify-center">
                                    <BotaoWhatsappManualDisparo
                                      telefone={telefoneExibido(item)}
                                      mensagem={mensagemWhatsappManual}
                                      rotuloDestino={unidade}
                                      disabled={!mensagemWhatsappManual.trim()}
                                      onSolicitarEnvio={
                                        podeEditar
                                          ? () =>
                                              iniciarFluxoEnvioManual(
                                                item,
                                                mensagemWhatsappManual,
                                                unidade,
                                              )
                                          : undefined
                                      }
                                      onSemTelefone={() => {
                                        toast({
                                          variant: "error",
                                          title: "WhatsApp",
                                          description: mensagemWhatsappManual.trim()
                                            ? "Informe um número válido antes de abrir o envio manual."
                                            : "Não há texto de template para este condomínio. Configure em Configuração → Mensagens.",
                                        });
                                      }}
                                    />
                                  </div>
                                </TableCell>
                              </TableRow>
                            );
                          })}
                        </TableBody>
                      </Table>
                      ) : erroGrupo ? (
                        <p className="px-md pb-md text-body-sm text-error">{erroGrupo}</p>
                      ) : null}
                    </div>
                  ) : null}
                </section>
              );
            })}
            {paginaCondominio.total > 0 ? (
              <Pagination
                page={paginaCondominio.page}
                total={paginaCondominio.total}
                pageCount={paginaCondominio.pageCount}
                onPageChange={irParaPaginaCondominio}
                itemLabel={paginaCondominio.total === 1 ? "condomínio" : "condomínios"}
                {...paginacaoUmCondominio}
              />
            ) : null}
          </div>
        )}
        </>
        ) : null}

        <ConfirmDialog
          open={confirmarEnvio}
          onOpenChange={setConfirmarEnvio}
          title="Confirmar envio"
          description={
            selecionadosCondominioPagina <= 25
              ? `Serão enviadas ${selecionadosCondominioPagina} mensagem(ns) deste condomínio. Cada envio bem-sucedido registra uma tentativa de cobrança no painel de atendimento da unidade.`
              : `O envio deste condomínio usa grupos de até 25 mensagens, com 5 minutos entre grupos. Agora sai o primeiro grupo (${primeiroPacoteCondominio}). As demais continuam sozinhas. Cada envio bem-sucedido registra uma tentativa de cobrança no painel de atendimento.`
          }
          confirmLabel="Enviar"
          onConfirm={() => void enviarSelecionados()}
        />

        <ConfirmDialog
          open={envioManualDialog !== null}
          onOpenChange={(open) => {
            if (!open) setEnvioManualDialog(null);
          }}
          title={
            envioManualDialog?.fase === "confirmar"
              ? "Registrar disparo no atendimento?"
              : "Envio manual pelo WhatsApp"
          }
          description={
            envioManualDialog?.fase === "confirmar"
              ? `Confirme somente se a mensagem foi enviada para a unidade ${envioManualDialog.rotuloDestino}. Caso contrário, o painel de atendimento não deve registrar tentativa de disparo.`
              : `Abriremos o WhatsApp para a unidade ${envioManualDialog?.rotuloDestino ?? ""}. Depois de enviar a mensagem, confirme para registrar a tentativa no painel de atendimento.`
          }
          confirmLabel={
            envioManualDialog?.fase === "confirmar" ? "Sim, mensagem enviada" : "Abrir WhatsApp"
          }
          cancelLabel={envioManualDialog?.fase === "confirmar" ? "Não enviei" : "Cancelar"}
          onConfirm={() => {
            if (envioManualDialog?.fase === "confirmar") {
              void registrarEnvioManual(envioManualDialog.item).finally(() => setEnvioManualDialog(null));
              return;
            }
            abrirJanelaWhatsappEnvioManual();
          }}
        />
      </PageContent>

      {visao === "fila" && podeEditar && alteracoesPendentes.length > 0 ? (
        <div
          className="pointer-events-none fixed bottom-[4.25rem] left-1/2 z-[70] w-max max-w-[calc(100vw-2rem)] -translate-x-1/2 min-[480px]:bottom-[3.25rem]"
          role="region"
          aria-label="Salvar alterações de contato"
        >
          <div className="pointer-events-auto flex flex-col items-center gap-sm rounded-xl border border-border-subtle bg-surface-card/95 px-md py-sm shadow-card backdrop-blur-sm min-[640px]:flex-row min-[640px]:gap-md">
            <p className="text-center text-body-sm font-medium text-on-surface-variant">
              {alteracoesPendentes.length === 1
                ? "1 contato alterado"
                : `${alteracoesPendentes.length} contatos alterados`}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-sm">
              <button
                type="button"
                disabled={salvandoAlteracoes}
                className={fabFlutuanteNeutroClassName}
                onClick={() => descartarAlteracoesPendentes()}
              >
                <span className="flex size-9 items-center justify-center rounded-full bg-surface-subtle">
                  <Icon icon={X} size="lg" className="text-on-surface-variant" aria-hidden />
                </span>
                <span className="text-label-md font-semibold">Descartar</span>
              </button>
              <button
                type="button"
                disabled={salvandoAlteracoes || acao === "enviar"}
                className={fabFlutuantePrimarioClassName}
                onClick={() => void salvarAlteracoesPendentes()}
              >
                <span className="flex size-9 items-center justify-center rounded-full bg-on-primary/15">
                  {salvandoAlteracoes ? (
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
      ) : null}
    </WorkspaceShell>
  );
}