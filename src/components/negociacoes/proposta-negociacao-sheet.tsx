"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import type { FormEvent } from "react";
import { FileText, Handshake, Wallet } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { FormField, Input, Switch, Textarea } from "@/components/ui/input";
import { SkeletonCardList } from "@/components/ui/skeleton";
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
} from "@/components/ui/sheet";
import { useToast } from "@/components/ui/toast";
import {
  debitoEmAberto,
  formatarData,
  formatarMoeda,
  somaHonorariosDebitosCentavos,
  somaSaldosDebitosCentavos,
  type PropostaNegociacao,
} from "@/data/catalogo";
import { aplicarMascaraMoedaPtBr } from "@/lib/moeda-input";
import { distribuirValorEmParcelas, valorLiquidoParaParcelamento } from "@/lib/negociacoes/parcelamento";
import { AcordoAcompanhamentoBlock } from "@/components/negociacoes/acordo-acompanhamento-block";
import { AcordoPendenciaAtualAlert } from "@/components/negociacoes/acordo-etapas-block";
import { DebitoVinculadoLinha, DebitoVinculadoTotal } from "@/components/negociacoes/debito-vinculado-linha";
import { PropostaDetalheResumo } from "@/components/negociacoes/proposta-detalhe-resumo";
import { useCadastros, useCadastrosStatus } from "@/context/cadastros-context";
import { useGarantirDadosOperacionais } from "@/hooks/use-garantir-dados-operacionais";
import { usePermissao } from "@/hooks/use-permissao";
import {
  podeDecidirPropostaEmAnalise,
  podeDecidirStatusProposta,
} from "@/lib/negociacoes/helpers";
import { montarResumoCamposProposta } from "@/lib/negociacoes/helpers";

function mascaraMoedaParaApi(valor: string): string {
  const limpo = valor.trim().replace(/\s/g, "").replace(/\./g, "").replace(",", ".");
  const numero = Number(limpo);
  if (!Number.isFinite(numero) || numero < 0) return "";
  return numero.toFixed(2);
}

type Props = {
  unidadeId: number | null;
  condominioId: number | null;
  tituloUnidade?: string;
  tituloCondominio?: string;
  /** Débitos pré-selecionados ao abrir (ex.: expansão da fila de atendimentos). */
  debitoIdsIniciais?: number[] | null;
  onClose: () => void;
  onSalvo?: () => void;
};

const badgeStatus: Record<string, "success" | "secondary" | "error" | "neutral"> = {
  "Em análise": "secondary",
  Aceita: "success",
  Recusada: "error",
  Cancelada: "neutral",
};

