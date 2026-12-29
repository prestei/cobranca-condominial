"use client";

import {
  ChevronDown,
  Copy,
  Download,
  ExternalLink,
  FileText,
  FileType,
  FileWarning,
  type LucideIcon,
} from "lucide-react";
import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { WhatsAppIcon } from "@/components/icons/whatsapp-icon";
import { Icon } from "@/components/ui/icon";
import { useToast } from "@/components/ui/toast";
import { useCadastrosStatus } from "@/context/cadastros-context";
import { nomeCondominio } from "@/data/catalogo";
import { usePermissao } from "@/hooks/use-permissao";
import {
  contatoResponsavelDaUnidade,
  hrefWhatsApp,
  hrefWhatsAppEnviarTexto,
  mensagemLinkAssinaturaClicksignWhatsApp,
  mensagemMinutaWhatsApp,
  numeroWhatsAppPreferido,
} from "@/lib/contato-responsavel";
import { rotuloIdentificacaoUnidade } from "@/shared/lib/fila-helpers";
import { digitosTelefone } from "@/lib/telefone";
import {
  MinutaComplementoSheet,
  type AlvoMinutaApi,
  type MinutaPendenciasResposta,
} from "@/components/negociacoes/minuta-complemento-sheet";

type FormatoTermo = "docx" | "pdf";
type DestinoMinutaGerada = "download" | "whatsapp" | "clicksign";

type AssinaturaClicksignUi = {
  linkDevedor: string;
  linkEscritorio: string;
  enviadoEm: string;
  reutilizado?: boolean;
  pdfReutilizado?: boolean;
};

const API_ASSINATURA_CLICKSIGN = (id: number) => `/api/propostas/${id}/minuta/assinatura-clicksign`;

const opcoesFormatoMinuta: Array<{ id: FormatoTermo; label: string; icon: LucideIcon }> = [
  { id: "docx", label: "DOCX", icon: FileText },
  { id: "pdf", label: "PDF", icon: FileType },
];

/** Reative quando o envio manual da minuta pelo WhatsApp estiver liberado. */
const EXIBIR_ENVIO_MINUTA_WHATSAPP = false;

type PropsBase = {
  unidadeId: number;
  condominioId: number;
  className?: string;
  disabled?: boolean;
  children?: ReactNode;
  /** Atalho da unidade: formulário e formatos no mesmo painel, sem etapas extras. */
  painelUnidade?: boolean;
  complementoFormId?: string;
  onRodapeComplementoExterno?: (
    estado: { formId: string; saveLabel: string; saveDisabled: boolean } | null,
  ) => void;
  cabecalhoEtapaEnvio?: {
    indice: number;
    titulo: string;
    descricao: string;
  };
};

type PropsProposta = PropsBase & {
  origem?: "proposta";
  propostaId: number;
  minutaGoogleDocumentId?: string | null;
  onMinutaDocumentIdChange?: (documentId: string) => void;
};

type PropsUnidade = PropsBase & {
  origem: "unidade";
  propostaId?: never;
  minutaGoogleDocumentId?: never;
  onMinutaDocumentIdChange?: never;
};

type Props = PropsProposta | PropsUnidade;

function alvoMinutaDeProps(props: Props): AlvoMinutaApi {
  return props.origem === "unidade"
    ? { tipo: "unidade", id: props.unidadeId }
    : { tipo: "proposta", id: props.propostaId };
}

function urlBaseMinuta(alvo: AlvoMinutaApi) {
  return alvo.tipo === "unidade"
    ? `/api/unidades/${alvo.id}/minuta`
    : `/api/propostas/${alvo.id}/minuta`;
}

/** Desacelera perto do fim — a geração costuma levar 1–3 min no servidor + Google Docs. */
function progressoGeracaoTermo(elapsedMs: number) {
  return Math.min(92, 92 * (1 - Math.exp(-elapsedMs / 55_000)));
}

function descricaoProgressoGeracaoTermo(pct: number, formato: FormatoTermo) {
  const base = "Gerando o termo e preparando o download";
  const formatoRotulo = formato === "pdf" ? "PDF" : "DOCX";
  if (pct < 15) {
    return `${base} (${formatoRotulo})… pode levar de 1 a 3 minutos. Não feche a página.`;
  }
  return `${base}… ${pct}% (aguarde até concluir)`;
}

function rotuloFormato(formato: FormatoTermo) {
  return formato === "pdf" ? "PDF" : "DOCX";
}

const TIMEOUT_MS_POST_ASSINATURA_CLICKSIGN = 4 * 60 * 1000;

function nomeArquivoResposta(contentDisposition: string | null): string | null {
  if (!contentDisposition) return null;
  const simples = /filename="([^"]+)"/i.exec(contentDisposition);
  return simples?.[1] ?? null;
}

async function copiarTexto(texto: string) {
  try {
    await navigator.clipboard.writeText(texto);
    return true;
  } catch {
    return false;
  }
}

