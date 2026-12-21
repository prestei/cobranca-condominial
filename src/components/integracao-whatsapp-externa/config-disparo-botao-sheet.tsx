"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Bold,
  Briefcase,
  Building2,
  Calendar,
  Clock,
  DoorOpen,
  FileText,
  Hash,
  Italic,
  ListChecks,
  Plus,
  Settings,
  Sun,
  Tag,
  UserRound,
  Variable,
  type LucideIcon,
} from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { useAuth } from "@/context/auth-context";
import { useCadastros } from "@/context/cadastros-context";
import { condominioAtivo, primeiroNome } from "@/data/catalogo";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Switch, Textarea } from "@/components/ui/input";
import {
  Sheet,
  SheetBody,
  SheetClose,
  SheetContent,
  SheetDescription,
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
  corpoMetaParaMensagemDisparo,
  envolverFormatacaoWhatsappEditor,
  mensagemModeloExibicaoDisparo,
  PROCESSO_DISPARO_COBRANCA_PRAZO,
  ROTULO_STATUS_MENSAGEM_DISPARO_WHATSAPP,
  VARIAVEIS_INSERCAO_TEMPLATE_DISPARO_WHATSAPP,
  type MensagemStatusDisparoWhatsapp,
} from "@/shared/constants/disparo-whatsapp-mensagem";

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

function mensagemPersistida(processoId: string, mapa: Record<string, MensagemDisparoSalva>) {
  return mapa[processoId]?.mensagem ?? "";
}

function textoExibicaoProcesso(processoId: string, mapa: Record<string, MensagemDisparoSalva>) {
  const salva = mensagemPersistida(processoId, mapa).trim();
  if (salva) {
    if (/\{\{\d+\}\}/.test(salva)) return corpoMetaParaMensagemDisparo(salva);
    return salva;
  }
  return mensagemModeloExibicaoDisparo(processoId);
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
  nome_atendente: Briefcase,
  tipo_lancamento_opcao: ListChecks,
};

function iconeVariavelTemplate(chave: string): LucideIcon {
  return ICONE_VARIAVEL_DISPARO[chave] ?? Variable;
}

function variantBadgeStatusMensagemDisparo(
  status: MensagemStatusDisparoWhatsapp,
): "secondary" | "success" | "error" | "neutral" {
  switch (status) {
    case "aprovada":
      return "success";
    case "em_aprovacao":
      return "secondary";
    case "recusada":
      return "error";
    default:
      return "neutral";
  }
}

