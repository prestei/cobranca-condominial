"use client";

import { type FormEvent, useEffect, useId, useRef, useState } from "react";
import { ExternalLink, Link2, Link2Off, Loader2, Settings2 } from "lucide-react";
import { CLICKSIGN_DOCS, PASSOS_CONFIGURACAO_CLICKSIGN, urlPainelContaClicksign } from "@/shared/constants/clicksign";
import { FormField, PasswordInput, Select } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import { Icon } from "@/components/ui/icon";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  Sheet,
  SheetBody,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetForm,
  SheetHeader,
  SheetHeaderIcon,
  SheetHeaderLead,
  SheetHeaderText,
  SheetHelpText,
  SheetTitle,
} from "@/components/ui/sheet";
import { useToast } from "@/components/ui/toast";
import type {
  IntegracaoClicksignErroCodigo,
  IntegracaoClicksignStatus,
} from "@/shared/types/clicksign-integracao";

export type ClicksignAmbienteUi = "sandbox" | "producao";

type ClicksignIntegracaoSheetProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  statusInicial: IntegracaoClicksignStatus | null;
  podeEditar: boolean;
  onStatusAlterado: (status: IntegracaoClicksignStatus) => void;
};

const API = "/api/minutas/integracao-clicksign";

export function ClicksignIntegracaoSheet({
  open,
  onOpenChange,
  statusInicial,
  podeEditar,
  onStatusAlterado,
}: ClicksignIntegracaoSheetProps) {
  const formId = useId();
  const { toast } = useToast();
  const toastRef = useRef(toast);
  toastRef.current = toast;

  const [ambiente, setAmbiente] = useState<ClicksignAmbienteUi>("sandbox");
  const [accessToken, setAccessToken] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [desconectando, setDesconectando] = useState(false);
  const [confirmarDesconectar, setConfirmarDesconectar] = useState(false);
  const [erroSalvar, setErroSalvar] = useState<{ mensagem: string; code?: IntegracaoClicksignErroCodigo } | null>(
    null,
  );

  useEffect(() => {
    if (!open) return;
    setAmbiente(statusInicial?.ambiente ?? "sandbox");
    setAccessToken("");
    setErroSalvar(null);
  }, [open, statusInicial?.ambiente]);

  async function salvar(event: FormEvent) {
    event.preventDefault();
    if (!podeEditar || salvando) return;

    setSalvando(true);
    setErroSalvar(null);
    try {
      const res = await fetch(API, {
        method: "PUT",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ambiente,
          accessToken: accessToken.trim() || undefined,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        code?: IntegracaoClicksignErroCodigo;
        integracao?: IntegracaoClicksignStatus;
      };
      if (!res.ok) {
        const mensagem = data.error ?? "Não foi possível salvar.";
        setErroSalvar({ mensagem, code: data.code });
        throw new Error(mensagem);
      }
      if (data.integracao) onStatusAlterado(data.integracao);
      toastRef.current({
        variant: "success",
        title: "Clicksign",
        description: "Integração salva e validada com sucesso.",
      });
      onOpenChange(false);
    } catch (error) {
      toastRef.current({
        variant: "error",
        title: "Clicksign",
        description: error instanceof Error ? error.message : "Falha ao salvar.",
      });
    } finally {
      setSalvando(false);
    }
  }

  async function desconectar() {
    if (!podeEditar || desconectando) return;
    setDesconectando(true);
    try {
      const res = await fetch(API, { method: "DELETE", credentials: "same-origin" });
      const data = (await res.json()) as { error?: string; integracao?: IntegracaoClicksignStatus };
      if (!res.ok) throw new Error(data.error ?? "Não foi possível desconectar.");
      if (data.integracao) onStatusAlterado(data.integracao);
      toastRef.current({
        variant: "success",
        title: "Clicksign",
        description: "Integração removida deste escritório.",
      });
      setConfirmarDesconectar(false);
      onOpenChange(false);
    } catch (error) {
      toastRef.current({
        variant: "error",
        title: "Clicksign",
        description: error instanceof Error ? error.message : "Falha ao desconectar.",
      });
    } finally {
      setDesconectando(false);
    }
  }

  const conectado = statusInicial?.conectado === true;
  const tokenHint =
    conectado && statusInicial?.tokenMascarado ?
      `Token atual: ${statusInicial.tokenMascarado}. Deixe em branco para manter.`
    : "Cole o UUID do access token (Configurações → API). Não use o prefixo Bearer — só o token.";

  const painelClicksign = urlPainelContaClicksign(ambiente);
  const faltaEmailApi = erroSalvar?.code === "clicksign_email_nao_configurado";

  return (
    <>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent>
          <SheetHeader>
            <SheetHeaderLead>
              <SheetHeaderIcon>
                <Icon icon={Settings2} size="md" />
              </SheetHeaderIcon>
              <SheetHeaderText>
                <SheetTitle id={`${formId}-title`}>Integração Clicksign</SheetTitle>
                <SheetDescription id={`${formId}-desc`}>
                  Conecte o access token do escritório para enviar termos gerados nas minutas para assinatura
                  eletrônica.
                </SheetDescription>
              </SheetHeaderText>
            </SheetHeaderLead>
            <SheetClose />
          </SheetHeader>

          <SheetForm id={formId} onSubmit={(event) => void salvar(event)}>
            <SheetBody className="gap-md">
              <div className="rounded-lg border border-border-subtle bg-surface-subtle/60 p-md">
                <p className="text-label-md font-semibold text-on-surface">Como configurar</p>
                <ol className="mt-sm flex list-decimal flex-col gap-sm pl-5 text-body-sm text-on-surface-variant">
                  {PASSOS_CONFIGURACAO_CLICKSIGN.map((passo) => (
                    <li key={passo.ordem} className="leading-snug">
                      <a
                        href={passo.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-xs font-medium text-primary-container hover:underline"
                      >
                        {passo.titulo}
                        <Icon icon={ExternalLink} size="sm" aria-hidden />
                      </a>
                      <span className="mt-0.5 block">{passo.descricao}</span>
                    </li>
                  ))}
                </ol>
                <p className="mt-md text-body-sm leading-snug text-on-surface-variant">
                  Ao salvar, repetimos o teste oficial{" "}
                  <code className="rounded bg-surface-card px-1 py-0.5 text-body-sm">GET /api/v3/envelopes</code>. Se a
                  conta retornar HTTP 503, a API de Envelope ainda não foi liberada — fale com o{" "}
                  <a
                    href={CLICKSIGN_DOCS.suporte}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-medium text-primary-container hover:underline"
                  >
                    suporte Clicksign
                  </a>
                  .
                </p>
                <a
                  href={CLICKSIGN_DOCS.primeirosPassos}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-sm inline-flex items-center gap-xs text-body-sm font-medium text-primary-container hover:underline"
                >
                  Documentação — Primeiros passos
                  <Icon icon={ExternalLink} size="sm" aria-hidden />
                </a>
              </div>

              {!conectado ?
                <Alert
                  variant="warning"
                  title="Antes de salvar na Clicksign"
                  action={
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => window.open(painelClicksign, "_blank", "noopener,noreferrer")}
                    >
                      Abrir painel {ambiente === "producao" ? "Produção" : "Sandbox"}
                      <Icon icon={ExternalLink} size="sm" aria-hidden />
                    </Button>
                  }
                >
                  <p className="text-body-sm text-on-surface-variant">
                    Na página <strong>Configurações → API</strong>, associe o e-mail do usuário e clique em{" "}
                    <strong>Salvar e-mail</strong> (geralmente acima da lista de tokens). Só depois disso o access
                    token passa a funcionar na API.
                  </p>
                </Alert>
              : null}

              {erroSalvar ?
                <Alert
                  variant="error"
                  title={faltaEmailApi ? "Falta salvar o e-mail na Clicksign" : "Não foi possível validar"}
                  action={
                    faltaEmailApi ?
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => window.open(painelClicksign, "_blank", "noopener,noreferrer")}
                      >
                        Configurar na Clicksign
                        <Icon icon={ExternalLink} size="sm" aria-hidden />
                      </Button>
                    : undefined
                  }
                >
                  <p className="text-body-sm text-on-surface-variant">{erroSalvar.mensagem}</p>
                </Alert>
              : null}

              <FormField label="Ambiente" htmlFor={`${formId}-ambiente`}>
                <Select
                  id={`${formId}-ambiente`}
                  value={ambiente}
                  disabled={!podeEditar || salvando}
                  onChange={(event) => {
                    setAmbiente(event.target.value as ClicksignAmbienteUi);
                    setErroSalvar(null);
                  }}
                >
                  <option value="sandbox">Sandbox (testes)</option>
                  <option value="producao">Produção</option>
                </Select>
                <SheetHelpText>
                  Use sandbox para validar a integração; em produção os documentos têm validade jurídica.
                </SheetHelpText>
              </FormField>

              <FormField label="Access token" htmlFor={`${formId}-token`}>
                <PasswordInput
                  id={`${formId}-token`}
                  autoComplete="off"
                  disabled={!podeEditar || salvando}
                  value={accessToken}
                  onChange={(event) => setAccessToken(event.target.value)}
                  placeholder={conectado ? "Manter token atual" : "UUID do access token"}
                  icon={Link2}
                />
                <SheetHelpText>{tokenHint}</SheetHelpText>
              </FormField>
            </SheetBody>

            <SheetFooter className="justify-between">
              {podeEditar && conectado ?
                <Button
                  type="button"
                  variant="ghost"
                  disabled={salvando || desconectando}
                  onClick={() => setConfirmarDesconectar(true)}
                >
                  <Icon icon={Link2Off} size="sm" />
                  Desconectar
                </Button>
              : <span />}
              <div className="flex flex-wrap justify-end gap-sm">
                <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={salvando}>
                  Fechar
                </Button>
                {podeEditar ?
                  <Button type="submit" disabled={salvando || (!conectado && !accessToken.trim())}>
                    {salvando ?
                      <>
                        <Icon icon={Loader2} size="sm" className="animate-spin" />
                        Validando…
                      </>
                    : <>
                        <Icon icon={Link2} size="sm" />
                        Salvar integração
                      </>
                    }
                  </Button>
                : null}
              </div>
            </SheetFooter>
          </SheetForm>
        </SheetContent>
      </Sheet>

      <ConfirmDialog
        open={confirmarDesconectar}
        onOpenChange={setConfirmarDesconectar}
        title="Desconectar Clicksign"
        description="O access token será removido deste escritório. Envios para assinatura ficarão indisponíveis até configurar de novo."
        confirmLabel="Desconectar"
        onConfirm={() => void desconectar()}
      />
    </>
  );
}