export function PropostaNegociacaoSheet({
  unidadeId,
  condominioId,
  tituloUnidade,
  tituloCondominio,
  debitoIdsIniciais = null,
  onClose,
  onSalvo,
}: Props) {
  useGarantirDadosOperacionais("debitos", "negociacoes");
  const cadastros = useCadastros();
  const { refetch } = useCadastrosStatus();
  const formId = useId();
  const { toast } = useToast();
  const { pode, permissoes } = usePermissao();
  const podeCriar = pode("atendimentos", "criar") || pode("negociacoes", "criar");
  const podeEditar = pode("atendimentos", "editar") || pode("negociacoes", "editar");
  const podeConfirmarAcordo = podeDecidirStatusProposta(permissoes, "Aceita");
  const podeRecusarProposta = podeDecidirStatusProposta(permissoes, "Recusada");
  const podeCancelarProposta = podeDecidirStatusProposta(permissoes, "Cancelada");
  const podeDecidirEmAnalise = podeDecidirPropostaEmAnalise(permissoes);

  const [propostas, setPropostas] = useState<PropostaNegociacao[]>([]);
  const [loading, setLoading] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [valorProposto, setValorProposto] = useState("");
  const [valorEntrada, setValorEntrada] = useState("");
  const [entradaErro, setEntradaErro] = useState("");
  const [observacoes, setObservacoes] = useState("");
  const [debitoIds, setDebitoIds] = useState<number[]>([]);
  const [termosPorId, setTermosPorId] = useState<Record<string, string>>({});
  const [termosErroPorId, setTermosErroPorId] = useState<Record<string, string>>({});
  const [statusSalvandoId, setStatusSalvandoId] = useState<string | null>(null);
  const [quantidadeParcelas, setQuantidadeParcelas] = useState("");
  const [primeiroVencimentoPorId, setPrimeiroVencimentoPorId] = useState<Record<string, string>>({});
  const debitosUnidade = useMemo(() => {
    if (unidadeId === null) return [];
    return cadastros.debitos
      .filter((item) => item.unidadeId === unidadeId)
      .sort((a, b) => b.dataVencimento.localeCompare(a.dataVencimento));
  }, [cadastros.debitos, unidadeId, propostas.length]);

  const debitosSelecionaveis = useMemo(
    () => debitosUnidade.filter(debitoEmAberto),
    [debitosUnidade],
  );

  const carregar = useCallback(async () => {
    if (unidadeId === null) return;
    setLoading(true);
    try {
      const response = await fetch(`/api/propostas?unidadeId=${unidadeId}`, { credentials: "same-origin" });
      const payload = (await response.json()) as { error?: string; propostas?: PropostaNegociacao[] };
      if (!response.ok) {
        setPropostas([]);
        toast({ variant: "error", title: "Erro ao carregar", description: payload.error });
        return;
      }
      setPropostas(payload.propostas ?? []);
    } finally {
      setLoading(false);
    }
  }, [toast, unidadeId]);

  useEffect(() => {
    if (unidadeId === null) {
      setPropostas([]);
      setValorProposto("");
      setValorEntrada("");
      setEntradaErro("");
      setObservacoes("");
      setDebitoIds([]);
      return;
    }
    void carregar();
  }, [carregar, unidadeId]);

  const chaveDebitosIniciais = debitoIdsIniciais?.slice().sort((a, b) => a - b).join(",") ?? "";
  const aplicouDebitosIniciaisRef = useRef("");

  useEffect(() => {
    if (unidadeId === null) {
      aplicouDebitosIniciaisRef.current = "";
      return;
    }
    if (debitosSelecionaveis.length === 0) return;
    const chave = `${unidadeId}:${chaveDebitosIniciais}`;
    if (aplicouDebitosIniciaisRef.current === chave) return;
    const permitidos = new Set(debitosSelecionaveis.map((item) => item.id));
    const filtrados = (debitoIdsIniciais ?? []).filter((id) => permitidos.has(id));
    setDebitoIds(filtrados.length > 0 ? filtrados : debitosSelecionaveis.map((item) => item.id));
    aplicouDebitosIniciaisRef.current = chave;
  }, [unidadeId, chaveDebitosIniciais, debitosSelecionaveis, debitoIdsIniciais]);

  const debitosSelecionados = useMemo(
    () => debitosSelecionaveis.filter((item) => debitoIds.includes(item.id)),
    [debitosSelecionaveis, debitoIds],
  );

  const totalDebitosCentavos = useMemo(
    () => somaSaldosDebitosCentavos(debitosSelecionados),
    [debitosSelecionados],
  );

  const totalHonorariosCentavos = useMemo(
    () => somaHonorariosDebitosCentavos(debitosSelecionados),
    [debitosSelecionados],
  );

  useEffect(() => {
    setValorProposto(totalDebitosCentavos > 0 ? aplicarMascaraMoedaPtBr(String(totalDebitosCentavos)) : "");
  }, [totalDebitosCentavos]);

  useEffect(() => {
    setValorEntrada(
      totalHonorariosCentavos > 0 ? aplicarMascaraMoedaPtBr(String(totalHonorariosCentavos)) : "",
    );
  }, [totalHonorariosCentavos]);

  const parcelamentoIndicativo = useMemo(() => {
    const qtd = Number(quantidadeParcelas.replace(/\D/g, ""));
    if (!valorProposto.trim() || !Number.isFinite(qtd) || qtd < 1) return null;
    try {
      const totalApi = mascaraMoedaParaApi(valorProposto);
      const entradaApi = mascaraMoedaParaApi(valorEntrada || "0");
      if (!totalApi) return null;
      const liquido = valorLiquidoParaParcelamento(totalApi, entradaApi || "0");
      const valores = distribuirValorEmParcelas(liquido, qtd);
      return {
        saldoParcelavel: formatarMoeda(liquido),
        parcela: formatarMoeda(valores[0] ?? "0.00"),
      };
    } catch {
      return null;
    }
  }, [quantidadeParcelas, valorEntrada, valorProposto]);

  function validarEntradaNoFormulario(totalApi: string, entradaApi: string): boolean {
    try {
      const liquido = valorLiquidoParaParcelamento(totalApi, entradaApi || "0");
      const qtd = quantidadeParcelas.trim() ? Number(quantidadeParcelas) : 0;
      if (qtd > 0 && Number(liquido) <= 0) {
        setEntradaErro("A entrada consome todo o valor — reduza a entrada ou ajuste o total.");
        return false;
      }
      setEntradaErro("");
      return true;
    } catch {
      setEntradaErro("A entrada não pode ser maior que o valor negociado.");
      return false;
    }
  }

  function toggleDebito(id: number) {
    setDebitoIds((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]));
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (unidadeId === null || condominioId === null || !podeCriar) return;
    const totalApi = mascaraMoedaParaApi(valorProposto);
    const entradaApi = mascaraMoedaParaApi(valorEntrada || "0") || "0.00";
    if (!totalApi) {
      toast({ variant: "error", title: "Proposta", description: "Informe o valor proposto." });
      return;
    }
    if (!validarEntradaNoFormulario(totalApi, entradaApi)) return;
    setSalvando(true);
    try {
      const response = await fetch("/api/propostas", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          condominioId,
          unidadeId,
          valorProposto,
          valorEntrada: entradaApi,
          observacoes,
          debitoIds,
          quantidadeParcelas: quantidadeParcelas.trim() ? Number(quantidadeParcelas) : null,
        }),
      });
      const payload = (await response.json()) as { error?: string; proposta?: PropostaNegociacao };
      if (!response.ok || !payload.proposta) {
        toast({ variant: "error", title: "Não foi possível salvar", description: payload.error });
        return;
      }
      void refetch();
      toast({
        variant: "success",
        title: "Proposta registrada",
        description: "A unidade permanece em Atendimentos até a confirmação. Também aparece em Negociações.",
      });
      setValorProposto("");
      setValorEntrada("");
      setEntradaErro("");
      setObservacoes("");
      setQuantidadeParcelas("");
      setDebitoIds(debitosSelecionaveis.map((item) => item.id));
      await carregar();
      onSalvo?.();
    } finally {
      setSalvando(false);
    }
  }

  async function alterarStatus(proposta: PropostaNegociacao, status: string) {
    if (statusSalvandoId !== null) return;
    if (!podeDecidirStatusProposta(permissoes, status)) return;
    const termosAprovados = (termosPorId[proposta.id] ?? "").trim();
    if (status === "Aceita" && !termosAprovados) {
      const mensagem = "Informe os termos aprovados do acordo antes de confirmar.";
      setTermosErroPorId((current) => ({ ...current, [proposta.id]: mensagem }));
      toast({ variant: "error", title: "Termos obrigatórios", description: mensagem });
      return;
    }
    setTermosErroPorId((current) => {
      if (!current[proposta.id]) return current;
      const next = { ...current };
      delete next[proposta.id];
      return next;
    });
    setStatusSalvandoId(proposta.id);
    try {
      const response = await fetch(`/api/propostas/${proposta.id}`, {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status,
          ...(status === "Aceita"
            ? {
                termosAprovados,
                primeiroVencimento: (primeiroVencimentoPorId[proposta.id] ?? "").trim() || undefined,
              }
            : {}),
        }),
      });
      const payload = (await response.json()) as { error?: string; proposta?: PropostaNegociacao };
      if (!response.ok || !payload.proposta) {
        toast({ variant: "error", title: "Alteração não realizada", description: payload.error });
        return;
      }
      void refetch();
      toast({
        variant: "success",
        title: status === "Aceita" ? "Acordo confirmado" : `Status: ${status}`,
        description:
          status === "Aceita"
            ? "A unidade saiu da fila de atendimentos. Acompanhe o acordo em Negociações."
            : undefined,
      });
      await carregar();
      onSalvo?.();
      if (status === "Aceita") onClose();
    } finally {
      setStatusSalvandoId(null);
    }
  }

  const aberto = unidadeId !== null && condominioId !== null;
  const titulo = tituloUnidade ?? "Unidade";
  const condominio = tituloCondominio ?? "";

  return (
    <Sheet
      open={aberto}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <SheetContent aria-labelledby={`${formId}-proposta-title`}>
        <SheetHeader>
          <SheetHeaderLead>
            <SheetHeaderIcon>
              <Icon icon={Handshake} size="md" />
            </SheetHeaderIcon>
            <SheetHeaderText>
              <SheetTitle id={`${formId}-proposta-title`}>Proposta de negociação</SheetTitle>
              <SheetDescription>
                {condominio ? `${titulo} · ${condominio}` : titulo} — proposta, não pagamento.
              </SheetDescription>
            </SheetHeaderText>
          </SheetHeaderLead>
          <SheetClose />
        </SheetHeader>
        <SheetForm onSubmit={(event) => void handleSubmit(event)}>
          <SheetBody className="flex flex-col gap-lg">
          <SheetPanel>
            <h3 className="text-label-lg text-on-surface">Propostas anteriores</h3>
            {loading ? (
              <div className="mt-sm">
                <SkeletonCardList rows={3} label="Carregando propostas" />
              </div>
            ) : propostas.length === 0 ? (
              <p className="mt-sm text-body-sm text-on-surface-variant">Nenhuma proposta registrada.</p>
            ) : (
              <ul className="mt-sm flex flex-col gap-sm">
                {propostas.map((item) => {
                  const resumo = montarResumoCamposProposta(item, cadastros);
                  return (
                  <li
                    key={item.id}
                    className="flex flex-col gap-sm rounded-md border border-border-subtle bg-surface px-md py-sm"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-sm">
                      <Badge variant={badgeStatus[item.status] ?? "secondary"}>{item.status}</Badge>
                      <time className="text-body-sm tabular-nums text-on-surface-variant" dateTime={item.criadoEm}>
                        {formatarData(item.criadoEm)}
                      </time>
                    </div>
                    <AcordoPendenciaAtualAlert
                      proposta={item}
                      podeConfirmarAcordo={podeConfirmarAcordo}
                      podeRegistrarEtapa={podeCriar || podeEditar}
                      onEtapaConcluida={() => {
                        void refetch();
                        void carregar();
                        onSalvo?.();
                      }}
                    />
                    {item.status === "Em análise" && podeDecidirEmAnalise ? (
                      <div className="flex flex-col gap-sm">
                        {podeConfirmarAcordo ? (
                          <>
                            <FormField label="1º vencimento do cronograma (opcional)">
                              <Input
                                type="date"
                                value={primeiroVencimentoPorId[item.id] ?? ""}
                                onChange={(event) =>
                                  setPrimeiroVencimentoPorId((current) => ({
                                    ...current,
                                    [item.id]: event.target.value,
                                  }))
                                }
                              />
                            </FormField>
                            <FormField
                              label="Termos do acordo (obrigatório ao aceitar)"
                              error={termosErroPorId[item.id]}
                              required
                            >
                              <Textarea
                                icon={FileText}
                                value={termosPorId[item.id] ?? ""}
                                onChange={(event) => {
                                  const value = event.target.value;
                                  setTermosPorId((current) => ({ ...current, [item.id]: value }));
                                  if (value.trim()) {
                                    setTermosErroPorId((current) => {
                                      if (!current[item.id]) return current;
                                      const next = { ...current };
                                      delete next[item.id];
                                      return next;
                                    });
                                  }
                                }}
                                rows={2}
                                placeholder="Descreva o que foi aprovado (sem parcelas automáticas)."
                                aria-invalid={termosErroPorId[item.id] ? true : undefined}
                              />
                            </FormField>
                          </>
                        ) : null}
                        <div className="flex w-full min-w-0 flex-row flex-nowrap items-center justify-end gap-sm overflow-x-auto">
                          {podeConfirmarAcordo ? (
                            <Button
                              type="button"
                              size="sm"
                              disabled={statusSalvandoId === item.id || !(termosPorId[item.id] ?? "").trim()}
                              onClick={() => void alterarStatus(item, "Aceita")}
                            >
                              {statusSalvandoId === item.id ? "Salvando…" : "Confirmar acordo"}
                            </Button>
                          ) : null}
                          {podeRecusarProposta ? (
                            <Button
                              type="button"
                              size="sm"
                              variant="critical"
                              disabled={statusSalvandoId === item.id}
                              onClick={() => void alterarStatus(item, "Recusada")}
                            >
                              Recusar
                            </Button>
                          ) : null}
                          {podeCancelarProposta ? (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={statusSalvandoId === item.id}
                              onClick={() => void alterarStatus(item, "Cancelada")}
                            >
                              Cancelar
                            </Button>
                          ) : null}
                        </div>
                      </div>
                    ) : null}
                    <PropostaDetalheResumo
                      proposta={item}
                      condominioNome={condominio}
                      unidadeIdentificacao={titulo}
                      devedorNome={resumo.devedorNome}
                      descontoConcedido={resumo.descontoConcedido}
                      descontoPercent={resumo.descontoPercent}
                      valorParcelaIndicativo={resumo.valorParcelaIndicativo}
                    />
                    {item.observacoes ? (
                      <p className="text-body-sm text-on-surface-variant">{item.observacoes}</p>
                    ) : null}
                    {item.termosAprovados ? (
                      <p className="text-body-sm text-on-surface">
                        <span className="text-on-surface-variant">Termos aprovados: </span>
                        {item.termosAprovados}
                      </p>
                    ) : null}
                    {item.status === "Aceita" ? (
                      <AcordoAcompanhamentoBlock
                        propostaId={item.id}
                        quantidadeParcelas={item.quantidadeParcelas}
                        podeRegistrar={podeCriar}
                        podeCorrigir={podeEditar}
                        onChanged={() => {
                          onSalvo?.();
                        }}
                      />
                    ) : null}
                  </li>
                  );
                })}
              </ul>
            )}
          </SheetPanel>

          {podeCriar ? (
            <div className="flex flex-col gap-md">
                <h3 className="text-label-lg text-on-surface">Nova proposta</h3>
                <FormField label="Valor proposto (R$)" required>
                  <Input
                    icon={Wallet}
                    value={valorProposto}
                    onChange={(event) => setValorProposto(aplicarMascaraMoedaPtBr(event.target.value))}
                    inputMode="numeric"
                    placeholder="0,00"
                    required
                  />
                </FormField>
                <FormField
                  label="Entrada (R$)"
                  description="Padrão: honorários. Restante nas parcelas."
                  error={entradaErro}
                >
                  <Input
                    icon={Wallet}
                    value={valorEntrada}
                    onChange={(event) => {
                      setValorEntrada(aplicarMascaraMoedaPtBr(event.target.value));
                      setEntradaErro("");
                    }}
                    inputMode="numeric"
                    placeholder="0,00"
                  />
                </FormField>
                <FormField label="Quantidade de parcelas">
                  <Input
                    value={quantidadeParcelas}
                    onChange={(event) => setQuantidadeParcelas(event.target.value.replace(/\D/g, ""))}
                    inputMode="numeric"
                    placeholder="Ex.: 12"
                  />
                </FormField>
                {parcelamentoIndicativo ? (
                  <div className="flex flex-col gap-2xs text-body-sm text-on-surface-variant">
                    <p>
                      Saldo a parcelar (total − entrada):{" "}
                      <span className="font-medium tabular-nums text-on-surface">
                        {parcelamentoIndicativo.saldoParcelavel}
                      </span>
                    </p>
                    <p>
                      Valor indicativo por parcela:{" "}
                      <span className="font-medium tabular-nums text-on-surface">
                        {parcelamentoIndicativo.parcela}
                      </span>
                    </p>
                  </div>
                ) : null}
                <FormField label="Observações">
                  <Textarea
                    icon={FileText}
                    value={observacoes}
                    onChange={(event) => setObservacoes(event.target.value)}
                    rows={3}
                    placeholder="Contexto da tratativa com o condômino."
                  />
                </FormField>
                <FormField label="Débitos vinculados" labelId={`${formId}-debitos-vinculados`} required>
                  <div
                    className="flex flex-col gap-sm"
                    role="group"
                    aria-labelledby={`${formId}-debitos-vinculados`}
                  >
                    {debitosSelecionaveis.length === 0 ? (
                      <p className="text-body-sm text-on-surface-variant">
                        Não há débitos em aberto nesta unidade. A proposta exige ao menos um débito pertinente.
                      </p>
                    ) : (
                      debitosSelecionaveis.map((debito) => {
                        const debitoInputId = `${formId}-debito-${debito.id}`;
                        return (
                          <label
                            key={debito.id}
                            htmlFor={debitoInputId}
                            className="flex cursor-pointer items-start gap-sm"
                          >
                            <Switch
                              id={debitoInputId}
                              className="mt-0.5 shrink-0"
                              checked={debitoIds.includes(debito.id)}
                              onChange={() => toggleDebito(debito.id)}
                            />
                            <DebitoVinculadoLinha debito={debito} />
                          </label>
                        );
                      })
                    )}
                    <DebitoVinculadoTotal centavos={totalDebitosCentavos} />
                  </div>
                </FormField>
            </div>
          ) : (
            <p className="text-body-sm text-on-surface-variant">Sem permissão para registrar novas propostas.</p>
          )}
          </SheetBody>
          {podeCriar ? (
            <SheetFooterForm
              onClose={onClose}
              saveLabel={salvando ? "Salvando…" : "Registrar proposta"}
              saveDisabled={
                salvando || Boolean(entradaErro) || debitosSelecionaveis.length === 0 || debitoIds.length === 0
              }
            />
          ) : null}
        </SheetForm>
      </SheetContent>
    </Sheet>
  );
}