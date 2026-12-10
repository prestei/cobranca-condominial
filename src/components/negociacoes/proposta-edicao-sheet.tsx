"use client";

import { useEffect, useId, useMemo, useState, type FormEvent } from "react";
import { Building2, DoorOpen, FileText, Handshake, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { FormField, Input, Switch, Textarea } from "@/components/ui/input";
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
  SheetTitle,
} from "@/components/ui/sheet";
import { useToast } from "@/components/ui/toast";
import {
  debitoEmAberto,
  formatarData,
  formatarMoeda,
  type Cadastros,
  type PropostaNegociacao,
} from "@/data/catalogo";
import { useCadastrosStatus } from "@/context/cadastros-context";
import { usePermissao } from "@/hooks/use-permissao";
import { aplicarMascaraMoedaPtBr } from "@/lib/moeda-input";
import { distribuirValorEmParcelas, valorLiquidoParaParcelamento } from "@/lib/negociacoes/parcelamento";
import { podeDecidirStatusProposta } from "@/lib/negociacoes/helpers";
import type { PropostaNegociacaoDetalhe } from "@/lib/negociacoes/detalhe";

type SheetIntent = "edit" | "confirm";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  detalhe: PropostaNegociacaoDetalhe | null;
  cadastros: Cadastros;
  /** `confirm` abre a decisão do acordo; `edit` ajusta valor, parcelas e débitos. */
  intent?: SheetIntent;
  onSalvo?: () => void;
};

function mascaraMoedaParaApi(valor: string): string {
  const limpo = valor.trim().replace(/\s/g, "").replace(/\./g, "").replace(",", ".");
  const numero = Number(limpo);
  if (!Number.isFinite(numero) || numero < 0) return "";
  return numero.toFixed(2);
}

