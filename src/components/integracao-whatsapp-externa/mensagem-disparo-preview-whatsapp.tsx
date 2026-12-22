"use client";

import { Fragment, useMemo } from "react";
import { CheckCheck } from "lucide-react";
import {
  textoPreviewMensagemDisparoWhatsapp,
  trechosFormatacaoWhatsappPreview,
} from "@/shared/constants/disparo-whatsapp-mensagem";

type Props = {
  texto: string;
  nomeColaborador?: string;
  /** Oculta o rótulo «Exemplo no WhatsApp» (ex.: dentro de modal). */
  ocultarTitulo?: boolean;
};

export function MensagemDisparoPreviewWhatsapp({ texto, nomeColaborador, ocultarTitulo }: Props) {
  const corpo = useMemo(
    () => textoPreviewMensagemDisparoWhatsapp(texto, { nomeColaborador }),
    [texto, nomeColaborador],
  );
  const hora = useMemo(
    () => new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }),
    [],
  );

  return (
    <div className="flex shrink-0 flex-col gap-xs">
      {ocultarTitulo ? null : (
        <p className="text-label-lg text-primary-container">Exemplo no WhatsApp</p>
      )}
      <div
        className="overflow-hidden rounded-xl border border-border-subtle shadow-sm"
        aria-label="Pré-visualização da mensagem no WhatsApp"
      >
        <div className="flex items-center gap-sm bg-[#008069] px-md py-sm">
          <div
            className="flex size-9 items-center justify-center rounded-full bg-[#dfe5e7] text-label-md font-semibold text-[#54656f]"
            aria-hidden
          >
            M
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-label-md text-white">Maria Silva</p>
            <p className="text-body-sm text-white/80">online</p>
          </div>
        </div>
        <div
          className="bg-[#efeae2] px-md py-lg"
          style={{
            backgroundImage:
              "radial-gradient(circle at 20% 30%, rgb(255 255 255 / 35%) 0, transparent 45%), radial-gradient(circle at 80% 70%, rgb(0 0 0 / 4%) 0, transparent 40%)",
          }}
        >
          {!texto.trim() ? (
            <p className="text-center text-body-sm text-[#667781]">Preencha o texto do template acima.</p>
          ) : (
            <div className="flex justify-end">
              <div className="relative max-w-[min(100%,22rem)] rounded-lg rounded-br-sm bg-[#d9fdd3] px-sm py-xs shadow-[0_1px_0.5px_rgb(0_0_0_/13%)]">
                <p className="whitespace-pre-wrap text-[0.8125rem] leading-[1.35] text-[#111b21]">
                  {corpo.split("\n").map((linha, indiceLinha) => (
                    <Fragment key={`linha-${indiceLinha}`}>
                      {indiceLinha > 0 ? "\n" : null}
                      {trechosFormatacaoWhatsappPreview(linha).map((trecho, indiceTrecho) => {
                        if (trecho.kind === "bold") {
                          return (
                            <strong key={`${indiceLinha}-${indiceTrecho}`} className="font-semibold">
                              {trecho.text}
                            </strong>
                          );
                        }
                        if (trecho.kind === "italic") {
                          return (
                            <em key={`${indiceLinha}-${indiceTrecho}`} className="italic">
                              {trecho.text}
                            </em>
                          );
                        }
                        return <Fragment key={`${indiceLinha}-${indiceTrecho}`}>{trecho.text}</Fragment>;
                      })}
                    </Fragment>
                  ))}
                </p>
                <div className="mt-xs flex items-center justify-end gap-0.5 text-[0.6875rem] text-[#667781]">
                  <span>{hora}</span>
                  <CheckCheck className="size-3.5 text-[#53bdeb]" strokeWidth={2} aria-hidden />
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}