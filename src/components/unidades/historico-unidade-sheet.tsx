"use client";

import { useCallback, useEffect, useId, useState } from "react";
import { CalendarClock, Handshake, History, Scale } from "lucide-react";
import { EncaminhamentoJuridicoSheet } from "@/components/juridico/encaminhamento-juridico-sheet";
import { Button } from "@/components/ui/button";
import { PropostaNegociacaoSheet } from "@/components/negociacoes/proposta-negociacao-sheet";
import { Icon } from "@/components/ui/icon";
import { useAgendarAtendimento } from "@/context/agendar-atendimento-context";
import { usePermissao } from "@/hooks/use-permissao";
import {
  Sheet,
  SheetBody,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetHeaderIcon,
  SheetHeaderLead,
  SheetHeaderText,
  SheetTitle,
} from "@/components/ui/sheet";
import { HistoricoLinhaTempo } from "@/components/unidades/historico-linha-tempo";
import type { EventoHistoricoUnidade, HistoricoUnidadeReferencia } from "@/shared/types/historico-unidade";

type Props = {
  unidadeId: number | null;
  tituloUnidade?: string;
  tituloCondominio?: string;
  onClose: () => void;
};

export function HistoricoUnidadeSheet({ unidadeId, tituloUnidade, tituloCondominio, onClose }: Props) {
  const formId = useId();
  const { pode } = usePermissao();
  const { abrir: abrirAgendar } = useAgendarAtendimento();
  const [referencia, setReferencia] = useState<HistoricoUnidadeReferencia | null>(null);
  const [propostaAberta, setPropostaAberta] = useState(false);
  const [juridicoAberto, setJuridicoAberto] = useState(false);
  const [eventos, setEventos] = useState<EventoHistoricoUnidade[]>([]);
  const [loading, setLoading] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    if (unidadeId === null) return;
    setLoading(true);
    setErro(null);
    try {
      const response = await fetch(`/api/unidades/${unidadeId}/historico`, { credentials: "same-origin" });
      const payload = (await response.json()) as {
        error?: string;
        referencia?: HistoricoUnidadeReferencia;
        eventos?: EventoHistoricoUnidade[];
      };
      if (!response.ok) {
        setReferencia(null);
        setEventos([]);
        setErro(payload.error ?? "Não foi possível carregar o histórico.");
        return;
      }
      setReferencia(payload.referencia ?? null);
      setEventos(payload.eventos ?? []);
    } finally {
      setLoading(false);
    }
  }, [unidadeId]);

  useEffect(() => {
    if (unidadeId === null) {
      setReferencia(null);
      setEventos([]);
      setErro(null);
      return;
    }
    void carregar();
  }, [carregar, unidadeId]);

  const aberto = unidadeId !== null;
  const titulo = tituloUnidade ?? referencia?.unidade.identificacao ?? "Unidade";
  const condominio = tituloCondominio ?? referencia?.condominio.nome ?? "";
  const podeAgendarOuProposta = pode("atendimentos", "criar") && referencia;
  const podeJuridico = pode("juridico", "ler") && referencia;
  const mostraBarraAcoes = podeAgendarOuProposta || podeJuridico;

  return (
    <Sheet
      open={aberto}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <SheetContent aria-labelledby={`${formId}-historico-title`}>
        <SheetHeader className="flex-col items-stretch gap-sm">
          <div className="flex w-full items-start justify-between gap-md">
            <SheetHeaderLead>
              <SheetHeaderIcon>
                <Icon icon={History} size="md" />
              </SheetHeaderIcon>
              <SheetHeaderText>
                <SheetTitle id={`${formId}-historico-title`}>{titulo}</SheetTitle>
                <SheetDescription>
                  {condominio ? `${condominio} · linha do tempo da cobrança` : "Linha do tempo da cobrança"}
                </SheetDescription>
              </SheetHeaderText>
            </SheetHeaderLead>
            <SheetClose />
          </div>
          {mostraBarraAcoes ? (
            <div className="flex w-full flex-wrap items-center justify-end gap-sm">
              {podeAgendarOuProposta ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    if (!referencia) return;
                    abrirAgendar({
                      unidadeId: referencia.unidade.id,
                      condominioId: referencia.unidade.condominioId,
                      tituloUnidade: titulo,
                    });
                  }}
                >
                  <Icon icon={CalendarClock} size="sm" aria-hidden />
                  Agendar
                </Button>
              ) : null}
              {podeAgendarOuProposta ? (
                <Button type="button" variant="outline" size="sm" onClick={() => setPropostaAberta(true)}>
                  <Icon icon={Handshake} size="sm" aria-hidden />
                  Proposta
                </Button>
              ) : null}
              {podeJuridico ? (
                <Button type="button" variant="outline" size="sm" onClick={() => setJuridicoAberto(true)}>
                  <Icon icon={Scale} size="sm" aria-hidden />
                  Jurídico
                </Button>
              ) : null}
            </div>
          ) : null}
        </SheetHeader>
        <SheetBody className="min-h-0 gap-md">
          <div className="min-h-0 flex-1 overflow-y-auto">
            {referencia ? (
              <HistoricoLinhaTempo referencia={referencia} eventos={eventos} loading={loading} erro={erro} />
            ) : (
              <HistoricoLinhaTempo
                referencia={{
                  unidade: {
                    id: unidadeId ?? 0,
                    condominioId: 0,
                    identificacao: titulo,
                    bloco: "",
                    tipo: "",
                    status: "",
                    situacao: "",
                  },
                  condominio: { id: 0, nome: condominio || "—" },
                  cobranca: {
                    situacao: "—",
                    reResponsavel: null,
                    totalTentativas: 0,
                    ultimoContato: null,
                    debitosAbertos: 0,
                    valorAberto: 0,
                  },
                  debitos: [],
                }}
                eventos={[]}
                loading={loading}
                erro={erro}
              />
            )}
          </div>
        </SheetBody>
      </SheetContent>
      <PropostaNegociacaoSheet
        unidadeId={propostaAberta ? unidadeId : null}
        condominioId={propostaAberta && referencia ? referencia.unidade.condominioId : null}
        tituloUnidade={titulo}
        tituloCondominio={condominio}
        onClose={() => setPropostaAberta(false)}
        onSalvo={() => void carregar()}
      />
      <EncaminhamentoJuridicoSheet
        unidadeId={juridicoAberto ? unidadeId : null}
        condominioId={juridicoAberto && referencia ? referencia.unidade.condominioId : null}
        tituloUnidade={titulo}
        tituloCondominio={condominio}
        onClose={() => setJuridicoAberto(false)}
        onSalvo={() => void carregar()}
      />
    </Sheet>
  );
}
