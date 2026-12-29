"use client";

import { FileWarning, MapPin } from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import {
  buscarCep,
  CEP_TIMEOUT_MS,
  complementoCadastroDeEnderecoCep,
  digitosCep,
  formatarCep,
} from "@/lib/cep";
import { formatarCnpjInput, formatarCpfCnpjInput } from "@/lib/documento-input";
import { Button } from "@/components/ui/button";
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
import { useCadastrosStatus } from "@/context/cadastros-context";
import { rotuloIdentificacaoUnidade } from "@/shared/lib/fila-helpers";
import {
  formatarDocumentoDevedorMinuta,
  identificadorExternoParaCnpjCredorMinuta,
} from "@/lib/minutas/variaveis";
import { numeroWhatsAppPreferido } from "@/lib/contato-responsavel";
import { digitosTelefone, formatarTelefone } from "@/lib/telefone";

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
      cnpjCredor: string;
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
    contato?: {
      responsavelId: number | null;
      nome: string;
      telefone: string;
      whatsapp: string;
    };
    opcoesMinuta: {
      primeiroVencimento?: string;
      vencimentoBoletoHonorarios?: string;
    };
  };
};

type DestinoComplementoMinuta = "download" | "whatsapp" | "clicksign";

export type AlvoMinutaApi =
  | { tipo: "proposta"; id: number }
  | { tipo: "unidade"; id: number };

function urlComplementarMinuta(alvo: AlvoMinutaApi) {
  return alvo.tipo === "unidade"
    ? `/api/unidades/${alvo.id}/minuta/complementar`
    : `/api/propostas/${alvo.id}/minuta/complementar`;
}

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Formulário no corpo do sheet pai (sem segundo painel lateral). */
  modo?: "sheet" | "inline";
  /** @deprecated Use `alvoMinuta`. */
  propostaId?: number;
  alvoMinuta?: AlvoMinutaApi;
  dadosIniciais: MinutaPendenciasResposta | null;
  /** Abre a seção de WhatsApp/telefone do responsável antes do envio pelo WhatsApp. */
  exigirContatoWhatsapp?: boolean;
  destinoComplemento?: DestinoComplementoMinuta;
  /** Painel da unidade: salvar cadastro sem iniciar download (formato escolhido depois). */
  salvarApenasDados?: boolean;
  onComplementado: (
    opcoes: {
      primeiroVencimento?: string;
      vencimentoBoletoHonorarios?: string;
    },
    contexto?: MinutaPendenciasResposta["contexto"],
  ) => void;
  /** Envia o submit para o rodapé do sheet pai (`form` + botão). */
  rodapeExterno?: boolean;
  formId?: string;
  onRodapeExternoChange?: (estado: {
    formId: string;
    saveLabel: string;
    saveDisabled: boolean;
  } | null) => void;
};

function pendenciaAtiva(pendencias: MinutaVariavelPendenteUi[], chave: string) {
  return pendencias.some((item) => item.chave === chave);
}

function SecaoFormulario({
  titulo,
  compacto = false,
  children,
}: {
  titulo: string;
  compacto?: boolean;
  children: ReactNode;
}) {
  return (
    <section
      className={
        compacto
          ? "flex flex-col gap-sm"
          : "flex flex-col gap-md rounded-lg border border-border-subtle bg-surface-subtle/50 p-md"
      }
    >
      <h3 className="text-label-sm font-medium text-on-surface">{titulo}</h3>
      <div className="flex flex-col gap-sm">{children}</div>
    </section>
  );
}

