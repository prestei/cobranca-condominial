"use client";

import { useCadastrosStatus } from "@/context/cadastros-context";
import { useCallback, useEffect, useId, useState } from "react";
import { useRouter } from "next/navigation";
import type { FormEvent } from "react";
import {
  CalendarClock,
  CreditCard,
  DoorOpen,
  LayoutGrid,
  FileText,
  Link2,
  Pencil,
  Star,
  Plus,
  Trash2,
  UserRound,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Icon } from "@/components/ui/icon";
import { FormField, Input, Select } from "@/components/ui/input";
import { SkeletonForm } from "@/components/ui/skeleton";
import { useAgendarAtendimento } from "@/context/agendar-atendimento-context";
import {
  Sheet,
  SheetBody,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetForm,
  SheetHeader,
  SheetHeaderIcon,
  SheetHeaderLead,
  SheetHeaderText,
  SheetPanel,
  SheetTitle,
} from "@/components/ui/sheet";
import { useToast } from "@/components/ui/toast";
import { nomeCondominio, tiposPessoa, tiposVinculo, type Responsavel, type Unidade, type Vinculo } from "@/data/catalogo";
import { usePermissao } from "@/hooks/use-permissao";
import { HistoricoLinhaTempo } from "@/components/unidades/historico-linha-tempo";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { EventoHistoricoUnidade, HistoricoUnidadeReferencia } from "@/shared/types/historico-unidade";
import {
  rotuloSituacaoCobrancaUnidade,
  variantBadgeSituacaoCobrancaUnidade,
} from "@/shared/lib/unidade-situacao-cobranca-badge";
import { podeVerDadosPessoaisResponsavel } from "@/lib/privacidade/dados-pessoais";
import type { ResponsavelResposta } from "@/lib/privacidade/dados-pessoais";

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
  const { refetch } = useCadastrosStatus();
  const formId = useId();
  const router = useRouter();
  const { toast } = useToast();
  const { permissoes, pode } = usePermissao();
  const { abrir: abrirAgendar } = useAgendarAtendimento();
  const [detalhe, setDetalhe] = useState<DetalheUnidade | null>(null);
  const [loading, setLoading] = useState(false);
  const [historicoRef, setHistoricoRef] = useState<HistoricoUnidadeReferencia | null>(null);
  const [historicoEventos, setHistoricoEventos] = useState<EventoHistoricoUnidade[]>([]);
  const [historicoLoading, setHistoricoLoading] = useState(false);
  const [historicoErro, setHistoricoErro] = useState<string | null>(null);
  const [vinculoOpen, setVinculoOpen] = useState(false);
  const [removerVinculo, setRemoverVinculo] = useState<VinculoDetalhe | null>(null);
  const [modoNovoResponsavel, setModoNovoResponsavel] = useState(false);
  const [vinculoForm, setVinculoForm] = useState({
    responsavelId: "",
    tipoVinculo: "Proprietario",
    principal: true,
    observacoes: "",
    nome: "",
    cpfCnpj: "",
    tipoPessoa: "Fisica",
  });

  const verPessoais = podeVerDadosPessoaisResponsavel(permissoes);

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

  async function confirmarRemoverVinculo() {
    if (!removerVinculo || unidadeId === null) return;
    const response = await fetch(`/api/unidades/${unidadeId}/vinculos/${removerVinculo.id}`, {
      method: "DELETE",
      credentials: "same-origin",
    });
    const payload = (await response.json()) as { error?: string };
    if (!response.ok) {
      toast({ variant: "error", title: "Erro ao remover vínculo", description: payload.error });
      setRemoverVinculo(null);
      return;
    }
    void refetch()
    setRemoverVinculo(null);
    toast({ variant: "success", title: "Vínculo removido" });
    onMutacao();
    void carregar();
  }

  async function salvarVinculo(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (unidadeId === null) return;

    const body = modoNovoResponsavel
      ? {
          tipoVinculo: vinculoForm.tipoVinculo,
          principal: vinculoForm.principal,
          observacoes: vinculoForm.observacoes,
          responsavel: {
            nome: vinculoForm.nome,
            cpfCnpj: vinculoForm.cpfCnpj,
            tipoPessoa: vinculoForm.tipoPessoa,
            telefone: "",
            whatsapp: "",
            email: "",
            endereco: "",
            observacoes: "",
          },
        }
      : {
          responsavelId: Number(vinculoForm.responsavelId),
          tipoVinculo: vinculoForm.tipoVinculo,
          principal: vinculoForm.principal,
          observacoes: vinculoForm.observacoes,
        };

    const response = await fetch(`/api/unidades/${unidadeId}/vinculos`, {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const payload = (await response.json()) as { vinculo?: Vinculo; error?: string };
    if (!response.ok) {
      toast({ variant: "error", title: "Erro ao vincular", description: payload.error });
      return;
    }
    if (payload.vinculo) {
      void refetch()
    }
    if (modoNovoResponsavel) {
      void refetch();
    }
    setVinculoOpen(false);
    setVinculoForm({
      responsavelId: "",
      tipoVinculo: "Proprietario",
      principal: true,
      observacoes: "",
      nome: "",
      cpfCnpj: "",
      tipoPessoa: "Fisica",
    });
    toast({ variant: "success", title: "Responsável vinculado" });
    onMutacao();
    void carregar();
  }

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
                    <TabsTrigger value="debito">Débito ({detalhe.resumo.totalDebitos})</TabsTrigger>
                    <TabsTrigger value="atendimento">Atendimento ({detalhe.resumo.totalAtendimentos})</TabsTrigger>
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
                    <SheetPanel className="flex flex-col gap-md">
                      <div className="flex items-center justify-between gap-md">
                        <p className="text-label-lg text-on-surface">Condôminos e responsáveis</p>
                        {pode("unidades", "editar") ? (
                          <Button type="button" size="sm" variant="outline" onClick={() => setVinculoOpen(true)}>
                            <Icon icon={Plus} size="sm" />
                            Vincular
                          </Button>
                        ) : null}
                      </div>
                      {detalhe.vinculos.length === 0 ? (
                        <p className="text-body-sm text-on-surface-variant">Nenhum responsável vinculado.</p>
                      ) : (
                        detalhe.vinculos.map((vinculo) => (
                          <div
                            key={vinculo.id}
                            className="flex items-start justify-between gap-md border-b border-border-subtle pb-md last:border-0 last:pb-0"
                          >
                            <div className="min-w-0">
                              <p className="text-label-lg text-on-surface">{vinculo.responsavel?.nome ?? "—"}</p>
                              <p className="text-body-sm text-on-surface-variant">
                                {vinculo.tipoVinculo}
                                {vinculo.principal ? " · Responsável financeiro principal" : ""}
                              </p>
                              {vinculo.responsavel ? (
                                <p className="mt-xs text-body-sm text-on-surface-variant">
                                  {vinculo.responsavel.cpfCnpj}
                                  {verPessoais && vinculo.responsavel.telefone ? ` · ${vinculo.responsavel.telefone}` : ""}
                                </p>
                              ) : null}
                            </div>
                            {pode("unidades", "editar") ? (
                              <Button type="button" size="sm" variant="ghost" onClick={() => setRemoverVinculo(vinculo)}>
                                <Icon icon={Trash2} size="sm" />
                              </Button>
                            ) : null}
                          </div>
                        ))
                      )}
                    </SheetPanel>
                  </TabsContent>
                  <TabsContent
                    value="debito"
                    className="max-h-[min(28rem,55vh)] min-h-0 flex-1 overflow-y-auto !bg-transparent !p-0"
                  >
                    {historicoReferencia ? (
                      <HistoricoLinhaTempo
                        referencia={historicoReferencia}
                        eventos={historicoEventosAtivos}
                        loading={historicoLoading}
                        erro={historicoErro}
                        secao="debito"
                      />
                    ) : (
                      <p className="text-body-sm text-on-surface-variant">Não foi possível montar o histórico.</p>
                    )}
                  </TabsContent>
                  <TabsContent
                    value="atendimento"
                    className="max-h-[min(28rem,55vh)] min-h-0 flex-1 overflow-y-auto !bg-transparent !p-0"
                  >
                    {historicoReferencia ? (
                      <HistoricoLinhaTempo
                        referencia={historicoReferencia}
                        eventos={historicoEventosAtivos}
                        loading={historicoLoading}
                        erro={historicoErro}
                        secao="atendimento"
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
                {pode("atendimentos", "criar") ? (
                  <Button
                    type="button"
                    variant="secondary"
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
                {pode("atendimentos", "criar") ? (
                  <Button type="button" onClick={() => router.push(`/atendimentos?novo=1&unidade=${detalhe.unidade.id}`)}>
                    <Icon icon={Link2} size="sm" />
                    Registrar atendimento
                  </Button>
                ) : null}
              </SheetFooter>
            </>
          )}
        </SheetContent>
      </Sheet>

      <Sheet open={vinculoOpen} onOpenChange={setVinculoOpen}>
        <SheetContent aria-labelledby={`${formId}-vinculo-title`}>
          <SheetForm onSubmit={salvarVinculo}>
            <SheetHeader>
              <SheetHeaderText>
                <SheetTitle id={`${formId}-vinculo-title`}>Vincular responsável</SheetTitle>
                <SheetDescription>Proprietário, inquilino ou responsável financeiro da unidade.</SheetDescription>
              </SheetHeaderText>
              <SheetClose />
            </SheetHeader>
            <SheetBody className="flex flex-col gap-md">
              <FormField label="Origem" htmlFor={`${formId}-modo`}>
                <Select
                  id={`${formId}-modo`}
                  icon={UserRound}
                  value={modoNovoResponsavel ? "novo" : "existente"}
                  onChange={(event) => setModoNovoResponsavel(event.target.value === "novo")}
                >
                  <option value="existente">Responsável já cadastrado</option>
                  <option value="novo">Cadastrar novo</option>
                </Select>
              </FormField>
              {modoNovoResponsavel ? (
                <>
                  <FormField label="Nome" htmlFor={`${formId}-nome`} required>
                    <Input
                      id={`${formId}-nome`}
                      icon={UserRound}
                      value={vinculoForm.nome}
                      onChange={(event) => setVinculoForm((c) => ({ ...c, nome: event.target.value }))}
                    />
                  </FormField>
                  <FormField label="CPF/CNPJ" htmlFor={`${formId}-cpf`} required>
                    <Input
                      id={`${formId}-cpf`}
                      icon={CreditCard}
                      value={vinculoForm.cpfCnpj}
                      onChange={(event) => setVinculoForm((c) => ({ ...c, cpfCnpj: event.target.value }))}
                    />
                  </FormField>
                  <FormField label="Tipo de pessoa" htmlFor={`${formId}-tipo-pessoa`}>
                    <Select
                      id={`${formId}-tipo-pessoa`}
                      icon={LayoutGrid}
                      value={vinculoForm.tipoPessoa}
                      onChange={(event) => setVinculoForm((c) => ({ ...c, tipoPessoa: event.target.value }))}
                    >
                      {tiposPessoa.map((item) => (
                        <option key={item} value={item}>
                          {item}
                        </option>
                      ))}
                    </Select>
                  </FormField>
                </>
              ) : (
                <FormField label="Responsável" htmlFor={`${formId}-resp`} required>
                  <Select
                    id={`${formId}-resp`}
                    icon={UserRound}
                    value={vinculoForm.responsavelId}
                    onChange={(event) => setVinculoForm((c) => ({ ...c, responsavelId: event.target.value }))}
                  >
                    <option value="">Selecione</option>
                    {responsaveisDisponiveis.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.nome}
                      </option>
                    ))}
                  </Select>
                </FormField>
              )}
              <FormField label="Vínculo" htmlFor={`${formId}-tipo-vinculo`} required>
                <Select
                  id={`${formId}-tipo-vinculo`}
                  icon={Link2}
                  value={vinculoForm.tipoVinculo}
                  onChange={(event) => setVinculoForm((c) => ({ ...c, tipoVinculo: event.target.value }))}
                >
                  {tiposVinculo.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </Select>
              </FormField>
              <FormField label="Responsável financeiro principal" htmlFor={`${formId}-principal`}>
                <Select
                  id={`${formId}-principal`}
                  icon={Star}
                  value={vinculoForm.principal ? "sim" : "nao"}
                  onChange={(event) => setVinculoForm((c) => ({ ...c, principal: event.target.value === "sim" }))}
                >
                  <option value="sim">Sim</option>
                  <option value="nao">Não</option>
                </Select>
              </FormField>
              <FormField label="Observações" htmlFor={`${formId}-obs-vinculo`}>
                <Input
                  id={`${formId}-obs-vinculo`}
                  icon={FileText}
                  value={vinculoForm.observacoes}
                  onChange={(event) => setVinculoForm((c) => ({ ...c, observacoes: event.target.value }))}
                />
              </FormField>
            </SheetBody>
            <SheetFooter>
              <Button type="button" variant="outline" onClick={() => setVinculoOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit">Salvar vínculo</Button>
            </SheetFooter>
          </SheetForm>
        </SheetContent>
      </Sheet>

      <ConfirmDialog
        open={removerVinculo !== null}
        onOpenChange={(open) => {
          if (!open) setRemoverVinculo(null);
        }}
        title="Remover vínculo?"
        description={removerVinculo?.responsavel?.nome}
        confirmLabel="Remover"
        cancelLabel="Cancelar"
        confirmVariant="critical"
        onConfirm={confirmarRemoverVinculo}
      />
    </>
  );
}