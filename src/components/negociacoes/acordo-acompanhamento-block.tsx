"use client";

import { useCadastrosStatus } from "@/context/cadastros-context";
import { useCallback, useEffect, useId, useMemo, useState } from "react";
import { Calendar, Flag, Wallet } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FormField, Input, Select } from "@/components/ui/input";
import { SkeletonTable } from "@/components/ui/skeleton";
import { SheetBody, SheetFooterForm, SheetForm } from "@/components/ui/sheet";
import { useToast } from "@/components/ui/toast";
import { confirmacaoPagamentoAcordo, formatarData, formatarMoeda, type PagamentoAcordo } from "@/data/catalogo";
import { useCadastros } from "@/context/cadastros-context";
import { identificadorColaboradorPorId } from "@/lib/colaboradores/re";
import { parcelasElegiveisParaPagamento, type ResumoAcordo } from "@/lib/acordos/resumo";
import { aplicarMascaraMoedaPtBr } from "@/lib/moeda-input";
import {
  centavosMonetarios,
  datasVencimentoMensais,
  distribuirValorEmParcelas,
  monetarioDeCentavos,
} from "@/lib/negociacoes/parcelamento";

type ModoAcordoAcompanhamento = "completo" | "nova-parcela" | "registrar-pagamento";

type Props = {
  propostaId: number;
  /** Quantidade acordada na proposta — usada para sugerir o valor da próxima parcela. */
  quantidadeParcelas?: number | null;
  podeRegistrar: boolean;
  podeCorrigir: boolean;
  onChanged?: () => void;
  /** Exibe só o formulário indicado (ex.: sheet na tela de proposta). */
  modo?: ModoAcordoAcompanhamento;
  onConcluido?: () => void;
  /** Fechar sheet sem salvar (rodapé padrão). */
  onFechar?: () => void;
};

const badgeParcela: Record<string, "success" | "secondary" | "error" | "neutral"> = {
  Pendente: "secondary",
  Vencida: "error",
  Paga: "success",
  Cancelada: "neutral",
};

function parcelasAtivasDoResumo(resumo: ResumoAcordo) {
  return resumo.parcelas.filter((item) => item.status !== "Cancelada");
}

function valorMoedaParaCampo(valor: string): string {
  const cent = centavosMonetarios(valor);
  if (cent <= 0) return "";
  return aplicarMascaraMoedaPtBr(String(cent));
}

function montarParcelasCronogramaInclusao(input: {
  numeroInicial: number;
  quantidade: number;
  valorTotalMascarado: string;
  primeiroVencimento: string;
}): { numero: number; valorPrevisto: string; vencimentoEm: string }[] | null {
  const { numeroInicial, quantidade, valorTotalMascarado, primeiroVencimento } = input;
  const valorCent = centavosMonetarios(valorTotalMascarado);
  if (
    valorCent <= 0 ||
    !Number.isFinite(quantidade) ||
    quantidade < 1 ||
    !Number.isFinite(numeroInicial) ||
    numeroInicial < 1 ||
    !/^\d{4}-\d{2}-\d{2}$/.test(primeiroVencimento.trim())
  ) {
    return null;
  }
  try {
    const valores = distribuirValorEmParcelas(monetarioDeCentavos(valorCent), quantidade);
    const datas = datasVencimentoMensais(primeiroVencimento.trim(), quantidade);
    return valores.map((valorApi, index) => ({
      numero: numeroInicial + index,
      valorPrevisto: valorMoedaParaCampo(valorApi),
      vencimentoEm: datas[index] ?? primeiroVencimento.trim(),
    }));
  } catch {
    return null;
  }
}

