"use client";

import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Loader2, Send, Settings, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { ClicksignMarca } from "@/components/minutas/clicksign-marca";
import { ClicksignIntegracaoSheet } from "@/components/minutas/clicksign-integracao-sheet";
import type { IntegracaoClicksignStatus } from "@/shared/types/clicksign-integracao";

const API = "/api/minutas/integracao-clicksign";

const RECURSOS = [
  { rotulo: "Enviar documentos", icone: Send },
  { rotulo: "Acompanhar assinaturas", icone: CheckCircle2 },
  { rotulo: "Armazenar comprovantes", icone: ShieldCheck },
] as const;

type ClicksignIntegracaoCardProps = {
  podeLer: boolean;
  podeEditar: boolean;
  sessaoPronta: boolean;
};

export function ClicksignIntegracaoCard({ podeLer, podeEditar, sessaoPronta }: ClicksignIntegracaoCardProps) {
  const [status, setStatus] = useState<IntegracaoClicksignStatus | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [sheetAberto, setSheetAberto] = useState(false);

  const carregar = useCallback(async () => {
    if (!podeLer) {
      setStatus(null);
      setCarregando(false);
      return;
    }
    setCarregando(true);
    try {
      const res = await fetch(API, { credentials: "same-origin" });
      const data = (await res.json()) as { integracao?: IntegracaoClicksignStatus };
      if (res.ok && data.integracao) {
        setStatus(data.integracao);
      } else {
        setStatus({ conectado: false, ambiente: null, tokenMascarado: null });
      }
    } catch {
      setStatus({ conectado: false, ambiente: null, tokenMascarado: null });
    } finally {
      setCarregando(false);
    }
  }, [podeLer]);

  useEffect(() => {
    if (!sessaoPronta) return;
    void carregar();
  }, [carregar, sessaoPronta]);

  if (!podeLer) return null;

  const conectado = status?.conectado === true;

  return (
    <>
      <section
        className="mb-md overflow-hidden rounded-xl border border-border-subtle bg-surface-card shadow-card"
        aria-label="Integração Clicksign"
      >
        <div className="flex flex-col gap-md p-md min-[900px]:flex-row min-[900px]:items-center min-[900px]:justify-between min-[900px]:p-lg">
          <div className="flex min-w-0 flex-1 flex-col gap-md min-[640px]:flex-row min-[640px]:items-center">
            <ClicksignMarca />
            <div
              className="hidden h-10 w-px shrink-0 bg-border-subtle min-[640px]:block"
              aria-hidden
            />
            <div className="min-w-0 flex-1">
              {carregando ?
                <div className="flex items-center gap-sm text-body-sm text-on-surface-variant">
                  <Icon icon={Loader2} size="sm" className="animate-spin" />
                  Consultando integração…
                </div>
              : <>
                  {conectado ?
                    <Badge variant="success" className="gap-1.5 font-medium">
                      <span className="size-1.5 shrink-0 rounded-full bg-badge-success-emphasis" aria-hidden />
                      Conectado
                    </Badge>
                  : <Badge variant="neutral" className="font-medium">
                      Não conectado
                    </Badge>}
                  <p className="mt-sm text-body-sm leading-relaxed text-on-surface-variant">
                    {conectado ?
                      "Integração ativa. Envie seus documentos para assinatura com segurança e praticidade."
                    : "Informe o access token da Clicksign para habilitar o envio dos termos para assinatura eletrônica."}
                  </p>
                </>
              }
            </div>
          </div>
          {podeEditar ?
            <Button
              type="button"
              variant="outline"
              size="md"
              className="shrink-0 border-primary-container text-primary-container hover:bg-primary-fixed/30"
              disabled={carregando}
              onClick={() => setSheetAberto(true)}
            >
              <Icon icon={Settings} size="sm" />
              Gerenciar integração
            </Button>
          : null}
        </div>

        <div className="border-t border-border-subtle/60 bg-surface-subtle/80">
          <ul className="m-0 flex list-none flex-col divide-y divide-border-subtle/60 p-0 min-[768px]:flex-row min-[768px]:divide-x min-[768px]:divide-y-0">
            {RECURSOS.map(({ rotulo, icone }) => (
              <li key={rotulo} className="flex flex-1 items-center justify-center gap-sm px-md py-sm text-body-sm text-on-surface-variant">
                <Icon icon={icone} size="sm" className="shrink-0 text-on-surface-variant/80" />
                <span>{rotulo}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <ClicksignIntegracaoSheet
        open={sheetAberto}
        onOpenChange={setSheetAberto}
        statusInicial={status}
        podeEditar={podeEditar}
        onStatusAlterado={(novo) => {
          setStatus(novo);
        }}
      />
    </>
  );
}