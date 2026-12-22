"use client";

import { type FormEvent, useEffect, useId, useRef, useState } from "react";
import { ExternalLink, Link2, Loader2, Settings2 } from "lucide-react";
import { CLICKSIGN_DOCS, PASSOS_CONFIGURACAO_CLICKSIGN, urlPainelContaClicksign } from "@/shared/constants/clicksign";
import { FormField, Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import { Icon } from "@/components/ui/icon";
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

const AMBIENTE_CLICKSIGN = "producao" as const;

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

  const [accessToken, setAccessToken] = useState("");
  const [signatarioEscritorioNome, setSignatarioEscritorioNome] = useState("");
  const [signatarioEscritorioEmail, setSignatarioEscritorioEmail] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [erroSalvar, setErroSalvar] = useState<{ mensagem: string; code?: IntegracaoClicksignErroCodigo } | null>(
    null,
  );

  useEffect(() => {
    if (!open) return;
    setAccessToken("");
    setSignatarioEscritorioNome(statusInicial?.signatarioEscritorioNome?.trim() ?? "");
    setSignatarioEscritorioEmail("");
    setErroSalvar(null);
  }, [open, statusInicial?.signatarioEscritorioNome]);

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
          ambiente: AMBIENTE_CLICKSIGN,
          accessToken: accessToken.trim() || undefined,
          signatarioEscritorioNome: signatarioEscritorioNome.trim() || undefined,
          signatarioEscritorioEmail: signatarioEscritorioEmail.trim() || undefined,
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

  const conectado = statusInicial?.conectado === true;
  const tokenHint =
    conectado && statusInicial?.tokenMascarado ?
      `Token atual: ${statusInicial.tokenMascarado}. Deixe em branco para manter.`
    : "Cole o UUID gerado em Configurações → API (somente o token, sem Bearer).";

  const painelClicksign = urlPainelContaClicksign(AMBIENTE_CLICKSIGN);
  const faltaEmailApi = erroSalvar?.code === "clicksign_email_nao_configurado";

  return (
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
                  Token da conta do escritório para enviar termos das minutas à assinatura eletrônica.
                </SheetDescription>
              </SheetHeaderText>
            </SheetHeaderLead>
            <SheetClose />
          </SheetHeader>

          <SheetForm id={formId} onSubmit={(event) => void salvar(event)}>
            <SheetBody className="gap-md">
              <div className="rounded-lg border border-border-subtle bg-surface-subtle/50 px-md py-sm">
                <p className="text-label-sm font-semibold text-on-surface">Como configurar</p>
                <ol className="mt-xs flex list-decimal flex-col gap-xs pl-4 text-body-sm text-on-surface-variant">
                  {PASSOS_CONFIGURACAO_CLICKSIGN.map((passo) => (
                    <li key={passo.ordem} className="leading-snug">
                      <a
                        href={passo.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-0.5 font-medium text-primary-container hover:underline"
                      >
                        {passo.titulo}
                        <Icon icon={ExternalLink} size="sm" aria-hidden />
                      </a>
                    </li>
                  ))}
                </ol>
                <p className="mt-sm text-body-sm text-on-surface-variant">
                  Painel da conta:{" "}
                  <a
                    href={painelClicksign}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-medium text-primary-container hover:underline"
                  >
                    Clicksign
                  </a>
                  . Ao salvar, validamos a conexão automaticamente.{" "}
                  <a
                    href={CLICKSIGN_DOCS.primeirosPassos}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-0.5 font-medium text-primary-container hover:underline"
                  >
                    Documentação
                    <Icon icon={ExternalLink} size="sm" aria-hidden />
                  </a>
                </p>
              </div>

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

              <FormField label="Access token" htmlFor={`${formId}-token`}>
                <Input
                  id={`${formId}-token`}
                  name="clicksign-api-access-token"
                  type="text"
                  inputMode="text"
                  autoComplete="off"
                  autoCorrect="off"
                  spellCheck={false}
                  data-1p-ignore
                  data-lpignore="true"
                  data-form-type="other"
                  disabled={!podeEditar || salvando}
                  value={accessToken}
                  onChange={(event) => setAccessToken(event.target.value)}
                  placeholder={conectado ? "Manter token atual" : "UUID do access token"}
                  icon={Link2}
                />
                <SheetHelpText>{tokenHint}</SheetHelpText>
              </FormField>

              <FormField label="Representante do escritório (assinatura)" htmlFor={`${formId}-escritorio-nome`}>
                <input
                  id={`${formId}-escritorio-nome`}
                  type="text"
                  autoComplete="name"
                  disabled={!podeEditar || salvando}
                  value={signatarioEscritorioNome}
                  onChange={(event) => setSignatarioEscritorioNome(event.target.value)}
                  placeholder="Nome completo do advogado ou responsável"
                  className="flex h-11 w-full rounded-md border border-border-subtle bg-surface-card px-md text-body-md text-on-surface"
                />
              </FormField>

              <FormField label="E-mail do representante" htmlFor={`${formId}-escritorio-email`}>
                <input
                  id={`${formId}-escritorio-email`}
                  type="email"
                  autoComplete="off"
                  name="clicksign-signatario-email"
                  disabled={!podeEditar || salvando}
                  value={signatarioEscritorioEmail}
                  onChange={(event) => setSignatarioEscritorioEmail(event.target.value)}
                  placeholder={
                    statusInicial?.signatarioEscritorioEmailMascarado
                      ? `Atual: ${statusInicial.signatarioEscritorioEmailMascarado}. Preencha para alterar.`
                      : "E-mail usado na Clicksign"
                  }
                  className="flex h-11 w-full rounded-md border border-border-subtle bg-surface-card px-md text-body-md text-on-surface"
                />
              </FormField>
            </SheetBody>

            <SheetFooter className="justify-end">
              <div className="flex flex-wrap justify-end gap-sm">
                <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={salvando}>
                  Fechar
                </Button>
                {podeEditar ?
                  <Button
                    type="submit"
                    disabled={
                      salvando ||
                      (!conectado && !accessToken.trim()) ||
                      !signatarioEscritorioNome.trim() ||
                      (!signatarioEscritorioEmail.trim() &&
                        !statusInicial?.signatarioEscritorioEmailMascarado &&
                        !conectado)
                    }
                  >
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
  );
}