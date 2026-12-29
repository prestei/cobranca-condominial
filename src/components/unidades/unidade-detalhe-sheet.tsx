"use client";

import { useCadastros, useCadastrosStatus } from "@/context/cadastros-context";
import { useCallback, useEffect, useId, useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarClock, DoorOpen, Pencil, Play } from "lucide-react";
import { MinutaGerarBaixarButton } from "@/components/negociacoes/minuta-gerar-baixar-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { SkeletonForm } from "@/components/ui/skeleton";
import { useAgendarAtendimento } from "@/context/agendar-atendimento-context";
import {
  Sheet,
  SheetBody,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetHeaderIcon,
  SheetHeaderLead,
  SheetHeaderText,
  SheetPanel,
  SheetTitle,
} from "@/components/ui/sheet";
import { useToast } from "@/components/ui/toast";
import { nomeCondominio, type Responsavel, type Unidade, type Vinculo } from "@/data/catalogo";
import { usePermissao } from "@/hooks/use-permissao";
import { HistoricoLinhaTempo } from "@/components/unidades/historico-linha-tempo";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { EventoHistoricoUnidade, HistoricoUnidadeReferencia } from "@/shared/types/historico-unidade";
import {
  rotuloSituacaoCobrancaUnidade,
  variantBadgeSituacaoCobrancaUnidade,
} from "@/shared/lib/unidade-situacao-cobranca-badge";
import type { ResponsavelResposta } from "@/lib/privacidade/dados-pessoais";
import { UnidadeVinculosEditor } from "@/components/unidades/unidade-vinculos-editor";
import {
  iniciarAtendimentoUnidadeApi,
  rotaAtendimentosParaUnidade,
  unidadePodeIniciarAtendimento,
} from "@/shared/lib/iniciar-atendimento-unidade";

type VinculoDetalhe = Vinculo & { responsavel: ResponsavelResposta | null };

type DetalheUnidade = {
  unidade: {
    id: number;
    condominioId: number;
    identificacao: string;
    bloco: string;
    tipo: string;
    status: string;
    situacao: string;
  };
  vinculos: VinculoDetalhe[];
  resumo: {
    debitosAbertos: number;
    valorAberto: number;
    totalDebitos: number;
    totalAtendimentos: number;
    ultimosDebitos: Array<{
      id: number;
      referencia: string;
      status: string;
      dataVencimento: string;
      valorAtualizado: string;
    }>;
    ultimosAtendimentos: Array<{
      id: string;
      dataHora: string;
      canal: string;
      assunto: string;
      status: string;
    }>;
  };
};

function DetalheCampo({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-xs">
      <p className="text-label-md text-on-surface-variant">{label}</p>
      <p className="text-body-md text-on-surface">{value.trim() ? value : "—"}</p>
    </div>
  );
}

type Props = {
  unidadeId: number | null;
  onClose: () => void;
  responsaveisDisponiveis: Responsavel[];
  onMutacao: () => void;
  onEditar?: (unidade: DetalheUnidade["unidade"]) => void;
};

