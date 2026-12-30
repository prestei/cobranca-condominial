"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Bold,
  Briefcase,
  Building2,
  Calendar,
  Clock,
  DoorOpen,
  Eye,
  FileText,
  Hash,
  Italic,
  ListChecks,
  Plus,
  RefreshCw,
  Settings,
  Sun,
  Tag,
  UserRound,
  Variable,
  type LucideIcon,
} from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { useAuth } from "@/context/auth-context";
import { useCadastros } from "@/context/cadastros-context";
import { condominioAtivo } from "@/data/catalogo";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
import { Switch, Textarea } from "@/components/ui/input";
import {
  Sheet,
  SheetBody,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetFooterForm,
  SheetForm,
  SheetHeader,
  SheetHeaderIcon,
  SheetHeaderLead,
  SheetHeaderText,
  SheetPanel,
  SheetTitle,
  SheetToggleRow,
} from "@/components/ui/sheet";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  ConexaoWhatsappExternaConteudo,
  ConexaoWhatsappExternaProvider,
  ConexaoWhatsappExternaRodape,
  useContasWhatsappConectadas,
  type ContaWhatsappConectada,
} from "@/components/integracao-whatsapp-externa/conexao-botao-sheet";
import { Select } from "@/components/ui/input";
import { formatarTelefone } from "@/lib/telefone";
import { MensagemDisparoPreviewWhatsapp } from "@/components/integracao-whatsapp-externa/mensagem-disparo-preview-whatsapp";
import {
  CATALOGO_PROCESSOS_DISPARO_WHATSAPP,
  corpoMetaNormalizadoComparacao,
  corpoMetaParaMensagemDisparo,
  envolverFormatacaoWhatsappEditor,
  mensagemModeloExibicaoDisparo,
  mensagemStatusDisparoDeStatusMeta,
  nomeTemplateDisparoCobrancaPrazo,
  ordemVariaveisParaCorpoMetaAprovado,
  prepararCorpoMetaDisparo,
  PROCESSO_DISPARO_COBRANCA_PRAZO,
  primeiroNomeColaboradorExibidoDisparoWhatsapp,
  rotuloTemplateMetaWhatsappNaLista,
  VARIAVEIS_INSERCAO_TEMPLATE_DISPARO_WHATSAPP,
  type MensagemStatusDisparoWhatsapp,
} from "@/shared/constants/disparo-whatsapp-mensagem";
import { textoExibicaoMensagemDisparoProcesso } from "@/shared/lib/disparo-whatsapp-mensagem-resolucao";

export type MensagemDisparoSalva = {
  mensagem: string;
  templateName: string;
  mensagemStatus: MensagemStatusDisparoWhatsapp;
};

export type ConfigDisparoWhatsappForm = {
  mensagem?: string;
  templateName?: string;
  condominiosAtivos: number[];
  conexoesPorCondominio: Record<string, string>;
  processoEdicaoMensagem: string;
  conexaoEdicaoMensagem?: string;
};

const CHAVE_CONEXAO_PADRAO_DISPARO = "__default__";
const API_CONEXAO_WHATSAPP = "/api/integracao-whatsapp-externa/conexao";

type TemplateMetaDisparo = {
  name: string;
  status: string;
  body: string;
  language: string;
};

function textoEditorCorrespondeCorpoMeta(editor: string, corpoMeta: string) {
  const prep = prepararCorpoMetaDisparo(editor.trim());
  return corpoMetaNormalizadoComparacao(prep.corpo) === corpoMetaNormalizadoComparacao(corpoMeta);
}

function ordenarTemplatesMetaDisparo(lista: TemplateMetaDisparo[]) {
  const peso = (status: string) => {
    const valor = status.trim().toUpperCase();
    if (valor === "APPROVED" || valor === "ACTIVE") return 0;
    if (valor === "PENDING") return 1;
    return 2;
  };
  return [...lista].sort((a, b) => {
    const diff = peso(a.status) - peso(b.status);
    if (diff !== 0) return diff;
    const aCobranca = nomeTemplateDisparoCobrancaPrazo(a.name) ? 0 : 1;
    const bCobranca = nomeTemplateDisparoCobrancaPrazo(b.name) ? 0 : 1;
    if (aCobranca !== bCobranca) return aCobranca - bCobranca;
    return a.name.localeCompare(b.name, "pt-BR");
  });
}

function chaveConexaoDisparoWhatsapp(connectionId: string) {
  const id = connectionId.trim();
  if (!id || id === "legacy") return CHAVE_CONEXAO_PADRAO_DISPARO;
  return id;
}

function connectionIdApiTemplates(chaveConexao: string) {
  if (chaveConexao === CHAVE_CONEXAO_PADRAO_DISPARO) return "";
  return chaveConexao;
}

function mapaMensagensTemConteudo(mapa: Record<string, MensagemDisparoSalva>) {
  return Object.values(mapa).some((item) => item.mensagem.trim() || item.templateName.trim());
}

function mapaMensagensVazio(): Record<string, MensagemDisparoSalva> {
  const vazio: Record<string, MensagemDisparoSalva> = {};
  for (const item of CATALOGO_PROCESSOS_DISPARO_WHATSAPP) {
    vazio[item.id] = { mensagem: "", templateName: "", mensagemStatus: "rascunho" };
  }
  return vazio;
}

