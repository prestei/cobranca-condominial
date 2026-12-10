"use client";

import { useEffect, useId, useMemo, useState, type FormEvent } from "react";
import { Building2, DoorOpen, FileText, Handshake, Wallet } from "lucide-react";
import { Icon } from "@/components/ui/icon";
import { FormField, Input, Select, Switch, Textarea } from "@/components/ui/input";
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
  condominioAtivo,
  debitoEmAberto,
  formatarMoeda,
  nomeUnidade,
  somaHonorariosDebitosCentavos,
  somaSaldosDebitosCentavos,
  type PropostaNegociacao,
} from "@/data/catalogo";
import { DebitoVinculadoLinha, DebitoVinculadoTotal } from "@/components/negociacoes/debito-vinculado-linha";
import { useCadastros, useCadastrosStatus } from "@/context/cadastros-context";
import { aplicarMascaraMoedaPtBr } from "@/lib/moeda-input";
import { distribuirValorEmParcelas, valorLiquidoParaParcelamento } from "@/lib/negociacoes/parcelamento";

function mascaraMoedaParaApi(valor: string): string {
  const limpo = valor.trim().replace(/\s/g, "").replace(/\./g, "").replace(",", ".");
  const numero = Number(limpo);
  if (!Number.isFinite(numero) || numero < 0) return "";
  return numero.toFixed(2);
}

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSalvo?: () => void;
};

export function NegociacaoNovaPropostaSheet({ open, onOpenChange, onSalvo }: Props) {
  const formId = useId();
  const cadastros = useCadastros();
  const { refetch } = useCadastrosStatus();
  const { toast } = useToast();

  const [condominioId, setCondominioId] = useState("");
  const [unidadeId, setUnidadeId] = useState("");
  const [valorProposto, setValorProposto] = useState("");
  const [valorEntrada, setValorEntrada] = useState("");
  const [entradaErro, setEntradaErro] = useState("");
  const [quantidadeParcelas, setQuantidadeParcelas] = useState("");
  const [observacoes, setObservacoes] = useState("");
  const [debitoIds, setDebitoIds] = useState<number[]>([]);
  const [salvando, setSalvando] = useState(false);

  const condominios = useMemo(
    () => cadastros.condominios.filter(condominioAtivo).sort((a, b) => a.nome.localeCompare(b.nome)),
    [cadastros.condominios],
  );

  const unidades = useMemo(() => {
    if (!condominioId) return [];
    const condId = Number(condominioId);
    return cadastros.unidades
      .filter((item) => item.condominioId === condId)
      .sort((a, b) => a.identificacao.localeCompare(b.identificacao, "pt-BR", { numeric: true }));
  }, [cadastros.unidades, condominioId]);

  const debitosSelecionaveis = useMemo(() => {
    if (!unidadeId) return [];
    const uid = Number(unidadeId);
    return cadastros.debitos.filter((item) => item.unidadeId === uid && debitoEmAberto(item));
  }, [cadastros.debitos, unidadeId]);

  useEffect(() => {
    if (!open) {
      setCondominioId("");
      setUnidadeId("");
      setValorProposto("");
      setValorEntrada("");
      setEntradaErro("");
      setQuantidadeParcelas("");
      setObservacoes("");
      setDebitoIds([]);
    }
  }, [open]);

  useEffect(() => {
    setUnidadeId("");
    setDebitoIds([]);
  }, [condominioId]);

  useEffect(() => {
    setDebitoIds([]);
    if (debitosSelecionaveis.length > 0) {
      setDebitoIds(debitosSelecionaveis.map((item) => item.id));
    }
  }, [unidadeId, debitosSelecionaveis]);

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

  function closeSheet() {
    onOpenChange(false);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!condominioId || !unidadeId) {
      toast({ variant: "error", title: "Proposta", description: "Selecione condomínio e unidade." });
      return;
    }
    if (debitoIds.length === 0) {
      toast({ variant: "error", title: "Proposta", description: "Selecione ao menos um débito." });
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
          condominioId: Number(condominioId),
          unidadeId: Number(unidadeId),
          valorProposto,
          valorEntrada: entradaApi,
          observacoes,
          debitoIds,
          quantidadeParcelas: quantidadeParcelas ? Number(quantidadeParcelas) : undefined,
        }),
      });
      const payload = (await response.json()) as { error?: string; proposta?: PropostaNegociacao };
      if (!response.ok || !payload.proposta) {
        toast({ variant: "error", title: "Proposta", description: payload.error });
        return;
      }
      toast({
        variant: "success",
        title: "Proposta registrada",
        description: "A unidade permanece em Atendimentos até a confirmação. Também aparece em Negociações.",
      });
      void refetch();
      onSalvo?.();
      closeSheet();
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent aria-labelledby={`${formId}-nova-title`}>
        <SheetHeader>
          <SheetHeaderLead>
            <SheetHeaderIcon>
              <Icon icon={Handshake} size="md" />
            </SheetHeaderIcon>
            <SheetHeaderText>
              <SheetTitle id={`${formId}-nova-title`}>Nova proposta</SheetTitle>
              <SheetDescription>Registro de tratativa — sujeito à alçada do advogado responsável.</SheetDescription>
            </SheetHeaderText>
          </SheetHeaderLead>
          <SheetClose />
        </SheetHeader>
        <SheetForm onSubmit={(event) => void handleSubmit(event)}>
          <SheetBody className="flex flex-col gap-md">
            <FormField label="Condomínio" required>
              <Select
                icon={Building2}
                value={condominioId}
                onChange={(event) => setCondominioId(event.target.value)}
                required
              >
                <option value="">Selecione</option>
                {condominios.map((item) => (
                  <option key={item.id} value={String(item.id)}>
                    {item.nome}
                  </option>
                ))}
              </Select>
            </FormField>
            <FormField label="Unidade" required>
              <Select
                icon={DoorOpen}
                value={unidadeId}
                onChange={(event) => setUnidadeId(event.target.value)}
                required
                disabled={!condominioId}
              >
                <option value="">Selecione</option>
                {unidades.map((item) => (
                  <option key={item.id} value={String(item.id)}>
                    {nomeUnidade(item.id, cadastros)}
                  </option>
                ))}
              </Select>
            </FormField>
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
              />
            </FormField>
            <FormField label="Débitos vinculados" labelId={`${formId}-debitos`} required>
              <div className="flex flex-col gap-sm" role="group" aria-labelledby={`${formId}-debitos`}>
                {!unidadeId ? (
                  <p className="text-body-sm text-on-surface-variant">Selecione a unidade para listar débitos.</p>
                ) : debitosSelecionaveis.length === 0 ? (
                  <p className="text-body-sm text-on-surface-variant">
                    Não há débitos em aberto nesta unidade.
                  </p>
                ) : (
                  debitosSelecionaveis.map((debito) => {
                    const debitoInputId = `${formId}-debito-${debito.id}`;
                    return (
                      <label key={debito.id} htmlFor={debitoInputId} className="flex cursor-pointer items-start gap-sm">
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
          </SheetBody>
          <SheetFooterForm
            onClose={closeSheet}
            saveLabel={salvando ? "Salvando…" : "Salvar"}
            saveDisabled={
              salvando || Boolean(entradaErro) || !condominioId || !unidadeId || debitoIds.length === 0
            }
          />
        </SheetForm>
      </SheetContent>
    </Sheet>
  );
}
