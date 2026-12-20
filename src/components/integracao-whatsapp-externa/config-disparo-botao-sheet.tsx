"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Building2, FileText, LayoutTemplate, Settings } from "lucide-react";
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
} from "@/components/integracao-whatsapp-externa/conexao-botao-sheet";
import { Select } from "@/components/ui/input";
import { formatarTelefone } from "@/lib/telefone";
import { MensagemDisparoPreviewWhatsapp } from "@/components/integracao-whatsapp-externa/mensagem-disparo-preview-whatsapp";
import {
  CATALOGO_PROCESSOS_DISPARO_WHATSAPP,
  corpoMetaParaMensagemDisparo,
  nomeTemplateDisparoCobrancaPrazo,
  PROCESSO_DISPARO_COBRANCA_PRAZO,
  ROTULO_STATUS_MENSAGEM_DISPARO_WHATSAPP,
  rotuloStatusTemplateMetaWhatsapp,
  rotuloTemplateMetaWhatsappNaLista,
  statusTemplateMetaWhatsappAprovado,
  statusTemplateMetaWhatsappVinculavelDisparo,
  type MensagemStatusDisparoWhatsapp,
} from "@/shared/constants/disparo-whatsapp-mensagem";

type TemplateMetaWhatsapp = {
  id: string;
  name: string;
  language: string;
  status: string;
  body: string;
};

function filtrarTemplatesCobrancaPrazoSelecionaveis(templates: TemplateMetaWhatsapp[]) {
  return templates
    .filter(
      (item) =>
        nomeTemplateDisparoCobrancaPrazo(item.name) &&
        statusTemplateMetaWhatsappVinculavelDisparo(item.status),
    )
    .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
}

function textoExibicaoTemplateMeta(template: TemplateMetaWhatsapp | undefined) {
  if (!template?.body.trim()) return "";
  return corpoMetaParaMensagemDisparo(template.body);
}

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
};

