"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import type { FormEvent } from "react";
import { FileText, Scale, UserRound, X } from "lucide-react";
import type { EncaminhamentoJuridicoAcaoFormHandle } from "@/components/juridico/encaminhamento-juridico-acao-form";
import { EncaminhamentoJuridicoPainelDetalhe } from "@/components/juridico/encaminhamento-juridico-painel-detalhe";
import {
  acaoRapidaKanban,
  indicePassoKanban,
  PASSOS_FLUXO_KANBAN_JURIDICO,
} from "@/lib/juridico/kanban-colunas";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { FormSteps } from "@/components/ui/form-steps";
import { FormField, Select, Switch, Textarea } from "@/components/ui/input";
import { SkeletonCardList } from "@/components/ui/skeleton";
import {
  Sheet,
  SheetBody,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetFooterForm,
  SheetForm,
  SheetHeader,
  SheetHeaderIcon,
  SheetHeaderLead,
  SheetHeaderText,
  SheetHelpText,
  SheetPanel,
  SheetTitle,
} from "@/components/ui/sheet";
import { useToast } from "@/components/ui/toast";
import {
  debitoEmAberto,
  formatarData,
  type EncaminhamentoJuridico,
  type Cadastros,
} from "@/data/catalogo";
import type { EncaminhamentoJuridicoDetalhe } from "@/shared/types/juridico";
import { useCadastros } from "@/context/cadastros-context";
import { usePermissao } from "@/hooks/use-permissao";

type Props = {
  unidadeId: number | null;
  condominioId: number | null;
  tituloUnidade?: string;
  tituloCondominio?: string;
  encaminhamentoId?: string | null;
  onClose: () => void;
  onSalvo?: () => void;
};

const badgeStatus: Record<string, "success" | "secondary" | "error" | "neutral"> = {
  "Aguardando aprovação": "neutral",
  Encaminhado: "secondary",
  Rejeitado: "error",
  "Em análise": "secondary",
  "Documentação pendente": "neutral",
  "Aguardando decisão": "secondary",
  "Pronto para ajuizamento": "success",
  "Retornado à cobrança amigável": "neutral",
  Arquivado: "neutral",
};

const orientacaoPorStatus: Record<string, string> = {
  Encaminhado: "Esta demanda está aguardando sua análise para definir a próxima ação.",
  "Em análise": "Análise em andamento. Atualize o status conforme documentação e estratégia definidas.",
  "Documentação pendente": "Há pendências documentais. Registre referências internas nos documentos do caso.",
  "Aguardando decisão": "Ação jurídica definida. Execute ou atualize o acompanhamento conforme o plano.",
  "Pronto para ajuizamento": "Caso em processo. O sistema não envia automaticamente a tribunais.",
  "Retornado à cobrança amigável": "Caso devolvido à cobrança extrajudicial.",
  Arquivado: "Encaminhamento encerrado e arquivado.",
};

type AcompanhamentoProps = {
  item: EncaminhamentoJuridicoDetalhe;
  cadastros: Cadastros;
  podeEditar: boolean;
  rodapeSalvar: boolean;
  onSalvo?: () => void;
  onAtualizado?: () => void;
  onClose: () => void;
};