/** Alinha com `obterMensagemDisparoParaConexao` no servidor (fallback `__default__` → legado). */
function mapaMensagensConexao(
  config: ConfigSalva,
  chaveConexao: string,
): Record<string, MensagemDisparoSalva> {
  const porConexao = config?.mensagensPorConexao?.[chaveConexao];
  if (porConexao && mapaMensagensTemConteudo(porConexao)) return porConexao;
  if (chaveConexao !== CHAVE_CONEXAO_PADRAO_DISPARO) {
    const padrao = config?.mensagensPorConexao?.[CHAVE_CONEXAO_PADRAO_DISPARO];
    if (padrao && mapaMensagensTemConteudo(padrao)) return padrao;
  }
  if (config?.mensagensPorProcesso && mapaMensagensTemConteudo(config.mensagensPorProcesso)) {
    return config.mensagensPorProcesso;
  }
  return mapaMensagensVazio();
}

type ConfigSalva = {
  condominiosAtivos: number[];
  conexoesPorCondominio?: Record<string, string>;
  mensagensPorProcesso: Record<string, MensagemDisparoSalva>;
  mensagensPorConexao?: Record<string, Record<string, MensagemDisparoSalva>>;
} | null;

type Props = {
  podeEditar: boolean;
  config: ConfigSalva;
  salvando?: boolean;
  onSalvar: (config: ConfigDisparoWhatsappForm) => void | Promise<void>;
  onConexaoAlterada?: () => void;
};

function conjuntosCondominiosIguais(a: number[], b: number[]) {
  if (a.length !== b.length) return false;
  const ordenadoA = [...a].sort((x, y) => x - y);
  const ordenadoB = [...b].sort((x, y) => x - y);
  return ordenadoA.every((id, indice) => id === ordenadoB[indice]);
}

function mapasConexoesIguais(a: Record<string, string>, b: Record<string, string>) {
  const chavesA = Object.keys(a).sort();
  const chavesB = Object.keys(b).sort();
  if (chavesA.length !== chavesB.length) return false;
  return chavesA.every((chave, indice) => chave === chavesB[indice] && a[chave] === b[chave]);
}

function rotuloContaWhatsapp(conta: {
  verified_name: string | null;
  display_phone: string | null;
}) {
  const nome = conta.verified_name?.trim() || "WhatsApp";
  const telefone = conta.display_phone ? formatarTelefone(conta.display_phone) : "";
  return telefone ? `${nome} · ${telefone}` : nome;
}

function textoExibicaoProcesso(processoId: string, mapa: Record<string, MensagemDisparoSalva>) {
  return textoExibicaoMensagemDisparoProcesso(processoId, mapa);
}

function textoSalvoParaComparacao(processoId: string, mapa: Record<string, MensagemDisparoSalva>) {
  return textoExibicaoProcesso(processoId, mapa).trim();
}

const ICONE_VARIAVEL_DISPARO: Record<string, LucideIcon> = {
  saudacao: Sun,
  nome: UserRound,
  condominio: Building2,
  unidade: DoorOpen,
  dias_atraso: Clock,
  referencia_debito: Hash,
  descricao_debito: FileText,
  mes_ano_vencimento: Calendar,
  tipo_lancamento: Tag,
  nome_negociador: Briefcase,
  tipo_lancamento_opcao: ListChecks,
};

function iconeVariavelTemplate(chave: string): LucideIcon {
  return ICONE_VARIAVEL_DISPARO[chave] ?? Variable;
}

type AbaCondominiosProps = {
  condominiosListagem: Array<{ id: number; nome: string }>;
  condominiosAtivos: number[];
  conexoesPorCondominio: Record<string, string>;
  podeEditar: boolean;
  onAlternar: (condominioId: number, marcado: boolean) => void;
  onConexaoChange: (condominioId: number, connectionId: string) => void;
};

function AbaCondominiosDisparo({
  condominiosListagem,
  condominiosAtivos,
  conexoesPorCondominio,
  podeEditar,
  onAlternar,
  onConexaoChange,
}: AbaCondominiosProps) {
  const contas = useContasWhatsappConectadas();

  return (
    <>
      <p className="text-label-lg text-primary-container">
        Ative os condomínios e, se quiser, escolha qual WhatsApp envia a cobrança de cada um.
      </p>
      {contas.length === 0 ? (
        <Alert variant="warning">
          Nenhuma conta conectada ainda. Você pode ativar os condomínios e salvar; associe o WhatsApp
          em Configuração antes do envio.
        </Alert>
      ) : null}
      {condominiosListagem.length === 0 ? (
        <p className="text-body-sm text-on-surface-variant">Nenhum condomínio ativo no cadastro.</p>
      ) : (
        <SheetPanel className="flex flex-col gap-md">
          {condominiosListagem.map((condominio) => {
            const inputId = `disparo-cond-${condominio.id}`;
            const selectId = `disparo-cond-conexao-${condominio.id}`;
            const marcado = condominiosAtivos.includes(condominio.id);
            const connectionId = conexoesPorCondominio[String(condominio.id)] ?? "";
            return (
              <div key={condominio.id} className="flex flex-col gap-sm border-b border-border-subtle pb-md last:border-b-0 last:pb-0">
                <SheetToggleRow htmlFor={inputId} label={condominio.nome}>
                  <Switch
                    id={inputId}
                    checked={marcado}
                    disabled={!podeEditar}
                    onChange={(event) => onAlternar(condominio.id, event.target.checked)}
                  />
                </SheetToggleRow>
                {marcado ? (
                  <Select
                    id={selectId}
                    value={connectionId}
                    disabled={!podeEditar || contas.length === 0}
                    onChange={(event) => onConexaoChange(condominio.id, event.target.value)}
                  >
                    <option value="">Sem conexão WhatsApp (opcional)</option>
                    {contas.map((conta) => (
                      <option key={conta.id} value={conta.id}>
                        {rotuloContaWhatsapp(conta)}
                      </option>
                    ))}
                  </Select>
                ) : null}
              </div>
            );
          })}
        </SheetPanel>
      )}
      <p className="flex items-center gap-xs text-body-sm text-on-surface-variant">
        <Building2 className="size-3.5 shrink-0" aria-hidden />
        {condominiosAtivos.length} de {condominiosListagem.length} selecionado(s)
      </p>
    </>
  );
}