type ConfigSalva = {
  condominiosAtivos: number[];
  conexoesPorCondominio?: Record<string, string>;
  mensagensPorProcesso: Record<string, MensagemDisparoSalva>;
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

function variantBadgeStatusTemplateMeta(
  status: string,
): "secondary" | "success" | "error" | "neutral" {
  const valor = status.trim().toUpperCase();
  if (statusTemplateMetaWhatsappAprovado(valor)) return "success";
  if (valor === "PENDING" || valor === "IN_APPEAL") return "secondary";
  if (
    valor === "REJECTED" ||
    valor === "DISABLED" ||
    valor === "DELETED" ||
    valor === "PAUSED"
  ) {
    return "error";
  }
  return "neutral";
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
  const definicaoProcesso =
    CATALOGO_PROCESSOS_DISPARO_WHATSAPP.find((item) => item.id === processoId) ??
    CATALOGO_PROCESSOS_DISPARO_WHATSAPP[0];
  const [templateSelecionado, setTemplateSelecionado] = useState("");
  const [templatesMeta, setTemplatesMeta] = useState<TemplateMetaWhatsapp[]>([]);
  const [carregandoTemplatesMeta, setCarregandoTemplatesMeta] = useState(false);
  const [erroTemplatesMeta, setErroTemplatesMeta] = useState<string | null>(null);
  const [condominiosAtivos, setCondominiosAtivos] = useState<number[]>([]);
  const [conexoesPorCondominio, setConexoesPorCondominio] = useState<Record<string, string>>({});

  const mapaSalvo = useMemo(() => {
    if (config?.mensagensPorProcesso) return config.mensagensPorProcesso;
    const vazio: Record<string, MensagemDisparoSalva> = {};
    for (const item of CATALOGO_PROCESSOS_DISPARO_WHATSAPP) {
      vazio[item.id] = { mensagem: "", templateName: "", mensagemStatus: "rascunho" };
    }
    return vazio;
  }, [config?.mensagensPorProcesso]);

  const mensagemStatusAtual: MensagemStatusDisparoWhatsapp =
    mapaSalvo[processoId]?.mensagemStatus ?? "rascunho";

  const templatesCobrancaPrazoAtivos = useMemo(
    () => filtrarTemplatesCobrancaPrazoSelecionaveis(templatesMeta),
    [templatesMeta],
  );

  const templateAtivoSelecionado = useMemo(() => {
    if (templateSelecionado) {
      return templatesCobrancaPrazoAtivos.find((item) => item.name === templateSelecionado);
    }
    if (templatesCobrancaPrazoAtivos.length === 1) return templatesCobrancaPrazoAtivos[0];
    return undefined;
  }, [templatesCobrancaPrazoAtivos, templateSelecionado]);

  const textoProcessoAtual = textoExibicaoTemplateMeta(templateAtivoSelecionado);

  const condominiosListagem = useMemo(
    () =>
      cadastros.condominios
        .filter((item) => condominioAtivo(item))
        .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")),
    [cadastros.condominios],
  );

  const sheetConfigAbertoAnterior = useRef(false);
  const sheetCondominiosAbertoAnterior = useRef(false);
  const templateSalvoConfigRef = useRef("");

  useEffect(() => {
    const abrindoConfig = sheetConfigAberto && !sheetConfigAbertoAnterior.current;
    const abrindoCondominios =
      sheetCondominiosAberto && !sheetCondominiosAbertoAnterior.current;
    sheetConfigAbertoAnterior.current = sheetConfigAberto;
    sheetCondominiosAbertoAnterior.current = sheetCondominiosAberto;
    if (!abrindoConfig && !abrindoCondominios) return;

    if (abrindoConfig) {
      setAba("mensagens");
    }
    if (config) {
      setCondominiosAtivos([...config.condominiosAtivos]);
      setConexoesPorCondominio({ ...(config.conexoesPorCondominio ?? {}) });
      if (abrindoConfig) {
        const salvo = config.mensagensPorProcesso?.[processoId]?.templateName?.trim() ?? "";
        setTemplateSelecionado(salvo);
      }
    } else {
      setCondominiosAtivos([]);
      setConexoesPorCondominio({});
      if (abrindoConfig) setTemplateSelecionado("");
    }
  }, [sheetConfigAberto, sheetCondominiosAberto, config, processoId]);

  useEffect(() => {
    templateSalvoConfigRef.current =
      config?.mensagensPorProcesso?.[processoId]?.templateName?.trim() ?? "";
  }, [config?.mensagensPorProcesso, processoId]);

  useEffect(() => {
    if (!sheetConfigAberto) {
      setCarregandoTemplatesMeta(false);
      return;
    }
    let cancelado = false;
    setCarregandoTemplatesMeta(true);
    setErroTemplatesMeta(null);
    void fetch("/api/integracao-whatsapp/templates", { credentials: "same-origin" })
      .then(async (response) => {
        const data = (await response.json()) as {
          templates?: TemplateMetaWhatsapp[];
          integracaoConfigurada?: boolean;
          erro?: string;
        };
        if (!response.ok) {
          throw new Error(
            data.erro === "falha_listagem"
              ? "Não foi possível listar os templates na Meta."
              : "Falha ao carregar templates.",
          );
        }
        if (!data.integracaoConfigurada) {
          throw new Error("Integração WhatsApp não configurada neste ambiente.");
        }
        if (data.erro === "falha_listagem") {
          throw new Error("Não foi possível listar os templates na Meta.");
        }
        return data.templates ?? [];
      })
      .then((lista) => {
        if (cancelado) return;
        setTemplatesMeta(lista);
        const ativos = filtrarTemplatesCobrancaPrazoSelecionaveis(lista);
        setTemplateSelecionado((atual) => {
          if (atual && ativos.some((item) => item.name === atual)) return atual;
          const salvo = templateSalvoConfigRef.current;
          if (salvo && ativos.some((item) => item.name === salvo)) return salvo;
          if (ativos.length === 1) return ativos[0].name;
          return "";
        });
      })
      .catch((error: unknown) => {
        if (cancelado) return;
        setTemplatesMeta([]);
        setErroTemplatesMeta(
          error instanceof Error ? error.message : "Não foi possível carregar templates da Meta.",
        );
      })
      .finally(() => {
        if (!cancelado) setCarregandoTemplatesMeta(false);
      });
    return () => {
      cancelado = true;
    };
  }, [sheetConfigAberto]);

  const templateSalvo = mapaSalvo[processoId]?.templateName?.trim() ?? "";
  const nomeTemplateEfetivo =
    templateSelecionado.trim() ||
    (templatesCobrancaPrazoAtivos.length === 1 ? templatesCobrancaPrazoAtivos[0].name : "");
  const alteracaoTemplate = nomeTemplateEfetivo !== "" && nomeTemplateEfetivo !== templateSalvo;
  const condominiosSalvos = config?.condominiosAtivos ?? [];
  const conexoesSalvas = config?.conexoesPorCondominio ?? {};
  const alteracaoCondominios =
    !conjuntosCondominiosIguais(condominiosAtivos, condominiosSalvos) ||
    !mapasConexoesIguais(conexoesPorCondominio, conexoesSalvas);
  const temAlteracaoConfig = alteracaoTemplate;
  const temAlteracaoCondominios = alteracaoCondominios;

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
              if (aba === "mensagens" && alteracaoTemplate) {
                payload.templateName = nomeTemplateEfetivo;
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
                    Template Meta e conexões WhatsApp usadas nos disparos.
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
                    <p className="text-body-sm text-on-surface-variant">
                      Escolha um modelo já ativo na Meta com prefixo{" "}
                      <span className="font-medium text-on-surface">cobranca_prazo</span>. O texto abaixo é só
                      leitura — vem do cadastro na Meta.
                    </p>
                    {carregandoTemplatesMeta ? (
                      <p className="text-body-sm text-on-surface-variant">Carregando templates da Meta…</p>
                    ) : erroTemplatesMeta ? (
                      <Alert variant="error">{erroTemplatesMeta}</Alert>
                    ) : templatesCobrancaPrazoAtivos.length === 0 ? (
                      <Alert variant="warning">
                        Nenhum template utilizável com prefixo cobranca_prazo na conta conectada. Crie ou aprove modelos
                        no Gerenciador do WhatsApp na Meta (conta vinculada em Conexão) e volte aqui.
                      </Alert>
                    ) : templatesCobrancaPrazoAtivos.length === 1 ? (
                      <div className="flex flex-col gap-xs">
                        <span className="text-label-lg text-primary-container">Template na Meta</span>
                        <div className="flex flex-wrap items-center gap-sm rounded-lg border border-border-subtle bg-surface-subtle px-md py-sm">
                          <span className="font-mono text-body-sm text-on-surface">
                            {templatesCobrancaPrazoAtivos[0].name}
                          </span>
                          <Badge variant={variantBadgeStatusTemplateMeta(templatesCobrancaPrazoAtivos[0].status)}>
                            {rotuloStatusTemplateMetaWhatsapp(templatesCobrancaPrazoAtivos[0].status)}
                          </Badge>
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-col gap-xs">
                        <label htmlFor="disparo-whatsapp-template" className="text-label-lg text-primary-container">
                          Template na Meta
                        </label>
                        <Select
                          id="disparo-whatsapp-template"
                          icon={LayoutTemplate}
                          value={templateSelecionado}
                          disabled={!podeEditar}
                          onChange={(event) => setTemplateSelecionado(event.target.value)}
                          required
                        >
                          <option value="">Escolha qual template usar…</option>
                          {templatesCobrancaPrazoAtivos.map((item) => (
                            <option key={item.name} value={item.name}>
                              {rotuloTemplateMetaWhatsappNaLista(item)}
                            </option>
                          ))}
                        </Select>
                      </div>
                    )}
                    <div className="flex flex-col gap-xs">
                      <label
                        htmlFor="disparo-whatsapp-mensagem"
                        className="text-label-lg text-primary-container"
                      >
                        Texto do template
                      </label>
                      <Textarea
                        id="disparo-whatsapp-mensagem"
                        icon={FileText}
                        readOnly
                        value={textoProcessoAtual}
                        disabled
                        rows={20}
                        className="min-h-[min(18rem,36vh)] shrink-0 resize-y text-body-md leading-relaxed"
                        placeholder={
                          templateSelecionado
                            ? ""
                            : "Selecione um template acima para visualizar o texto…"
                        }
                      />
                    </div>
                    <div className="flex flex-wrap items-center justify-end gap-sm">
                      <Badge variant={variantBadgeStatusMensagemDisparo(mensagemStatusAtual)}>
                        {ROTULO_STATUS_MENSAGEM_DISPARO_WHATSAPP[mensagemStatusAtual]}
                      </Badge>
                    </div>
                    {textoProcessoAtual ? (
                      <MensagemDisparoPreviewWhatsapp
                        texto={textoProcessoAtual}
                        nomeColaborador={nomeColaboradorPreview}
                      />
                    ) : null}
                    {mensagemStatusAtual === "aprovada" ? (
                      <Alert variant="success">
                        Template vinculado e pronto para disparos na fila. Para trocar o modelo, escolha outro na
                        lista e salve.
                      </Alert>
                    ) : templateSelecionado ? (
                      <Alert variant="info">
                        Salve para vincular este template aos disparos da fila.
                      </Alert>
                    ) : null}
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
                saveLabel={salvando ? "Salvando…" : "Salvar"}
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