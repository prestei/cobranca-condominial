"use client";

import { useCallback, useEffect, useId, useMemo, useState, type ReactNode } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Calendar,
  ChevronDown,
  DoorOpen,
  Handshake,
  ListOrdered,
  Plus,
  Printer,
  Scale,
  FileText,
  ScrollText,
  User,
  Wallet,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon } from "@/components/ui/icon";
import { PageContent, PageHeader } from "@/components/layout/page-header";
import { SkeletonPropostaNegociacaoDetalhe } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableEmpty,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetHeaderIcon,
  SheetHeaderLead,
  SheetHeaderText,
  SheetTitle,
} from "@/components/ui/sheet";
import { useToast } from "@/components/ui/toast";
import { AcordoAcompanhamentoBlock } from "@/components/negociacoes/acordo-acompanhamento-block";
import { AcordoEtapasBlock, AcordoPendenciaAtualAlert } from "@/components/negociacoes/acordo-etapas-block";
import { PropostaEdicaoSheet } from "@/components/negociacoes/proposta-edicao-sheet";
import {
  formatarData,
  formatarMoeda,
  type Cadastros,
  type PropostaNegociacao,
} from "@/data/catalogo";
import { useCadastrosStatus } from "@/context/cadastros-context";
import { usePermissao } from "@/hooks/use-permissao";
import {
  podeDecidirStatusProposta,
  rotuloStatusExibicaoPropostaNegociacao,
  variantBadgeStatusPropostaNegociacao,
} from "@/lib/negociacoes/helpers";
import { parcelasElegiveisParaPagamento, type ResumoAcordo } from "@/lib/acordos/resumo";
import { identificadorColaboradorPorId } from "@/lib/colaboradores/re";
import type { PropostaNegociacaoDetalhe } from "@/lib/negociacoes/detalhe";
import type { ParcelaAcordoEnriquecida } from "@/lib/acordos/resumo";

type Props = {
  propostaId: number;
  cadastros: Cadastros;
  onVoltar: () => void;
  onRecarregar: () => void;
};

const PARCELAS_PREVIEW = 5;
const HISTORICO_PREVIEW = 4;

function rotuloProposta(proposta: PropostaNegociacao) {
  const ano = proposta.criadoEm.slice(0, 4) || "2025";
  const sufixo = String(proposta.id).padStart(4, "0");
  return `PN-${ano}-${sufixo}`;
}

function centavos(valor: string): number {
  const n = Number(String(valor).replace(",", "."));
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
}

function formatarDataHoraPagamento(iso: string): string {
  const data = formatarData(iso.slice(0, 10));
  const hora = iso.includes("T") ? iso.slice(11, 16) : "";
  return hora && hora !== "00:00" ? `${data} — ${hora}` : data;
}

function tituloEventoHistorico(acao: string, campos?: string) {
  if (acao === "INSERT") return "Proposta criada";
  if (acao === "UPDATE") {
    if (campos?.toLowerCase().includes("status") && campos.toLowerCase().includes("aceita")) {
      return "Proposta confirmada";
    }
    return "Condições alteradas";
  }
  return "Atualização registrada";
}