export function MinutaComplementoSheet({
  open,
  onOpenChange,
  modo = "sheet",
  propostaId,
  alvoMinuta: alvoMinutaProp,
  dadosIniciais,
  exigirContatoWhatsapp = false,
  destinoComplemento = "download",
  salvarApenasDados = false,
  onComplementado,
  rodapeExterno = false,
  formId: formIdProp,
  onRodapeExternoChange,
}: Props) {
  const inline = modo === "inline";
  const formIdFallback = useId();
  const formId = formIdProp ?? formIdFallback;
  const alvoMinuta: AlvoMinutaApi =
    alvoMinutaProp ?? (propostaId != null ? { tipo: "proposta", id: propostaId } : { tipo: "unidade", id: 0 });
  const { toast } = useToast();
  const { cadastros } = useCadastrosStatus();
  const [dados, setDados] = useState<MinutaPendenciasResposta | null>(dadosIniciais);
  const [salvando, setSalvando] = useState(false);

  const [cnpjCredor, setCnpjCredor] = useState("");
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
  const [responsavelTelefone, setResponsavelTelefone] = useState("");
  const [responsavelWhatsapp, setResponsavelWhatsapp] = useState("");
  const [buscandoCep, setBuscandoCep] = useState(false);
  const [cepErro, setCepErro] = useState("");
  const ultimoCepBuscado = useRef("");
  /** Endereço já existente no cadastro — não apaga nem trava campos ao mudar o CEP. */
  const enderecoSalvoNoCadastro = useRef(false);
  const chavePreenchimentoInicialRef = useRef("");

  const preencherFormulario = useCallback((payload: MinutaPendenciasResposta) => {
    const { condominio, responsavel, opcoesMinuta, contato } = payload.contexto;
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
    setCnpjCredor(formatarCnpjInput(condominio.cnpjCredor));
    setLogradouro(condominio.logradouro);
    setNumero(condominio.numero);
    setComplemento(condominio.complemento);
    setCidade(condominio.cidade);
    setEstado(condominio.estado);
    setCep(formatarCep(condominio.cep));
    setDevedorNome(responsavel?.nome ?? "");
    setDevedorDocumento(formatarDocumentoDevedorMinuta(responsavel?.cpfCnpj));
    setPrimeiroVencimento(opcoesMinuta.primeiroVencimento?.slice(0, 10) ?? "");
    setVencimentoBoletoHonorarios(opcoesMinuta.vencimentoBoletoHonorarios?.slice(0, 10) ?? "");
    const telefoneContato = contato?.telefone?.trim() ?? "";
    const whatsappContato = contato?.whatsapp?.trim() ?? "";
    setResponsavelTelefone(telefoneContato ? formatarTelefone(telefoneContato) : "");
    setResponsavelWhatsapp(whatsappContato ? formatarTelefone(whatsappContato) : "");
  }, []);

  const chaveAlvoMinuta = `${alvoMinuta.tipo}:${alvoMinuta.id}`;

  useEffect(() => {
    chavePreenchimentoInicialRef.current = "";
  }, [chaveAlvoMinuta]);

  useEffect(() => {
    if (!dadosIniciais) return;
    if (!inline && !open) return;
    setDados(dadosIniciais);
  }, [open, dadosIniciais, inline]);

  useEffect(() => {
    if (!dadosIniciais) return;
    if (!inline && !open) return;
    if (chavePreenchimentoInicialRef.current === chaveAlvoMinuta) return;
    chavePreenchimentoInicialRef.current = chaveAlvoMinuta;
    preencherFormulario(dadosIniciais);
  }, [chaveAlvoMinuta, open, dadosIniciais, inline, preencherFormulario]);

  const pendencias = dados?.pendencias ?? [];
  const mostraCredorCnpj = pendenciaAtiva(pendencias, "CREDOR_CNPJ");
  const mostraCredorEndereco = pendenciaAtiva(pendencias, "CREDOR_ENDERECO");

  useEffect(() => {
    if ((!inline && !open) || !mostraCredorEndereco) return;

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
        setComplemento((atual) => atual.trim() || complementoCadastroDeEnderecoCep(endereco));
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
  }, [cep, inline, mostraCredorEndereco, open]);

  const camposEnderecoDesabilitados = buscandoCep;
  const precisaVincularResponsavel = exigirContatoWhatsapp && !dados?.contexto.responsavelId;
  const mostraDevedorNoContato = precisaVincularResponsavel;
  const mostraDevedor =
    pendenciaAtiva(pendencias, "DEVEDOR_NOME") || pendenciaAtiva(pendencias, "DEVEDOR_DOCUMENTO");
  const mostraContatoWhatsapp = exigirContatoWhatsapp;
  const unidadeCadastro = dados?.contexto.unidadeId
    ? cadastros.unidades.find((item) => item.id === dados.contexto.unidadeId)
    : undefined;
  const rotuloUnidade = unidadeCadastro
    ? rotuloIdentificacaoUnidade(unidadeCadastro.identificacao, unidadeCadastro.bloco, { separador: " - " })
    : "—";
  const nomeResponsavelExibicao =
    dados?.contexto.contato?.nome?.trim() ||
    dados?.contexto.responsavel?.nome?.trim() ||
    devedorNome.trim() ||
    "";
  const documentoResponsavelExibicao = dados?.contexto.responsavel?.cpfCnpj?.trim()
    ? formatarCpfCnpjInput(
        identificadorExternoParaCnpjCredorMinuta(dados.contexto.responsavel.cpfCnpj),
      )
    : devedorDocumento.trim();
  const mostraPrimeiroVencimento = pendenciaAtiva(pendencias, "PRIMEIRO_VENCIMENTO");
  const mostraVencimentoHonorarios = pendenciaAtiva(pendencias, "VENCIMENTO_BOLETO_HONORARIOS");
  const mostraSecaoCredor = mostraCredorCnpj || mostraCredorEndereco;
  const mostraSecaoDatas = mostraPrimeiroVencimento || mostraVencimentoHonorarios;
  const temCamposEditaveisNoSheet =
    mostraSecaoCredor || mostraDevedor || mostraDevedorNoContato || mostraSecaoDatas || mostraContatoWhatsapp;
  const rotuloSalvar =
    destinoComplemento === "whatsapp"
      ? salvando
        ? "Salvando…"
        : "Salvar e enviar por WhatsApp"
      : salvando
        ? "Salvando…"
        : salvarApenasDados
          ? "Salvar"
          : "Salvar e baixar";
  const salvarDesabilitado = salvando || (pendencias.length > 0 && !temCamposEditaveisNoSheet);

  useEffect(() => {
    if (!inline || !rodapeExterno || !onRodapeExternoChange) return;
    onRodapeExternoChange({
      formId,
      saveLabel: rotuloSalvar,
      saveDisabled: salvarDesabilitado,
    });
  }, [formId, inline, onRodapeExternoChange, rodapeExterno, rotuloSalvar, salvarDesabilitado]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!dados) return;
    if (mostraCredorEndereco && logradouro.trim() && !complemento.trim()) {
      toast({
        variant: "error",
        title: "Termo",
        description: "Informe o bairro do condomínio. Se o CEP não trouxe, preencha manualmente.",
      });
      return;
    }
    if (
      mostraContatoWhatsapp &&
      digitosTelefone(
        numeroWhatsAppPreferido({
          responsavelId: null,
          nome: "",
          email: "",
          telefone: responsavelTelefone,
          whatsapp: responsavelWhatsapp,
        }),
      ).length < 10
    ) {
      toast({
        variant: "error",
        title: "WhatsApp",
        description: "Informe o WhatsApp ou telefone com DDD do responsável.",
      });
      return;
    }
    setSalvando(true);
    try {
      const body: Record<string, unknown> = {};
      if (mostraCredorCnpj || mostraCredorEndereco) {
        body.condominio = {
          ...(mostraCredorCnpj ? { cnpjCredor: cnpjCredor.trim() } : {}),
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
      if (mostraDevedor || mostraDevedorNoContato || mostraContatoWhatsapp) {
        body.responsavel = {
          responsavelId: dados.contexto.responsavelId,
          ...(mostraDevedor || mostraDevedorNoContato
            ? { nome: devedorNome.trim(), cpfCnpj: devedorDocumento.trim() }
            : {}),
          ...(mostraContatoWhatsapp
            ? { telefone: responsavelTelefone.trim(), whatsapp: responsavelWhatsapp.trim() }
            : {}),
        };
      }
      if (mostraPrimeiroVencimento && primeiroVencimento.trim()) {
        body.primeiroVencimento = primeiroVencimento.trim();
      }
      if (mostraVencimentoHonorarios && vencimentoBoletoHonorarios.trim()) {
        body.vencimentoBoletoHonorarios = vencimentoBoletoHonorarios.trim();
      }

      const res = await fetch(urlComplementarMinuta(alvoMinuta), {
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
        onComplementado(opcoes, payload.contexto);
        if (!salvarApenasDados) {
          onOpenChange(false);
          toast({
            variant: "success",
            title: "Dados do termo",
            description:
              destinoComplemento === "whatsapp"
                ? "Contato salvo. A minuta será gerada e o WhatsApp abrirá em seguida."
                : "Informações salvas. O download será iniciado em seguida.",
          });
        }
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

  const tituloComplemento =
    exigirContatoWhatsapp && pendencias.length === 0
      ? "Contato do responsável"
      : "Dados faltando no termo";
  const descricaoComplemento =
    exigirContatoWhatsapp && pendencias.length === 0
      ? nomeResponsavelExibicao
        ? `${nomeResponsavelExibicao} — ${rotuloUnidade} · ${dados?.contexto.condominioNome ?? "condomínio"}. Informe WhatsApp ou telefone com DDD.`
        : "Cadastre o responsável e o WhatsApp ou telefone com DDD para enviar a minuta."
      : dados?.contexto.condominioNome
        ? `Complete o cadastro antes de baixar a minuta — ${dados.contexto.condominioNome}.`
        : "Informe os campos em branco ou provisórios (IMPORT-) antes de baixar a minuta.";

  const corpoFormulario = (
    <SheetForm
      id={inline ? formId : undefined}
      className={inline ? "flex flex-col gap-md" : undefined}
      onSubmit={(event) => void handleSubmit(event)}
    >
      <SheetBody className={inline ? "flex flex-col gap-lg !p-0" : "flex flex-col gap-md"}>
            {mostraSecaoCredor ? (
              <SecaoFormulario titulo="Condomínio (credor)" compacto={inline}>
                {mostraCredorCnpj ? (
                  <FormField label="CNPJ do condomínio (credor)" required>
                    <Input
                      value={cnpjCredor}
                      onChange={(event) => setCnpjCredor(formatarCnpjInput(event.target.value))}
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
                    <FormField label="Bairro">
                      <Input
                        value={complemento}
                        disabled={camposEnderecoDesabilitados}
                        placeholder="Ex.: Papagaio"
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

            {mostraContatoWhatsapp ? (
              <SecaoFormulario titulo="Contato (WhatsApp)" compacto={inline}>
                <div className="flex flex-col gap-xs rounded-md border border-border-subtle/80 bg-surface-card px-sm py-sm">
                  <p className="text-label-sm uppercase tracking-wide text-on-surface-variant">
                    Condômino
                  </p>
                  <p className="text-body-md font-semibold text-on-surface">
                    {nomeResponsavelExibicao || "Responsável sem nome no cadastro"}
                  </p>
                  <dl className="mt-xs grid gap-xs text-body-sm text-on-surface-variant">
                    <div className="flex flex-wrap gap-x-xs">
                      <dt className="font-medium text-on-surface">Condomínio</dt>
                      <dd>{dados?.contexto.condominioNome?.trim() || "—"}</dd>
                    </div>
                    <div className="flex flex-wrap gap-x-xs">
                      <dt className="font-medium text-on-surface">Unidade</dt>
                      <dd>{rotuloUnidade}</dd>
                    </div>
                    {documentoResponsavelExibicao && !mostraDevedorNoContato ? (
                      <div className="flex flex-wrap gap-x-xs">
                        <dt className="font-medium text-on-surface">CPF/CNPJ</dt>
                        <dd>{documentoResponsavelExibicao}</dd>
                      </div>
                    ) : null}
                  </dl>
                </div>

                {mostraDevedorNoContato ? (
                  <>
                    <FormField label="Nome do responsável" required>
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
                  </>
                ) : null}

                <FormField label="WhatsApp" required>
                  <Input
                    value={responsavelWhatsapp}
                    inputMode="tel"
                    autoComplete="tel"
                    placeholder="(00) 00000-0000"
                    onChange={(event) => setResponsavelWhatsapp(formatarTelefone(event.target.value))}
                  />
                </FormField>
                <FormField label="Telefone" description="Use se não houver WhatsApp separado.">
                  <Input
                    value={responsavelTelefone}
                    inputMode="tel"
                    autoComplete="tel"
                    placeholder="(00) 0000-0000"
                    onChange={(event) => setResponsavelTelefone(formatarTelefone(event.target.value))}
                  />
                </FormField>
              </SecaoFormulario>
            ) : null}

            {mostraDevedor ? (
              <SecaoFormulario titulo="Devedor(a)" compacto={inline}>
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
              <SecaoFormulario titulo="Datas do termo" compacto={inline}>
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

            {pendencias.length > 0 && !temCamposEditaveisNoSheet ? (
              <p className="text-body-sm text-on-surface-variant" role="status">
                Nenhum campo pode ser alterado nesta tela. Ajuste os dados indicados acima no cadastro ou na
                proposta e tente baixar novamente.
              </p>
            ) : null}
      </SheetBody>

      {inline ? (
        rodapeExterno ? null : (
          <div className="flex justify-end pt-xs">
            <Button type="submit" disabled={salvarDesabilitado}>
              {rotuloSalvar}
            </Button>
          </div>
        )
      ) : (
        <SheetFooterForm
          onClose={() => onOpenChange(false)}
          saveLabel={rotuloSalvar}
          saveDisabled={salvarDesabilitado}
        />
      )}
    </SheetForm>
  );

  if (inline) {
    return corpoFormulario;
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent size="default">
        <SheetHeader>
          <SheetHeaderLead>
            <SheetHeaderIcon>
              <Icon icon={FileWarning} size="md" />
            </SheetHeaderIcon>
            <SheetHeaderText className="!gap-0.5">
              <SheetTitle className="leading-tight">{tituloComplemento}</SheetTitle>
              <SheetDescription className="!mt-0 leading-snug">{descricaoComplemento}</SheetDescription>
            </SheetHeaderText>
          </SheetHeaderLead>
          <SheetClose />
        </SheetHeader>
        {corpoFormulario}
      </SheetContent>
    </Sheet>
  );
}