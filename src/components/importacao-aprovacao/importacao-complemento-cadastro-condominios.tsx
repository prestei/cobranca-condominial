"use client";

import { useCallback, useEffect, useId, useMemo, useState } from "react";
import { Hash, MapPin, Sparkles, CheckCircle2 } from "lucide-react";
import { formatarCnpjInput } from "@/lib/documento-input";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FormField, Input, Select } from "@/components/ui/input";
import { Icon } from "@/components/ui/icon";
import { useToast } from "@/components/ui/toast";
import { useCadastros, useCadastrosStatus } from "@/context/cadastros-context";
import type {
  CondominioComplementoCadastroImportacao,
  SugestaoEnderecoCondominio,
} from "@/shared/types/import-condominio-complemento-cadastro";

const UFS = [
  "AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS", "MG", "PA", "PB", "PR", "PE", "PI",
  "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO",
] as const;

type FormularioEndereco = {
  cidade: string;
  estado: string;
  cep: string;
  logradouro: string;
  numero: string;
  complemento: string;
  cnpjCredor: string;
};

type EstadoLinha = {
  form: FormularioEndereco;
  sugestao: SugestaoEnderecoCondominio | null;
  salvando: boolean;
  salvo: boolean;
};

function formInicial(item: CondominioComplementoCadastroImportacao): FormularioEndereco {
  return {
    cidade: item.cidade,
    estado: item.estado,
    cep: item.cep,
    logradouro: item.logradouro,
    numero: item.numero,
    complemento: item.complemento,
    cnpjCredor: formatarCnpjInput(item.cnpjCredor),
  };
}

function aplicarSugestaoNoForm(
  atual: FormularioEndereco,
  sugestao: SugestaoEnderecoCondominio,
): FormularioEndereco {
  return {
    cidade: atual.cidade.trim() || sugestao.cidade,
    estado: atual.estado.trim() || sugestao.estado,
    cep: atual.cep.trim() || sugestao.cep,
    logradouro: atual.logradouro.trim() || sugestao.logradouro,
    numero: atual.numero,
    complemento: atual.complemento.trim() || sugestao.complemento,
    cnpjCredor:
      atual.cnpjCredor.replace(/\D/g, "").length === 14
        ? atual.cnpjCredor
        : sugestao.cnpjCredor
          ? formatarCnpjInput(sugestao.cnpjCredor)
          : atual.cnpjCredor,
  };
}

function sugestaoTemConteudo(sugestao: SugestaoEnderecoCondominio): boolean {
  return Boolean(
    sugestao.cidade.trim() ||
      sugestao.estado.trim() ||
      sugestao.logradouro.trim() ||
      sugestao.cep.trim() ||
      sugestao.cnpjCredor.replace(/\D/g, "").length === 14,
  );
}

function rotuloConfianca(confianca: SugestaoEnderecoCondominio["confianca"]): string {
  if (confianca === "alta") return "Alta confiança";
  if (confianca === "media") return "Média confiança";
  return "Confira antes de salvar";
}

type Props = {
  condominios: CondominioComplementoCadastroImportacao[];
  permissaoEditar: boolean;
};