function dispararDownloadBlob(blob: Blob, nome: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = nome;
  link.rel = "noopener";
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export function MinutaGerarBaixarButton(props: Props) {
  const {
    unidadeId,
    condominioId,
    className,
    disabled,
    children,
    cabecalhoEtapaEnvio,
    painelUnidade = false,
    complementoFormId,
    onRodapeComplementoExterno,
  } = props;
  const origemUnidade = props.origem === "unidade";
  const propostaId = props.origem === "unidade" ? 0 : props.propostaId;
  const minutaGoogleDocumentId = props.origem === "unidade" ? undefined : props.minutaGoogleDocumentId;
  const onMinutaDocumentIdChange =
    props.origem === "unidade" ? undefined : props.onMinutaDocumentIdChange;
  const alvoMinuta = useMemo(() => alvoMinutaDeProps(props), [
    props.origem,
    props.origem === "unidade" ? props.unidadeId : props.propostaId,
  ]);
  const { toast, dismiss, updateToast } = useToast();
  const { cadastros, refetchReferencias } = useCadastrosStatus();
  const { pode } = usePermissao();
  const podeGerar = pode("negociacoes", "ler") || pode("atendimentos", "ler");
  const [gerando, setGerando] = useState(false);
  const [documentId, setDocumentId] = useState(minutaGoogleDocumentId?.trim() ?? "");
  const [menuAberto, setMenuAberto] = useState(false);
  const [sheetComplementoAberto, setSheetComplementoAberto] = useState(false);
  const [pendenciasMinuta, setPendenciasMinuta] = useState<MinutaPendenciasResposta | null>(null);
  const [formatoPendente, setFormatoPendente] = useState<FormatoTermo | null>(null);
  const [destinoAposComplemento, setDestinoAposComplemento] = useState<DestinoMinutaGerada>("download");
  const [dialogWhatsappAberto, setDialogWhatsappAberto] = useState(false);
  const [opcoesMinutaDownload, setOpcoesMinutaDownload] = useState<{
    primeiroVencimento?: string;
    vencimentoBoletoHonorarios?: string;
  }>({});
  const [contagemPendenciasMinuta, setContagemPendenciasMinuta] = useState(0);
  const [verificandoPendenciasMinuta, setVerificandoPendenciasMinuta] = useState(false);
  const [pendenciasMinutaConfirmadas, setPendenciasMinutaConfirmadas] = useState(false);
  const [contatoMinutaServidor, setContatoMinutaServidor] = useState<
    NonNullable<MinutaPendenciasResposta["contexto"]["contato"]> | null
  >(null);
  const [atualizarPendenciasToken, setAtualizarPendenciasToken] = useState(0);
  const [exigirContatoWhatsapp, setExigirContatoWhatsapp] = useState(false);
  const [clicksignConectada, setClicksignConectada] = useState(false);
  const [assinaturaClicksign, setAssinaturaClicksign] = useState<AssinaturaClicksignUi | null>(null);
  const [enviandoClicksign, setEnviandoClicksign] = useState(false);
  const menuId = useId();
  const botaoRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const clicksignEmAndamentoRef = useRef(false);
  const autoClicksignDisparadoRef = useRef(false);
  const pendenciasMinutaJaBloquearamRef = useRef(false);
  const progressoQuadroRef = useRef(0);
  const isClient = useSyncExternalStore(
    () => () => undefined,
    () => true,
    () => false,
  );

  useEffect(() => {
    setDocumentId(minutaGoogleDocumentId?.trim() ?? "");
  }, [minutaGoogleDocumentId]);

  useEffect(() => {
    autoClicksignDisparadoRef.current = false;
    pendenciasMinutaJaBloquearamRef.current = false;
    setContagemPendenciasMinuta(0);
    setPendenciasMinutaConfirmadas(false);
    setVerificandoPendenciasMinuta(false);
  }, [propostaId, unidadeId, origemUnidade]);

  useEffect(() => {
    if (contagemPendenciasMinuta > 0) {
      pendenciasMinutaJaBloquearamRef.current = true;
    }
  }, [contagemPendenciasMinuta]);

  useEffect(() => {
    if (!onRodapeComplementoExterno) return;
    const inlineAtivo =
      painelUnidade && pendenciasMinutaConfirmadas && contagemPendenciasMinuta > 0 && Boolean(pendenciasMinuta);
    if (!inlineAtivo) onRodapeComplementoExterno(null);
  }, [
    contagemPendenciasMinuta,
    onRodapeComplementoExterno,
    painelUnidade,
    pendenciasMinuta,
    pendenciasMinutaConfirmadas,
  ]);

  useEffect(() => {
    if (!podeGerar || origemUnidade) return;
    let cancelado = false;
    void fetch(API_ASSINATURA_CLICKSIGN(propostaId), { credentials: "same-origin" })
      .then(async (res) => {
        if (!res.ok || cancelado) return;
        const data = (await res.json()) as {
          integracao?: { conectado?: boolean };
          assinatura?: AssinaturaClicksignUi | null;
        };
        if (cancelado) return;
        setClicksignConectada(data.integracao?.conectado === true);
        if (data.assinatura?.linkDevedor && data.assinatura.linkEscritorio) {
          setAssinaturaClicksign(data.assinatura);
        }
      })
      .catch(() => undefined);
    return () => {
      cancelado = true;
    };
  }, [origemUnidade, podeGerar, propostaId, atualizarPendenciasToken]);

  useEffect(() => {
    if (!podeGerar) return;
    let ativo = true;
    setVerificandoPendenciasMinuta(true);
    const params = new URLSearchParams();
    const pv = opcoesMinutaDownload.primeiroVencimento?.trim();
    const vb = opcoesMinutaDownload.vencimentoBoletoHonorarios?.trim();
    if (pv) params.set("primeiroVencimento", pv);
    if (vb) params.set("vencimentoBoletoHonorarios", vb);
    const qs = params.toString();
    void fetch(`${urlBaseMinuta(alvoMinuta)}/pendencias${qs ? `?${qs}` : ""}`, {
      credentials: "same-origin",
    })
      .then(async (res) => {
        const data = (await res.json()) as MinutaPendenciasResposta & { error?: string };
        if (!res.ok) throw new Error(data.error);
        return data;
      })
      .then((data) => {
        if (!ativo) return;
        setContagemPendenciasMinuta(data.pendencias.length);
        setContatoMinutaServidor(data.contexto.contato ?? null);
        setPendenciasMinuta(data);
        setPendenciasMinutaConfirmadas(true);
      })
      .catch(() => {
        if (!ativo) return;
        setPendenciasMinutaConfirmadas(true);
      })
      .finally(() => {
        if (ativo) setVerificandoPendenciasMinuta(false);
      });
    return () => {
      ativo = false;
    };
  }, [alvoMinuta, atualizarPendenciasToken, opcoesMinutaDownload, podeGerar]);

  useLayoutEffect(() => {
    if (!menuAberto) return;
    const botao = botaoRef.current;
    const menu = menuRef.current;
    if (!botao || !menu) return;

    function place() {
      if (!botao || !menu) return;
      const rect = botao.getBoundingClientRect();
      const gap = 4;
      const margin = 8;
      const spaceBelow = window.innerHeight - rect.bottom - gap - margin;
      const spaceAbove = rect.top - gap - margin;
      const openUp = spaceBelow < 120 && spaceAbove > spaceBelow;
      const menuHeight = menu.offsetHeight;
      const menuWidth = Math.max(menu.offsetWidth, rect.width);
      menu.style.width = `${menuWidth}px`;
      const top = openUp
        ? Math.max(margin, rect.top - gap - menuHeight)
        : Math.min(rect.bottom + gap, window.innerHeight - margin - menuHeight);
      let left = rect.left;
      const maxLeft = window.innerWidth - menuWidth - margin;
      if (left > maxLeft) left = Math.max(margin, maxLeft);
      if (left < margin) left = margin;
      menu.style.top = `${top}px`;
      menu.style.left = `${left}px`;
    }

    place();
    menu.querySelector<HTMLButtonElement>('[role="menuitem"]')?.focus();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [menuAberto]);

  useEffect(() => {
    if (!menuAberto) return;

    function onPointerDown(event: PointerEvent) {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (botaoRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setMenuAberto(false);
    }

    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [menuAberto]);

  if (!podeGerar) return null;

  function sinalizarAtualizacaoPendencias() {
    setAtualizarPendenciasToken((atual) => atual + 1);
  }

  async function atualizarDocumentIdDaProposta() {
    if (origemUnidade || !propostaId) return;
    const res = await fetch(`/api/propostas/${propostaId}`, { credentials: "same-origin" });
    if (!res.ok) return;
    const data = (await res.json()) as { proposta?: { minutaGoogleDocumentId?: string } };
    const id = data.proposta?.minutaGoogleDocumentId?.trim();
    if (id) {
      setDocumentId(id);
      onMinutaDocumentIdChange?.(id);
    }
  }

  const unidadeCadastro = cadastros.unidades.find((item) => item.id === unidadeId);
  const contatoCliente = contatoResponsavelDaUnidade(cadastros, unidadeId);
  const contatoUnidade = contatoMinutaServidor
    ? {
        responsavelId: contatoMinutaServidor.responsavelId,
        nome: contatoMinutaServidor.nome,
        telefone: contatoMinutaServidor.telefone,
        whatsapp: contatoMinutaServidor.whatsapp,
        email: contatoCliente.email,
      }
    : contatoCliente;
  const telefoneWhatsapp = numeroWhatsAppPreferido(contatoUnidade);
  const condominioRotulo = nomeCondominio(condominioId, cadastros);
  const unidadeRotulo = rotuloIdentificacaoUnidade(unidadeCadastro?.identificacao ?? "", unidadeCadastro?.bloco, {
    separador: " - ",
  });
  const mensagemWhatsappMinuta = mensagemMinutaWhatsApp({
    nomeTitular: contatoUnidade.nome,
    condominio: condominioRotulo,
    unidade: unidadeRotulo,
  });
  const linkWhatsappMinuta =
    digitosTelefone(telefoneWhatsapp).length >= 10
      ? hrefWhatsApp(telefoneWhatsapp, mensagemWhatsappMinuta)
      : null;
  const motivoWhatsappIndisponivel = !linkWhatsappMinuta
    ? !contatoUnidade.responsavelId
      ? "Nenhum responsável vinculado à unidade. Cadastre o vínculo e o WhatsApp em Unidades."
      : `${contatoUnidade.nome || "O responsável"} não tem WhatsApp ou telefone com DDD cadastrado. Atualize em Unidades.`
    : null;

  /** Gera o termo no servidor (uma chamada; retries no servidor). */
  async function obterArquivoMinuta(
    formatoEscolhido: FormatoTermo,
    opcoes?: { primeiroVencimento?: string; vencimentoBoletoHonorarios?: string },
  ) {
    const params = new URLSearchParams({ formato: formatoEscolhido, regenerar: "1" });
    const pv = opcoes?.primeiroVencimento?.trim();
    const vb = opcoes?.vencimentoBoletoHonorarios?.trim();
    if (pv) params.set("primeiroVencimento", pv);
    if (vb) params.set("vencimentoBoletoHonorarios", vb);
    const res = await fetch(`${urlBaseMinuta(alvoMinuta)}/download?${params}`, {
      credentials: "same-origin",
    });
    if (!res.ok) {
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(data.error ?? "Não foi possível gerar o termo.");
    }

    const blob = await res.blob();
    if (blob.type.includes("json") || blob.size < 100) {
      const texto = await blob.text().catch(() => "");
      let erro = "Não foi possível gerar o termo.";
      try {
        erro = (JSON.parse(texto) as { error?: string }).error?.trim() || erro;
      } catch {
        /* ignore */
      }
      throw new Error(erro);
    }

    const ext = formatoEscolhido === "pdf" ? ".pdf" : ".docx";
    const nome =
      nomeArquivoResposta(res.headers.get("Content-Disposition")) ??
      `termo-acordo-${origemUnidade ? `unidade-${unidadeId}` : `proposta-${propostaId}`}${ext}`;
    const avisoHeader = res.headers.get("X-Minuta-Aviso");
    const aviso = avisoHeader ? decodeURIComponent(avisoHeader) : "";
    await atualizarDocumentIdDaProposta();
    setContagemPendenciasMinuta(0);
    return { blob, nome, aviso };
  }

  async function solicitarDownload(
    formatoEscolhido: FormatoTermo,
    opcoes?: { primeiroVencimento?: string; vencimentoBoletoHonorarios?: string },
  ) {
    const { blob, nome, aviso } = await obterArquivoMinuta(formatoEscolhido, opcoes);
    dispararDownloadBlob(blob, nome);
    toast({
      variant: aviso ? "info" : "success",
      title: "Termo pronto",
      description: aviso || `Download do ${rotuloFormato(formatoEscolhido)} iniciado.`,
    });
  }

  function linkWhatsappParaContato(contato: {
    nome: string;
    telefone: string;
    whatsapp: string;
  }) {
    const telefone = numeroWhatsAppPreferido({
      responsavelId: null,
      nome: contato.nome,
      telefone: contato.telefone,
      whatsapp: contato.whatsapp,
      email: "",
    });
    if (digitosTelefone(telefone).length < 10) return null;
    return hrefWhatsApp(
      telefone,
      mensagemMinutaWhatsApp({
        nomeTitular: contato.nome,
        condominio: condominioRotulo,
        unidade: unidadeRotulo,
      }),
    );
  }

  async function entregarMinutaWhatsapp(
    opcoes?: { primeiroVencimento?: string; vencimentoBoletoHonorarios?: string },
    contatoAtualizado?: NonNullable<MinutaPendenciasResposta["contexto"]["contato"]>,
  ) {
    const contatoEntrega = contatoAtualizado
      ? { ...contatoUnidade, ...contatoAtualizado, email: contatoCliente.email }
      : contatoUnidade;
    const linkEntrega = linkWhatsappParaContato(contatoEntrega);
    if (!linkEntrega) {
      throw new Error("Cadastre o WhatsApp ou telefone do responsável da unidade.");
    }
    const mensagemWhatsapp = mensagemMinutaWhatsApp({
      nomeTitular: contatoEntrega.nome,
      condominio: condominioRotulo,
      unidade: unidadeRotulo,
    });
    const { blob, nome, aviso } = await obterArquivoMinuta("pdf", opcoes);
    const arquivoPdf = new File([blob], nome, { type: "application/pdf" });
    const sharePayload = { files: [arquivoPdf], text: mensagemWhatsapp };

    if (typeof navigator.share === "function" && navigator.canShare?.(sharePayload)) {
      try {
        await navigator.share(sharePayload);
        toast({
          variant: aviso ? "info" : "success",
          title: "WhatsApp",
          description: aviso || "Compartilhe o PDF com o condômino na conversa aberta.",
        });
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
      }
    }

    dispararDownloadBlob(blob, nome);
    window.open(linkEntrega, "_blank", "noopener,noreferrer");
    toast({
      variant: aviso ? "info" : "success",
      title: "WhatsApp aberto",
      description:
        aviso ||
        "O PDF foi baixado. Anexe o arquivo na conversa do WhatsApp antes de enviar a mensagem.",
    });
  }

  async function carregarPendenciasMinuta(opcoes?: {
    primeiroVencimento?: string;
    vencimentoBoletoHonorarios?: string;
  }) {
    const params = new URLSearchParams();
    const pv = opcoes?.primeiroVencimento?.trim();
    const vb = opcoes?.vencimentoBoletoHonorarios?.trim();
    if (pv) params.set("primeiroVencimento", pv);
    if (vb) params.set("vencimentoBoletoHonorarios", vb);
    const qs = params.toString();
    const res = await fetch(`${urlBaseMinuta(alvoMinuta)}/pendencias${qs ? `?${qs}` : ""}`, {
      credentials: "same-origin",
    });
    const data = (await res.json()) as MinutaPendenciasResposta & { error?: string };
    if (!res.ok) throw new Error(data.error ?? "Não foi possível verificar os dados do termo.");
    return data;
  }

  async function gerarTermoComPendencias(
    formatoEscolhido: FormatoTermo,
    destino: DestinoMinutaGerada,
    opcoes?: { primeiroVencimento?: string; vencimentoBoletoHonorarios?: string },
  ) {
    const pendencias = await carregarPendenciasMinuta(opcoes ?? opcoesMinutaDownload);
    if (pendencias.pendencias.length > 0) {
      setFormatoPendente(formatoEscolhido);
      setDestinoAposComplemento(destino);
      setPendenciasMinuta(pendencias);
      setContagemPendenciasMinuta(pendencias.pendencias.length);
      if (destino === "whatsapp" && !linkWhatsappMinuta) {
        setExigirContatoWhatsapp(true);
      }
      if (painelUnidade) {
        toast({
          variant: "info",
          title: "Termo",
          description: "Preencha os dados abaixo e use Salvar e baixar.",
        });
        return false;
      }
      setSheetComplementoAberto(true);
      return false;
    }
    if (destino === "whatsapp" && !linkWhatsappMinuta) {
      setFormatoPendente(formatoEscolhido);
      setDestinoAposComplemento(destino);
      setPendenciasMinuta(pendencias);
      setExigirContatoWhatsapp(true);
      setSheetComplementoAberto(true);
      return false;
    }
    if (destino === "whatsapp") {
      await entregarMinutaWhatsapp(opcoes ?? opcoesMinutaDownload);
    } else if (destino === "clicksign") {
      return await enviarMinutaClicksign(opcoes ?? opcoesMinutaDownload);
    }
    await solicitarDownload(formatoEscolhido, opcoes ?? opcoesMinutaDownload);
    return true;
  }

  async function enviarMinutaClicksign(opcoes?: {
    primeiroVencimento?: string;
    vencimentoBoletoHonorarios?: string;
  }): Promise<boolean> {
    if (origemUnidade) return false;
    if (clicksignEmAndamentoRef.current || enviandoClicksign || disabled) return false;
    if (!clicksignConectada) return false;
    clicksignEmAndamentoRef.current = true;
    setEnviandoClicksign(true);
    const toastId = toast({
      variant: "info",
      title: "Termo",
      description: "Gerando o PDF da minuta (mesmo fluxo do Baixar minuta)…",
      loading: true,
      duration: 0,
    });

    const controller = new AbortController();
    const timeoutClicksign = window.setTimeout(() => controller.abort(), TIMEOUT_MS_POST_ASSINATURA_CLICKSIGN);
    try {
      const jaTemLinksClicksign =
        Boolean(assinaturaClicksign?.linkDevedor?.trim()) &&
        Boolean(assinaturaClicksign?.linkEscritorio?.trim());
      if (!jaTemLinksClicksign) {
        const { aviso: avisoPdfMinuta } = await obterArquivoMinuta("pdf", opcoes);
        updateToast(toastId, {
          title: "Clicksign",
          description: avisoPdfMinuta || "PDF pronto. Criando envelope na Clicksign…",
        });
      } else {
        updateToast(toastId, {
          title: "Clicksign",
          description: "Consultando links de assinatura…",
        });
      }

      const res = await fetch(API_ASSINATURA_CLICKSIGN(propostaId), {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(opcoes ?? opcoesMinutaDownload),
        signal: controller.signal,
      });
      const data = (await res.json()) as {
        error?: string;
        code?: string;
        assinatura?: AssinaturaClicksignUi;
      };
      if (!res.ok) {
        if (data.code === "clicksign_nao_conectado") {
          setClicksignConectada(false);
        }
        throw new Error(data.error ?? "Não foi possível enviar à Clicksign.");
      }
      if (!data.assinatura) throw new Error("Resposta incompleta da Clicksign.");
      setAssinaturaClicksign(data.assinatura);
      dismiss(toastId);
      toast({
        variant: "success",
        title: "Clicksign",
        description: data.assinatura.reutilizado
          ? "Links de assinatura já existentes para este termo."
          : "Link gerado. Use WhatsApp ou Copiar para enviar ao condômino manualmente.",
      });
      return true;
    } catch (error) {
      dismiss(toastId);
      const abortado = error instanceof DOMException && error.name === "AbortError";
      toast({
        variant: "error",
        title: "Clicksign",
        description: abortado
          ? "Passou de 4 minutos sem resposta. Aguarde ~1 minuto (limite da Clicksign) e atualize a página."
          : error instanceof Error
            ? error.message
            : "Não foi possível enviar à Clicksign.",
      });
      return false;
    } finally {
      clearTimeout(timeoutClicksign);
      clicksignEmAndamentoRef.current = false;
      setEnviandoClicksign(false);
    }
  }

  async function solicitarEnvioClicksign() {
    if (clicksignEmAndamentoRef.current || enviandoClicksign || gerando || disabled || !clicksignConectada) {
      return;
    }
    setDestinoAposComplemento("clicksign");
    setFormatoPendente("pdf");
    await gerarTermoComPendencias("pdf", "clicksign");
  }

  useEffect(() => {
    if (origemUnidade) return;
    if (!cabecalhoEtapaEnvio || autoClicksignDisparadoRef.current || pendenciasMinutaJaBloquearamRef.current) {
      return;
    }
    if (
      !podeGerar ||
      !clicksignConectada ||
      disabled ||
      gerando ||
      enviandoClicksign ||
      sheetComplementoAberto ||
      !pendenciasMinutaConfirmadas ||
      contagemPendenciasMinuta !== 0
    ) {
      return;
    }
    const jaTemLinks =
      Boolean(assinaturaClicksign?.linkDevedor?.trim()) &&
      Boolean(assinaturaClicksign?.linkEscritorio?.trim());
    if (jaTemLinks) return;

    autoClicksignDisparadoRef.current = true;
    void solicitarEnvioClicksign();
  }, [
    assinaturaClicksign,
    cabecalhoEtapaEnvio,
    clicksignConectada,
    contagemPendenciasMinuta,
    disabled,
    enviandoClicksign,
    gerando,
    origemUnidade,
    pendenciasMinutaConfirmadas,
    podeGerar,
    sheetComplementoAberto,
  ]);

  async function gerarEBaixar(formatoEscolhido: FormatoTermo) {
    if (gerando || disabled) return;
    setMenuAberto(false);
    setDestinoAposComplemento("download");

    setGerando(true);
    const toastId = toast({
      variant: "info",
      title: "Gerando termo",
      description: descricaoProgressoGeracaoTermo(0, formatoEscolhido),
      loading: true,
      progress: 0,
      duration: 0,
    });

    const inicio = performance.now();
    cancelAnimationFrame(progressoQuadroRef.current);
    const atualizarProgresso = () => {
      const pct = Math.round(progressoGeracaoTermo(performance.now() - inicio));
      updateToast(toastId, {
        description: descricaoProgressoGeracaoTermo(pct, formatoEscolhido),
        progress: pct,
      });
      progressoQuadroRef.current = requestAnimationFrame(atualizarProgresso);
    };
    progressoQuadroRef.current = requestAnimationFrame(atualizarProgresso);

    try {
      const concluiu = await gerarTermoComPendencias(formatoEscolhido, "download");
      if (!concluiu) {
        cancelAnimationFrame(progressoQuadroRef.current);
        dismiss(toastId);
        return;
      }
      cancelAnimationFrame(progressoQuadroRef.current);
      updateToast(toastId, { description: "Download pronto.", progress: 100 });
      dismiss(toastId);
    } catch (error) {
      cancelAnimationFrame(progressoQuadroRef.current);
      dismiss(toastId);
      toast({
        variant: "error",
        title: "Termo",
        description: error instanceof Error ? error.message : "Não foi possível gerar o termo.",
      });
    } finally {
      setGerando(false);
    }
  }

  async function confirmarEnvioWhatsappMinuta() {
    if (gerando || disabled) return;
    setDialogWhatsappAberto(false);
    setDestinoAposComplemento("whatsapp");
    setGerando(true);
    const toastId = toast({
      variant: "info",
      title: "Gerando termo",
      description: descricaoProgressoGeracaoTermo(0, "pdf"),
      loading: true,
      progress: 0,
      duration: 0,
    });
    const inicio = performance.now();
    cancelAnimationFrame(progressoQuadroRef.current);
    const atualizarProgresso = () => {
      const pct = Math.round(progressoGeracaoTermo(performance.now() - inicio));
      updateToast(toastId, {
        description: descricaoProgressoGeracaoTermo(pct, "pdf"),
        progress: pct,
      });
      progressoQuadroRef.current = requestAnimationFrame(atualizarProgresso);
    };
    progressoQuadroRef.current = requestAnimationFrame(atualizarProgresso);
    try {
      const concluiu = await gerarTermoComPendencias("pdf", "whatsapp");
      if (!concluiu) {
        cancelAnimationFrame(progressoQuadroRef.current);
        dismiss(toastId);
        return;
      }
      cancelAnimationFrame(progressoQuadroRef.current);
      updateToast(toastId, { description: "Abrindo o WhatsApp…", progress: 100 });
      dismiss(toastId);
    } catch (error) {
      cancelAnimationFrame(progressoQuadroRef.current);
      dismiss(toastId);
      toast({
        variant: "error",
        title: "WhatsApp",
        description: error instanceof Error ? error.message : "Não foi possível enviar a minuta.",
      });
    } finally {
      setGerando(false);
    }
  }

  async function abrirSheetPendenciasMinuta(destino: DestinoMinutaGerada = "download") {
    if (disabled || gerando || enviandoClicksign) return;
    setDestinoAposComplemento(destino);
    setFormatoPendente("pdf");
    setExigirContatoWhatsapp(false);
    try {
      const pendencias = await carregarPendenciasMinuta(opcoesMinutaDownload);
      setPendenciasMinuta(pendencias);
      setContagemPendenciasMinuta(pendencias.pendencias.length);
      setContatoMinutaServidor(pendencias.contexto.contato ?? null);
      if (pendencias.pendencias.length === 0) {
        toast({
          variant: "info",
          title: "Termo",
          description: "Os dados do termo já estão completos.",
        });
        return;
      }
      setSheetComplementoAberto(true);
    } catch (error) {
      toast({
        variant: "error",
        title: "Termo",
        description: error instanceof Error ? error.message : "Não foi possível carregar os dados do termo.",
      });
    }
  }

  async function abrirSheetContatoAntesWhatsapp() {
    setExigirContatoWhatsapp(true);
    try {
      const pendencias = await carregarPendenciasMinuta(opcoesMinutaDownload);
      setDestinoAposComplemento("whatsapp");
      setFormatoPendente("pdf");
      setPendenciasMinuta(pendencias);
      setContagemPendenciasMinuta(pendencias.pendencias.length);
      setContatoMinutaServidor(pendencias.contexto.contato ?? null);
      setSheetComplementoAberto(true);
    } catch (error) {
      setExigirContatoWhatsapp(false);
      toast({
        variant: "error",
        title: "Termo",
        description: error instanceof Error ? error.message : "Não foi possível carregar o cadastro.",
      });
    }
  }

  function solicitarEnvioWhatsappMinuta() {
    if (gerando || disabled) return;
    if (!linkWhatsappMinuta) {
      void abrirSheetContatoAntesWhatsapp();
      return;
    }
    setDialogWhatsappAberto(true);
  }

  function onMenuKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const menu = menuRef.current;
    if (!menu) return;
    const items = [...menu.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')];
    const current = items.findIndex((item) => item === document.activeElement);

    if (event.key === "ArrowDown") {
      event.preventDefault();
      items[(current + 1) % items.length]?.focus();
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      items[current <= 0 ? items.length - 1 : current - 1]?.focus();
    } else if (event.key === "Home") {
      event.preventDefault();
      items[0]?.focus();
    } else if (event.key === "End") {
      event.preventDefault();
      items[items.length - 1]?.focus();
    } else if (event.key === "Escape") {
      event.preventDefault();
      setMenuAberto(false);
      botaoRef.current?.focus();
    } else if (event.key === "Tab") {
      setMenuAberto(false);
    }
  }

  async function aposComplementoMinuta(
    opcoes: {
      primeiroVencimento?: string;
      vencimentoBoletoHonorarios?: string;
    },
    contextoAtualizado?: MinutaPendenciasResposta["contexto"],
  ) {
    const formato = formatoPendente ?? "pdf";
    if (contextoAtualizado?.contato) {
      setContatoMinutaServidor(contextoAtualizado.contato);
    }
    setExigirContatoWhatsapp(false);
    void refetchReferencias();
    setOpcoesMinutaDownload(opcoes);
    const destinoClicksign = destinoAposComplemento === "clicksign";
    if (!destinoClicksign) setGerando(true);
    const toastId = destinoClicksign
      ? ""
      : toast({
          variant: "info",
          title: "Gerando termo",
          description: "Preenchendo o termo no Google Docs…",
          loading: true,
          duration: 0,
        });
    try {
      if (destinoAposComplemento === "whatsapp") {
        await entregarMinutaWhatsapp(opcoes, contextoAtualizado?.contato ?? undefined);
        dismiss(toastId);
      } else if (destinoClicksign) {
        await enviarMinutaClicksign(opcoes);
      } else {
        await solicitarDownload(formato, opcoes);
        dismiss(toastId);
        if (cabecalhoEtapaEnvio && clicksignConectada) {
          await enviarMinutaClicksign(opcoes);
        }
      }
    } catch (error) {
      if (toastId) dismiss(toastId);
      toast({
        variant: "error",
        title: "Termo",
        description: error instanceof Error ? error.message : "Não foi possível gerar o termo.",
      });
    } finally {
      if (!destinoClicksign) setGerando(false);
      setFormatoPendente(null);
      setDestinoAposComplemento("download");
    }
  }

  const temCache = Boolean(documentId);
  const rotuloBaixar =
    gerando && !enviandoClicksign ? "Gerando…" : temCache ? "Baixar minuta" : "Gerar minuta";
  const exibirAvisoPendenciasMinuta =
    !painelUnidade && pendenciasMinutaConfirmadas && contagemPendenciasMinuta > 0;
  const exibirComplementoInline =
    painelUnidade && pendenciasMinutaConfirmadas && contagemPendenciasMinuta > 0 && Boolean(pendenciasMinuta);

  const botoesFormatoPainel = (
    <div className="flex min-w-0 flex-wrap items-center gap-sm">
      {opcoesFormatoMinuta.map((opcao) => (
        <Button
          key={opcao.id}
          type="button"
          size="sm"
          variant="outline"
          disabled={disabled || gerando}
          onClick={() => void gerarEBaixar(opcao.id)}
        >
          <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-surface-subtle text-primary-container">
            <Icon icon={opcao.icon} size="sm" />
          </span>
          {opcao.label}
        </Button>
      ))}
    </div>
  );

  const barraFerramentas = (
    <div className="flex min-w-0 flex-col gap-md">
      {exibirComplementoInline && pendenciasMinuta ? (
        <MinutaComplementoSheet
          modo="inline"
          open
          onOpenChange={() => undefined}
          alvoMinuta={alvoMinuta}
          dadosIniciais={pendenciasMinuta}
          exigirContatoWhatsapp={exigirContatoWhatsapp}
          destinoComplemento={destinoAposComplemento}
          formId={complementoFormId}
          rodapeExterno={Boolean(complementoFormId && onRodapeComplementoExterno)}
          onRodapeExternoChange={onRodapeComplementoExterno}
          onComplementado={(opcoes, contexto) => void aposComplementoMinuta(opcoes, contexto)}
        />
      ) : null}
      {!painelUnidade || !exibirComplementoInline ? (
        <div className="flex min-w-0 flex-wrap items-center gap-sm">
      {!painelUnidade ? (
      <MinutaComplementoSheet
        open={sheetComplementoAberto}
        onOpenChange={(aberto) => {
          setSheetComplementoAberto(aberto);
          if (!aberto) {
            setExigirContatoWhatsapp(false);
            sinalizarAtualizacaoPendencias();
          }
        }}
        alvoMinuta={alvoMinuta}
        dadosIniciais={pendenciasMinuta}
        exigirContatoWhatsapp={exigirContatoWhatsapp}
        destinoComplemento={destinoAposComplemento}
        onComplementado={(opcoes, contexto) => void aposComplementoMinuta(opcoes, contexto)}
      />
      ) : null}
      {exibirAvisoPendenciasMinuta ? (
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={disabled || gerando || enviandoClicksign}
          onClick={() =>
            void abrirSheetPendenciasMinuta(
              cabecalhoEtapaEnvio && clicksignConectada ? "clicksign" : "download",
            )
          }
        >
          <Icon icon={FileWarning} size="sm" aria-hidden />
          Preencher dados do termo
        </Button>
      ) : painelUnidade ? (
        verificandoPendenciasMinuta ? (
          <p className="text-body-sm text-on-surface-variant" role="status">
            Carregando…
          </p>
        ) : (
          botoesFormatoPainel
        )
      ) : (
        <Button
          ref={botaoRef}
          type="button"
          size="sm"
          variant="outline"
          disabled={disabled || gerando}
          aria-haspopup="menu"
          aria-expanded={menuAberto}
          aria-controls={menuAberto ? menuId : undefined}
          aria-busy={verificandoPendenciasMinuta}
          onClick={() => setMenuAberto((atual) => !atual)}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown" || event.key === "ArrowUp") {
              event.preventDefault();
              setMenuAberto(true);
            } else if (event.key === "Escape" && menuAberto) {
              event.preventDefault();
              setMenuAberto(false);
            }
          }}
        >
          <Download className="size-4" aria-hidden />
          {rotuloBaixar}
          <ChevronDown className="size-4" aria-hidden />
        </Button>
      )}
      {EXIBIR_ENVIO_MINUTA_WHATSAPP ? (
        <>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={disabled || gerando}
            title={
              linkWhatsappMinuta
                ? "Gerar o termo em PDF e enviar manualmente pelo WhatsApp do condômino"
                : motivoWhatsappIndisponivel ?? "Cadastre WhatsApp ou telefone do responsável"
            }
            onClick={() => solicitarEnvioWhatsappMinuta()}
          >
            <Icon icon={WhatsAppIcon} size="sm" className="text-[#25D366]" aria-hidden />
            Enviar por WhatsApp
          </Button>
          <ConfirmDialog
            open={dialogWhatsappAberto}
            onOpenChange={setDialogWhatsappAberto}
            title="Enviar minuta pelo WhatsApp"
            description={`Geraremos o termo em PDF e abriremos o WhatsApp de ${contatoUnidade.nome || "o responsável"} (${unidadeRotulo}). No computador, o PDF será baixado para você anexar na conversa; no celular, pode aparecer o compartilhamento direto.`}
            confirmLabel="Gerar PDF e abrir WhatsApp"
            onConfirm={() => void confirmarEnvioWhatsappMinuta()}
          />
        </>
      ) : null}
      {children}
      </div>
      ) : null}
      {menuAberto && isClient && !exibirAvisoPendenciasMinuta && !painelUnidade
        ? createPortal(
            <div
              ref={menuRef}
              id={menuId}
              role="menu"
              aria-label="Formato da minuta"
              onKeyDown={onMenuKeyDown}
              className="fixed z-[70] flex min-w-44 flex-col overflow-hidden rounded-lg border border-border-subtle bg-surface-card py-xs shadow-popover"
            >
              {opcoesFormatoMinuta.map((opcao) => (
                <button
                  key={opcao.id}
                  type="button"
                  role="menuitem"
                  className="flex min-h-11 cursor-pointer items-center gap-sm px-md text-left text-body-md text-on-surface hover:bg-surface-subtle focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-brass"
                  onClick={() => void gerarEBaixar(opcao.id)}
                >
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-surface-subtle text-primary-container">
                    <Icon icon={opcao.icon} size="sm" />
                  </span>
                  {opcao.label}
                </button>
              ))}
            </div>,
            document.body,
          )
        : null}
    </div>
  );

  const linksAssinatura = assinaturaClicksign ? (
    <section
      aria-label="Links de assinatura na Clicksign"
      className={[
        "flex min-w-0 flex-col gap-sm",
        cabecalhoEtapaEnvio ? "" : "mt-sm",
      ].join(" ")}
    >
      <p className="text-label-sm font-semibold text-on-surface">Links de assinatura (Clicksign)</p>
      <div className="flex flex-col gap-sm">
        {(
          [
            { rotulo: "Condômino (devedor)", url: assinaturaClicksign.linkDevedor, wa: true },
            { rotulo: "Escritório", url: assinaturaClicksign.linkEscritorio, wa: false },
          ] as const
        ).map((item) => {
          const mensagemWhatsapp = item.wa
            ? mensagemLinkAssinaturaClicksignWhatsApp({
                nomeTitular: contatoUnidade.nome,
                condominio: condominioRotulo,
                unidade: unidadeRotulo,
                linkAssinatura: item.url,
              })
            : "";
          const linkWa = item.wa
            ? hrefWhatsAppEnviarTexto(
                digitosTelefone(telefoneWhatsapp).length >= 10 ? telefoneWhatsapp : undefined,
                mensagemWhatsapp,
              )
            : null;
          return (
            <div
              key={item.rotulo}
              className="flex min-w-0 flex-col gap-sm rounded-md border border-border-subtle bg-surface-card px-md py-sm shadow-card min-[720px]:flex-row min-[720px]:items-center min-[720px]:justify-between"
            >
              <div className="flex min-w-0 items-start gap-md min-[720px]:items-center">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-primary-container/10 text-primary-container">
                  <Icon icon={FileText} size="sm" aria-hidden />
                </span>
                <div className="min-w-0">
                  <p className="text-body-sm font-semibold text-on-surface">{item.rotulo}</p>
                  <p className="truncate text-body-sm text-on-surface-variant" title={item.url}>
                    {item.url}
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 flex-wrap items-center justify-end gap-xs">
                {linkWa ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-8 gap-xs rounded-full border border-[#25D366]/25 bg-[#25D366]/10 px-md text-body-sm font-medium text-[#1a7a4c] hover:bg-[#25D366]/15"
                    title={
                      digitosTelefone(telefoneWhatsapp).length >= 10
                        ? "Abrir conversa com o número do responsável"
                        : "Abrir o WhatsApp para você escolher o contato"
                    }
                    onClick={() => window.open(linkWa, "_blank", "noopener,noreferrer")}
                  >
                    <Icon icon={WhatsAppIcon} size="sm" className="text-[#25D366]" aria-hidden />
                    WhatsApp
                  </Button>
                ) : null}
                <Button
                  type="button"
                  size="sm"
                  variant="surface"
                  className="h-8 gap-xs rounded-full px-md"
                  onClick={() =>
                    void copiarTexto(item.url).then((ok) =>
                      toast({
                        variant: ok ? "success" : "error",
                        title: "Copiar link",
                        description: ok ? "Link copiado." : "Não foi possível copiar.",
                      }),
                    )
                  }
                >
                  <Copy className="size-3.5 shrink-0" aria-hidden />
                  Copiar
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="surface"
                  className="h-8 gap-xs rounded-full px-md"
                  onClick={() => window.open(item.url, "_blank", "noopener,noreferrer")}
                >
                  <ExternalLink className="size-3.5 shrink-0" aria-hidden />
                  Abrir
                </Button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  ) : null;

  const mensagensStatus = (
    <>
      {enviandoClicksign && !assinaturaClicksign ? (
        <p className="text-body-sm text-on-surface-variant" role="status">
          Criando envelope e links na Clicksign…
        </p>
      ) : null}
      {!clicksignConectada &&
      cabecalhoEtapaEnvio &&
      pendenciasMinutaConfirmadas &&
      contagemPendenciasMinuta === 0 &&
      !assinaturaClicksign ? (
        <p className="text-body-sm text-on-surface-variant" role="status">
          Configure a Clicksign em Minutas → Configurar assinatura para gerar os links automaticamente.
        </p>
      ) : null}
    </>
  );

  const corpoCartao = (
    <>
      {linksAssinatura}
      {mensagensStatus}
    </>
  );

  return (
    <div className={`flex min-w-0 flex-col gap-sm ${className ?? ""}`}>
      {cabecalhoEtapaEnvio ? (
        <div className="overflow-hidden rounded-lg border border-border-subtle bg-surface-card shadow-card">
          <div className="relative bg-primary-fixed/35 px-md py-md min-[640px]:px-lg min-[640px]:py-lg">
            <Icon
              icon={FileText}
              size="lg"
              className="pointer-events-none absolute right-md top-1/2 size-16 -translate-y-1/2 text-primary-container/15 min-[640px]:right-lg min-[640px]:size-20"
              aria-hidden
            />
            <div className="relative z-10 flex min-w-0 flex-col gap-md pr-14 min-[640px]:pr-24">
              <div className="flex min-w-0 flex-col gap-xs">
                <div className="flex min-w-0 flex-wrap items-center gap-sm">
                  <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary-container text-label-sm font-bold text-on-primary">
                    {cabecalhoEtapaEnvio.indice}
                  </span>
                  <h3 className="text-body-md font-semibold text-on-surface">{cabecalhoEtapaEnvio.titulo}</h3>
                </div>
                <p className="text-body-sm text-on-surface-variant">{cabecalhoEtapaEnvio.descricao}</p>
              </div>
              {barraFerramentas}
            </div>
          </div>
          {linksAssinatura ||
          enviandoClicksign ||
          (!clicksignConectada &&
            pendenciasMinutaConfirmadas &&
            contagemPendenciasMinuta === 0 &&
            !assinaturaClicksign) ? (
            <div className="flex flex-col gap-sm p-md min-[640px]:p-lg">{corpoCartao}</div>
          ) : null}
        </div>
      ) : painelUnidade ? (
        <>
          {barraFerramentas}
          {corpoCartao}
        </>
      ) : (
        <div className="rounded-lg border border-border-subtle bg-surface-card p-md">
          {barraFerramentas}
          {corpoCartao}
        </div>
      )}
    </div>
  );
}
