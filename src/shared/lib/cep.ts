export const CEP_TIMEOUT_MS = 6000;

export type EnderecoCep = {
  logradouro: string;
  /** Bairro (ViaCEP); na minuta entra no cadastro do condomínio como complemento. */
  bairro: string;
  complemento: string;
  cidade: string;
  estado: string;
};

/** Valor de «complemento» do cadastro ao preencher pelo CEP: prioriza bairro. */
export function complementoCadastroDeEnderecoCep(endereco: Pick<EnderecoCep, "bairro" | "complemento">): string {
  const bairro = endereco.bairro.trim();
  if (bairro) return bairro;
  return endereco.complemento.trim();
}

export function digitosCep(valor: string) {
  return valor.replace(/\D/g, "").slice(0, 8);
}

export function formatarCep(valor: string) {
  const digitos = digitosCep(valor);
  if (digitos.length <= 5) return digitos;
  return `${digitos.slice(0, 5)}-${digitos.slice(5)}`;
}

export async function buscarCep(cep: string, signal: AbortSignal): Promise<EnderecoCep> {
  const digitos = digitosCep(cep);
  const response = await fetch(`https://viacep.com.br/ws/${digitos}/json/`, { signal });
  if (!response.ok) {
    throw new Error("Não foi possível consultar o CEP.");
  }

  const data = (await response.json()) as {
    erro?: boolean;
    logradouro?: string;
    bairro?: string;
    complemento?: string;
    localidade?: string;
    uf?: string;
  };

  if (data.erro || !data.localidade || !data.uf) {
    throw new Error("CEP não encontrado.");
  }

  return {
    logradouro: data.logradouro ?? "",
    bairro: data.bairro ?? "",
    complemento: data.complemento ?? "",
    cidade: data.localidade,
    estado: data.uf,
  };
}

/** Consulta ViaCEP no servidor (ex.: enriquecer bairro na geração da minuta). */
export async function buscarCepServidor(cep: string): Promise<EnderecoCep> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), CEP_TIMEOUT_MS);
  try {
    return await buscarCep(cep, controller.signal);
  } finally {
    clearTimeout(timeout);
  }
}

export function cadastroCondominioTemEnderecoParcial(campos: {
  logradouro?: string;
  cep?: string;
  cidade?: string;
}): boolean {
  if (campos.logradouro?.trim()) return true;
  if (campos.cidade?.trim()) return true;
  return digitosCep(campos.cep ?? "").length === 8;
}

/** Salva no campo complemento: valor informado ou bairro do ViaCEP. */
export async function resolverBairroCondominioParaSalvar(complemento: string, cep: string): Promise<string> {
  const informado = complemento.trim();
  if (informado) return informado;
  const digitos = digitosCep(cep);
  if (digitos.length !== 8) return "";
  try {
    const via = await buscarCepServidor(digitos);
    return complementoCadastroDeEnderecoCep(via);
  } catch {
    return "";
  }
}
