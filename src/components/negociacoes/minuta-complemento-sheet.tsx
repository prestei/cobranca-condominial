"use client";

import { FileWarning, MapPin } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { buscarCep, CEP_TIMEOUT_MS, digitosCep, formatarCep } from "@/lib/cep";
import { formatarCnpjInput, formatarCpfCnpjInput } from "@/lib/documento-input";
import { DateInput } from "@/components/ui/date-input";
import { FormField, Input } from "@/components/ui/input";
import { Icon } from "@/components/ui/icon";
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
  SheetHelpText,
  SheetTitle,
} from "@/components/ui/sheet";
import { useToast } from "@/components/ui/toast";
import { identificadorExternoParaCnpjCredorMinuta } from "@/lib/minutas/pendencias-variaveis";

export type MinutaVariavelPendenteUi = {
  chave: string;
  rotulo: string;
  valorAtual: string;
  editavel: boolean;
  orientacao?: string;
};

export type MinutaPendenciasResposta = {
  pendencias: MinutaVariavelPendenteUi[];
  contexto: {
    condominioId: number;
    condominioNome: string;
    unidadeId: number;
    responsavelId: number | null;
    condominio: {
      identificadorExterno: string;
      logradouro: string;
      numero: string;
      complemento: string;
      cidade: string;
      estado: string;
      cep: string;
    };
    responsavel: {
      nome: string;
      cpfCnpj: string;
      endereco: string;
    } | null;
    opcoesMinuta: {
      primeiroVencimento?: string;
      vencimentoBoletoHonorarios?: string;
    };
  };
};

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  propostaId: number;
  dadosIniciais: MinutaPendenciasResposta | null;
  onComplementado: (opcoes: {
    primeiroVencimento?: string;
    vencimentoBoletoHonorarios?: string;
  }) => void;
};

function pendenciaAtiva(pendencias: MinutaVariavelPendenteUi[], chave: string) {
  return pendencias.some((item) => item.chave === chave);
}

const secaoFormularioClass =
  "flex flex-col gap-md rounded-lg border border-border-subtle bg-surface-subtle/50 p-md";

function SecaoFormulario({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section className={secaoFormularioClass}>
      <h3 className="text-label-sm font-medium text-on-surface">{titulo}</h3>
      <div className="flex flex-col gap-sm">{children}</div>
    </section>
  );
}

