"use client";

import { useCallback, useEffect, useState } from "react";
import { Download, FileSpreadsheet, Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Alert } from "@/components/ui/alert";

type Resumo = {
  id: number;
  geradoEm: string;
  quantidadeLinhas: number;
  envioEmailEm: string;
  destinatariosEmail: string[];
};

type Painel = {
  ultimo: Resumo | null;
  historico: Resumo[];
};

function formatarDataHora(iso: string) {
  if (!iso.trim()) return "—";
  const data = new Date(iso);
  if (Number.isNaN(data.getTime())) return iso;
  return data.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function DashboardLancamentosMensais() {
  const [painel, setPainel] = useState<Painel | null>(null);
  const [erro, setErro] = useState("");
  const [carregando, setCarregando] = useState(true);

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErro("");
    try {
      const response = await fetch("/api/lancamentos-mensais", { credentials: "same-origin" });
      const contentType = response.headers.get("content-type") ?? "";
      if (!contentType.includes("application/json")) {
        setPainel(null);
        setErro("Não foi possível carregar a planilha de lançamentos.");
        return;
      }
      const body = (await response.json()) as { painel?: Painel; error?: string };
      if (!response.ok) {
        setPainel(null);
        setErro(body.error ?? "Não foi possível carregar a planilha de lançamentos.");
        return;
      }
      setPainel(body.painel ?? { ultimo: null, historico: [] });
    } catch {
      setErro("Falha de comunicação ao carregar a planilha de lançamentos.");
      setPainel(null);
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  function baixar(url: string) {
    window.open(url, "_blank", "noopener,noreferrer");
  }

  const ultimo = painel?.ultimo;

  return (
    <section
      className="rounded-lg border border-outline-variant bg-surface-container-low p-lg shadow-sm"
      aria-labelledby="lancamentos-mensais-titulo"
    >
      <div className="flex flex-col gap-md sm:flex-row sm:items-start sm:justify-between">
        <div className="flex gap-md">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-md bg-primary-container text-on-primary-container">
            <Icon icon={FileSpreadsheet} size="md" aria-hidden />
          </div>
          <div>
            <h2 id="lancamentos-mensais-titulo" className="text-title-md text-on-surface">
              Lançamentos mensais
            </h2>
            <p className="mt-xs text-body-sm text-on-surface-variant">
              Negociações e acordos atualizados do sistema; envio automático por e-mail toda semana.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-sm">
          <Button
            size="sm"
            variant={ultimo ? "secondary" : "primary"}
            onClick={() => baixar("/api/lancamentos-mensais/atual/download")}
            disabled={carregando || Boolean(erro)}
          >
            <Icon icon={Download} size="sm" className="mr-xs" aria-hidden />
            Baixar planilha
          </Button>
          {ultimo ? (
            <Button
              size="sm"
              variant="secondary"
              onClick={() => baixar(`/api/lancamentos-mensais/${ultimo.id}/download`)}
            >
              <Icon icon={Download} size="sm" className="mr-xs" aria-hidden />
              Última semanal
            </Button>
          ) : null}
        </div>
      </div>

      {carregando ? (
        <p className="mt-md text-body-sm text-on-surface-variant">Carregando histórico…</p>
      ) : null}

      {!carregando && erro ? (
        <Alert variant="error" title="Indisponível" className="mt-md">
          {erro}
        </Alert>
      ) : null}

      {!carregando && !erro && ultimo ? (
        <dl className="mt-md grid gap-sm text-body-sm sm:grid-cols-3">
          <div>
            <dt className="text-on-surface-variant">Gerada em</dt>
            <dd className="font-medium text-on-surface">{formatarDataHora(ultimo.geradoEm)}</dd>
          </div>
          <div>
            <dt className="text-on-surface-variant">Linhas de negociação</dt>
            <dd className="font-medium text-on-surface">{ultimo.quantidadeLinhas}</dd>
          </div>
          <div>
            <dt className="flex items-center gap-xs text-on-surface-variant">
              <Icon icon={Mail} size="sm" aria-hidden />
              Envio por e-mail
            </dt>
            <dd className="font-medium text-on-surface">
              {ultimo.envioEmailEm
                ? formatarDataHora(ultimo.envioEmailEm)
                : "Ainda não enviada (configure SMTP e destinatários)"}
            </dd>
          </div>
        </dl>
      ) : null}
    </section>
  );
}