function AcompanhamentoEncaminhamento({
  item,
  cadastros,
  podeEditar,
  rodapeSalvar,
  onSalvo,
  onAtualizado,
  onClose,
}: AcompanhamentoProps) {
  const acaoFormRef = useRef<EncaminhamentoJuridicoAcaoFormHandle>(null);
  const [aba, setAba] = useState<"resumo" | "acao" | "historico" | "documentos">("resumo");
  const [salvandoAcao, setSalvandoAcao] = useState(false);

  const abaInicial: "resumo" | "acao" =
    podeEditar && item.status !== "Aguardando aprovação" && item.status !== "Rejeitado"
      ? acaoRapidaKanban(item.status)
        ? "acao"
        : "resumo"
      : "resumo";

  useEffect(() => {
    setAba(abaInicial);
  }, [item.id, abaInicial]);

  const podeRegistrarAcao =
    podeEditar && item.status !== "Aguardando aprovação" && item.status !== "Rejeitado";
  const exibirSalvarAcao = podeRegistrarAcao && aba === "acao";

  function handleSalvoAcao() {
    onSalvo?.();
    onAtualizado?.();
  }

  const corpo = (
    <>
      <div className="flex flex-wrap items-center justify-between gap-sm">
        <p className="text-label-md text-on-surface">Andamento do caso</p>
        <Badge variant={badgeStatus[item.status] ?? "secondary"}>{item.status}</Badge>
      </div>
      <SheetPanel className="px-sm py-md">
        <FormSteps steps={PASSOS_FLUXO_KANBAN_JURIDICO} current={indicePassoKanban(item.status)} />
      </SheetPanel>
      <EncaminhamentoJuridicoPainelDetalhe
        item={item}
        cadastros={cadastros}
        podeEditar={podeEditar}
        modoSheet={rodapeSalvar}
        somenteAbas
        abaInicial={abaInicial}
        abaAtiva={aba}
        onAbaChange={(next) => setAba(next as typeof aba)}
        acaoFormRef={acaoFormRef}
        onSalvandoAcaoChange={setSalvandoAcao}
        onSalvo={handleSalvoAcao}
        onAtualizado={onAtualizado ?? onSalvo}
      />
    </>
  );

  if (!rodapeSalvar) {
    return <div className="flex flex-col gap-md">{corpo}</div>;
  }

  return (
    <SheetForm
      className="flex min-h-0 flex-1 flex-col"
      onSubmit={(event) => {
        event.preventDefault();
        if (exibirSalvarAcao) {
          void acaoFormRef.current?.submit();
        }
      }}
    >
      <SheetBody className="gap-md">{corpo}</SheetBody>
      {exibirSalvarAcao ? (
        <SheetFooterForm
          onClose={onClose}
          saveLabel={salvandoAcao ? "Salvando…" : "Salvar ação"}
          saveDisabled={salvandoAcao}
        />
      ) : (
        <SheetFooter>
          <Button type="button" variant="outline" className="gap-sm" onClick={onClose}>
            <X className="size-4 shrink-0" strokeWidth={2.5} aria-hidden />
            Fechar
          </Button>
        </SheetFooter>
      )}
    </SheetForm>
  );
}

