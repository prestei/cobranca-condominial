"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import type { FormEvent } from "react";
import { FileText, Handshake, Wallet } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Icon } from "@/components/ui/icon";
import { DebitosSelecaoInadimplencia } from "@/components/debitos/debitos-selecao-inadimplencia";
import { FormField, Input, Textarea } from "@/components/ui/input";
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
import { DebitoVinculadoTotal } from "@/components/negociacoes/debito-vinculado-linha";
import { PropostaDetalheResumo } from "@/components/negociacoes/proposta-detalhe-resumo";
import { useCadastros, useCadastrosStatus } from "@/context/cadastros-context";
import { useEdicaoInlineDebitos } from "@/hooks/use-edicao-inline-debitos";
import { useGarantirDadosOperacionais } from "@/hooks/use-garantir-dados-operacionais";
import { usePermissao } from "@/hooks/use-permissao";
import {
  montarResumoCamposProposta,
  resumoAcordoPropostaEmCadastros,
  rotuloStatusExibicaoPropostaNegociacao,
  variantBadgeStatusPropostaNegociacao,
} from "@/lib/negociacoes/helpers";
import {
  mensagemBloqueioNovaProposta,
  propostaBloqueandoNovaNaUnidade,
} from "@/shared/lib/proposta-helpers";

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
  const { mesclarPropostaNegociacaoLocal, refetchDebitosCondominio, sincronizarAposNegociacao } =
    useCadastrosStatus();
  const formId = useId();
  const { toast } = useToast();
  const { pode } = usePermissao();
  const podeCriar = pode("atendimentos", "criar") || pode("negociacoes", "criar");
  const podeEditar = pode("atendimentos", "editar") || pode("negociacoes", "editar");

  const [propostas, setPropostas] = useState<PropostaNegociacao[]>([]);
  const [loading, setLoading] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [valorProposto, setValorProposto] = useState("");
  const [valorEntrada, setValorEntrada] = useState("");
  const [entradaErro, setEntradaErro] = useState("");
  const [observacoes, setObservacoes] = useState("");
  const [debitoIds, setDebitoIds] = useState<number[]>([]);
  const [quantidadeParcelas, setQuantidadeParcelas] = useState("");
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

  const edicaoInlineDebitos = useEdicaoInlineDebitos(debitosSelecionaveis);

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

  useEffect(() => {
    if (unidadeId === null || condominioId === null) return;
    const temDebitosAbertosNaUnidade = cadastros.debitos.some(
      (item) => item.unidadeId === unidadeId && debitoEmAberto(item),
    );
    if (temDebitosAbertosNaUnidade) return;
    void refetchDebitosCondominio(condominioId);
  }, [cadastros.debitos, condominioId, refetchDebitosCondominio, unidadeId]);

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

  function alternarDebito(id: number, checked: boolean) {
    setDebitoIds((current) => {
      if (checked) return current.includes(id) ? current : [...current, id];
      return current.filter((item) => item !== id);
    });
  }

  function alternarTodosDebitos(checked: boolean) {
    setDebitoIds(checked ? debitosSelecionaveis.map((item) => item.id) : []);
  }

  const propostaBloqueandoNova = useMemo(() => {
    if (unidadeId === null) return null;
    return propostaBloqueandoNovaNaUnidade(propostas, unidadeId);
  }, [propostas, unidadeId]);

  const podeRegistrarNovaProposta = podeCriar && !propostaBloqueandoNova;

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (unidadeId === null || condominioId === null || !podeCriar) return;
    if (propostaBloqueandoNova) {
      toast({
        variant: "error",
        title: "Proposta",
        description: mensagemBloqueioNovaProposta(propostaBloqueandoNova),
      });
      return;
    }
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
      mesclarPropostaNegociacaoLocal(payload.proposta);
      void sincronizarAposNegociacao();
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

  const aberto = unidadeId !== null && condominioId !== null;
  const sheetLargoNovaProposta = podeRegistrarNovaProposta && propostas.length === 0;
  const titulo = tituloUnidade ?? "Unidade";
  const condominioBruto = tituloCondominio?.trim() ?? "";
  const condominio = condominioBruto && condominioBruto !== "—" ? condominioBruto : "";

  return (
    <Sheet
      open={aberto}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <SheetContent size={sheetLargoNovaProposta ? "xl" : "default"} aria-labelledby={`${formId}-proposta-title`}>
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
                  const resumoAcordo = resumoAcordoPropostaEmCadastros(item, cadastros);
                  return (
                  <li
                    key={item.id}
                    className="flex flex-col gap-sm rounded-md border border-border-subtle bg-surface px-md py-sm"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-sm">
                      <Badge variant={variantBadgeStatusPropostaNegociacao(item, resumoAcordo)}>
                        {rotuloStatusExibicaoPropostaNegociacao(item, resumoAcordo)}
                      </Badge>
                      <time className="text-body-sm tabular-nums text-on-surface-variant" dateTime={item.criadoEm}>
                        {formatarData(item.criadoEm)}
                      </time>
                    </div>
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
            propostaBloqueandoNova ? (
              <p className="text-body-sm text-on-surface-variant">
                {mensagemBloqueioNovaProposta(propostaBloqueandoNova)}
              </p>
            ) : (
            <div className="flex flex-col gap-md">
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
                  description="Soma dos honorários dos débitos selecionados. O restante vai nas parcelas."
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
                  <div className="flex flex-col gap-2xs">
                    <Input
                      value={quantidadeParcelas}
                      onChange={(event) => setQuantidadeParcelas(event.target.value.replace(/\D/g, ""))}
                      inputMode="numeric"
                      placeholder="Ex.: 12"
                    />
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
                  </div>
                </FormField>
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
                      <DebitosSelecaoInadimplencia
                        debitos={debitosSelecionaveis}
                        selecionados={debitoIds}
                        onAlternarDebito={alternarDebito}
                        onAlternarTodos={alternarTodosDebitos}
                        edicaoInline={edicaoInlineDebitos}
                        layout="responsivo"
                      />
                    )}
                    <DebitoVinculadoTotal centavos={totalDebitosCentavos} />
                  </div>
                </FormField>
            </div>
            )
          ) : (
            <p className="text-body-sm text-on-surface-variant">Sem permissão para registrar novas propostas.</p>
          )}
          </SheetBody>
          {podeRegistrarNovaProposta ? (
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