export function PropostaEdicaoSheet({
  open,
  onOpenChange,
  detalhe,
  cadastros,
  intent = "edit",
  onSalvo,
}: Props) {
  const formId = useId();
  const { refetch } = useCadastrosStatus();
  const { toast } = useToast();
  const { permissoes } = usePermissao();
  const podeConfirmarAcordo = podeDecidirStatusProposta(permissoes, "Aceita");
  const podeRecusarProposta = podeDecidirStatusProposta(permissoes, "Recusada");
  const podeCancelarProposta = podeDecidirStatusProposta(permissoes, "Cancelada");

  const [valorProposto, setValorProposto] = useState("");
  const [valorEntrada, setValorEntrada] = useState("");
  const [quantidadeParcelas, setQuantidadeParcelas] = useState("");
  const [observacoes, setObservacoes] = useState("");
  const [debitoIds, setDebitoIds] = useState<number[]>([]);
  const [termos, setTermos] = useState("");
  const [termosErro, setTermosErro] = useState("");
  const [entradaErro, setEntradaErro] = useState("");
  const [primeiroVencimento, setPrimeiroVencimento] = useState("");
  const [salvando, setSalvando] = useState(false);

  const proposta = detalhe?.proposta ?? null;

  const debitosSelecionaveis = useMemo(() => {
    if (!proposta) return [];
    const daUnidade = cadastros.debitos.filter((item) => item.unidadeId === proposta.unidadeId);
    if (proposta.status === "Aceita") {
      const vinculados = new Set(proposta.debitoIds ?? []);
      const lista = daUnidade.filter((item) => vinculados.has(item.id));
      return lista.length > 0 ? lista : daUnidade.filter(debitoEmAberto);
    }
    return daUnidade.filter(debitoEmAberto);
  }, [cadastros.debitos, proposta]);

  useEffect(() => {
    if (!open || !proposta) return;
    setValorProposto(aplicarMascaraMoedaPtBr(String(Math.round(Number(proposta.valorProposto) * 100))));
    const entrada = proposta.valorEntrada?.trim() ? proposta.valorEntrada : "0";
    setValorEntrada(
      entrada === "0.00" || entrada === "0"
        ? ""
        : aplicarMascaraMoedaPtBr(String(Math.round(Number(entrada) * 100))),
    );
    setQuantidadeParcelas(proposta.quantidadeParcelas != null ? String(proposta.quantidadeParcelas) : "");
    setObservacoes(proposta.observacoes ?? "");
    setTermos(proposta.termosAprovados ?? "");
    setTermosErro("");
    setEntradaErro("");
    setPrimeiroVencimento("");
    const permitidos = new Set(debitosSelecionaveis.map((item) => item.id));
    const vinculados = (proposta.debitoIds ?? []).filter((id) => permitidos.has(id));
    setDebitoIds(vinculados.length > 0 ? vinculados : [...permitidos]);
  }, [open, proposta, debitosSelecionaveis]);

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

  function toggleDebito(id: number) {
    setDebitoIds((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]));
  }

  async function patchProposta(
    body: Record<string, unknown>,
    sucesso: string,
    opcoes?: { fecharAoSalvar?: boolean; exibirToast?: boolean },
  ) {
    if (!proposta) return false;
    const fecharAoSalvar = opcoes?.fecharAoSalvar !== false;
    const exibirToast = opcoes?.exibirToast !== false;
    setSalvando(true);
    try {
      const response = await fetch(`/api/propostas/${proposta.id}`, {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const payload = (await response.json()) as { error?: string; proposta?: PropostaNegociacao };
      if (!response.ok || !payload.proposta) {
        toast({ variant: "error", title: "Não foi possível salvar", description: payload.error });
        return false;
      }
      if (exibirToast) {
        toast({ variant: "success", title: sucesso });
      }
      void refetch();
      if (fecharAoSalvar) {
        onSalvo?.();
        onOpenChange(false);
      }
      return true;
    } finally {
      setSalvando(false);
    }
  }

  async function salvarConteudoProposta(
    opcoes?: { fecharAoSalvar?: boolean; exibirToast?: boolean },
  ): Promise<boolean> {
    if (!proposta) return false;
    const totalApi = mascaraMoedaParaApi(valorProposto);
    const entradaApi = mascaraMoedaParaApi(valorEntrada || "0") || "0.00";
    if (!totalApi) {
      toast({ variant: "error", title: "Proposta", description: "Informe o valor negociado." });
      return false;
    }
    if (!validarEntradaNoFormulario(totalApi, entradaApi)) return false;

    if (proposta.status === "Aceita") {
      const termosAprovados = termos.trim();
      if (!termosAprovados) {
        setTermosErro("Informe os termos aprovados do acordo.");
        return false;
      }
    }

    if (debitoIds.length === 0) {
      toast({ variant: "error", title: "Proposta", description: "Selecione ao menos um débito." });
      return false;
    }

    return patchProposta(
      {
        valorProposto: totalApi,
        valorEntrada: entradaApi,
        observacoes,
        debitoIds,
        quantidadeParcelas: quantidadeParcelas.trim() ? Number(quantidadeParcelas) : null,
        ...(proposta.status === "Aceita" ? { termosAprovados: termos.trim() } : {}),
      },
      "Proposta atualizada",
      opcoes,
    );
  }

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

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!proposta) return;
    if (intent === "confirm") {
      const termosAprovados = termos.trim();
      if (!termosAprovados) {
        setTermosErro("Informe os termos aprovados do acordo.");
        return;
      }
      const conteudoSalvo = await salvarConteudoProposta({ fecharAoSalvar: false, exibirToast: false });
      if (!conteudoSalvo) return;
      await patchProposta(
        {
          status: "Aceita",
          termosAprovados,
          primeiroVencimento: primeiroVencimento.trim() || undefined,
        },
        "Acordo confirmado",
      );
      return;
    }

    await salvarConteudoProposta();
  }

  async function decidirStatus(status: "Recusada" | "Cancelada") {
    if (!podeDecidirStatusProposta(permissoes, status)) return;
    await patchProposta({ status }, status === "Recusada" ? "Proposta recusada" : "Proposta cancelada");
  }

  const confirmando = intent === "confirm";
  const acordoAtivo = proposta?.status === "Aceita";
  const invalido =
    confirmando
      ? !termos.trim()
      : !valorProposto.trim() ||
        debitoIds.length === 0 ||
        Boolean(entradaErro) ||
        (acordoAtivo && !termos.trim());

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent aria-labelledby={`${formId}-edicao-title`}>
        <SheetHeader>
          <SheetHeaderLead>
            <SheetHeaderIcon>
              <Icon icon={Handshake} size="md" />
            </SheetHeaderIcon>
            <SheetHeaderText>
              <SheetTitle id={`${formId}-edicao-title`}>
                {confirmando ? "Confirmar proposta" : "Editar proposta"}
              </SheetTitle>
              <SheetDescription>
                {confirmando
                  ? "Informe os termos do acordo para confirmar, recusar ou cancelar a proposta."
                  : "Ajuste valor, entrada, parcelas, débitos e observações. O valor das parcelas é recalculado sobre o saldo (total − entrada)."}
              </SheetDescription>
            </SheetHeaderText>
          </SheetHeaderLead>
          <SheetClose />
        </SheetHeader>
        {proposta && detalhe ? (
          <SheetForm onSubmit={(event) => void handleSubmit(event)}>
            <SheetBody className="flex flex-col gap-md">
              <div className="rounded-md border border-border-subtle bg-surface-container px-md py-sm text-body-sm">
                <p className="flex items-center gap-sm text-on-surface">
                  <Icon icon={Building2} size="sm" aria-hidden />
                  {detalhe.condominioNome}
                </p>
                <p className="mt-xs flex items-center gap-sm text-on-surface-variant">
                  <Icon icon={DoorOpen} size="sm" aria-hidden />
                  {detalhe.unidadeIdentificacao} · criada em {formatarData(proposta.criadoEm)}
                </p>
              </div>
              {confirmando ? (
                <>
                  {podeConfirmarAcordo ? (
                    <>
                      <FormField label="1º vencimento do cronograma (opcional)">
                        <Input
                          type="date"
                          value={primeiroVencimento}
                          onChange={(event) => setPrimeiroVencimento(event.target.value)}
                        />
                      </FormField>
                      <FormField label="Termos do acordo (obrigatório ao aceitar)" error={termosErro} required>
                        <Textarea
                          icon={FileText}
                          value={termos}
                          onChange={(event) => {
                            setTermos(event.target.value);
                            if (event.target.value.trim()) setTermosErro("");
                          }}
                          rows={3}
                          placeholder="Descreva o que foi aprovado."
                          aria-invalid={termosErro ? true : undefined}
                        />
                      </FormField>
                    </>
                  ) : (
                    <p className="text-body-sm text-on-surface-variant">
                      Você pode recusar ou cancelar esta proposta.
                    </p>
                  )}
                  {podeRecusarProposta || podeCancelarProposta ? (
                    <div className="flex w-full min-w-0 flex-row flex-nowrap items-center justify-end gap-sm overflow-x-auto">
                      {podeRecusarProposta ? (
                        <Button
                          type="button"
                          variant="critical"
                          disabled={salvando}
                          onClick={() => void decidirStatus("Recusada")}
                        >
                          Recusar
                        </Button>
                      ) : null}
                      {podeCancelarProposta ? (
                        <Button
                          type="button"
                          variant="outline"
                          disabled={salvando}
                          onClick={() => void decidirStatus("Cancelada")}
                        >
                          Cancelar proposta
                        </Button>
                      ) : null}
                    </div>
                  ) : null}
                </>
              ) : (
                <>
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
                    description="Valor pago na hora. O restante será dividido nas parcelas."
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
                    />
                  </FormField>
                  {acordoAtivo ? (
                    <FormField label="Termos aprovados do acordo" error={termosErro} required>
                      <Textarea
                        icon={FileText}
                        value={termos}
                        onChange={(event) => {
                          setTermos(event.target.value);
                          if (event.target.value.trim()) setTermosErro("");
                        }}
                        rows={4}
                        placeholder="Descreva o que foi aprovado."
                        aria-invalid={termosErro ? true : undefined}
                      />
                    </FormField>
                  ) : null}
                  <FormField label="Débitos vinculados" labelId={`${formId}-debitos`} required>
                    <div className="flex flex-col gap-sm" role="group" aria-labelledby={`${formId}-debitos`}>
                      {debitosSelecionaveis.length === 0 ? (
                        <p className="text-body-sm text-on-surface-variant">Não há débitos vinculados nesta unidade.</p>
                      ) : (
                        debitosSelecionaveis.map((debito) => {
                          const debitoInputId = `${formId}-debito-${debito.id}`;
                          return (
                            <label
                              key={debito.id}
                              htmlFor={debitoInputId}
                              className="flex cursor-pointer items-center justify-between gap-sm rounded-sm border border-border-subtle px-sm py-xs"
                            >
                              <span className="text-body-sm">
                                {debito.referencia} · venc. {formatarData(debito.dataVencimento)} ·{" "}
                                {formatarMoeda(debito.valorAtualizado)}
                              </span>
                              <Switch
                                id={debitoInputId}
                                className="shrink-0"
                                checked={debitoIds.includes(debito.id)}
                                onChange={() => toggleDebito(debito.id)}
                              />
                            </label>
                          );
                        })
                      )}
                    </div>
                  </FormField>
                </>
              )}
            </SheetBody>
            <SheetFooterForm
              onClose={() => onOpenChange(false)}
              saveLabel={
                salvando
                  ? "Salvando…"
                  : confirmando
                    ? "Confirmar acordo"
                    : "Salvar alterações"
              }
              saveDisabled={salvando || invalido || (confirmando && !podeConfirmarAcordo)}
            />
          </SheetForm>
        ) : (
          <SheetBody>
            <p className="text-body-sm text-on-surface-variant">Carregue a proposta para editar.</p>
          </SheetBody>
        )}
      </SheetContent>
    </Sheet>
  );
}