export function AcordoAcompanhamentoBlock({
  propostaId,
  quantidadeParcelas,
  podeRegistrar,
  podeCorrigir,
  onChanged,
  modo = "completo",
  onConcluido,
  onFechar,
}: Props) {
  const cadastros = useCadastros();
  const { sincronizarAposNegociacao } = useCadastrosStatus();
  const formId = useId();
  const { toast } = useToast();
  const [resumo, setResumo] = useState<ResumoAcordo | null>(null);
  const [loading, setLoading] = useState(true);
  const [salvando, setSalvando] = useState(false);
  const podeIncluirParcela = podeRegistrar || podeCorrigir;

  const [novaNumero, setNovaNumero] = useState("1");
  /** Valor total (saldo restante) distribuído pelo número de parcelas informado. */
  const [novaValor, setNovaValor] = useState("");
  const [novaQuantidadeParcelas, setNovaQuantidadeParcelas] = useState("1");
  const [novaVencimento, setNovaVencimento] = useState("");

  const [parcelaPagamentoId, setParcelaPagamentoId] = useState("");
  const [valorPagamento, setValorPagamento] = useState("");
  const [dataPagamento, setDataPagamento] = useState("");
  const [referenciaPagamento, setReferenciaPagamento] = useState("");
  const [confirmacaoPagamento, setConfirmacaoPagamento] = useState<string>("Confirmado");

  const parcelasParaPagamento = useMemo(
    () => (resumo ? parcelasElegiveisParaPagamento(resumo.parcelas) : []),
    [resumo],
  );

  useEffect(() => {
    if (parcelasParaPagamento.length === 0) {
      if (parcelaPagamentoId) setParcelaPagamentoId("");
      return;
    }
    const selecionadaAindaElegivel = parcelasParaPagamento.some((parcela) => parcela.id === parcelaPagamentoId);
    if (!selecionadaAindaElegivel) {
      setParcelaPagamentoId(parcelasParaPagamento[0]!.id);
    }
  }, [parcelasParaPagamento, parcelaPagamentoId]);

  const carregar = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch(`/api/propostas/${propostaId}/parcelas`, { credentials: "same-origin" });
      const payload = (await response.json()) as { error?: string; resumo?: ResumoAcordo | null };
      if (!response.ok) {
        setResumo(null);
        toast({ variant: "error", title: "Acordo", description: payload.error ?? "Erro ao carregar parcelas." });
        return;
      }
      if (!payload.resumo) {
        setResumo(null);
        return;
      }
      setResumo(payload.resumo);
      const parcelaAlvo =
        payload.resumo.parcelas.find((item) => item.status !== "Paga" && item.status !== "Cancelada") ??
        payload.resumo.parcelas[0];
      if (parcelaAlvo) {
        setParcelaPagamentoId(parcelaAlvo.id);
      }
      const proximoNumero = payload.resumo.parcelas.reduce((max, item) => Math.max(max, item.numero), 0) + 1;
      setNovaNumero(String(proximoNumero));
      const ativas = parcelasAtivasDoResumo(payload.resumo);
      const somaAtivasCent = ativas.reduce((sum, item) => sum + centavosMonetarios(item.valorPrevisto), 0);
      const alvoCent = centavosMonetarios(payload.resumo.valorParcelavel);
      const restanteCent = Math.max(0, alvoCent - somaAtivasCent);
      setNovaValor(valorMoedaParaCampo(monetarioDeCentavos(restanteCent)));
      const faltam =
        quantidadeParcelas && quantidadeParcelas > ativas.length
          ? quantidadeParcelas - ativas.length
          : 1;
      setNovaQuantidadeParcelas(String(Math.max(1, faltam)));
    } finally {
      setLoading(false);
    }
  }, [propostaId, quantidadeParcelas, toast]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  useEffect(() => {
    if (!resumo || !parcelaPagamentoId) return;
    const parcela = resumo.parcelas.find((item) => item.id === parcelaPagamentoId);
    if (!parcela || parcela.status === "Paga" || parcela.status === "Cancelada") return;
    const previstoCent = centavosMonetarios(parcela.valorPrevisto);
    const confirmadoCent = centavosMonetarios(parcela.valorPagoConfirmado);
    const restanteCent = Math.max(0, previstoCent - confirmadoCent);
    if (restanteCent > 0) {
      setValorPagamento(valorMoedaParaCampo(monetarioDeCentavos(restanteCent)));
    }
  }, [parcelaPagamentoId, resumo]);

  const valorParcelaCalculadoApi = useMemo(() => {
    const valorCent = centavosMonetarios(novaValor);
    const quantidade = Number(novaQuantidadeParcelas.replace(/\D/g, ""));
    if (valorCent <= 0 || !Number.isFinite(quantidade) || quantidade < 1) return "";
    try {
      const valores = distribuirValorEmParcelas(monetarioDeCentavos(valorCent), quantidade);
      return valores[0] ?? "";
    } catch {
      return "";
    }
  }, [novaValor, novaQuantidadeParcelas]);

  const valorParcelaCalculado = valorParcelaCalculadoApi ? formatarMoeda(valorParcelaCalculadoApi) : "";

  const parcelasParaIncluir = useMemo(
    () =>
      montarParcelasCronogramaInclusao({
        numeroInicial: Number(novaNumero),
        quantidade: Number(novaQuantidadeParcelas.replace(/\D/g, "")),
        valorTotalMascarado: novaValor,
        primeiroVencimento: novaVencimento,
      }),
    [novaNumero, novaQuantidadeParcelas, novaValor, novaVencimento],
  );

  async function registrarParcela() {
    if (!podeIncluirParcela) return;
    if (!parcelasParaIncluir?.length) {
      toast({ variant: "error", title: "Parcela", description: "Revise valor, quantidade e data de vencimento." });
      return;
    }
    setSalvando(true);
    try {
      const response = await fetch(`/api/propostas/${propostaId}/parcelas`, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ parcelas: parcelasParaIncluir }),
      });
      const payload = (await response.json()) as { error?: string; parcelas?: ResumoAcordo["parcelas"]; resumo?: ResumoAcordo };
      if (!response.ok || !payload.resumo) {
        toast({ variant: "error", title: "Parcela", description: payload.error });
        return;
      }
      if (payload.parcelas) void sincronizarAposNegociacao()
      setResumo(payload.resumo);
      const proximoNumero = payload.resumo.parcelas.reduce((max, item) => Math.max(max, item.numero), 0) + 1;
      setNovaNumero(String(proximoNumero));
      setNovaValor("");
      setNovaQuantidadeParcelas("1");
      setNovaVencimento("");
      const quantidadeIncluida = parcelasParaIncluir.length;
      toast({
        variant: "success",
        title: quantidadeIncluida > 1 ? "Parcelas registradas" : "Parcela registrada",
        description:
          quantidadeIncluida > 1
            ? `${quantidadeIncluida} parcelas incluídas no cronograma.`
            : undefined,
      });
      onChanged?.();
      onConcluido?.();
    } finally {
      setSalvando(false);
    }
  }

  async function cancelarParcela(parcelaId: string) {
    if (!podeCorrigir) return;
    setSalvando(true);
    try {
      const response = await fetch(`/api/parcelas-acordo/${parcelaId}`, {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cancelar: true }),
      });
      const payload = (await response.json()) as { error?: string; resumo?: ResumoAcordo };
      if (!response.ok || !payload.resumo) {
        toast({ variant: "error", title: "Parcela", description: payload.error });
        return;
      }
      setResumo(payload.resumo);
      toast({ variant: "success", title: "Parcela cancelada" });
      onChanged?.();
    } finally {
      setSalvando(false);
    }
  }

  async function registrarPagamento() {
    if (!podeRegistrar || !parcelaPagamentoId) return;
    setSalvando(true);
    try {
      const response = await fetch(`/api/propostas/${propostaId}/pagamentos`, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          parcelaId: parcelaPagamentoId,
          valor: valorPagamento,
          dataPagamento,
          referenciaComprovante: referenciaPagamento,
          confirmacao: confirmacaoPagamento,
        }),
      });
      const payload = (await response.json()) as {
        error?: string;
        pagamento?: PagamentoAcordo;
        resumo?: ResumoAcordo;
      };
      if (!response.ok || !payload.resumo) {
        toast({ variant: "error", title: "Pagamento", description: payload.error });
        return;
      }
      if (payload.pagamento) void sincronizarAposNegociacao()
      setResumo(payload.resumo);
      setValorPagamento("");
      setReferenciaPagamento("");
      if (confirmacaoPagamento === "Informado") {
        toast({
          variant: "success",
          title: "Pagamento informado",
          description: "Use Confirmado na confirmação para quitar a parcela e atualizar o total recebido.",
        });
      } else {
        toast({ variant: "success", title: "Pagamento confirmado", description: "Parcela atualizada no resumo." });
      }
      onChanged?.();
      onConcluido?.();
    } finally {
      setSalvando(false);
    }
  }

  const camposNovaParcela =
    podeIncluirParcela ? (
      <div className="flex flex-col gap-md">
        <FormField label="Valor (R$)">
          <Input
            id={`${formId}-valor`}
            icon={Wallet}
            value={novaValor}
            onChange={(event) => setNovaValor(aplicarMascaraMoedaPtBr(event.target.value))}
            inputMode="numeric"
            placeholder="0,00"
          />
        </FormField>
        <FormField label="Número de parcelas">
          <Input
            id={`${formId}-quantidade`}
            value={novaQuantidadeParcelas}
            onChange={(event) => setNovaQuantidadeParcelas(event.target.value.replace(/\D/g, ""))}
            inputMode="numeric"
            placeholder="Ex.: 5"
          />
        </FormField>
        <FormField label="Valor de cada parcela">
          <Input
            icon={Wallet}
            value={valorParcelaCalculado}
            readOnly
            tabIndex={-1}
            aria-readonly="true"
            className="cursor-default bg-surface-container text-on-surface-variant"
          />
        </FormField>
        <FormField label="Data de vencimento">
          <Input
            id={`${formId}-vencimento`}
            type="date"
            value={novaVencimento}
            onChange={(event) => setNovaVencimento(event.target.value)}
          />
          {Number(novaQuantidadeParcelas.replace(/\D/g, "")) > 1 ? (
            <p className="mt-xs text-body-sm text-on-surface-variant">
              As {novaQuantidadeParcelas} parcelas serão criadas com vencimentos mensais a partir desta data.
            </p>
          ) : null}
        </FormField>
      </div>
    ) : null;

  const camposPagamento =
    podeRegistrar && parcelasParaPagamento.length > 0 ? (
      <>
        <FormField label="Parcela">
          <Select
            icon={Calendar}
            value={parcelaPagamentoId}
            onChange={(event) => setParcelaPagamentoId(event.target.value)}
          >
            {parcelasParaPagamento.map((parcela) => (
              <option key={parcela.id} value={parcela.id}>
                {parcela.numero} — {formatarMoeda(parcela.valorPrevisto)} — venc. {formatarData(parcela.vencimentoEm)}
              </option>
            ))}
          </Select>
        </FormField>
        <div className="grid gap-sm sm:grid-cols-2">
          <FormField label="Valor (R$)">
            <Input
              icon={Wallet}
              value={valorPagamento}
              onChange={(event) => setValorPagamento(aplicarMascaraMoedaPtBr(event.target.value))}
              inputMode="numeric"
              placeholder="0,00"
            />
          </FormField>
          <FormField label="Data">
            <Input type="date" value={dataPagamento} onChange={(event) => setDataPagamento(event.target.value)} />
          </FormField>
        </div>
        <FormField label="Referência / comprovante">
          <Input
            value={referenciaPagamento}
            onChange={(event) => setReferenciaPagamento(event.target.value)}
            placeholder="Opcional"
          />
        </FormField>
        <FormField label="Confirmação">
          <Select
            icon={Flag}
            value={confirmacaoPagamento}
            onChange={(event) => setConfirmacaoPagamento(event.target.value)}
          >
            {confirmacaoPagamentoAcordo.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </Select>
          <p className="mt-xs text-body-sm text-on-surface-variant">
            <strong>Confirmado</strong> quita a parcela e entra no total recebido. <strong>Informado</strong> é só
            anotação.
          </p>
        </FormField>
      </>
    ) : null;

  const formularioNovaParcela =
    podeIncluirParcela ? (
      <div className="flex flex-col gap-sm">
        {camposNovaParcela}
        <Button type="button" disabled={salvando} onClick={() => void registrarParcela()}>
          Adicionar parcela
        </Button>
      </div>
    ) : null;

  const formularioPagamento =
    podeRegistrar && resumo ? (
      parcelasParaPagamento.length > 0 ? (
        <div className="flex flex-col gap-sm">
          {camposPagamento}
          <Button type="button" disabled={salvando} onClick={() => void registrarPagamento()}>
            Registrar pagamento
          </Button>
        </div>
      ) : resumo.parcelas.length > 0 ? (
        <p className="text-body-sm text-on-surface-variant">Todas as parcelas estão pagas ou canceladas.</p>
      ) : (
        <p className="text-body-sm text-on-surface-variant">Cadastre ao menos uma parcela antes de registrar pagamento.</p>
      )
    ) : null;

  const parcelaInvalida = !parcelasParaIncluir?.length;
  const pagamentoInvalido = !parcelaPagamentoId || !valorPagamento.trim() || !dataPagamento.trim();

  if (loading) {
    if (modo === "completo") {
      return <SkeletonTable rows={4} cols={4} label="Carregando parcelas do acordo" />;
    }
    return <p className="text-body-sm text-on-surface-variant">Carregando…</p>;
  }

  if (!resumo) {
    if (modo === "completo") return null;
    return (
      <>
        <SheetBody>
          <p className="text-body-sm text-on-surface-variant">
            Não foi possível carregar o cronograma do acordo. Confirme se a proposta está aceita e tente novamente.
          </p>
        </SheetBody>
        {onFechar ? <SheetFooterForm onClose={() => onFechar()} saveLabel="Adicionar parcela" saveDisabled /> : null}
      </>
    );
  }

  if (modo === "nova-parcela") {
    if (!podeIncluirParcela) {
      return (
        <>
          <SheetBody>
            <p className="text-body-sm text-on-surface-variant">Sem permissão para incluir parcelas neste acordo.</p>
          </SheetBody>
          <SheetFooterForm onClose={() => onFechar?.()} saveLabel="Adicionar parcela" saveDisabled />
        </>
      );
    }
    return (
      <SheetForm
        onSubmit={(event) => {
          event.preventDefault();
          void registrarParcela();
        }}
      >
        <SheetBody className="flex flex-col gap-md">{camposNovaParcela}</SheetBody>
        <SheetFooterForm
          onClose={() => onFechar?.()}
          closeLabel="Fechar"
          saveLabel={salvando ? "Salvando…" : "Adicionar parcela"}
          saveDisabled={salvando || parcelaInvalida}
        />
      </SheetForm>
    );
  }

  if (modo === "registrar-pagamento") {
    if (!podeRegistrar) return null;
    if (parcelasParaPagamento.length === 0) {
      const mensagemSemParcela =
        resumo.parcelas.length > 0
          ? "Não há parcelas pendentes para registrar pagamento."
          : "Cadastre ao menos uma parcela antes de registrar pagamento.";
      return (
        <>
          <SheetBody>
            <p className="text-body-sm text-on-surface-variant">{mensagemSemParcela}</p>
          </SheetBody>
          <SheetFooterForm onClose={() => onFechar?.()} saveLabel="Registrar pagamento" saveDisabled />
        </>
      );
    }
    return (
      <SheetForm
        onSubmit={(event) => {
          event.preventDefault();
          void registrarPagamento();
        }}
      >
        <SheetBody className="flex flex-col gap-md">{camposPagamento}</SheetBody>
        <SheetFooterForm
          onClose={() => onFechar?.()}
          closeLabel="Fechar"
          saveLabel={salvando ? "Salvando…" : "Registrar pagamento"}
          saveDisabled={salvando || pagamentoInvalido}
        />
      </SheetForm>
    );
  }

  return (
    <div className="flex flex-col gap-md border-t border-border-subtle pt-sm">
      <div className="flex flex-wrap items-center gap-sm">
        <h4 className="text-label-md text-on-surface">Acompanhamento do acordo</h4>
        {resumo.potencialDescumprimento ? (
          <Badge variant="error">Potencial descumprimento</Badge>
        ) : (
          <Badge variant="secondary">Em acompanhamento</Badge>
        )}
      </div>
      <p className="text-body-sm text-on-surface-variant">
        Valores previstos não equivalem a recebimento. Saldo usa apenas pagamentos{" "}
        <strong>Confirmados</strong> (regra de saldo oficial pendente).
      </p>
      <dl className="grid grid-cols-2 gap-sm text-body-sm sm:grid-cols-4">
        <div>
          <dt className="text-on-surface-variant">Acordado</dt>
          <dd className="font-medium tabular-nums">{formatarMoeda(resumo.valorAcordado)}</dd>
        </div>
        <div>
          <dt className="text-on-surface-variant">Pago (confirmado)</dt>
          <dd className="font-medium tabular-nums">{formatarMoeda(resumo.valorPagoConfirmado)}</dd>
        </div>
        <div>
          <dt className="text-on-surface-variant">Saldo restante</dt>
          <dd className="font-medium tabular-nums">{formatarMoeda(resumo.saldoRestante)}</dd>
        </div>
        <div>
          <dt className="text-on-surface-variant">Parcelas pagas</dt>
          <dd className="font-medium tabular-nums">
            {resumo.parcelasPagas} / {resumo.parcelasTotal}
          </dd>
        </div>
        <div>
          <dt className="text-on-surface-variant">Pendentes</dt>
          <dd className="font-medium tabular-nums">{resumo.parcelasPendentes}</dd>
        </div>
        <div>
          <dt className="text-on-surface-variant">Vencidas</dt>
          <dd className="font-medium tabular-nums">{resumo.parcelasVencidas}</dd>
        </div>
        <div>
          <dt className="text-on-surface-variant">Pago (informado)</dt>
          <dd className="font-medium tabular-nums">{formatarMoeda(resumo.valorPagoInformado)}</dd>
        </div>
        <div>
          <dt className="text-on-surface-variant">Canceladas</dt>
          <dd className="font-medium tabular-nums">{resumo.parcelasCanceladas}</dd>
        </div>
      </dl>

      {resumo.parcelas.length === 0 ? (
        <p className="text-body-sm text-on-surface-variant">Nenhuma parcela definida. Registre o cronograma acordado.</p>
      ) : (
        <ul className="flex flex-col gap-xs">
          {resumo.parcelas.map((parcela) => (
            <li
              key={parcela.id}
              className="flex flex-col gap-xs rounded-sm bg-surface-container px-sm py-xs text-body-sm"
            >
              <div className="flex flex-wrap items-center justify-between gap-sm">
                <span>
                  Parcela {parcela.numero} · venc. {formatarData(parcela.vencimentoEm)} ·{" "}
                  {formatarMoeda(parcela.valorPrevisto)}
                </span>
                <span className="flex items-center gap-sm">
                  <Badge variant={badgeParcela[parcela.status] ?? "secondary"}>{parcela.status}</Badge>
                  <span className="text-on-surface-variant tabular-nums">
                    conf. {formatarMoeda(parcela.valorPagoConfirmado)}
                  </span>
                  {podeCorrigir && parcela.status !== "Cancelada" && parcela.status !== "Paga" ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={salvando}
                      onClick={() => void cancelarParcela(parcela.id)}
                    >
                      Cancelar
                    </Button>
                  ) : null}
                </span>
              </div>
              {parcela.pagamentos.length > 0 ? (
                <ul className="ml-sm list-disc pl-sm text-on-surface-variant">
                  {parcela.pagamentos.map((pagamento) => (
                    <li key={pagamento.id}>
                      {formatarData(pagamento.dataPagamento)} · {formatarMoeda(pagamento.valor)} ·{" "}
                      {pagamento.confirmacao} · reg.{" "}
                      {identificadorColaboradorPorId(pagamento.registradoPorId, cadastros)}
                    </li>
                  ))}
                </ul>
              ) : null}
            </li>
          ))}
        </ul>
      )}

      {podeRegistrar ? (
        <div className="flex flex-col gap-sm rounded-md border border-border-subtle bg-surface px-md py-sm">
          <p className="text-label-sm text-on-surface">Nova parcela (prevista)</p>
          {formularioNovaParcela}
        </div>
      ) : null}

      {podeRegistrar && resumo ? (
        <div className="flex flex-col gap-sm rounded-md border border-border-subtle bg-surface px-md py-sm">
          <p className="text-label-sm text-on-surface">Registrar pagamento</p>
          {formularioPagamento}
        </div>
      ) : null}

      {podeCorrigir ? (
        <p className="text-body-sm text-on-surface-variant">
          Correções administrativas de parcelas e pagamentos: use a API PATCH ou o módulo de auditoria (valores
          anteriores preservados no log).
        </p>
      ) : null}
    </div>
  );
}