export function MinutaComplementoSheet({
  open,
  onOpenChange,
  propostaId,
  dadosIniciais,
  onComplementado,
}: Props) {
  const { toast } = useToast();
  const [dados, setDados] = useState<MinutaPendenciasResposta | null>(dadosIniciais);
  const [salvando, setSalvando] = useState(false);

  const [identificadorExterno, setIdentificadorExterno] = useState("");
  const [logradouro, setLogradouro] = useState("");
  const [numero, setNumero] = useState("");
  const [complemento, setComplemento] = useState("");
  const [cidade, setCidade] = useState("");
  const [estado, setEstado] = useState("");
  const [cep, setCep] = useState("");
  const [devedorNome, setDevedorNome] = useState("");
  const [devedorDocumento, setDevedorDocumento] = useState("");
  const [primeiroVencimento, setPrimeiroVencimento] = useState("");
  const [vencimentoBoletoHonorarios, setVencimentoBoletoHonorarios] = useState("");
  const [buscandoCep, setBuscandoCep] = useState(false);
  const [cepErro, setCepErro] = useState("");
  const ultimoCepBuscado = useRef("");
  /** Endereço já existente no cadastro — não apaga nem trava campos ao mudar o CEP. */
  const enderecoSalvoNoCadastro = useRef(false);

  const preencherFormulario = useCallback((payload: MinutaPendenciasResposta) => {
    const { condominio, responsavel, opcoesMinuta } = payload.contexto;
    const digitos = digitosCep(condominio.cep);
    const enderecoJaInformado = Boolean(
      condominio.logradouro.trim() ||
        condominio.cidade.trim() ||
        condominio.estado.trim() ||
        condominio.numero.trim() ||
        condominio.complemento.trim(),
    );
    enderecoSalvoNoCadastro.current = enderecoJaInformado;
    ultimoCepBuscado.current = enderecoJaInformado && digitos.length === 8 ? digitos : "";
    setBuscandoCep(false);
    setCepErro("");
    setIdentificadorExterno(formatarCnpjInput(condominio.identificadorExterno));
    setLogradouro(condominio.logradouro);
    setNumero(condominio.numero);
    setComplemento(condominio.complemento);
    setCidade(condominio.cidade);
    setEstado(condominio.estado);
    setCep(formatarCep(condominio.cep));
    setDevedorNome(responsavel?.nome ?? "");
    setDevedorDocumento(formatarCpfCnpjInput(identificadorExternoParaCnpjCredorMinuta(responsavel?.cpfCnpj)));
    setPrimeiroVencimento(opcoesMinuta.primeiroVencimento?.slice(0, 10) ?? "");
    setVencimentoBoletoHonorarios(opcoesMinuta.vencimentoBoletoHonorarios?.slice(0, 10) ?? "");
  }, []);

  useEffect(() => {
    if (!open || !dadosIniciais) return;
    setDados(dadosIniciais);
    preencherFormulario(dadosIniciais);
  }, [open, dadosIniciais, preencherFormulario]);

  const pendencias = dados?.pendencias ?? [];
  const mostraCredorCnpj = pendenciaAtiva(pendencias, "CREDOR_CNPJ");
  const mostraCredorEndereco = pendenciaAtiva(pendencias, "CREDOR_ENDERECO");

  useEffect(() => {
    if (!open || !mostraCredorEndereco) return;

    const digitos = digitosCep(cep);
    const editando = enderecoSalvoNoCadastro.current;
    if (digitos.length !== 8) {
      if (ultimoCepBuscado.current !== "") {
        ultimoCepBuscado.current = "";
        setBuscandoCep(false);
        setCepErro("");
        if (!editando) {
          setLogradouro("");
          setComplemento("");
          setCidade("");
          setEstado("");
        }
      }
      return;
    }

    if (digitos === ultimoCepBuscado.current) return;

    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), CEP_TIMEOUT_MS);
    let ativo = true;
    setBuscandoCep(true);
    setCepErro("");

    buscarCep(digitos, controller.signal)
      .then((endereco) => {
        if (!ativo) return;
        ultimoCepBuscado.current = digitos;
        setLogradouro(endereco.logradouro);
        setComplemento((atual) => atual.trim() || endereco.complemento);
        setCidade(endereco.cidade);
        setEstado(endereco.estado);
      })
      .catch((error: unknown) => {
        if (!ativo) return;
        const abortou = error instanceof DOMException && error.name === "AbortError";
        setCepErro(
          abortou
            ? "A consulta do CEP excedeu 6 segundos."
            : error instanceof Error && error.message === "CEP não encontrado."
              ? error.message
              : "Não foi possível consultar o CEP.",
        );
      })
      .finally(() => {
        if (!ativo) return;
        window.clearTimeout(timeout);
        setBuscandoCep(false);
      });

    return () => {
      ativo = false;
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [cep, mostraCredorEndereco, open]);

  const camposEnderecoDesabilitados = buscandoCep;
  const mostraDevedor =
    pendenciaAtiva(pendencias, "DEVEDOR_NOME") || pendenciaAtiva(pendencias, "DEVEDOR_DOCUMENTO");
  const mostraPrimeiroVencimento = pendenciaAtiva(pendencias, "PRIMEIRO_VENCIMENTO");
  const mostraVencimentoHonorarios = pendenciaAtiva(pendencias, "VENCIMENTO_BOLETO_HONORARIOS");
  const mostraSecaoCredor = mostraCredorCnpj || mostraCredorEndereco;
  const mostraSecaoDatas = mostraPrimeiroVencimento || mostraVencimentoHonorarios;
  const pendenciasSomenteLeitura = pendencias.filter((item) => !item.editavel);
  const temCamposEditaveisNoSheet = mostraSecaoCredor || mostraDevedor || mostraSecaoDatas;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!dados) return;
    setSalvando(true);
    try {
      const body: Record<string, unknown> = {};
      if (mostraCredorCnpj || mostraCredorEndereco) {
        body.condominio = {
          ...(mostraCredorCnpj ? { identificadorExterno: identificadorExterno.trim() } : {}),
          ...(mostraCredorEndereco
            ? {
                logradouro: logradouro.trim(),
                numero: numero.trim(),
                complemento: complemento.trim(),
                cidade: cidade.trim(),
                estado: estado.trim(),
                cep: cep.trim(),
              }
            : {}),
        };
      }
      if (mostraDevedor) {
        body.responsavel = {
          responsavelId: dados.contexto.responsavelId,
          nome: devedorNome.trim(),
          cpfCnpj: devedorDocumento.trim(),
        };
      }
      if (mostraPrimeiroVencimento && primeiroVencimento.trim()) {
        body.primeiroVencimento = primeiroVencimento.trim();
      }
      if (mostraVencimentoHonorarios && vencimentoBoletoHonorarios.trim()) {
        body.vencimentoBoletoHonorarios = vencimentoBoletoHonorarios.trim();
      }

      const res = await fetch(`/api/propostas/${propostaId}/minuta/complementar`, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const payload = (await res.json()) as MinutaPendenciasResposta & { error?: string };
      if (!res.ok) throw new Error(payload.error ?? "Não foi possível salvar.");

      setDados(payload);
      preencherFormulario(payload);

      const opcoes = {
        primeiroVencimento: payload.contexto.opcoesMinuta.primeiroVencimento,
        vencimentoBoletoHonorarios: payload.contexto.opcoesMinuta.vencimentoBoletoHonorarios,
      };

      if (payload.pendencias.length === 0) {
        onComplementado(opcoes);
        onOpenChange(false);
        toast({
          variant: "success",
          title: "Dados do termo",
          description: "Informações salvas. O download será iniciado em seguida.",
        });
        return;
      }

      toast({
        variant: "info",
        title: "Ainda faltam dados",
        description: "Revise os itens pendentes abaixo e tente novamente.",
      });
    } catch (error) {
      toast({
        variant: "error",
        title: "Termo",
        description: error instanceof Error ? error.message : "Não foi possível salvar.",
      });
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent size="default">
        <SheetHeader>
          <SheetHeaderLead>
            <SheetHeaderIcon>
              <Icon icon={FileWarning} size="md" />
            </SheetHeaderIcon>
            <SheetHeaderText>
              <SheetTitle>Dados faltando no termo</SheetTitle>
              <SheetDescription>
                {dados?.contexto.condominioNome
                  ? `Complete o cadastro antes de baixar a minuta — ${dados.contexto.condominioNome}.`
                  : "Informe os campos em branco ou provisórios (IMPORT-) antes de baixar a minuta."}
              </SheetDescription>
            </SheetHeaderText>
          </SheetHeaderLead>
          <SheetClose />
        </SheetHeader>

        <SheetForm onSubmit={(event) => void handleSubmit(event)}>
          <SheetBody className="flex flex-col gap-md">
            {mostraSecaoCredor ? (
              <SecaoFormulario titulo="Condomínio (credor)">
                {mostraCredorCnpj ? (
                  <FormField label="CNPJ do condomínio (credor)" required>
                    <Input
                      value={identificadorExterno}
                      onChange={(event) => setIdentificadorExterno(formatarCnpjInput(event.target.value))}
                      inputMode="numeric"
                      autoComplete="off"
                      maxLength={18}
                      placeholder="00.000.000/0000-00"
                    />
                  </FormField>
                ) : null}

                {mostraCredorEndereco ? (
                  <div
                    className={[
                      "flex flex-col gap-sm",
                      mostraCredorCnpj ? "border-t border-border-subtle/60 pt-sm" : "",
                    ].join(" ")}
                  >
                    <p className="text-body-sm font-medium text-on-surface-variant">
                      Endereço do condomínio
                    </p>
                    <FormField label="CEP" error={cepErro}>
                      <Input
                        icon={MapPin}
                        inputMode="numeric"
                        autoComplete="postal-code"
                        maxLength={9}
                        placeholder="00000-000"
                        value={cep}
                        invalid={Boolean(cepErro)}
                        onChange={(event) => setCep(formatarCep(event.target.value))}
                      />
                    </FormField>
                    {buscandoCep ? <SheetHelpText>Buscando CEP…</SheetHelpText> : null}
                    {cepErro ? (
                      <SheetHelpText>Preencha logradouro, cidade e UF manualmente.</SheetHelpText>
                    ) : null}
                    <div className="grid grid-cols-[minmax(0,1fr)_6.5rem] gap-md">
                      <FormField label="Logradouro">
                        <Input
                          icon={MapPin}
                          value={logradouro}
                          disabled={camposEnderecoDesabilitados}
                          onChange={(event) => setLogradouro(event.target.value)}
                        />
                      </FormField>
                      <FormField label="Número">
                        <Input
                          value={numero}
                          disabled={camposEnderecoDesabilitados}
                          onChange={(event) => setNumero(event.target.value)}
                        />
                      </FormField>
                    </div>
                    <FormField label="Complemento">
                      <Input
                        value={complemento}
                        disabled={camposEnderecoDesabilitados}
                        onChange={(event) => setComplemento(event.target.value)}
                      />
                    </FormField>
                    <div className="grid grid-cols-[minmax(0,1fr)_5rem] gap-md">
                      <FormField label="Cidade">
                        <Input
                          value={cidade}
                          disabled={camposEnderecoDesabilitados}
                          onChange={(event) => setCidade(event.target.value)}
                        />
                      </FormField>
                      <FormField label="UF">
                        <Input
                          value={estado}
                          disabled={camposEnderecoDesabilitados}
                          maxLength={2}
                          onChange={(event) => setEstado(event.target.value.toUpperCase())}
                        />
                      </FormField>
                    </div>
                  </div>
                ) : null}
              </SecaoFormulario>
            ) : null}

            {mostraDevedor ? (
              <SecaoFormulario titulo="Devedor(a)">
                <FormField label="Nome" required>
                  <Input value={devedorNome} onChange={(event) => setDevedorNome(event.target.value)} />
                </FormField>
                <FormField label="CPF/CNPJ" required>
                  <Input
                    value={devedorDocumento}
                    onChange={(event) => setDevedorDocumento(formatarCpfCnpjInput(event.target.value))}
                    placeholder="000.000.000-00 ou 00.000.000/0000-00"
                    inputMode="numeric"
                    autoComplete="off"
                    maxLength={18}
                  />
                </FormField>
              </SecaoFormulario>
            ) : null}

            {mostraSecaoDatas ? (
              <SecaoFormulario titulo="Datas do termo">
                {mostraPrimeiroVencimento ? (
                  <FormField label="1º vencimento do cronograma" required>
                    <DateInput value={primeiroVencimento} onChange={setPrimeiroVencimento} />
                  </FormField>
                ) : null}
                {mostraVencimentoHonorarios ? (
                  <FormField label="Vencimento do boleto de honorários" required>
                    <DateInput value={vencimentoBoletoHonorarios} onChange={setVencimentoBoletoHonorarios} />
                  </FormField>
                ) : null}
              </SecaoFormulario>
            ) : null}

            {pendenciasSomenteLeitura.length > 0 ? (
              <SecaoFormulario titulo="Ajuste fora desta tela">
                <p className="text-body-sm text-on-surface-variant">
                  Os itens abaixo não podem ser preenchidos aqui. Corrija no cadastro ou na proposta e tente
                  baixar de novo.
                </p>
                <ul className="flex flex-col gap-sm">
                  {pendenciasSomenteLeitura.map((item) => (
                    <li
                      key={item.chave}
                      className="rounded-md border border-border-subtle bg-surface-card px-sm py-xs text-body-sm"
                    >
                      <p className="font-medium text-on-surface">{item.rotulo}</p>
                      {item.orientacao ? (
                        <p className="mt-xs text-on-surface-variant">{item.orientacao}</p>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </SecaoFormulario>
            ) : null}

            {pendencias.length > 0 && !temCamposEditaveisNoSheet && pendenciasSomenteLeitura.length === 0 ? (
              <p className="text-body-sm text-on-surface-variant" role="status">
                Há pendências no termo, mas nenhum campo disponível nesta tela. Feche e atualize os dados da
                proposta.
              </p>
            ) : null}
          </SheetBody>

          <SheetFooterForm
            onClose={() => onOpenChange(false)}
            saveLabel={salvando ? "Salvando…" : "Salvar e baixar"}
            saveDisabled={salvando || (pendencias.length > 0 && !temCamposEditaveisNoSheet)}
          />
        </SheetForm>
      </SheetContent>
    </Sheet>
  );
}