"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Building2, MessageSquareText, Settings } from "lucide-react";
import { useCadastros } from "@/context/cadastros-context";
import { condominioAtivo } from "@/data/catalogo";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Icon } from "@/components/ui/icon";
import { FormField, Switch, Textarea } from "@/components/ui/input";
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
  CATALOGO_PROCESSOS_DISPARO_WHATSAPP,
  mensagemModeloExibicaoDisparo,
  PROCESSO_DISPARO_COBRANCA_PRAZO,
  PROCESSO_DISPARO_USADO_NA_FILA,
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
};

function conjuntosCondominiosIguais(a: number[], b: number[]) {
  if (a.length !== b.length) return false;
  const ordenadoA = [...a].sort((x, y) => x - y);
  const ordenadoB = [...b].sort((x, y) => x - y);
  return ordenadoA.every((id, indice) => id === ordenadoB[indice]);
}

function rotuloStatusMensagem(status: MensagemStatusDisparoWhatsapp | undefined) {
  switch (status) {
    case "em_aprovacao":
      return { texto: "Em aprovação", variant: "neutral" as const };
    case "aprovada":
      return { texto: "Aprovada", variant: "success" as const };
    default:
      return { texto: "Rascunho", variant: "secondary" as const };
  }
}

function mensagemPersistida(processoId: string, mapa: Record<string, MensagemDisparoSalva>) {
  return mapa[processoId]?.mensagem ?? "";
}

function textoExibicaoProcesso(processoId: string, mapa: Record<string, MensagemDisparoSalva>) {
  const salva = mensagemPersistida(processoId, mapa).trim();
  if (salva) return salva;
  return mensagemModeloExibicaoDisparo(processoId);
}