export function ImportacaoComplementoCadastroCondominios({ condominios, permissaoEditar }: Props) {
  const baseId = useId();
  const { toast } = useToast();
  const cadastros = useCadastros();
  const { refetch } = useCadastrosStatus();

  const [buscaConcluida, setBuscaConcluida] = useState(false);
  const [linhas, setLinhas] = useState<Record<number, EstadoLinha>>(() => {
    const inicial: Record<number, EstadoLinha> = {};
    for (const item of condominios) {
      inicial[item.id] = {
        form: formInicial(item),
        sugestao: null,
        salvando: false,
        salvo: false,
      };
    }
    return inicial;
  });

  const ids = useMemo(() => condominios.map((item) => item.id).sort((a, b) => a - b), [condominios]);

  useEffect(() => {
    if (!permissaoEditar || ids.length === 0) {
      setBuscaConcluida(true);
      return;
    }
    let cancelado = false;
    async function buscarSugestoes() {
      try {
        const resposta = await fetch("/api/condominios/sugerir-endereco", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ condominioIds: ids }),
        });
        if (cancelado) return;
        if (!resposta.ok) {
          return;
        }
        const body = (await resposta.json()) as {
          sugestoes?: Record<string, SugestaoEnderecoCondominio | null>;
        };
        if (cancelado) return;
        setLinhas((atual) => {
          const proximo = { ...atual };
          for (const id of ids) {
            const linha = proximo[id];
            if (!linha) continue;
            const sugestao = body.sugestoes?.[String(id)] ?? null;
            proximo[id] = {
              ...linha,
              sugestao,
              form:
                sugestao && sugestaoTemConteudo(sugestao)
                  ? aplicarSugestaoNoForm(linha.form, sugestao)
                  : linha.form,
            };
          }
          return proximo;
        });
      } catch {
        // Falha silenciosa: importação já concluída; operador segue em frente.
      } finally {
        if (!cancelado) setBuscaConcluida(true);
      }
    }
    void buscarSugestoes();
    return () => {
      cancelado = true;
    };
  }, [ids, permissaoEditar]);

  const condominiosComSugestao = useMemo(() => {
    return condominios.filter((item) => {
      const sugestao = linhas[item.id]?.sugestao;
      return sugestao != null && sugestaoTemConteudo(sugestao);
    });
  }, [condominios, linhas]);

  const atualizarCampo = useCallback((condominioId: number, campo: keyof FormularioEndereco, valor: string) => {
    setLinhas((atual) => {
      const linha = atual[condominioId];
      if (!linha) return atual;
      return {
        ...atual,
        [condominioId]: {
          ...linha,
          form: { ...linha.form, [campo]: valor },
          salvo: false,
        },
      };
    });
  }, []);

  async function salvarCondominio(item: CondominioComplementoCadastroImportacao) {
    const linha = linhas[item.id];
    if (!linha || linha.salvando) return;
    const cadastro = cadastros.condominios.find((c) => c.id === item.id);
    if (!cadastro) return;
    const { form } = linha;
    if (!form.cidade.trim() || !form.estado.trim()) {
      toast({ variant: "error", title: "Informe cidade e estado." });
      return;
    }
    setLinhas((atual) => ({
      ...atual,
      [item.id]: { ...atual[item.id]!, salvando: true },
    }));
    try {
      const resposta = await fetch(`/api/condominios/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nome: cadastro.nome,
          identificadorExterno: cadastro.identificadorExterno,
          cnpjCredor: form.cnpjCredor.trim(),
          status: cadastro.status,
          advogados: cadastro.advogados,
          administradora: cadastro.administradora,
          cep: form.cep,
          logradouro: form.logradouro,
          numero: form.numero,
          complemento: form.complemento,
          cidade: form.cidade.trim(),
          estado: form.estado.trim(),
          observacao: cadastro.observacao,
          delinquencyTrackingDays: cadastro.delinquencyTrackingDays,
        }),
      });
      const body = (await resposta.json()) as { error?: string };
      if (!resposta.ok) {
        toast({ variant: "error", title: body.error ?? "Não foi possível salvar o condomínio." });
        return;
      }
      await refetch();
      setLinhas((atual) => ({
        ...atual,
        [item.id]: { ...atual[item.id]!, salvando: false, salvo: true },
      }));
      toast({ variant: "success", title: "Endereço do condomínio atualizado." });
    } catch {
      toast({ variant: "error", title: "Erro de rede ao salvar o condomínio." });
    } finally {
      setLinhas((atual) => ({
        ...atual,
        [item.id]: { ...atual[item.id]!, salvando: false },
      }));
    }
  }

  if (!buscaConcluida || !permissaoEditar || condominiosComSugestao.length === 0) {
    return null;
  }

  return (
    <section className="flex flex-col gap-md rounded-lg border border-border-subtle bg-surface-card p-md shadow-card">
      <div className="flex flex-col gap-xs">
        <h3 className="text-headline-sm text-on-surface">Cadastro do condomínio — conferência</h3>
        <p className="text-body-sm text-on-surface-variant">
          Encontramos endereço e/ou CNPJ que podem completar o cadastro. Confira, ajuste se precisar e salve — a
          importação dos débitos já foi gravada.
        </p>
      </div>

      <ul className="flex flex-col gap-lg">
        {condominiosComSugestao.map((item) => {
          const linha = linhas[item.id]!;
          const sugestao = linha.sugestao!;
          const formId = `${baseId}-${item.id}`;
          return (
            <li key={item.id} className="flex flex-col gap-md rounded-md border border-border-subtle p-md">
              <div className="flex flex-wrap items-start justify-between gap-sm">
                <div>
                  <p className="text-label-lg font-semibold text-on-surface">{item.nome}</p>
                  {item.administradora ? (
                    <p className="text-body-sm text-on-surface-variant">Administradora: {item.administradora}</p>
                  ) : null}
                </div>
                {linha.salvo ? (
                  <Badge variant="success">
                    <span className="inline-flex items-center gap-xs">
                      <Icon icon={CheckCircle2} size="sm" aria-hidden />
                      Salvo
                    </span>
                  </Badge>
                ) : null}
              </div>

              <Alert variant="info" title={rotuloConfianca(sugestao.confianca)}>
                {sugestao.explicacao}
              </Alert>

              <div className="grid gap-md min-[480px]:grid-cols-2">
                <FormField label="Cidade" htmlFor={`${formId}-cidade`}>
                  <Input
                    id={`${formId}-cidade`}
                    icon={MapPin}
                    value={linha.form.cidade}
                    onChange={(event) => atualizarCampo(item.id, "cidade", event.target.value)}
                  />
                </FormField>
                <FormField label="Estado" htmlFor={`${formId}-estado`}>
                  <Select
                    id={`${formId}-estado`}
                    icon={MapPin}
                    value={linha.form.estado}
                    onChange={(event) => atualizarCampo(item.id, "estado", event.target.value)}
                  >
                    <option value="">Selecione</option>
                    {UFS.map((uf) => (
                      <option key={uf} value={uf}>
                        {uf}
                      </option>
                    ))}
                  </Select>
                </FormField>
                <FormField label="CEP" htmlFor={`${formId}-cep`} className="min-[480px]:col-span-1">
                  <Input
                    id={`${formId}-cep`}
                    value={linha.form.cep}
                    onChange={(event) => atualizarCampo(item.id, "cep", event.target.value)}
                  />
                </FormField>
                <FormField label="Logradouro" htmlFor={`${formId}-logradouro`} className="min-[480px]:col-span-2">
                  <Input
                    id={`${formId}-logradouro`}
                    value={linha.form.logradouro}
                    onChange={(event) => atualizarCampo(item.id, "logradouro", event.target.value)}
                  />
                </FormField>
                <FormField
                  label="CNPJ do condomínio (credor)"
                  htmlFor={`${formId}-cnpj-credor`}
                  className="min-[480px]:col-span-2"
                >
                  <Input
                    id={`${formId}-cnpj-credor`}
                    icon={Hash}
                    inputMode="numeric"
                    autoComplete="off"
                    maxLength={18}
                    value={linha.form.cnpjCredor}
                    onChange={(event) =>
                      atualizarCampo(item.id, "cnpjCredor", formatarCnpjInput(event.target.value))
                    }
                  />
                </FormField>
              </div>

              <div className="flex justify-end">
                <Button
                  type="button"
                  variant="secondary"
                  disabled={linha.salvando}
                  onClick={() => void salvarCondominio(item)}
                >
                  <Icon icon={Sparkles} size="sm" className="mr-xs" aria-hidden />
                  {linha.salvando ? "Salvando…" : "Salvar endereço"}
                </Button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}