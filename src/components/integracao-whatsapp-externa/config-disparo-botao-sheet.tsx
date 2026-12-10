"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Bold,
  Building2,
  Briefcase,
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
} from "@/components/integracao-whatsapp-externa/conexao-botao-sheet";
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
  condominiosAtivos: number[];
  processoEdicaoMensagem: string;
};

type ConfigSalva = {
  condominiosAtivos: number[];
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

function mensagemPersistida(processoId: string, mapa: Record<string, MensagemDisparoSalva>) {
  return mapa[processoId]?.mensagem ?? "";
}

function textoExibicaoProcesso(processoId: string, mapa: Record<string, MensagemDisparoSalva>) {
  const salva = mensagemPersistida(processoId, mapa).trim();
  if (salva) return corpoMetaParaMensagemDisparo(salva);
  return mensagemModeloExibicaoDisparo(processoId);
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
  const [sheetAberto, setSheetAberto] = useState(false);
  const [aba, setAba] = useState("mensagens");
  const processoId = PROCESSO_DISPARO_COBRANCA_PRAZO;
  const definicaoProcesso =
    CATALOGO_PROCESSOS_DISPARO_WHATSAPP.find((item) => item.id === processoId) ??
    CATALOGO_PROCESSOS_DISPARO_WHATSAPP[0];
  const [rascunhoMensagem, setRascunhoMensagem] = useState<string | null>(null);
  const [condominiosAtivos, setCondominiosAtivos] = useState<number[]>([]);
  const [menuVariavelAberto, setMenuVariavelAberto] = useState(false);
  const menuVariavelRef = useRef<HTMLDivElement>(null);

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
  const mensagemBloqueada = mensagemStatusAtual === "em_aprovacao";

  const textoProcessoAtual =
    rascunhoMensagem ?? textoExibicaoProcesso(processoId, mapaSalvo);

  const condominiosListagem = useMemo(
    () =>
      cadastros.condominios
        .filter((item) => condominioAtivo(item))
        .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")),
    [cadastros.condominios],
  );

  const sheetAbertoAnterior = useRef(false);

  useEffect(() => {
    const abrindo = sheetAberto && !sheetAbertoAnterior.current;
    sheetAbertoAnterior.current = sheetAberto;
    if (!abrindo) return;

    setAba("mensagens");
    if (config) {
      setCondominiosAtivos([...config.condominiosAtivos]);
      setRascunhoMensagem(textoExibicaoProcesso(processoId, config.mensagensPorProcesso));
    } else {
      setCondominiosAtivos([]);
      setRascunhoMensagem(mensagemModeloExibicaoDisparo(processoId));
    }
  }, [sheetAberto, config, processoId]);

  const mensagemSalva = mensagemPersistida(processoId, mapaSalvo).trim();
  const textoMensagemAlterado = mensagemSalva
    ? textoProcessoAtual !== mensagemSalva
    : textoProcessoAtual.trim() !== mensagemModeloExibicaoDisparo(processoId).trim();
  const submeterMensagemParaMeta =
    !mensagemBloqueada &&
    textoProcessoAtual.trim() !== "" &&
    (textoMensagemAlterado || statusPermiteEnvioMeta(mensagemStatusAtual));
  const condominiosSalvos = config?.condominiosAtivos ?? [];
  const alteracaoCondominios = !conjuntosCondominiosIguais(condominiosAtivos, condominiosSalvos);
  const temAlteracao = submeterMensagemParaMeta || alteracaoCondominios;

  function atualizarTextoProcesso(texto: string) {
    setRascunhoMensagem(texto);
  }

  const aplicarEdicaoTextarea = useCallback(
    (
      editar: (
        atual: string,
        inicio: number,
        fim: number,
      ) => { texto: string; selecaoInicio: number; selecaoFim: number },
    ) => {
      if (!podeEditar || mensagemBloqueada) return;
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
    [mensagemBloqueada, podeEditar, textoProcessoAtual],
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
  }

  return (
    <>
      <Button type="button" variant="outline" size="md" onClick={() => setSheetAberto(true)}>
        <Settings className="size-4" />
        Configuração
      </Button>

      <Sheet open={sheetAberto} onOpenChange={setSheetAberto}>
        <SheetContent size="wide" aria-labelledby="config-disparo-whatsapp-titulo">
          <ConexaoWhatsappExternaProvider
            ativo={sheetAberto && aba === "conexao"}
            podeEditar={podeEditar}
            onConexaoAlterada={onConexaoAlterada}
          >
          <SheetForm
            onSubmit={(event) => {
              event.preventDefault();
              const payload: ConfigDisparoWhatsappForm = {
                condominiosAtivos,
                processoEdicaoMensagem: processoId,
              };
              if (aba === "mensagens" && submeterMensagemParaMeta) {
                payload.mensagem = textoProcessoAtual;
              }
              void onSalvar(payload)
                .then(() => setSheetAberto(false))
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
                    Mensagens, conexão WhatsApp e condomínios com disparo automático ativo.
                  </SheetDescription>
                </SheetHeaderText>
              </SheetHeaderLead>
              <SheetClose />
            </SheetHeader>
            <SheetBody className="flex flex-col gap-md">
              <Tabs value={aba} onValueChange={setAba} className="flex flex-col gap-md">
                <TabsList className="shrink-0">
                  <TabsTrigger value="mensagens">Mensagens</TabsTrigger>
                  <TabsTrigger value="condominios">Condomínio ativo</TabsTrigger>
                  <TabsTrigger value="conexao">Conexão</TabsTrigger>
                </TabsList>
                <TabsContent
                  value="mensagens"
                  className="flex flex-col gap-md !bg-transparent !p-0"
                >
                  <div className="flex flex-col gap-md">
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
                            disabled={!podeEditar || mensagemBloqueada}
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
                            disabled={!podeEditar || mensagemBloqueada}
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
                            disabled={!podeEditar || mensagemBloqueada}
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
                        disabled={!podeEditar || mensagemBloqueada}
                        rows={20}
                        className="min-h-[min(18rem,36vh)] shrink-0 resize-y text-body-md leading-relaxed"
                        placeholder="Texto enviado à Meta para este processo…"
                        onChange={(event) => atualizarTextoProcesso(event.target.value)}
                      />
                    <div className="flex flex-wrap items-center justify-end gap-sm">
                      <Badge variant={variantBadgeStatusMensagemDisparo(mensagemStatusAtual)}>
                        {ROTULO_STATUS_MENSAGEM_DISPARO_WHATSAPP[mensagemStatusAtual]}
                      </Badge>
                      {definicaoProcesso.usadaNaFila ? (
                        <Badge variant="secondary">Usada na fila</Badge>
                      ) : null}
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
                    ) : mensagemBloqueada ? (
                      <Alert variant="warning">
                        Em aprovação: não é possível editar até a Meta responder. A situação atualiza ao reabrir esta
                        tela ou ao atualizar a lista de disparos.
                      </Alert>
                    ) : (
                      <Alert variant="info">
                        Revise o texto e use &quot;Enviar para aprovação&quot; para submeter à Meta (pode levar até 24
                        horas).
                      </Alert>
                    )}
                  </div>
                </TabsContent>
                <TabsContent
                  value="condominios"
                  className="flex flex-col gap-sm !bg-transparent !p-0"
                >
                  <p className="text-label-lg text-primary-container">
                    Ative os condomínios que devem entrar na fila de cobrança automática por WhatsApp.
                  </p>
                  {condominiosListagem.length === 0 ? (
                    <p className="text-body-sm text-on-surface-variant">Nenhum condomínio ativo no cadastro.</p>
                  ) : (
                    <SheetPanel className="flex max-h-[min(24rem,50vh)] flex-col gap-md overflow-y-auto">
                      {condominiosListagem.map((condominio) => {
                        const inputId = `disparo-cond-${condominio.id}`;
                        const marcado = condominiosAtivos.includes(condominio.id);
                        return (
                          <SheetToggleRow key={condominio.id} htmlFor={inputId} label={condominio.nome}>
                            <Switch
                              id={inputId}
                              checked={marcado}
                              disabled={!podeEditar}
                              onChange={(event) => alternarCondominio(condominio.id, event.target.checked)}
                            />
                          </SheetToggleRow>
                        );
                      })}
                    </SheetPanel>
                  )}
                  <p className="flex items-center gap-xs text-body-sm text-on-surface-variant">
                    <Building2 className="size-3.5 shrink-0" aria-hidden />
                    {condominiosAtivos.length} de {condominiosListagem.length} selecionado(s)
                  </p>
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
                onFechar={() => setSheetAberto(false)}
              />
            ) : (
              <SheetFooterForm
                onClose={() => setSheetAberto(false)}
                saveLabel={
                  salvando
                    ? "Salvando…"
                    : aba === "mensagens" && submeterMensagemParaMeta
                      ? "Enviar para aprovação"
                      : "Salvar"
                }
                saveDisabled={!podeEditar || salvando || !temAlteracao}
              />
            )}
          </SheetForm>
          </ConexaoWhatsappExternaProvider>
        </SheetContent>
      </Sheet>
    </>
  );
}