export function ConfigDisparoWhatsappBotaoSheet({
  podeEditar,
  config,
  salvando = false,
  onSalvar,
}: Props) {
  const cadastros = useCadastros();
  const [sheetAberto, setSheetAberto] = useState(false);
  const [aba, setAba] = useState("mensagens");
  const [processoId, setProcessoId] = useState(PROCESSO_DISPARO_COBRANCA_PRAZO);
  const [rascunhos, setRascunhos] = useState<Record<string, string>>({});
  const [condominiosAtivos, setCondominiosAtivos] = useState<number[]>([]);

  const catalogo = CATALOGO_PROCESSOS_DISPARO_WHATSAPP;
  const mapaSalvo = useMemo(() => {
    if (config?.mensagensPorProcesso) return config.mensagensPorProcesso;
    const vazio: Record<string, MensagemDisparoSalva> = {};
    for (const item of CATALOGO_PROCESSOS_DISPARO_WHATSAPP) {
      vazio[item.id] = { mensagem: "", templateName: "", mensagemStatus: "rascunho" };
    }
    return vazio;
  }, [config?.mensagensPorProcesso]);

  const processoAtual = useMemo(
    () => catalogo.find((item) => item.id === processoId) ?? catalogo[0],
    [catalogo, processoId],
  );

  const mensagemStatusAtual: MensagemStatusDisparoWhatsapp =
    mapaSalvo[processoId]?.mensagemStatus ?? "rascunho";
  const mensagemBloqueada = mensagemStatusAtual === "em_aprovacao";
  const statusUi = rotuloStatusMensagem(mensagemStatusAtual);

  const textoProcessoAtual =
    rascunhos[processoId] ?? textoExibicaoProcesso(processoId, mapaSalvo);

  const condominiosListagem = useMemo(
    () =>
      cadastros.condominios
        .filter((item) => condominioAtivo(item))
        .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")),
    [cadastros.condominios],
  );

  const hidratarFormulario = useCallback(() => {
    if (!config) return;
    setAba("mensagens");
    setProcessoId(PROCESSO_DISPARO_COBRANCA_PRAZO);
    setCondominiosAtivos([...config.condominiosAtivos]);
    const drafts: Record<string, string> = {};
    for (const item of catalogo) {
      drafts[item.id] = textoExibicaoProcesso(item.id, config.mensagensPorProcesso);
    }
    setRascunhos(drafts);
  }, [catalogo, config]);

  useEffect(() => {
    if (!sheetAberto) return;
    if (config) hidratarFormulario();
    else {
      setAba("mensagens");
      setProcessoId(PROCESSO_DISPARO_COBRANCA_PRAZO);
      setCondominiosAtivos([]);
      const drafts: Record<string, string> = {};
      for (const item of catalogo) {
        drafts[item.id] = mensagemModeloExibicaoDisparo(item.id);
      }
      setRascunhos(drafts);
    }
  }, [sheetAberto, config, catalogo, hidratarFormulario]);

  const temAlteracaoMensagem =
    !mensagemBloqueada &&
    textoProcessoAtual !== mensagemPersistida(processoId, mapaSalvo);
  const condominiosSalvos = config?.condominiosAtivos ?? [];
  const temAlteracao =
    temAlteracaoMensagem || !conjuntosCondominiosIguais(condominiosAtivos, condominiosSalvos);

  function selecionarProcesso(id: string) {
    if (id === processoId) return;
    setProcessoId(id);
  }

  function atualizarTextoProcesso(texto: string) {
    setRascunhos((prev) => ({ ...prev, [processoId]: texto }));
  }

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
          <SheetForm
            onSubmit={(event) => {
              event.preventDefault();
              const payload: ConfigDisparoWhatsappForm = {
                condominiosAtivos,
                processoEdicaoMensagem: processoId,
              };
              if (!mensagemBloqueada) {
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
                    Mensagens por processo (Meta) e condomínios com disparo automático ativo.
                  </SheetDescription>
                </SheetHeaderText>
              </SheetHeaderLead>
              <SheetClose />
            </SheetHeader>
            <SheetBody className="flex min-h-0 flex-1 flex-col gap-md">
              <Tabs value={aba} onValueChange={setAba} className="flex min-h-0 flex-1 flex-col gap-md">
                <TabsList className="shrink-0">
                  <TabsTrigger value="mensagens">Mensagens</TabsTrigger>
                  <TabsTrigger value="condominios">Condomínio ativo</TabsTrigger>
                </TabsList>
                <TabsContent
                  value="mensagens"
                  className="flex min-h-0 flex-1 flex-col gap-md !bg-transparent !p-0"
                >
                  <p className="text-body-sm text-on-surface-variant">
                    Cada processo tem seu template na Meta. Só a mensagem marcada como{" "}
                    <strong className="font-medium">usada na fila</strong> é enviada aos condôminos desta tela.
                  </p>
                  <div className="flex min-h-0 flex-1 flex-col gap-md md:flex-row">
                    <SheetPanel
                      variant="subtle"
                      className="flex max-h-[min(20rem,40vh)] shrink-0 flex-col gap-xs overflow-y-auto p-sm md:max-h-none md:w-[11.5rem] md:shrink-0"
                      role="listbox"
                      aria-label="Processos de mensagem"
                    >
                      {catalogo.map((item) => {
                        const status = mapaSalvo[item.id]?.mensagemStatus ?? "rascunho";
                        const statusItem = rotuloStatusMensagem(status);
                        const selecionado = item.id === processoId;
                        const rascunhoDiferente =
                          (rascunhos[item.id] ?? "") !== mensagemPersistida(item.id, mapaSalvo);
                        return (
                          <button
                            key={item.id}
                            type="button"
                            role="option"
                            aria-selected={selecionado}
                            className={`flex w-full flex-col gap-xs rounded-md border px-sm py-sm text-left transition-colors ${
                              selecionado
                                ? "border-primary bg-primary-container/40"
                                : "border-transparent bg-surface hover:bg-surface-subtle"
                            }`}
                            onClick={() => selecionarProcesso(item.id)}
                          >
                            <span className="text-body-sm font-medium text-on-surface">{item.titulo}</span>
                            <span className="flex flex-wrap items-center gap-xs">
                              <Badge variant={statusItem.variant} className="text-[0.6875rem]">
                                {statusItem.texto}
                              </Badge>
                              {item.usadaNaFila ? (
                                <Badge variant="primary" className="text-[0.6875rem]">
                                  Fila
                                </Badge>
                              ) : null}
                              {rascunhoDiferente ? (
                                <span className="text-[0.6875rem] text-on-surface-variant">• não salvo</span>
                              ) : null}
                            </span>
                          </button>
                        );
                      })}
                    </SheetPanel>
                    <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-md">
                      <div className="flex flex-col gap-xs">
                        <div className="flex flex-wrap items-center gap-sm">
                          <MessageSquareText className="size-4 shrink-0 text-on-surface-variant" aria-hidden />
                          <h3 className="text-body font-medium text-on-surface">{processoAtual?.titulo}</h3>
                          {processoAtual?.usadaNaFila ? (
                            <Badge variant="primary">Usada na fila</Badge>
                          ) : null}
                        </div>
                        <p className="text-body-sm text-on-surface-variant">{processoAtual?.descricao}</p>
                      </div>
                      <div className="flex flex-wrap items-center gap-sm">
                        <span className="text-body-sm text-on-surface-variant">Status na Meta</span>
                        <Badge variant={statusUi.variant}>{statusUi.texto}</Badge>
                      </div>
                      <FormField label="Texto do template" htmlFor="disparo-whatsapp-mensagem">
                        <Textarea
                          id="disparo-whatsapp-mensagem"
                          value={textoProcessoAtual}
                          disabled={!podeEditar || mensagemBloqueada}
                          rows={11}
                          className="min-h-[11rem] resize-y"
                          placeholder="Texto enviado à Meta para este processo…"
                          onChange={(event) => atualizarTextoProcesso(event.target.value)}
                        />
                      </FormField>
                      {mensagemBloqueada ? (
                        <p className="text-body-sm text-on-surface-variant">
                          Em aprovação: não é possível editar este processo. Você pode configurar outros processos ou
                          os condomínios ativos.
                        </p>
                      ) : processoId === PROCESSO_DISPARO_USADO_NA_FILA ? (
                        <p className="text-body-sm text-on-surface-variant">
                          Ao salvar, enviamos à Meta se ainda não existir template aprovado com o mesmo texto. Esta é a
                          mensagem usada em <strong className="font-medium">Enviar selecionados</strong>.
                        </p>
                      ) : (
                        <p className="text-body-sm text-on-surface-variant">
                          Salve para submeter à Meta. Esta mensagem fica pronta para fluxos futuros; a fila desta tela
                          continua usando &quot;
                          {catalogo.find((p) => p.id === PROCESSO_DISPARO_USADO_NA_FILA)?.titulo}&quot;.
                        </p>
                      )}
                    </div>
                  </div>
                </TabsContent>
                <TabsContent
                  value="condominios"
                  className="flex min-h-0 flex-1 flex-col gap-sm !bg-transparent !p-0"
                >
                  <p className="text-body-sm text-on-surface-variant">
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
              </Tabs>
            </SheetBody>
            <SheetFooterForm
              onClose={() => setSheetAberto(false)}
              saveLabel={
                salvando
                  ? "Salvando…"
                  : temAlteracaoMensagem && !mensagemBloqueada
                    ? "Enviar para aprovação"
                    : "Salvar"
              }
              saveDisabled={!podeEditar || salvando || !temAlteracao}
            />
          </SheetForm>
        </SheetContent>
      </Sheet>
    </>
  );
}