export function UnidadeDetalheSheet({ unidadeId, onClose, responsaveisDisponiveis, onMutacao, onEditar }: Props) {
  const cadastros = useCadastros();
  const { refetchReferencias } = useCadastrosStatus();
  const formId = useId();
  const router = useRouter();
  const { toast } = useToast();
  const { pode } = usePermissao();
  const podeGerarMinuta = pode("negociacoes", "ler") || pode("atendimentos", "ler");
  const { abrir: abrirAgendar } = useAgendarAtendimento();
  const [detalhe, setDetalhe] = useState<DetalheUnidade | null>(null);
  const [loading, setLoading] = useState(false);
  const [historicoRef, setHistoricoRef] = useState<HistoricoUnidadeReferencia | null>(null);
  const [historicoEventos, setHistoricoEventos] = useState<EventoHistoricoUnidade[]>([]);
  const [historicoLoading, setHistoricoLoading] = useState(false);
  const [historicoErro, setHistoricoErro] = useState<string | null>(null);
  const [iniciandoAtendimento, setIniciandoAtendimento] = useState(false);

  async function iniciarAtendimento() {
    if (!detalhe || iniciandoAtendimento) return;
    setIniciandoAtendimento(true);
    try {
      const resultado = await iniciarAtendimentoUnidadeApi({
        unidadeId: detalhe.unidade.id,
        condominioId: detalhe.unidade.condominioId,
      });
      if (!resultado.ok) {
        toast({ variant: "error", title: resultado.error });
        return;
      }
      await refetchReferencias();
      onClose();
      router.push(rotaAtendimentosParaUnidade(detalhe.unidade.id, detalhe.unidade.condominioId));
    } finally {
      setIniciandoAtendimento(false);
    }
  }

  const carregarHistorico = useCallback(async (id: number) => {
    setHistoricoLoading(true);
    setHistoricoErro(null);
    try {
      const response = await fetch(`/api/unidades/${id}/historico`, { credentials: "same-origin" });
      const payload = (await response.json()) as {
        error?: string;
        referencia?: HistoricoUnidadeReferencia;
        eventos?: EventoHistoricoUnidade[];
      };
      if (!response.ok) {
        setHistoricoRef(null);
        setHistoricoEventos([]);
        setHistoricoErro(payload.error ?? "Não foi possível carregar a linha do tempo.");
        return;
      }
      setHistoricoRef(payload.referencia ?? null);
      setHistoricoEventos(payload.eventos ?? []);
    } finally {
      setHistoricoLoading(false);
    }
  }, []);

  const carregar = useCallback(async () => {
    if (unidadeId === null) return;
    setLoading(true);
    try {
      const response = await fetch(`/api/unidades/${unidadeId}`, { credentials: "same-origin" });
      const payload = (await response.json()) as DetalheUnidade & { error?: string };
      if (!response.ok) {
        toast({ variant: "error", title: "Não foi possível carregar", description: payload.error });
        onClose();
        return;
      }
      setDetalhe(payload);
      void carregarHistorico(unidadeId);
    } finally {
      setLoading(false);
    }
  }, [carregarHistorico, onClose, toast, unidadeId]);

  useEffect(() => {
    if (unidadeId === null) {
      setDetalhe(null);
      setHistoricoRef(null);
      setHistoricoEventos([]);
      setHistoricoErro(null);
      return;
    }
    void carregar();
  }, [carregar, unidadeId]);

  const aberto = unidadeId !== null;

  const historicoReferenciaFallback =
    detalhe && !historicoRef
      ? {
          referencia: {
            unidade: detalhe.unidade,
            condominio: {
              id: detalhe.unidade.condominioId,
              nome: nomeCondominio(detalhe.unidade.condominioId),
            },
            cobranca: {
              situacao: detalhe.unidade.situacao,
              reResponsavel: null,
              totalTentativas: detalhe.resumo.totalAtendimentos,
              ultimoContato: detalhe.resumo.ultimosAtendimentos[0]?.dataHora ?? null,
              debitosAbertos: detalhe.resumo.debitosAbertos,
              valorAberto: detalhe.resumo.valorAberto,
            },
            debitos: [],
          } as HistoricoUnidadeReferencia,
          eventos: [] as EventoHistoricoUnidade[],
        }
      : null;

  const historicoReferencia = historicoRef ?? historicoReferenciaFallback?.referencia;
  const historicoEventosAtivos = historicoRef ? historicoEventos : (historicoReferenciaFallback?.eventos ?? []);

  return (
    <>
      <Sheet
        open={aberto}
        onOpenChange={(open) => {
          if (!open) onClose();
        }}
      >
        <SheetContent aria-labelledby={`${formId}-detalhe-title`}>
          {loading || !detalhe ? (
            <SheetBody>
              {loading ? <SkeletonForm fields={5} label="Carregando unidade" /> : <p className="text-body-md text-on-surface-variant">—</p>}
            </SheetBody>
          ) : (
            <>
              <SheetHeader>
                <SheetHeaderLead>
                  <SheetHeaderIcon>
                    <Icon icon={DoorOpen} size="md" />
                  </SheetHeaderIcon>
                  <SheetHeaderText>
                    <SheetTitle id={`${formId}-detalhe-title`}>{detalhe.unidade.identificacao}</SheetTitle>
                    <SheetDescription>
                      {nomeCondominio(detalhe.unidade.condominioId)} — histórico de cobrança e responsáveis.
                    </SheetDescription>
                  </SheetHeaderText>
                </SheetHeaderLead>
                <SheetClose />
              </SheetHeader>
              <SheetBody className="flex min-h-0 flex-col gap-md">
                <Tabs defaultValue="informacao" className="flex min-h-0 flex-1 flex-col gap-md">
                  <TabsList className="shrink-0">
                    <TabsTrigger value="informacao">Informação</TabsTrigger>
                    <TabsTrigger value="historico">Histórico</TabsTrigger>
                  </TabsList>
                  <TabsContent value="informacao" className="flex flex-col gap-md !bg-transparent !p-0">
                    <SheetPanel variant="tint">
                      <div className="grid grid-cols-2 gap-md">
                        <DetalheCampo label="Bloco" value={detalhe.unidade.bloco} />
                        <DetalheCampo label="Tipo" value={detalhe.unidade.tipo} />
                        <DetalheCampo label="Situação cadastral" value={detalhe.unidade.status} />
                        <div className="flex flex-col gap-xs">
                          <span className="text-label-sm text-on-surface-variant">Cobrança</span>
                          <Badge variant={variantBadgeSituacaoCobrancaUnidade(detalhe.unidade.situacao)}>
                            {rotuloSituacaoCobrancaUnidade(detalhe.unidade.situacao)}
                          </Badge>
                        </div>
                      </div>
                    </SheetPanel>
                    <UnidadeVinculosEditor
                      unidadeId={detalhe.unidade.id}
                      vinculos={cadastros.vinculos}
                      responsaveis={responsaveisDisponiveis}
                      onMutacao={async () => {
                        onMutacao();
                        await carregar();
                      }}
                      formularioVinculo="sheet"
                      idPrefix={`${formId}-detalhe-vinculos`}
                    />
                    {podeGerarMinuta ? (
                      <div className="flex flex-col gap-md">
                        <div className="flex flex-col gap-xs">
                          <p className="text-label-md font-semibold text-on-surface">Termo de acordo</p>
                          <p className="text-body-sm text-on-surface-variant">
                            Gere a minuta com os dados cadastrais e os débitos em aberto desta unidade, sem precisar de
                            acordo confirmado.
                          </p>
                        </div>
                        <MinutaGerarBaixarButton
                          origem="unidade"
                          painelUnidade
                          unidadeId={detalhe.unidade.id}
                          condominioId={detalhe.unidade.condominioId}
                        />
                      </div>
                    ) : null}
                  </TabsContent>
                  <TabsContent value="historico" className="flex flex-col gap-md !bg-transparent !p-0">
                    {historicoReferencia ? (
                      <HistoricoLinhaTempo
                        referencia={historicoReferencia}
                        eventos={historicoEventosAtivos}
                        loading={historicoLoading}
                        erro={historicoErro}
                      />
                    ) : (
                      <p className="text-body-sm text-on-surface-variant">Não foi possível montar o histórico.</p>
                    )}
                  </TabsContent>
                </Tabs>
              </SheetBody>
              <SheetFooter>
                <Button type="button" variant="outline" onClick={onClose}>
                  Fechar
                </Button>
                {onEditar ? (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => onEditar(detalhe.unidade as Unidade)}
                  >
                    <Icon icon={Pencil} size="sm" />
                    Editar
                  </Button>
                ) : null}
                {pode("atendimentos", "criar") &&
                unidadePodeIniciarAtendimento(detalhe.unidade as Unidade, cadastros) ? (
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={iniciandoAtendimento}
                    onClick={() => void iniciarAtendimento()}
                  >
                    <Icon icon={Play} size="sm" />
                    {iniciandoAtendimento ? "Iniciando…" : "Iniciar atendimento"}
                  </Button>
                ) : null}
                {pode("atendimentos", "criar") ? (
                  <Button
                    type="button"
                    onClick={() =>
                      abrirAgendar({
                        unidadeId: detalhe.unidade.id,
                        condominioId: detalhe.unidade.condominioId,
                        tituloUnidade: detalhe.unidade.identificacao,
                      })
                    }
                  >
                    <Icon icon={CalendarClock} size="sm" />
                    Agendar atendimento
                  </Button>
                ) : null}
              </SheetFooter>
            </>
          )}
        </SheetContent>
      </Sheet>

    </>
  );
}