export function ConfigDisparoWhatsappBotaoSheet({
  podeEditar,
  config,
  salvando = false,
  onSalvar,
  onConexaoAlterada,
}: Props) {
  const { user: sessao } = useAuth();
  const cadastros = useCadastros();
  const nomeColaboradorPreview = sessao?.nome
    ? primeiroNomeColaboradorExibidoDisparoWhatsapp(sessao.nome)
    : undefined;
  const [sheetConfigAberto, setSheetConfigAberto] = useState(false);
  const [sheetCondominiosAberto, setSheetCondominiosAberto] = useState(false);
  const [aba, setAba] = useState("mensagens");
  const processoId = PROCESSO_DISPARO_COBRANCA_PRAZO;
  const [rascunhoMensagem, setRascunhoMensagem] = useState<string | null>(null);
  const [conexaoEdicaoMensagem, setConexaoEdicaoMensagem] = useState("");
  const [contasWhatsappConfig, setContasWhatsappConfig] = useState<ContaWhatsappConectada[]>([]);
  const [menuVariavelAberto, setMenuVariavelAberto] = useState(false);
  const menuVariavelRef = useRef<HTMLDivElement>(null);
  const usuarioEditouMensagemRef = useRef(false);
  const usuarioSelecionouTemplateRef = useRef(false);
  const [condominiosAtivos, setCondominiosAtivos] = useState<number[]>([]);
  const [conexoesPorCondominio, setConexoesPorCondominio] = useState<Record<string, string>>({});
  const [templatesMeta, setTemplatesMeta] = useState<TemplateMetaDisparo[]>([]);
  const [carregandoTemplatesMeta, setCarregandoTemplatesMeta] = useState(false);
  const [templateSelecionado, setTemplateSelecionado] = useState("");
  const [erroTemplatesMeta, setErroTemplatesMeta] = useState<string | null>(null);
  const [previewWhatsappAberto, setPreviewWhatsappAberto] = useState(false);

  const chaveConexaoAtual = chaveConexaoDisparoWhatsapp(conexaoEdicaoMensagem);

  const mapaSalvo = useMemo(
    () => mapaMensagensConexao(config, chaveConexaoAtual),
    [config, chaveConexaoAtual],
  );
  const mapaSalvoRef = useRef(mapaSalvo);
  const contasWhatsappConfigRef = useRef(contasWhatsappConfig);
  mapaSalvoRef.current = mapaSalvo;
  contasWhatsappConfigRef.current = contasWhatsappConfig;

  const mensagemStatusSalvo: MensagemStatusDisparoWhatsapp =
    mapaSalvo[processoId]?.mensagemStatus ?? "rascunho";

  const templatesParaExibicao = useMemo(() => {
    const salvoNome = mapaSalvo[processoId]?.templateName?.trim() ?? "";
    let lista = templatesMeta;
    // Reapresenta o template salvo desta conexão quando o catálogo local ainda não o trouxe.
    if (salvoNome && !lista.some((item) => item.name === salvoNome)) {
      const statusSalvo = mapaSalvo[processoId]?.mensagemStatus;
      lista = [
        {
          name: salvoNome,
          status: statusSalvo === "aprovada" ? "APPROVED" : "PENDING",
          body: mapaSalvo[processoId]?.mensagem?.trim() ?? "",
          language: "pt_BR",
        },
        ...lista,
      ];
    }
    return lista;
  }, [templatesMeta, mapaSalvo, processoId]);

  const templateMetaSelecionado = useMemo(
    () => templatesParaExibicao.find((item) => item.name === templateSelecionado.trim()),
    [templatesParaExibicao, templateSelecionado],
  );

  const mensagemStatusAtual: MensagemStatusDisparoWhatsapp = templateMetaSelecionado
    ? mensagemStatusDisparoDeStatusMeta(templateMetaSelecionado.status)
    : mensagemStatusSalvo;

  const textoProcessoAtual =
    rascunhoMensagem ?? textoExibicaoProcesso(processoId, mapaSalvo);

  const condominiosListagem = useMemo(
    () =>
      cadastros.condominios
        .filter((item) => condominioAtivo(item))
        .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")),
    [cadastros.condominios],
  );

  const sheetConfigAbertoAnterior = useRef(false);
  const sheetCondominiosAbertoAnterior = useRef(false);
  const chaveConexaoEdicaoAnterior = useRef("");

  useEffect(() => {
    const abrindoConfig = sheetConfigAberto && !sheetConfigAbertoAnterior.current;
    const abrindoCondominios =
      sheetCondominiosAberto && !sheetCondominiosAbertoAnterior.current;
    sheetConfigAbertoAnterior.current = sheetConfigAberto;
    sheetCondominiosAbertoAnterior.current = sheetCondominiosAberto;
    if (!abrindoConfig && !abrindoCondominios) return;

    if (abrindoConfig) {
      setAba("mensagens");
      usuarioEditouMensagemRef.current = false;
      usuarioSelecionouTemplateRef.current = false;
      setTemplateSelecionado(mapaMensagensConexao(config, chaveConexaoDisparoWhatsapp(conexaoEdicaoMensagem))[
        processoId
      ]?.templateName?.trim() ?? "");
    }
    if (config) {
      setCondominiosAtivos([...config.condominiosAtivos]);
      setConexoesPorCondominio({ ...(config.conexoesPorCondominio ?? {}) });
      if (abrindoConfig) {
        setRascunhoMensagem(
          textoExibicaoProcesso(processoId, mapaMensagensConexao(config, chaveConexaoDisparoWhatsapp(conexaoEdicaoMensagem))),
        );
      }
    } else {
      setCondominiosAtivos([]);
      setConexoesPorCondominio({});
      if (abrindoConfig) setRascunhoMensagem(mensagemModeloExibicaoDisparo(processoId));
    }
  }, [sheetConfigAberto, sheetCondominiosAberto, config, processoId, conexaoEdicaoMensagem]);

  useEffect(() => {
    if (!sheetConfigAberto) return;
    let cancelado = false;
    void fetch(API_CONEXAO_WHATSAPP, { credentials: "same-origin" })
      .then(async (response) => (response.ok ? ((await response.json()) as { conexao?: { conexoes?: ContaWhatsappConectada[] } }) : null))
      .then((payload) => {
        if (cancelado) return;
        const contas = (payload?.conexao?.conexoes ?? []).filter((item) => item.connected);
        setContasWhatsappConfig(contas);
        setConexaoEdicaoMensagem((atual) => {
          const chaveAtual = chaveConexaoDisparoWhatsapp(atual);
          if (chaveAtual !== CHAVE_CONEXAO_PADRAO_DISPARO && contas.some((item) => item.id === chaveAtual)) {
            return atual;
          }
          if (contas.length === 1) return contas[0].id;
          if (contas.length > 1) return contas[0].id;
          return "";
        });
      })
      .catch(() => {
        if (!cancelado) setContasWhatsappConfig([]);
      });
    return () => {
      cancelado = true;
    };
  }, [sheetConfigAberto]);

  useEffect(() => {
    if (!sheetConfigAberto) {
      chaveConexaoEdicaoAnterior.current = "";
      return;
    }
    if (chaveConexaoEdicaoAnterior.current === chaveConexaoAtual) return;
    chaveConexaoEdicaoAnterior.current = chaveConexaoAtual;
    usuarioEditouMensagemRef.current = false;
    usuarioSelecionouTemplateRef.current = false;
    const salvo = mapaSalvo[processoId];
    setTemplateSelecionado(salvo?.templateName?.trim() ?? "");
    setRascunhoMensagem(textoExibicaoProcesso(processoId, mapaSalvo));
  }, [sheetConfigAberto, chaveConexaoAtual, processoId, mapaSalvo]);

  const carregarTemplatesDaConta = useCallback(
    (sync: boolean, cancelado?: { current: boolean }) => {
      setCarregandoTemplatesMeta(true);
      setErroTemplatesMeta(null);
      const connectionQuery = connectionIdApiTemplates(chaveConexaoAtual);
      const params = new URLSearchParams({ sync: sync ? "1" : "0" });
      if (connectionQuery) params.set("connectionId", connectionQuery);
      return fetch(`/api/integracao-whatsapp/templates?${params.toString()}`, { credentials: "same-origin" })
        .then(async (response) => {
          if (!response.ok) {
            const data = (await response.json().catch(() => ({}))) as { error?: string };
            throw new Error(data.error ?? "Não foi possível carregar os templates da Meta.");
          }
          return (await response.json()) as {
            templates?: TemplateMetaDisparo[];
            erro?: string;
            erroDetalhe?: string;
          };
        })
        .then((data) => {
          if (cancelado?.current) return;
          const contaAtual = contasWhatsappConfigRef.current.find((item) => item.id === conexaoEdicaoMensagem);
          const rotuloNumero = contaAtual ? rotuloContaWhatsapp(contaAtual) : "este número";
          if (data.erro) {
            setTemplatesMeta([]);
            const detalhe = data.erroDetalhe?.trim();
            setErroTemplatesMeta(
              detalhe && detalhe !== "falha_listagem" && detalhe !== "templates_failed"
                ? `Não foi possível listar os templates da Meta para ${rotuloNumero}: ${detalhe}`
                : `Não foi possível listar os templates da Meta para ${rotuloNumero}. Reconecte o WhatsApp no assistente ou troque temporariamente de número.`,
            );
            const salvoNome = mapaSalvoRef.current[processoId]?.templateName?.trim() ?? "";
            if (
              salvoNome &&
              !usuarioSelecionouTemplateRef.current &&
              !usuarioEditouMensagemRef.current
            ) {
              setTemplateSelecionado(salvoNome);
            }
            return;
          }
          setErroTemplatesMeta(null);
          const lista = ordenarTemplatesMetaDisparo(
            (data.templates ?? []).filter((item) => item.name?.trim() && item.body?.trim()),
          );
          setTemplatesMeta(lista);
          if (!usuarioSelecionouTemplateRef.current && !usuarioEditouMensagemRef.current) {
            const salvoNome = mapaSalvoRef.current[processoId]?.templateName?.trim() ?? "";
            if (salvoNome) {
              setTemplateSelecionado(salvoNome);
            } else {
              const nome = lista.find((item) => nomeTemplateDisparoCobrancaPrazo(item.name))?.name || "";
              setTemplateSelecionado(nome);
            }
          }
        })
        .catch((error: unknown) => {
          if (cancelado?.current) return;
          setTemplatesMeta([]);
          setErroTemplatesMeta(
            error instanceof Error ? error.message : "Não foi possível listar templates na Meta.",
          );
        })
        .finally(() => {
          if (!cancelado?.current) setCarregandoTemplatesMeta(false);
        });
    },
    [chaveConexaoAtual, processoId, conexaoEdicaoMensagem],
  );

  useEffect(() => {
    if (!sheetConfigAberto) return;
    const cancelado = { current: false };
    void carregarTemplatesDaConta(false, cancelado);
    return () => {
      cancelado.current = true;
    };
  }, [sheetConfigAberto, carregarTemplatesDaConta]);

  useEffect(() => {
    if (!sheetConfigAberto) return;
    if (usuarioEditouMensagemRef.current) return;
    const nome = templateSelecionado.trim();
    if (!nome) return;
    const template = templatesMeta.find((item) => item.name === nome);
    if (!template?.body.trim()) return;
    const ordem = ordemVariaveisParaCorpoMetaAprovado(template.body);
    setRascunhoMensagem(corpoMetaParaMensagemDisparo(template.body, ordem));
  }, [sheetConfigAberto, templateSelecionado, templatesMeta]);

  const textoSalvoComparacao = textoSalvoParaComparacao(processoId, mapaSalvo);
  const textoMensagemAlterado =
    textoSalvoComparacao !== ""
      ? textoProcessoAtual.trim() !== textoSalvoComparacao
      : textoProcessoAtual.trim() !== mensagemModeloExibicaoDisparo(processoId).trim();
  const templateSalvoNome = mapaSalvo[processoId]?.templateName?.trim() ?? "";
  const templateSalvoAusenteNaMeta =
    !carregandoTemplatesMeta &&
    !erroTemplatesMeta &&
    Boolean(templateSalvoNome) &&
    !templatesMeta.some((item) => item.name === templateSalvoNome);
  const templateSelecionadoNome = templateSelecionado.trim();
  const textoIgualTemplateMeta = templateMetaSelecionado
    ? textoEditorCorrespondeCorpoMeta(textoProcessoAtual, templateMetaSelecionado.body)
    : false;
  const usarTemplateMetaExistente =
    Boolean(templateSelecionadoNome) && textoIgualTemplateMeta;
  const vincularTemplateSalvo =
    usarTemplateMetaExistente &&
    (templateSelecionadoNome !== templateSalvoNome ||
      textoMensagemAlterado);
  const enviarNovoTemplateMeta =
    textoProcessoAtual.trim() !== "" &&
    textoMensagemAlterado &&
    !usarTemplateMetaExistente;
  const condominiosSalvos = config?.condominiosAtivos ?? [];
  const conexoesSalvas = config?.conexoesPorCondominio ?? {};
  const alteracaoCondominios =
    !conjuntosCondominiosIguais(condominiosAtivos, condominiosSalvos) ||
    !mapasConexoesIguais(conexoesPorCondominio, conexoesSalvas);
  const temAlteracaoConfig = vincularTemplateSalvo || enviarNovoTemplateMeta;
  const temAlteracaoCondominios = alteracaoCondominios;

  function escolherTemplateMeta(nome: string) {
    const valor = nome.trim();
    usuarioSelecionouTemplateRef.current = true;
    setTemplateSelecionado(valor);
    if (!valor) {
      usuarioEditouMensagemRef.current = false;
      return;
    }
    usuarioEditouMensagemRef.current = false;
  }

  function atualizarTextoProcesso(texto: string) {
    usuarioEditouMensagemRef.current = true;
    setRascunhoMensagem(texto);
  }

  function conexaoEdicaoMensagemSalvar() {
    if (conexaoEdicaoMensagem.trim()) return conexaoEdicaoMensagem.trim();
    if (contasWhatsappConfig.length === 1) return contasWhatsappConfig[0].id;
    return "";
  }

  const aplicarEdicaoTextarea = useCallback(
    (
      editar: (
        atual: string,
        inicio: number,
        fim: number,
      ) => { texto: string; selecaoInicio: number; selecaoFim: number },
    ) => {
      if (!podeEditar) return;
      const atual = textoProcessoAtual;
      const campo = document.getElementById("disparo-whatsapp-mensagem");
      if (!(campo instanceof HTMLTextAreaElement)) return;
      const inicio = campo.selectionStart ?? atual.length;
      const fim = campo.selectionEnd ?? inicio;
      const { texto, selecaoInicio, selecaoFim } = editar(atual, inicio, fim);
      atualizarTextoProcesso(texto);
      requestAnimationFrame(() => {
        campo.focus();
        campo.setSelectionRange(selecaoInicio, selecaoFim);
      });
    },
    [podeEditar, textoProcessoAtual],
  );

  const inserirVariavelTemplate = useCallback(
    (token: string) => {
      aplicarEdicaoTextarea((atual, inicio, fim) => {
        const proximo = `${atual.slice(0, inicio)}${token}${atual.slice(fim)}`;
        const cursor = inicio + token.length;
        return { texto: proximo, selecaoInicio: cursor, selecaoFim: cursor };
      });
      setMenuVariavelAberto(false);
    },
    [aplicarEdicaoTextarea],
  );

  const aplicarFormatacaoTemplate = useCallback(
    (tipo: "negrito" | "italico") => {
      aplicarEdicaoTextarea((atual, inicio, fim) => envolverFormatacaoWhatsappEditor(atual, inicio, fim, tipo));
    },
    [aplicarEdicaoTextarea],
  );

  useEffect(() => {
    if (!menuVariavelAberto) return;
    function fecharSeFora(event: MouseEvent) {
      if (menuVariavelRef.current?.contains(event.target as Node)) return;
      setMenuVariavelAberto(false);
    }
    document.addEventListener("mousedown", fecharSeFora);
    return () => document.removeEventListener("mousedown", fecharSeFora);
  }, [menuVariavelAberto]);

  function alternarCondominio(condominioId: number, marcado: boolean) {
    setCondominiosAtivos((prev) => {
      const ids = new Set(prev);
      if (marcado) ids.add(condominioId);
      else ids.delete(condominioId);
      return [...ids];
    });
    if (!marcado) {
      setConexoesPorCondominio((prev) => {
        const proximo = { ...prev };
        delete proximo[String(condominioId)];
        return proximo;
      });
    }
  }

  function definirConexaoCondominio(condominioId: number, connectionId: string) {
    setConexoesPorCondominio((prev) => {
      if (!connectionId.trim()) {
        const proximo = { ...prev };
        delete proximo[String(condominioId)];
        return proximo;
      }
      return { ...prev, [String(condominioId)]: connectionId.trim() };
    });
  }

  function rotuloSalvarTemplateMensagem() {
    if (salvando) return "Salvando…";
    if (vincularTemplateSalvo) return "Usar template";
    if (enviarNovoTemplateMeta) return "Enviar para aprovação";
    return "Salvar template";
  }

  function salvarTemplateMensagem() {
    if (!podeEditar || salvando || !temAlteracaoConfig) return;
    const payload: ConfigDisparoWhatsappForm = {
      condominiosAtivos,
      conexoesPorCondominio,
      processoEdicaoMensagem: processoId,
      conexaoEdicaoMensagem: conexaoEdicaoMensagemSalvar(),
    };
    if (usarTemplateMetaExistente && vincularTemplateSalvo) {
      payload.templateName = templateSelecionadoNome;
    } else if (enviarNovoTemplateMeta) {
      payload.mensagem = textoProcessoAtual;
    }
    void onSalvar(payload)
      .then(() => setSheetConfigAberto(false))
      .catch(() => undefined);
  }

  return (
    <>
      <div className="flex min-w-0 flex-1 items-stretch gap-sm">
        <Button
          type="button"
          variant="outline"
          size="md"
          className="min-w-0 flex-1 !w-auto px-sm min-[768px]:flex-none min-[768px]:px-7"
          onClick={() => setSheetCondominiosAberto(true)}
        >
          <Building2 className="size-4 shrink-0" />
          <span className="truncate min-[768px]:hidden">Condomínios</span>
          <span className="truncate hidden min-[768px]:inline">Condomínios no disparo</span>
        </Button>
        <Button
          type="button"
          variant="outline"
          size="md"
          className="min-w-0 flex-1 !w-auto px-sm min-[768px]:flex-none min-[768px]:px-7"
          onClick={() => setSheetConfigAberto(true)}
        >
          <Settings className="size-4 shrink-0" />
          <span className="truncate min-[768px]:hidden">Config.</span>
          <span className="truncate hidden min-[768px]:inline">Configuração</span>
        </Button>
      </div>

      <Sheet open={sheetCondominiosAberto} onOpenChange={setSheetCondominiosAberto}>
        <SheetContent size="wide" aria-labelledby="condominios-disparo-whatsapp-titulo">
          <ConexaoWhatsappExternaProvider
            ativo={sheetCondominiosAberto}
            podeEditar={podeEditar}
            onConexaoAlterada={onConexaoAlterada}
          >
            <SheetForm
              onSubmit={(event) => {
                event.preventDefault();
                const payload: ConfigDisparoWhatsappForm = {
                  condominiosAtivos,
                  conexoesPorCondominio,
                  processoEdicaoMensagem: processoId,
                };
                void onSalvar(payload)
                  .then(() => setSheetCondominiosAberto(false))
                  .catch(() => undefined);
              }}
            >
              <SheetHeader>
                <SheetHeaderLead>
                  <SheetHeaderIcon>
                    <Icon icon={Building2} size="md" />
                  </SheetHeaderIcon>
                  <SheetHeaderText>
                    <SheetTitle id="condominios-disparo-whatsapp-titulo">
                      Condomínios no disparo
                    </SheetTitle>
                    <SheetDescription>
                      Escolha quais condomínios entram na fila de cobrança automática e, se quiser, o
                      WhatsApp de cada um.
                    </SheetDescription>
                  </SheetHeaderText>
                </SheetHeaderLead>
                <SheetClose />
              </SheetHeader>
              <SheetBody className="flex flex-col gap-md">
                <AbaCondominiosDisparo
                  condominiosListagem={condominiosListagem}
                  condominiosAtivos={condominiosAtivos}
                  conexoesPorCondominio={conexoesPorCondominio}
                  podeEditar={podeEditar}
                  onAlternar={alternarCondominio}
                  onConexaoChange={definirConexaoCondominio}
                />
              </SheetBody>
              <SheetFooterForm
                onClose={() => setSheetCondominiosAberto(false)}
                saveLabel={salvando ? "Salvando…" : "Salvar"}
                saveDisabled={!podeEditar || salvando || !temAlteracaoCondominios}
              />
            </SheetForm>
          </ConexaoWhatsappExternaProvider>
        </SheetContent>
      </Sheet>

      <Sheet open={sheetConfigAberto} onOpenChange={setSheetConfigAberto}>
        <SheetContent size="wide" aria-labelledby="config-disparo-whatsapp-titulo">
          <ConexaoWhatsappExternaProvider
            ativo={sheetConfigAberto}
            podeEditar={podeEditar}
            onConexaoAlterada={onConexaoAlterada}
          >
          <SheetForm
            onSubmit={(event) => {
              event.preventDefault();
            }}
          >
            <SheetHeader className="relative max-md:flex-col max-md:items-stretch max-md:gap-sm">
              <SheetHeaderLead className="order-1 min-w-0 flex-1 max-md:pr-12">
                <SheetHeaderIcon>
                  <Icon icon={Settings} size="md" />
                </SheetHeaderIcon>
                <SheetHeaderText>
                  <SheetTitle id="config-disparo-whatsapp-titulo">Configuração de disparos</SheetTitle>
                  <SheetDescription>
                    Mensagem da fila e conexão WhatsApp usada nos disparos.
                  </SheetDescription>
                </SheetHeaderText>
              </SheetHeaderLead>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="order-3 w-full !px-md min-[768px]:order-2 min-[768px]:w-auto min-[768px]:shrink-0"
                disabled={carregandoTemplatesMeta || contasWhatsappConfig.length === 0}
                onClick={() => void carregarTemplatesDaConta(true)}
              >
                <RefreshCw
                  className={`size-4 ${carregandoTemplatesMeta ? "animate-spin" : ""}`}
                  aria-hidden
                />
                Atualizar
              </Button>
              <SheetClose className="order-2 absolute right-md top-md z-10 min-[768px]:static min-[768px]:order-3 min-[768px]:shrink-0" />
            </SheetHeader>
            <SheetBody className="flex flex-col gap-md">
              <Tabs value={aba} onValueChange={setAba} className="flex flex-col gap-md">
                <TabsList className="shrink-0">
                  <TabsTrigger value="mensagens">Mensagens</TabsTrigger>
                  <TabsTrigger value="conexao">Conexão</TabsTrigger>
                </TabsList>
                <TabsContent
                  value="mensagens"
                  className="flex flex-col gap-md !bg-transparent !p-0"
                >
                  <div className="flex flex-col gap-md">
                    {contasWhatsappConfig.length === 0 ? (
                      <Alert variant="warning">
                        Nenhum WhatsApp conectado. Associe um número na aba Conexão; cada número precisa do seu
                        template em Mensagens.
                      </Alert>
                    ) : (
                      <div
                        className={
                          contasWhatsappConfig.length > 1
                            ? "grid grid-cols-1 gap-md md:grid-cols-2 md:items-start"
                            : "flex flex-col gap-md"
                        }
                      >
                        {contasWhatsappConfig.length === 1 ? (
                          <p className="text-body-sm text-on-surface-variant md:col-span-2">
                            Template do número:{" "}
                            <span className="font-medium text-on-surface">
                              {rotuloContaWhatsapp(contasWhatsappConfig[0])}
                            </span>
                          </p>
                        ) : (
                          <div className="flex min-w-0 flex-col gap-xs">
                            <label
                              htmlFor="disparo-whatsapp-conexao-mensagem"
                              className="text-label-lg text-primary-container"
                            >
                              Número WhatsApp
                            </label>
                            <Select
                              id="disparo-whatsapp-conexao-mensagem"
                              value={conexaoEdicaoMensagem}
                              disabled={!podeEditar}
                              onChange={(event) => setConexaoEdicaoMensagem(event.target.value)}
                            >
                              {contasWhatsappConfig.map((conta) => (
                                <option key={conta.id} value={conta.id}>
                                  {rotuloContaWhatsapp(conta)}
                                </option>
                              ))}
                            </Select>
                          </div>
                        )}
                        <div className="flex min-w-0 flex-col gap-xs">
                          <label
                            htmlFor="disparo-whatsapp-template-meta"
                            className="text-label-lg text-primary-container"
                          >
                            Template na Meta
                          </label>
                          <Select
                            id="disparo-whatsapp-template-meta"
                            value={templateSelecionado}
                            disabled={!podeEditar || carregandoTemplatesMeta || contasWhatsappConfig.length === 0}
                            onChange={(event) => escolherTemplateMeta(event.target.value)}
                          >
                            <option value="">
                              {carregandoTemplatesMeta
                                ? "Carregando modelos da Meta…"
                                : "Novo texto (editar abaixo e enviar à Meta)"}
                            </option>
                            {templatesParaExibicao.map((template) => {
                              const somenteSalvoLocal =
                                !templatesMeta.some((item) => item.name === template.name);
                              const sufixoSalvo = somenteSalvoLocal ? " (salvo — Meta indisponível)" : "";
                              return (
                                <option key={template.name} value={template.name}>
                                  {rotuloTemplateMetaWhatsappNaLista(template)}
                                  {sufixoSalvo}
                                </option>
                              );
                            })}
                          </Select>
                          {erroTemplatesMeta ? (
                            <Alert variant="warning">{erroTemplatesMeta}</Alert>
                          ) : null}
                        </div>
                      </div>
                    )}
                    <div className="flex flex-col gap-sm min-[768px]:flex-row min-[768px]:items-center min-[768px]:justify-between">
                      <label
                        htmlFor="disparo-whatsapp-mensagem"
                        className="text-label-lg text-primary-container"
                      >
                        Texto do template
                      </label>
                      <div className="flex flex-wrap items-center gap-xs min-[768px]:shrink-0">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={!podeEditar}
                          aria-label="Negrito"
                          title="Negrito"
                          onClick={() => aplicarFormatacaoTemplate("negrito")}
                        >
                          <Bold className="size-4" aria-hidden />
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={!podeEditar}
                          aria-label="Itálico"
                          title="Itálico"
                          onClick={() => aplicarFormatacaoTemplate("italico")}
                        >
                          <Italic className="size-4" aria-hidden />
                        </Button>
                        <div ref={menuVariavelRef} className="relative">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={!podeEditar}
                            aria-expanded={menuVariavelAberto}
                            aria-haspopup="listbox"
                            onClick={() => setMenuVariavelAberto((aberto) => !aberto)}
                          >
                            <Plus className="size-4" aria-hidden />
                            Adicionar variável
                          </Button>
                          {menuVariavelAberto ? (
                            <div
                              role="listbox"
                              aria-label="Variáveis do template"
                              className="absolute top-[calc(100%+var(--spacing-xs))] right-0 z-[200] max-h-[min(16rem,50vh)] min-w-[12.5rem] overflow-y-auto rounded-lg border border-border-subtle bg-surface-card py-xs shadow-popover"
                            >
                              {VARIAVEIS_INSERCAO_TEMPLATE_DISPARO_WHATSAPP.map((variavel) => (
                                <button
                                  key={variavel.chave}
                                  type="button"
                                  role="option"
                                  className="flex w-full cursor-pointer items-center gap-sm px-md py-sm text-left text-body-md text-on-surface transition-colors hover:bg-surface-subtle"
                                  onClick={() => inserirVariavelTemplate(variavel.token)}
                                >
                                  <Icon
                                    icon={iconeVariavelTemplate(variavel.chave)}
                                    size="sm"
                                    className="text-on-surface-variant"
                                  />
                                  <span className="min-w-0">{variavel.rotulo}</span>
                                </button>
                              ))}
                            </div>
                          ) : null}
                        </div>
                      </div>
                    </div>
                    <Textarea
                      id="disparo-whatsapp-mensagem"
                      icon={FileText}
                      value={textoProcessoAtual}
                      disabled={!podeEditar}
                      rows={17}
                      className="min-h-[min(calc(18rem-50px),calc(36vh-50px))] shrink-0 resize-y text-body-md leading-relaxed"
                      placeholder='Texto do modelo. Se alterar em relação ao template escolhido acima, use "Enviar para aprovação" abaixo para criar um novo na Meta.'
                      onChange={(event) => atualizarTextoProcesso(event.target.value)}
                    />
                    <div className="flex flex-wrap items-center justify-end gap-sm">
                      <Button
                        type="button"
                        variant="outline"
                        disabled={!textoProcessoAtual.trim()}
                        onClick={() => setPreviewWhatsappAberto(true)}
                      >
                        <Eye className="size-4" aria-hidden />
                        Visualizar
                      </Button>
                      <Button
                        type="button"
                        disabled={!podeEditar || salvando || !temAlteracaoConfig || contasWhatsappConfig.length === 0}
                        onClick={() => salvarTemplateMensagem()}
                      >
                        {rotuloSalvarTemplateMensagem()}
                      </Button>
                    </div>
                    {templateSalvoAusenteNaMeta ? (
                      <Alert variant="warning">
                        O template salvo deste WhatsApp não está aprovado nesta conta Meta. Escolha um template da
                        lista e use &quot;Usar template&quot; antes de disparar.
                      </Alert>
                    ) : mensagemStatusAtual === "aprovada" ? (
                      <Alert variant="success">
                        Este texto está aprovado. Você pode disparar mensagens na fila. Se alterar o texto, será
                        necessária nova aprovação.
                      </Alert>
                    ) : mensagemStatusAtual === "recusada" ? (
                      <Alert variant="error">
                        A Meta recusou este modelo. Ajuste o texto e envie novamente para aprovação.
                      </Alert>
                    ) : mensagemStatusAtual === "em_aprovacao" ? (
                      <Alert variant="warning">
                        Em aprovação na Meta. Você pode alterar o texto; use &quot;Enviar para aprovação&quot; abaixo
                        para submeter um novo modelo. Para consultar o status, use Atualizar no topo desta tela.
                      </Alert>
                    ) : templateSelecionadoNome && textoIgualTemplateMeta ? (
                      <Alert variant="info">
                        Este texto é o do template selecionado. Use o botão &quot;Usar template&quot; abaixo do texto
                        para vincular à fila. Se editar, use &quot;Enviar para aprovação&quot;.
                      </Alert>
                    ) : (
                      <Alert variant="info">
                        Escolha um template na Meta ou edite o texto e use &quot;Enviar para aprovação&quot; para criar
                        um novo (pode levar até 24 horas).
                      </Alert>
                    )}
                  </div>
                </TabsContent>
                <TabsContent
                  value="conexao"
                  className="flex flex-col !bg-transparent !p-0"
                >
                  <ConexaoWhatsappExternaConteudo />
                </TabsContent>
              </Tabs>
            </SheetBody>
            {aba === "conexao" ? (
              <ConexaoWhatsappExternaRodape
                podeEditar={podeEditar}
                onFechar={() => setSheetConfigAberto(false)}
              />
            ) : (
              <SheetFooter>
                <Button type="button" variant="outline" className="gap-sm" onClick={() => setSheetConfigAberto(false)}>
                  Fechar
                </Button>
              </SheetFooter>
            )}
          </SheetForm>
          </ConexaoWhatsappExternaProvider>
        </SheetContent>
      </Sheet>

      <Dialog open={previewWhatsappAberto} onOpenChange={setPreviewWhatsappAberto}>
        <DialogContent className="open:w-[min(26rem,calc(100%-var(--spacing-xl)))] sm:max-w-none">
          <DialogHeader>
            <DialogTitle>Visualização no WhatsApp</DialogTitle>
            <DialogDescription>
              Prévia com dados de exemplo (nome, condomínio, unidade, etc.).
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="overflow-y-auto pt-sm">
            <MensagemDisparoPreviewWhatsapp
              texto={textoProcessoAtual}
              nomeColaborador={nomeColaboradorPreview}
              ocultarTitulo
            />
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setPreviewWhatsappAberto(false)}>
              Fechar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}