function statusPermiteEnvioMeta(status: MensagemStatusDisparoWhatsapp) {
  return status === "rascunho" || status === "recusada";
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
        <SheetPanel className="flex max-h-[min(28rem,55vh)] flex-col gap-md overflow-y-auto">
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
  const nomeColaboradorPreview = sessao?.nome ? primeiroNome(sessao.nome) : undefined;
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
  const [condominiosAtivos, setCondominiosAtivos] = useState<number[]>([]);
  const [conexoesPorCondominio, setConexoesPorCondominio] = useState<Record<string, string>>({});

  const chaveConexaoAtual = chaveConexaoDisparoWhatsapp(conexaoEdicaoMensagem);

  const mapaSalvo = useMemo(
    () => mapaMensagensConexao(config, chaveConexaoAtual),
    [config, chaveConexaoAtual],
  );

  const mensagemStatusAtual: MensagemStatusDisparoWhatsapp =
    mapaSalvo[processoId]?.mensagemStatus ?? "rascunho";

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
  if (!usuarioEditouMensagemRef.current) {
      setRascunhoMensagem(textoExibicaoProcesso(processoId, mapaSalvo));
    }
  }, [sheetConfigAberto, chaveConexaoAtual, processoId, mapaSalvo]);

  useEffect(() => {
    if (!sheetConfigAberto) return;
    const salva = mapaSalvo[processoId];
    if (salva.mensagem.trim()) return;
    const templateName = salva.templateName.trim();
    if (!templateName) return;

    let cancelado = false;
    const connectionQuery = connectionIdApiTemplates(chaveConexaoAtual);
    const urlTemplates = connectionQuery
      ? `/api/integracao-whatsapp/templates?connectionId=${encodeURIComponent(connectionQuery)}`
      : "/api/integracao-whatsapp/templates";
    void fetch(urlTemplates, { credentials: "same-origin" })
      .then(async (response) => {
        if (!response.ok) return [];
        const data = (await response.json()) as {
          templates?: Array<{ name: string; body: string }>;
        };
        return data.templates ?? [];
      })
      .then((lista) => {
        if (cancelado) return;
        const template = lista.find((item) => item.name === templateName);
        if (template?.body.trim() && !usuarioEditouMensagemRef.current) {
          setRascunhoMensagem(corpoMetaParaMensagemDisparo(template.body));
        }
      })
      .catch(() => undefined);

    return () => {
      cancelado = true;
    };
  }, [sheetConfigAberto, mapaSalvo, processoId, chaveConexaoAtual]);

  const textoSalvoComparacao = textoSalvoParaComparacao(processoId, mapaSalvo);
  const textoMensagemAlterado =
    textoSalvoComparacao !== ""
      ? textoProcessoAtual.trim() !== textoSalvoComparacao
      : textoProcessoAtual.trim() !== mensagemModeloExibicaoDisparo(processoId).trim();
  const submeterMensagemParaMeta =
    textoProcessoAtual.trim() !== "" &&
    (textoMensagemAlterado || statusPermiteEnvioMeta(mensagemStatusAtual));
  const condominiosSalvos = config?.condominiosAtivos ?? [];
  const conexoesSalvas = config?.conexoesPorCondominio ?? {};
  const alteracaoCondominios =
    !conjuntosCondominiosIguais(condominiosAtivos, condominiosSalvos) ||
    !mapasConexoesIguais(conexoesPorCondominio, conexoesSalvas);
  const temAlteracaoConfig =
    textoMensagemAlterado ||
    (textoProcessoAtual.trim() !== "" && statusPermiteEnvioMeta(mensagemStatusAtual));
  const temAlteracaoCondominios = alteracaoCondominios;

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

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="md"
        onClick={() => setSheetCondominiosAberto(true)}
      >
        <Building2 className="size-4" />
        Condomínios no disparo
      </Button>
      <Button type="button" variant="outline" size="md" onClick={() => setSheetConfigAberto(true)}>
        <Settings className="size-4" />
        Configuração
      </Button>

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
              const payload: ConfigDisparoWhatsappForm = {
                condominiosAtivos,
                conexoesPorCondominio,
                processoEdicaoMensagem: processoId,
              };
              if (aba === "mensagens" && submeterMensagemParaMeta) {
                payload.mensagem = textoProcessoAtual;
                payload.conexaoEdicaoMensagem = conexaoEdicaoMensagemSalvar();
              }
              void onSalvar(payload)
                .then(() => setSheetConfigAberto(false))
                .catch(() => undefined);
            }}
          >
            <SheetHeader>
              <SheetHeaderLead>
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
              <SheetClose />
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
                    ) : contasWhatsappConfig.length === 1 ? (
                      <p className="text-body-sm text-on-surface-variant">
                        Template do número:{" "}
                        <span className="font-medium text-on-surface">
                          {rotuloContaWhatsapp(contasWhatsappConfig[0])}
                        </span>
                      </p>
                    ) : (
                      <div className="flex flex-col gap-xs">
                        <label htmlFor="disparo-whatsapp-conexao-mensagem" className="text-label-lg text-primary-container">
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
                        <p className="text-body-sm text-on-surface-variant">
                          Cada número conectado tem template e aprovação próprios na Meta.
                        </p>
                      </div>
                    )}
                    <div className="flex items-center justify-between gap-sm">
                      <label
                        htmlFor="disparo-whatsapp-mensagem"
                        className="text-label-lg text-primary-container"
                      >
                        Texto do template
                      </label>
                      <div className="flex shrink-0 items-center gap-xs">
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
                      rows={20}
                      className="min-h-[min(18rem,36vh)] shrink-0 resize-y text-body-md leading-relaxed"
                      placeholder="Escreva o texto do template; ao salvar, enviamos para aprovação na Meta quando necessário."
                      onChange={(event) => atualizarTextoProcesso(event.target.value)}
                    />
                    <div className="flex flex-wrap items-center justify-end gap-sm">
                      <Badge variant={variantBadgeStatusMensagemDisparo(mensagemStatusAtual)}>
                        {ROTULO_STATUS_MENSAGEM_DISPARO_WHATSAPP[mensagemStatusAtual]}
                      </Badge>
                    </div>
                    <MensagemDisparoPreviewWhatsapp
                      texto={textoProcessoAtual}
                      nomeColaborador={nomeColaboradorPreview}
                    />
                    {mensagemStatusAtual === "aprovada" ? (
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
                        Em aprovação na Meta. Você pode alterar o texto; ao salvar, enviamos um novo modelo para
                        aprovação. A situação atualiza ao reabrir esta tela ou ao atualizar a lista de disparos.
                      </Alert>
                    ) : (
                      <Alert variant="info">
                        Revise o texto e use &quot;Enviar para aprovação&quot; para criar o template na Meta (pode levar
                        até 24 horas).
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
              <SheetFooterForm
                onClose={() => setSheetConfigAberto(false)}
                saveLabel={
                  salvando
                    ? "Salvando…"
                    : submeterMensagemParaMeta
                      ? "Enviar para aprovação"
                      : "Salvar"
                }
                saveDisabled={!podeEditar || salvando || !temAlteracaoConfig}
              />
            )}
          </SheetForm>
          </ConexaoWhatsappExternaProvider>
        </SheetContent>
      </Sheet>
    </>
  );
}