export function PropostaNegociacaoExclusiva({ propostaId, cadastros, onVoltar, onRecarregar }: Props) {
  const formId = useId();
  const { toast } = useToast();
  const { sincronizarAposNegociacao } = useCadastrosStatus();
  const { pode, permissoes } = usePermissao();
  const podeEditar = pode("atendimentos", "editar") || pode("negociacoes", "editar");
  const podeConfirmarAcordo = podeDecidirStatusProposta(permissoes, "Aceita");
  const podeRegistrar =
    pode("atendimentos", "criar") ||
    pode("negociacoes", "criar") ||
    pode("atendimentos", "editar") ||
    pode("negociacoes", "editar");

  const [detalhe, setDetalhe] = useState<PropostaNegociacaoDetalhe | null>(null);
  const [resumo, setResumo] = useState<ResumoAcordo | null>(null);
  const [loading, setLoading] = useState(true);
  const [parcelasExpandidas, setParcelasExpandidas] = useState(false);
  const [sheetPagamentoAberto, setSheetPagamentoAberto] = useState(false);
  const [sheetParcelaAberto, setSheetParcelaAberto] = useState(false);
  const [sheetEdicaoAberto, setSheetEdicaoAberto] = useState(false);
  const [sheetIntent, setSheetIntent] = useState<"edit" | "confirm">("edit");
  const [historicoCompleto, setHistoricoCompleto] = useState(false);
  const [confirmandoParcelaId, setConfirmandoParcelaId] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    setLoading(true);
    try {
      const detRes = await fetch(`/api/propostas/${propostaId}`, { credentials: "same-origin" });
      const detPayload = (await detRes.json()) as { error?: string; detalhe?: PropostaNegociacaoDetalhe };
      if (!detRes.ok || !detPayload.detalhe) {
        setDetalhe(null);
        setResumo(null);
        toast({ variant: "error", title: "Proposta", description: detPayload.error });
        return;
      }
      setDetalhe(detPayload.detalhe);

      if (detPayload.detalhe.proposta.status !== "Aceita") {
        setResumo(null);
        return;
      }

      const parRes = await fetch(`/api/propostas/${propostaId}/parcelas`, { credentials: "same-origin" });
      const parPayload = (await parRes.json()) as { error?: string; resumo?: ResumoAcordo | null };
      if (!parRes.ok) {
        setResumo(null);
        toast({ variant: "error", title: "Parcelas", description: parPayload.error ?? "Erro ao carregar parcelas." });
        return;
      }
      setResumo(parPayload.resumo ?? null);
    } finally {
      setLoading(false);
    }
  }, [propostaId, toast]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  const historico = useMemo(() => {
    if (!detalhe) return [];
    const id = detalhe.proposta.id;
    type Evento = { data: string; titulo: string; usuario?: string; destaque: boolean };
    const eventos: Evento[] = [];

    for (const log of cadastros.auditoria) {
      if (log.entidade !== "negotiation_proposal" || log.registroId !== id) continue;
      const userId = Number(log.usuarioId);
      const usuario = Number.isFinite(userId)
        ? identificadorColaboradorPorId(userId, cadastros)
        : log.usuarioId;
      const titulo = tituloEventoHistorico(log.acao, log.camposAlterados);
      const destaque = titulo === "Proposta confirmada" || titulo === "Proposta criada";
      eventos.push({
        data: log.dataHora,
        titulo,
        usuario,
        destaque,
      });
    }

    if (resumo) {
      for (const parcela of resumo.parcelas) {
        for (const pagamento of parcela.pagamentos) {
          if (pagamento.confirmacao !== "Confirmado") continue;
          eventos.push({
            data: pagamento.dataPagamento,
            titulo: `Pagamento da ${parcela.numero}ª parcela`,
            usuario: identificadorColaboradorPorId(pagamento.registradoPorId, cadastros),
            destaque: true,
          });
        }
      }
    }

    if (detalhe.proposta.status === "Aceita") {
      const jaConfirmou = eventos.some((item) => item.titulo === "Proposta confirmada");
      if (!jaConfirmou) {
        eventos.push({
          data: detalhe.proposta.criadoEm,
          titulo: "Proposta confirmada",
          usuario: detalhe.advogadoResponsavelRotulo,
          destaque: true,
        });
      }
    }

    eventos.sort((a, b) => b.data.localeCompare(a.data));
    return eventos;
  }, [cadastros, detalhe, resumo]);

  const percentualPago = useMemo(() => {
    if (!resumo) return 0;
    const acordado = centavos(resumo.valorAcordado);
    if (acordado <= 0) return 0;
    return Math.round((centavos(resumo.valorPagoConfirmado) / acordado) * 100);
  }, [resumo]);

  const parcelasAtivas = useMemo(
    () => (resumo ? resumo.parcelas.filter((item) => item.status !== "Cancelada") : []),
    [resumo],
  );

  const parcelasVisiveis = useMemo(() => {
    if (!resumo) return [];
    const ordenadas = [...parcelasAtivas].sort((a, b) => a.numero - b.numero);
    if (parcelasExpandidas) return ordenadas;
    return ordenadas.slice(0, PARCELAS_PREVIEW);
  }, [parcelasAtivas, parcelasExpandidas, resumo]);

  const parcelasAbertasParaPagamento = useMemo(
    () => (resumo ? parcelasElegiveisParaPagamento(resumo.parcelas) : []),
    [resumo],
  );

  const historicoVisivel = useMemo(() => {
    if (historicoCompleto) return historico;
    return historico.slice(0, HISTORICO_PREVIEW);
  }, [historico, historicoCompleto]);

  async function confirmarRecebimentoParcela(parcelaId: string) {
    if (!podeRegistrar) return;
    setConfirmandoParcelaId(parcelaId);
    try {
      const response = await fetch(`/api/parcelas-acordo/${parcelaId}`, {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirmarRecebimento: true }),
      });
      const payload = (await response.json()) as { error?: string; resumo?: ResumoAcordo };
      if (!response.ok || !payload.resumo) {
        toast({ variant: "error", title: "Pagamento", description: payload.error ?? "Não foi possível confirmar." });
        return;
      }
      setResumo(payload.resumo);
      void sincronizarAposNegociacao();
      onRecarregar();
      toast({ variant: "success", title: "Recebimento confirmado", description: "Parcela quitada no resumo." });
    } finally {
      setConfirmandoParcelaId(null);
    }
  }

  function podeEditarProposta(status: string) {
    return podeEditar && (status === "Em análise" || status === "Aceita");
  }

  function abrirSheetProposta(intent: "edit" | "confirm") {
    if (!detalhe) return;
    const status = detalhe.proposta.status;
    if (intent === "confirm" && status !== "Em análise") return;
    if (intent === "edit" && !podeEditarProposta(status)) return;
    setSheetIntent(intent);
    setSheetEdicaoAberto(true);
  }

  const acoesCabecalho = (propostaStatus?: string) => (
    <div className="flex w-full flex-col gap-sm print:hidden min-[768px]:w-auto min-[768px]:flex-row min-[768px]:flex-wrap min-[768px]:items-center">
      <div className="grid w-full grid-cols-2 gap-sm min-[768px]:flex min-[768px]:w-auto">
        <Button type="button" variant="ghost" size="sm" className="w-full min-[768px]:w-auto" onClick={onVoltar}>
          <Icon icon={ArrowLeft} size="sm" aria-hidden />
          Voltar
        </Button>
        <Button type="button" variant="secondary" size="sm" className="w-full min-[768px]:w-auto" onClick={() => window.print()}>
          <Icon icon={Printer} size="sm" aria-hidden />
          Imprimir
        </Button>
      </div>
      {propostaStatus && podeEditarProposta(propostaStatus) ? (
        <Button type="button" size="sm" className="w-full min-[768px]:w-auto" onClick={() => abrirSheetProposta("edit")}>
          Editar proposta
        </Button>
      ) : null}
    </div>
  );

  if (loading) {
    return (
      <>
        <PageHeader
          icon={Handshake}
          title="Proposta de negociação"
          description="Carregando detalhes da proposta."
          actions={acoesCabecalho()}
        />
        <PageContent>
          <SkeletonPropostaNegociacaoDetalhe variante="pagina" />
        </PageContent>
      </>
    );
  }

  if (!detalhe) {
    return (
      <>
        <PageHeader
          icon={Handshake}
          title="Proposta de negociação"
          description="Proposta não encontrada."
          actions={acoesCabecalho()}
        />
        <PageContent>
          <p className="text-body-sm text-on-surface-variant">Verifique o identificador ou volte à listagem.</p>
        </PageContent>
      </>
    );
  }

  const { proposta } = detalhe;
  const codigo = rotuloProposta(proposta);
  const totalParcelas =
    resumo && resumo.parcelasTotal > 0 ? resumo.parcelasTotal : (proposta.quantidadeParcelas ?? 0);
  const metas: { icon: typeof Building2; rotulo: string; valor: string }[] = [
    { icon: Building2, rotulo: "Condomínio", valor: detalhe.condominioNome },
    { icon: DoorOpen, rotulo: "Unidade", valor: detalhe.unidadeIdentificacao },
    { icon: User, rotulo: "Responsável", valor: detalhe.devedorNome },
    { icon: Scale, rotulo: "Advogado responsável", valor: detalhe.advogadoResponsavelRotulo },
    { icon: Calendar, rotulo: "Criada em", valor: formatarData(proposta.criadoEm) },
  ];

  return (
    <>
      <PageHeader
        icon={Handshake}
        title={
          <span className="flex flex-col gap-xs min-[768px]:flex-row min-[768px]:flex-wrap min-[768px]:items-center min-[768px]:gap-sm">
            <span className="min-w-0">
              <span className="block text-body-sm font-medium text-on-surface-variant min-[768px]:hidden">
                Proposta de negociação
              </span>
              <span className="block min-[768px]:inline">
                <span className="hidden min-[768px]:inline">Proposta de negociação </span>#{codigo}
              </span>
            </span>
            <Badge
              variant={variantBadgeStatusPropostaNegociacao(proposta, resumo)}
              className="w-fit shrink-0"
            >
              {rotuloStatusExibicaoPropostaNegociacao(proposta, resumo, { rotuloAceita: "Ativa" })}
            </Badge>
          </span>
        }
        description="Acompanhe os detalhes da negociação, parcelas e histórico de pagamentos."
        actions={acoesCabecalho(proposta.status)}
      />

      <PageContent className="print:text-on-surface">
        <div className="flex flex-col gap-lg">
          <AcordoPendenciaAtualAlert
            proposta={proposta}
            podeConfirmarAcordo={podeConfirmarAcordo}
            podeRegistrarEtapa={podeRegistrar}
            onConfirmarProposta={() => abrirSheetProposta("confirm")}
            onEtapaConcluida={() => {
              void sincronizarAposNegociacao();
              onRecarregar();
              void carregar();
            }}
            className="print:hidden"
          />

          <dl className="grid gap-md min-[768px]:grid-cols-2 min-[1024px]:grid-cols-5">
            {metas.map((item) => (
              <div
                key={item.rotulo}
                className="min-w-0 rounded-lg border border-border-subtle bg-surface-subtle px-md py-sm"
              >
                <dt className="flex items-center gap-xs text-label-sm text-primary-container">
                  <Icon icon={item.icon} size="sm" className="text-primary-container" aria-hidden />
                  {item.rotulo}
                </dt>
                <dd className="mt-xs truncate text-body-md font-medium text-on-surface">{item.valor}</dd>
              </div>
            ))}
          </dl>

          <section
            className="rounded-xl border border-border-subtle bg-surface-card p-md shadow-card min-[768px]:p-lg"
            aria-label="Resumo financeiro da negociação"
          >
            <div className="grid grid-cols-1 gap-y-lg min-[480px]:grid-cols-2 min-[480px]:gap-x-xl min-[900px]:grid-cols-4">
              <div className="min-w-0">
                <ResumoMetrica rotulo="Valor negociado" valor={formatarMoeda(proposta.valorProposto)} />
                <LinhaDescontoNegociado detalhe={detalhe} proposta={proposta} />
              </div>
              {resumo ? (
                <>
                  <ResumoMetrica
                    rotulo={`Total recebido · ${percentualPago}%`}
                    valor={formatarMoeda(resumo.valorPagoConfirmado)}
                    valorClassName="text-status-settled"
                  />
                  <ResumoMetrica rotulo="Saldo restante" valor={formatarMoeda(resumo.saldoRestante)} />
                  <ResumoMetrica rotulo="Parcelas" valor={String(totalParcelas)} />
                </>
              ) : null}
            </div>

            {resumo ? (
              totalParcelas > 0 ? (
                <div className="mt-lg flex flex-col gap-sm">
                  <BarraProgressoParcelas resumo={resumo} />
                  <LegendaParcelas resumo={resumo} />
                </div>
              ) : null
            ) : (
              <p className="mt-md text-body-sm text-on-surface-variant">Cronograma ainda não gerado.</p>
            )}
          </section>

          <section
            id="parcelas-negociacao"
            aria-label="Parcelas da negociação"
            className="flex min-w-0 flex-col gap-md"
          >
            <div className="flex flex-col gap-sm min-[768px]:flex-row min-[768px]:flex-wrap min-[768px]:items-center min-[768px]:justify-between">
              <h2 className="flex items-center gap-sm text-body-md font-semibold text-on-surface min-[768px]:text-headline-sm">
                <Icon icon={ListOrdered} size="md" className="text-primary-container" aria-hidden />
                Parcelas
              </h2>
              {proposta.status === "Aceita" && podeRegistrar ? (
                <div className="grid w-full grid-cols-1 gap-sm print:hidden min-[480px]:grid-cols-2 min-[768px]:flex min-[768px]:w-auto min-[768px]:flex-wrap">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    className="w-full min-[768px]:w-auto"
                    disabled={parcelasAbertasParaPagamento.length === 0}
                    onClick={() => setSheetPagamentoAberto(true)}
                  >
                    <Icon icon={Wallet} size="sm" aria-hidden />
                    Registrar pagamento
                  </Button>
                  <Button type="button" size="sm" className="w-full min-[768px]:w-auto" onClick={() => setSheetParcelaAberto(true)}>
                    <Icon icon={Plus} size="sm" aria-hidden />
                    Adicionar parcela
                  </Button>
                </div>
              ) : null}
            </div>
            <Table showExport={false} fitContainer aria-label="Parcelas da negociação">
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Parcela</TableHead>
                  <TableHead>Vencimento</TableHead>
                  <TableHead>Valor</TableHead>
                  <TableHead align="right">Pagamento</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {!resumo || parcelasAtivas.length === 0 ? (
                  <TableEmpty colSpan={4}>
                    <EmptyState
                      icon={<Icon icon={ListOrdered} size="lg" />}
                      title="Nenhuma parcela prevista"
                      description={
                        proposta.status === "Aceita" && (proposta.quantidadeParcelas ?? 0) > 0
                          ? "Salve novamente a proposta para montar o cronograma conforme a quantidade informada."
                          : "Confirme o acordo ou defina as parcelas na proposta."
                      }
                      action={
                        proposta.status === "Aceita" && podeRegistrar ? (
                          <Button type="button" size="sm" onClick={() => setSheetParcelaAberto(true)}>
                            <Icon icon={Plus} size="sm" aria-hidden />
                            Adicionar parcela
                          </Button>
                        ) : undefined
                      }
                    />
                  </TableEmpty>
                ) : (
                  parcelasVisiveis.map((parcela) => (
                    <TableRow key={parcela.id}>
                      <TableCell>{parcela.numero}ª parcela</TableCell>
                      <TableCell className="tabular-nums">{formatarData(parcela.vencimentoEm)}</TableCell>
                      <TableCell className="tabular-nums font-medium">{formatarMoeda(parcela.valorPrevisto)}</TableCell>
                      <TableCell align="right">
                        <CelulaStatusPagamento
                          parcela={parcela}
                          cadastros={cadastros}
                          className="items-end"
                          podeConfirmar={podeRegistrar}
                          confirmando={confirmandoParcelaId === parcela.id}
                          onConfirmarRecebimento={() => void confirmarRecebimentoParcela(parcela.id)}
                        />
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
            {resumo && parcelasAtivas.length > PARCELAS_PREVIEW ? (
              <div className="flex justify-center">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="gap-xs text-brass hover:text-brass"
                  onClick={() => setParcelasExpandidas((value) => !value)}
                >
                  {parcelasExpandidas ? "Mostrar menos" : `Ver todas as ${parcelasAtivas.length} parcelas`}
                  <Icon icon={ChevronDown} size="sm" aria-hidden />
                </Button>
              </div>
            ) : null}
          </section>

          <AcordoEtapasBlock
            className="print:hidden"
            proposta={proposta}
            resumoAcordo={resumo}
            podeRegistrar={podeRegistrar}
            onChanged={() => {
              void sincronizarAposNegociacao();
              onRecarregar();
              void carregar();
            }}
          />

          <section aria-label="Histórico da negociação" className="flex min-w-0 flex-col gap-md">
            <div className="flex flex-col gap-sm min-[768px]:flex-row min-[768px]:items-center min-[768px]:justify-between">
              <h2 className="flex items-center gap-sm text-body-md font-semibold text-on-surface min-[768px]:text-headline-sm">
                <Icon icon={ScrollText} size="md" className="text-primary-container" aria-hidden />
                Histórico
              </h2>
              {historico.length > HISTORICO_PREVIEW ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="gap-xs text-brass hover:text-brass"
                  onClick={() => setHistoricoCompleto((value) => !value)}
                >
                  {historicoCompleto ? "Resumir" : "Ver completo"}
                  <Icon icon={ArrowRight} size="sm" aria-hidden />
                </Button>
              ) : null}
            </div>
            <div className="rounded-lg border border-border-subtle bg-surface-card p-md shadow-card min-[640px]:p-lg">
              {historico.length === 0 ? (
                <p className="text-body-md text-on-surface-variant">Sem eventos auditados ainda.</p>
              ) : (
                <ol className="relative flex flex-col gap-md" aria-label="Eventos da negociação">
                  <span
                    className="pointer-events-none absolute inset-y-2 left-[11px] w-px bg-border-subtle"
                    aria-hidden
                  />
                  {historicoVisivel.map((item, index) => (
                    <li key={`${item.data}-${item.titulo}-${index}`} className="relative pl-7">
                      <span
                        className={[
                          "absolute left-[11px] top-3 size-2.5 -translate-x-1/2 rounded-full ring-2 ring-surface-card",
                          item.destaque
                            ? "bg-status-settled"
                            : "border border-border-subtle bg-surface-container-low",
                        ].join(" ")}
                        aria-hidden
                      />
                      <div className="min-w-0 rounded-md border border-border-subtle/80 bg-surface-container-lowest px-md py-sm">
                        <p className="text-label-md leading-snug text-on-surface">{item.titulo}</p>
                        <p className="mt-xs flex flex-wrap items-center gap-x-xs gap-y-0 text-body-sm leading-snug text-on-surface-variant">
                          <time dateTime={item.data.slice(0, 10)} className="tabular-nums">
                            {formatarData(item.data.slice(0, 10))}
                          </time>
                          {item.usuario && item.usuario !== "—" ? (
                            <>
                              <span className="text-on-surface-variant/50" aria-hidden>
                                ·
                              </span>
                              <span>{item.usuario}</span>
                            </>
                          ) : null}
                        </p>
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </section>

        </div>
      </PageContent>

      <PropostaEdicaoSheet
        open={sheetEdicaoAberto}
        onOpenChange={setSheetEdicaoAberto}
        detalhe={detalhe}
        cadastros={cadastros}
        intent={sheetIntent}
        onSalvo={() => {
          void sincronizarAposNegociacao();
          onRecarregar();
          void carregar();
        }}
      />

      {proposta.status === "Aceita" ? (
        <>
          <Sheet open={sheetParcelaAberto} onOpenChange={setSheetParcelaAberto}>
            <SheetContent aria-labelledby={`${formId}-nova-parcela-titulo`}>
              <SheetHeader>
                <SheetHeaderLead>
                  <SheetHeaderIcon>
                    <Icon icon={Plus} size="md" />
                  </SheetHeaderIcon>
                  <SheetHeaderText>
                    <SheetTitle id={`${formId}-nova-parcela-titulo`}>Adicionar parcela</SheetTitle>
                    <SheetDescription>Inclua uma parcela prevista no cronograma do acordo.</SheetDescription>
                  </SheetHeaderText>
                </SheetHeaderLead>
                <SheetClose />
              </SheetHeader>
              {sheetParcelaAberto ? (
                <AcordoAcompanhamentoBlock
                  propostaId={proposta.id}
                  quantidadeParcelas={proposta.quantidadeParcelas}
                  podeRegistrar={podeRegistrar}
                  podeCorrigir={podeEditar}
                  modo="nova-parcela"
                  onFechar={() => setSheetParcelaAberto(false)}
                  onConcluido={() => setSheetParcelaAberto(false)}
                  onChanged={() => {
                    void sincronizarAposNegociacao();
                    onRecarregar();
                    void carregar();
                  }}
                />
              ) : null}
            </SheetContent>
          </Sheet>

          <Sheet open={sheetPagamentoAberto} onOpenChange={setSheetPagamentoAberto}>
            <SheetContent aria-labelledby={`${formId}-pagamento-titulo`}>
              <SheetHeader>
                <SheetHeaderLead>
                  <SheetHeaderIcon>
                    <Icon icon={Wallet} size="md" />
                  </SheetHeaderIcon>
                  <SheetHeaderText>
                    <SheetTitle id={`${formId}-pagamento-titulo`}>Registrar pagamento</SheetTitle>
                    <SheetDescription>Informe valor, data e confirmação do recebimento.</SheetDescription>
                  </SheetHeaderText>
                </SheetHeaderLead>
                <SheetClose />
              </SheetHeader>
              {sheetPagamentoAberto ? (
                <AcordoAcompanhamentoBlock
                  propostaId={proposta.id}
                  quantidadeParcelas={proposta.quantidadeParcelas}
                  podeRegistrar={podeRegistrar}
                  podeCorrigir={podeEditar}
                  modo="registrar-pagamento"
                  onFechar={() => setSheetPagamentoAberto(false)}
                  onConcluido={() => setSheetPagamentoAberto(false)}
                  onChanged={() => {
                    void sincronizarAposNegociacao();
                    onRecarregar();
                    void carregar();
                  }}
                />
              ) : null}
            </SheetContent>
          </Sheet>
        </>
      ) : null}
    </>
  );
}

function ResumoMetrica({
  rotulo,
  valor,
  valorClassName = "text-on-surface",
}: {
  rotulo: ReactNode;
  valor: ReactNode;
  valorClassName?: string;
}) {
  return (
    <div className="min-w-0">
      <p className="text-label-sm text-on-surface-variant">{rotulo}</p>
      <p
        className={`mt-xs text-headline-sm font-bold tabular-nums tracking-tight min-[768px]:text-headline-lg ${valorClassName}`}
      >
        {valor}
      </p>
    </div>
  );
}

function LinhaDescontoNegociado({
  detalhe,
  proposta,
}: {
  detalhe: PropostaNegociacaoDetalhe;
  proposta: PropostaNegociacao;
}) {
  const base = proposta.valorDividaOriginal;
  if (!base) return null;

  const percentual = Number(detalhe.descontoPercent);
  if (percentual > 0) {
    const rotuloPercentual = Number.isInteger(percentual)
      ? String(percentual)
      : percentual.toFixed(2).replace(/\.?0+$/, "");
    return (
      <p className="mt-sm text-body-sm">
        <span className="font-medium text-badge-success-emphasis">Desconto de {rotuloPercentual}%</span>
        <span className="text-on-surface-variant"> sobre {formatarMoeda(base)}</span>
      </p>
    );
  }

  if (detalhe.descontoConcedido && detalhe.descontoConcedido !== "R$ 0,00") {
    return (
      <p className="mt-sm text-body-sm">
        <span className="font-medium text-badge-success-emphasis">Desconto de {detalhe.descontoConcedido}</span>
        <span className="text-on-surface-variant"> sobre {formatarMoeda(base)}</span>
      </p>
    );
  }

  return null;
}

function BarraProgressoParcelas({ resumo }: { resumo: ResumoAcordo }) {
  const parcelas = [...resumo.parcelas].sort((a, b) => a.numero - b.numero);
  if (parcelas.length === 0) return null;

  return (
    <div
      className="flex h-2.5 w-full gap-1 overflow-hidden rounded-full bg-surface-container p-px"
      role="img"
      aria-label="Progresso das parcelas"
    >
      {parcelas.map((parcela) => {
        const paga = parcela.status === "Paga";
        const vencida = parcela.status === "Vencida";
        const classe = paga
          ? "bg-status-settled"
          : vencida
            ? "bg-status-critical"
            : "bg-badge-secondary-emphasis";
        return (
          <div
            key={parcela.id}
            className={`min-h-full min-w-0 flex-1 rounded-full ${classe}`}
            title={`Parcela ${parcela.numero}`}
          />
        );
      })}
    </div>
  );
}

function LegendaParcelas({ resumo }: { resumo: ResumoAcordo }) {
  return (
    <ul className="flex flex-wrap items-center gap-md text-body-sm text-on-surface-variant">
      <li className="flex items-center gap-xs">
        <span className="size-2 rounded-full bg-status-settled" aria-hidden />
        {resumo.parcelasPagas} pagas
      </li>
      <li className="flex items-center gap-xs">
        <span className="size-2 rounded-full bg-badge-secondary-emphasis" aria-hidden />
        {resumo.parcelasPendentes} pendentes
      </li>
      <li className="flex items-center gap-xs">
        <span className="size-2 rounded-full bg-status-critical" aria-hidden />
        {resumo.parcelasVencidas} vencidas
      </li>
    </ul>
  );
}

function CelulaStatusPagamento({
  parcela,
  cadastros,
  className,
  podeConfirmar,
  confirmando,
  onConfirmarRecebimento,
}: {
  parcela: ParcelaAcordoEnriquecida;
  cadastros: Cadastros;
  className?: string;
  podeConfirmar?: boolean;
  confirmando?: boolean;
  onConfirmarRecebimento?: () => void;
}) {
  const pago = parcela.status === "Paga";
  const vencida = parcela.status === "Vencida";
  const confirmado = parcela.pagamentos.find((item) => item.confirmacao === "Confirmado");
  const temInformado =
    !pago && parcela.pagamentos.some((item) => item.confirmacao === "Informado");

  const rotulo = pago ? "Paga" : vencida ? "Vencida" : "Pendente";
  const variantPagamento: "success" | "error" | "secondary" = pago ? "success" : vencida ? "error" : "secondary";

  return (
    <div className={`flex flex-col items-end gap-xs ${className ?? ""}`}>
      <Badge variant={variantPagamento} className="w-fit">
        {rotulo}
      </Badge>
      {pago && confirmado ? (
        <p className="text-end text-body-sm text-on-surface-variant">
          {formatarMoeda(confirmado.valor)} · {formatarDataHoraPagamento(confirmado.dataPagamento)} ·{" "}
          {identificadorColaboradorPorId(confirmado.registradoPorId, cadastros)}
        </p>
      ) : null}
      {temInformado && podeConfirmar && onConfirmarRecebimento ? (
        <Button
          type="button"
          size="sm"
          variant="secondary"
          className="h-8"
          disabled={confirmando}
          onClick={onConfirmarRecebimento}
        >
          {confirmando ? "Confirmando…" : "Confirmar recebimento"}
        </Button>
      ) : null}
    </div>
  );
}