export function EncaminhamentoJuridicoSheet({
  unidadeId,
  condominioId,
  tituloUnidade,
  tituloCondominio,
  encaminhamentoId,
  onClose,
  onSalvo,
}: Props) {
  const formId = useId();
  const { toast } = useToast();
  const cadastros = useCadastros();
  const { pode } = usePermissao();
  const podeCriar = pode("juridico", "criar");
  const podeEditar = pode("juridico", "editar");
  const podeAprovar = pode("usuarios", "criar");
  const ehSolicitacao = podeCriar && !podeAprovar;

  const [lista, setLista] = useState<EncaminhamentoJuridicoDetalhe[]>([]);
  const [detalhe, setDetalhe] = useState<EncaminhamentoJuridicoDetalhe | null>(null);
  const [loading, setLoading] = useState(false);
  const [salvando, setSalvando] = useState(false);

  const [observacoes, setObservacoes] = useState("");
  const [resumoContexto, setResumoContexto] = useState("");
  const [advogadoResponsavel, setAdvogadoResponsavel] = useState("");
  const [debitoIds, setDebitoIds] = useState<number[]>([]);

  const [observacoesPorId, setObservacoesPorId] = useState<Record<string, string>>({});
  const condominio = useMemo(() => {
    if (condominioId === null) return undefined;
    return cadastros.condominios.find((item) => item.id === condominioId);
  }, [cadastros.condominios, condominioId]);

  const advogadosOpcoes = condominio?.advogados ?? [];

  const debitosUnidade = useMemo(() => {
    if (unidadeId === null) return [];
    return cadastros.debitos
      .filter((item) => item.unidadeId === unidadeId)
      .sort((a, b) => b.dataVencimento.localeCompare(a.dataVencimento));
  }, [cadastros.debitos, unidadeId]);

  const debitosSelecionaveis = useMemo(
    () => debitosUnidade.filter(debitoEmAberto),
    [debitosUnidade],
  );

  function toggleDebito(debitoId: number) {
    setDebitoIds((atual) =>
      atual.includes(debitoId) ? atual.filter((id) => id !== debitoId) : [...atual, debitoId],
    );
  }

  const carregar = useCallback(async () => {
    if (encaminhamentoId) {
      setLoading(true);
      try {
        const response = await fetch(`/api/juridico/encaminhamentos/${encaminhamentoId}`, {
          credentials: "same-origin",
        });
        const payload = (await response.json()) as { error?: string; encaminhamento?: EncaminhamentoJuridicoDetalhe };
        if (!response.ok) {
          setDetalhe(null);
          toast({ variant: "error", title: "Erro ao carregar", description: payload.error });
          return;
        }
        setDetalhe(payload.encaminhamento ?? null);
      } finally {
        setLoading(false);
      }
      return;
    }

    if (unidadeId === null) return;
    setLoading(true);
    try {
      const response = await fetch(`/api/juridico/encaminhamentos?unidadeId=${unidadeId}`, {
        credentials: "same-origin",
      });
      const payload = (await response.json()) as { error?: string; encaminhamentos?: EncaminhamentoJuridicoDetalhe[] };
      if (!response.ok) {
        setLista([]);
        toast({ variant: "error", title: "Erro ao carregar", description: payload.error });
        return;
      }
      setLista(payload.encaminhamentos ?? []);
    } finally {
      setLoading(false);
    }
  }, [encaminhamentoId, toast, unidadeId]);

  useEffect(() => {
    if (encaminhamentoId) {
      void carregar();
      return;
    }
    if (unidadeId === null) {
      setLista([]);
      setDetalhe(null);
      return;
    }
    if (condominio?.advogados[0]) {
      setAdvogadoResponsavel(condominio.advogados[0]);
    }
    void carregar();
  }, [carregar, condominio?.advogados, encaminhamentoId, unidadeId]);

  useEffect(() => {
    if (unidadeId === null || encaminhamentoId) return;
    const proximosIds = debitosSelecionaveis.map((item) => item.id);
    setDebitoIds((atual) => {
      if (
        atual.length === proximosIds.length &&
        atual.every((id, indice) => id === proximosIds[indice])
      ) {
        return atual;
      }
      return proximosIds;
    });
  }, [debitosSelecionaveis, encaminhamentoId, unidadeId]);

  const aberto = encaminhamentoId ? true : unidadeId !== null;
  const titulo = tituloUnidade ?? "Unidade";
  const condominioNome = tituloCondominio ?? condominio?.nome ?? "";

  async function enviarNovo(event: FormEvent) {
    event.preventDefault();
    if (condominioId === null || unidadeId === null || !podeCriar) return;
    setSalvando(true);
    try {
      const response = await fetch("/api/juridico/encaminhamentos", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          condominioId,
          unidadeId,
          advogadoResponsavel,
          observacoes,
          resumoContexto,
          debitoIds,
        }),
      });
      const payload = (await response.json()) as { error?: string; encaminhamento?: EncaminhamentoJuridico };
      if (!response.ok) {
        toast({
          variant: "error",
          title: ehSolicitacao ? "Não foi possível solicitar" : "Não foi possível encaminhar",
          description: payload.error,
        });
        return;
      }
      toast({
        variant: "success",
        title: ehSolicitacao ? "Solicitação enviada à gestão" : "Encaminhamento registrado",
        description: ehSolicitacao
          ? "Aguarde a aprovação ou rejeição do administrador."
          : undefined,
      });
      setObservacoes("");
      setResumoContexto("");
      onSalvo?.();
      void carregar();
    } finally {
      setSalvando(false);
    }
  }

  async function atualizarStatusEncaminhamento(id: string, status: string, observacoesAtual?: string) {
    if (!podeEditar && !podeAprovar) return;
    setSalvando(true);
    try {
      const obs = observacoesAtual ?? observacoesPorId[id] ?? "";
      const response = await fetch(`/api/juridico/encaminhamentos/${id}`, {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status, observacoes: obs }),
      });
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) {
        toast({ variant: "error", title: "Erro ao atualizar", description: payload.error });
        return;
      }
      const titulo =
        status === "Encaminhado"
          ? "Encaminhamento aprovado"
          : status === "Rejeitado"
            ? "Solicitação rejeitada"
            : "Acompanhamento atualizado";
      toast({ variant: "success", title: titulo });
      onSalvo?.();
      void carregar();
    } finally {
      setSalvando(false);
    }
  }

  function renderDecisaoGestao(item: EncaminhamentoJuridicoDetalhe) {
    const obsAtual = observacoesPorId[item.id] ?? item.observacoes ?? "";

    return (
      <div className="flex flex-col gap-md">
        <SheetPanel className="flex flex-col gap-md">
          <div className="flex flex-wrap items-center justify-between gap-sm">
            <Badge variant={badgeStatus[item.status] ?? "secondary"}>{item.status}</Badge>
            <p className="text-body-sm text-on-surface-variant">
              <time className="tabular-nums" dateTime={item.encaminhadoEm}>
                {formatarData(item.encaminhadoEm)}
              </time>
              {" · "}
              Adv. {item.advogadoResponsavel}
            </p>
          </div>
          {orientacaoPorStatus[item.status] ? (
            <Alert variant="info">{orientacaoPorStatus[item.status]}</Alert>
          ) : null}
        </SheetPanel>
        <div className="flex flex-col gap-md">
          <h3 className="text-label-lg text-on-surface">Decisão da gestão</h3>
          <SheetPanel className="flex flex-col gap-md">
            <FormField label="Observações da gestão">
              <Textarea
                icon={FileText}
                value={obsAtual}
                onChange={(event) => setObservacoesPorId((atual) => ({ ...atual, [item.id]: event.target.value }))}
                rows={3}
                placeholder="Motivo da aprovação ou rejeição (opcional)."
              />
            </FormField>
            <div className="flex flex-wrap gap-sm">
              <Button
                type="button"
                disabled={salvando}
                onClick={() => void atualizarStatusEncaminhamento(item.id, "Encaminhado", obsAtual)}
              >
                Aprovar encaminhamento
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={salvando}
                onClick={() => void atualizarStatusEncaminhamento(item.id, "Rejeitado", obsAtual)}
              >
                Rejeitar solicitação
              </Button>
            </div>
          </SheetPanel>
        </div>
      </div>
    );
  }

  function renderItem(item: EncaminhamentoJuridicoDetalhe, rodapeSalvar: boolean) {
    if (podeAprovar && item.status === "Aguardando aprovação") {
      return <div key={item.id}>{renderDecisaoGestao(item)}</div>;
    }

    const acompanhamento = (
      <AcompanhamentoEncaminhamento
        key={item.id}
        item={item}
        cadastros={cadastros}
        podeEditar={podeEditar}
        rodapeSalvar={rodapeSalvar}
        onSalvo={onSalvo}
        onAtualizado={() => void carregar()}
        onClose={onClose}
      />
    );

    if (rodapeSalvar) {
      return acompanhamento;
    }

    return (
      <div key={item.id} className="flex flex-col gap-lg">
        {acompanhamento}
      </div>
    );
  }

  const itens = detalhe ? [detalhe] : lista;
  const umEncaminhamento = itens.length === 1;
  const gestaoAguardando =
    umEncaminhamento && podeAprovar && itens[0]?.status === "Aguardando aprovação";
  const exibirFormularioNovo =
    podeCriar && !encaminhamentoId && !loading && itens.length === 0;

  return (
    <Sheet
      open={aberto}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <SheetContent aria-labelledby={`${formId}-juridico-title`} className="flex min-h-0 flex-col">
        <SheetHeader>
          <SheetHeaderLead>
            <SheetHeaderIcon>
              <Icon icon={Scale} size="md" />
            </SheetHeaderIcon>
            <SheetHeaderText>
              <SheetTitle id={`${formId}-juridico-title`}>Jurídico — {titulo}</SheetTitle>
              <SheetDescription>
                {condominioNome ? `${condominioNome} — encaminhamento e acompanhamento` : "Encaminhamento jurídico"}
              </SheetDescription>
            </SheetHeaderText>
          </SheetHeaderLead>
          <SheetClose />
        </SheetHeader>
        {exibirFormularioNovo ? (
          <SheetForm id={`${formId}-novo`} className="flex min-h-0 flex-1 flex-col" onSubmit={enviarNovo}>
            <SheetBody className="flex flex-col gap-md">
              <div className="flex flex-col gap-md">
                <p className="text-label-md text-on-surface">
                  {ehSolicitacao ? "Solicitar encaminhamento jurídico" : "Novo encaminhamento"}
                </p>
                <SheetHelpText>
                  {ehSolicitacao
                    ? "Identifique o caso e envie para aprovação da gestão. O advogado só acompanha após aprovação."
                    : "Registra análise jurídica sem ajuizar ações nem enviar documentos a tribunais automaticamente."}
                </SheetHelpText>
                <div className="flex flex-col gap-md">
                  <FormField label="Advogado responsável">
                    <Select
                      icon={UserRound}
                      value={advogadoResponsavel}
                      onChange={(event) => setAdvogadoResponsavel(event.target.value)}
                    >
                      {advogadosOpcoes.map((nome) => (
                        <option key={nome} value={nome}>
                          {nome}
                        </option>
                      ))}
                    </Select>
                  </FormField>
                  {debitosSelecionaveis.length > 0 ? (
                    <FormField label="Débitos incluídos" labelId={`${formId}-debitos`}>
                      <div
                        className="flex max-h-40 flex-col gap-xs overflow-y-auto"
                        role="group"
                        aria-labelledby={`${formId}-debitos`}
                      >
                        {debitosSelecionaveis.map((debito) => {
                          const debitoInputId = `${formId}-debito-${debito.id}`;
                          return (
                            <label
                              key={debito.id}
                              htmlFor={debitoInputId}
                              className="flex cursor-pointer items-center gap-sm py-0.5"
                            >
                              <Switch
                                id={debitoInputId}
                                className="shrink-0"
                                checked={debitoIds.includes(debito.id)}
                                onChange={() => toggleDebito(debito.id)}
                              />
                              <span className="min-w-0 flex-1 text-body-md leading-tight text-on-surface">
                                {debito.referencia} — {debito.status}
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    </FormField>
                  ) : null}
                  <FormField label="Contexto adicional">
                    <Textarea
                      icon={FileText}
                      value={resumoContexto}
                      onChange={(event) => setResumoContexto(event.target.value)}
                      rows={2}
                      placeholder="Histórico de contatos, proposta recusada ou motivo do encaminhamento."
                    />
                  </FormField>
                  <FormField label="Observações">
                    <Textarea
                      icon={FileText}
                      value={observacoes}
                      onChange={(event) => setObservacoes(event.target.value)}
                      rows={3}
                      placeholder="Instruções internas para o advogado (opcional)."
                    />
                  </FormField>
                </div>
              </div>
            </SheetBody>
            <SheetFooterForm
              onClose={onClose}
              saveLabel={
                salvando
                  ? ehSolicitacao
                    ? "Enviando…"
                    : "Encaminhando…"
                  : ehSolicitacao
                    ? "Enviar solicitação"
                    : "Encaminhar para análise"
              }
              saveDisabled={salvando || condominioId === null}
            />
          </SheetForm>
        ) : loading ? (
          <SheetBody>
            <SkeletonCardList rows={3} label="Carregando encaminhamentos" />
          </SheetBody>
        ) : gestaoAguardando && itens[0] ? (
          <SheetBody className="flex flex-col gap-md">{renderDecisaoGestao(itens[0])}</SheetBody>
        ) : umEncaminhamento && itens[0] ? (
          renderItem(itens[0], true)
        ) : itens.length === 0 ? (
          <SheetBody>
            <p className="text-body-sm text-on-surface-variant">Nenhum encaminhamento registrado para esta unidade.</p>
          </SheetBody>
        ) : (
          <SheetBody className="flex flex-col gap-lg">
            {itens.map((item) => renderItem(item, false))}
          </SheetBody>
        )}
      </SheetContent>
    </Sheet>
  );
}
