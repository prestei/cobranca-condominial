"use client";

import { useEffect, useMemo, useState } from "react";
import { DashboardComemoracaoIlustracao } from "@/components/dashboard/dashboard-comemoracao-ilustracao";
import { resolverComemoracaoHome, type ComemoracaoHome } from "@/shared/lib/comemoracao-home";
import {
  COMEMORACAO_CARTAO,
  etiquetaComemoracaoHome,
  tituloDestaqueComemoracao,
} from "@/shared/lib/comemoracao-home-cartao";
import { playfairDisplay } from "@/shared/lib/playfair-display";

export function DashboardComemoracaoFaixa() {
  const comemoracaoLocal = useMemo(() => resolverComemoracaoHome(), []);
  const [comemoracao, setComemoracao] = useState<ComemoracaoHome | null>(comemoracaoLocal);
  const [frase, setFrase] = useState<string | null>(null);

  const tituloDestaque = useMemo(
    () => (comemoracao ? tituloDestaqueComemoracao(comemoracao) : ""),
    [comemoracao],
  );
  const etiqueta = useMemo(
    () => (comemoracao ? etiquetaComemoracaoHome(comemoracao) : ""),
    [comemoracao],
  );

  useEffect(() => {
    if (!comemoracaoLocal) return;

    let cancelado = false;

    void (async () => {
      try {
        const response = await fetch("/api/dashboard/comemoracao", { credentials: "same-origin" });
        const contentType = response.headers.get("content-type") ?? "";
        if (!contentType.includes("application/json") || cancelado) return;

        const body = (await response.json()) as {
          comemoracao?: ComemoracaoHome | null;
          frase?: string;
        };

        if (cancelado || !body.comemoracao) return;
        setComemoracao(body.comemoracao);
        if (typeof body.frase === "string" && body.frase.trim()) {
          setFrase(body.frase.trim());
        }
      } catch {
        // Mantém layout local; frase fica em branco.
      }
    })();

    return () => {
      cancelado = true;
    };
  }, [comemoracaoLocal]);

  if (!comemoracao) return null;

  return (
    <div
      role="status"
      aria-label={comemoracao.titulo}
      className={`${playfairDisplay.variable} relative flex flex-col overflow-hidden rounded-[18px] border md:flex-row md:items-center md:justify-between`}
      style={{
        backgroundColor: COMEMORACAO_CARTAO.fundo,
        borderColor: COMEMORACAO_CARTAO.borda,
        color: COMEMORACAO_CARTAO.titulo,
      }}
    >
      <div className="flex min-w-0 flex-1 flex-col items-center px-md py-md text-center md:items-start md:text-left">
        <h2 className="font-[family-name:var(--font-playfair-display)] text-headline-xl font-bold italic leading-tight text-[#12213A]">
          {tituloDestaque}
        </h2>
        {frase ? (
          <p className="mt-xs max-w-2xl text-body-md leading-snug text-on-surface-variant">
            {frase}
          </p>
        ) : (
          <p
            className="mt-xs mx-auto h-5 w-full max-w-md animate-pulse rounded-md bg-[#14233b]/10 md:mx-0"
            aria-hidden
          />
        )}
        {etiqueta ? (
          <div className="mt-xs flex justify-center md:justify-start">
            <span
              className="inline-block rounded-full px-md py-xs text-label-md font-semibold"
              style={{
                backgroundColor: COMEMORACAO_CARTAO.etiquetaFundo,
                color: COMEMORACAO_CARTAO.etiquetaTexto,
              }}
            >
              {etiqueta}
            </span>
          </div>
        ) : null}
      </div>
      <div className="relative h-[72px] w-full shrink-0 overflow-hidden sm:h-[88px] md:h-[120px] md:w-[min(42%,540px)]">
        <DashboardComemoracaoIlustracao comemoracao={comemoracao} />
      </div>
    </div>
  );
}