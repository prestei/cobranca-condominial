import { chatCompletion, openRouterConfigured } from "@/lib/openrouter/client";
import {
  buscarEnderecoCondominioGooglePlaces,
  type EnderecoGooglePlacesCondominio,
} from "@/lib/importacoes/inadimplencia/google-places-endereco-condominio";
import type {
  ConfiancaSugestaoEnderecoCondominio,
  SugestaoEnderecoCondominio,
} from "@/shared/types/import-condominio-complemento-cadastro";

export type EntradaSugestaoEnderecoCondominio = {
  nome: string;
  administradora?: string;
};

function extrairJsonRespostaIa(texto: string): unknown {
  const trimmed = texto.trim();
  const fence = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const bruto = fence ? fence[1]!.trim() : trimmed;
  return JSON.parse(bruto);
}

function normalizarUf(raw: string): string {
  const uf = raw.trim().toUpperCase();
  return /^[A-Z]{2}$/.test(uf) ? uf : "";
}

function normalizarCnpjCredor(raw: string): string {
  const digitos = raw.replace(/\D/g, "");
  return digitos.length === 14 ? digitos : "";
}

function normalizarConfianca(raw: unknown): ConfiancaSugestaoEnderecoCondominio {
  const valor = String(raw ?? "").toLowerCase();
  if (valor === "alta" || valor === "media" || valor === "baixa") return valor;
  return "baixa";
}

function normalizarSugestao(raw: unknown, fallbackExplicacao: string): SugestaoEnderecoCondominio | null {
  if (!raw || typeof raw !== "object") return null;
  const registro = raw as Record<string, unknown>;
  const cidade = typeof registro.cidade === "string" ? registro.cidade.trim() : "";
  const estado = normalizarUf(typeof registro.estado === "string" ? registro.estado : "");
  const logradouro = typeof registro.logradouro === "string" ? registro.logradouro.trim() : "";
  const cep = typeof registro.cep === "string" ? registro.cep.replace(/\D/g, "").slice(0, 8) : "";
  const complemento = typeof registro.complemento === "string" ? registro.complemento.trim() : "";
  const cnpjBruto =
    typeof registro.cnpjCredor === "string"
      ? registro.cnpjCredor
      : typeof registro.cnpj === "string"
        ? registro.cnpj
        : "";
  const cnpjCredor = normalizarCnpjCredor(cnpjBruto);
  const explicacao =
    typeof registro.explicacao === "string" && registro.explicacao.trim()
      ? registro.explicacao.trim()
      : fallbackExplicacao;
  if (!cidade && !estado && !logradouro && !cep && !cnpjCredor) return null;
  return {
    cidade,
    estado,
    logradouro,
    cep,
    complemento,
    cnpjCredor,
    confianca: normalizarConfianca(registro.confianca),
    explicacao,
  };
}

const INSTRUCAO_SISTEMA = `Você ajuda a complementar cadastro de condomínios residenciais no Brasil.
Com base no nome do empreendimento (e administradora, se informada), sugira quando possível: cidade/UF, logradouro, CEP e CNPJ do condomínio edilício (credor).
O campo cnpjCredor deve ter exatamente 14 dígitos numéricos válidos — NUNCA invente ou “adivinhe” dígitos; deixe "" se não tiver certeza.
NÃO invente endereço completo sem indício claro no nome (ex.: bairro ou cidade no próprio nome).
Se não souber com segurança, deixe campos vazios e confianca "baixa".
Responda SOMENTE JSON válido (sem markdown):
{
  "cidade": string,
  "estado": "UF" (2 letras) ou "",
  "logradouro": string,
  "cep": string (somente dígitos ou vazio),
  "complemento": string,
  "cnpjCredor": string (14 dígitos ou vazio),
  "confianca": "alta" | "media" | "baixa",
  "explicacao": string (1 frase em português para o operador)
}`;

function mesclarSugestaoGoogleMapsComIa(
  maps: EnderecoGooglePlacesCondominio | null,
  ia: SugestaoEnderecoCondominio | null,
): SugestaoEnderecoCondominio | null {
  if (!maps && !ia) return null;
  if (maps && !ia) {
    return {
      cidade: maps.cidade,
      estado: maps.estado,
      cep: maps.cep,
      logradouro: maps.logradouro,
      complemento: maps.complemento,
      cnpjCredor: "",
      confianca: "media",
      explicacao: maps.explicacao,
    };
  }
  if (!maps && ia) return ia;

  const partesExplicacao = [maps!.explicacao];
  if (ia!.cnpjCredor.replace(/\D/g, "").length === 14) {
    partesExplicacao.push("CNPJ sugerido pelo assistente — confira na convenção ou documentos do condomínio.");
  }

  return {
    cidade: maps!.cidade || ia!.cidade,
    estado: maps!.estado || ia!.estado,
    cep: maps!.cep || ia!.cep,
    logradouro: maps!.logradouro || ia!.logradouro,
    complemento: maps!.complemento || ia!.complemento,
    cnpjCredor: ia!.cnpjCredor,
    confianca: maps!.cidade.trim() ? "media" : ia!.confianca,
    explicacao: partesExplicacao.join(" "),
  };
}

/** Google Maps (endereço) + assistente (CNPJ e lacunas). Falhas silenciosas para o cliente. */
export async function sugerirComplementoCadastroCondominio(
  entrada: EntradaSugestaoEnderecoCondominio,
): Promise<SugestaoEnderecoCondominio | null> {
  const nome = entrada.nome.trim();
  if (!nome) return null;

  const [maps, ia] = await Promise.all([
    buscarEnderecoCondominioGooglePlaces(nome).catch(() => null),
    sugerirEnderecoCondominioIa(entrada).catch(() => null),
  ]);
  return mesclarSugestaoGoogleMapsComIa(maps, ia);
}

export async function sugerirEnderecoCondominioIa(
  entrada: EntradaSugestaoEnderecoCondominio,
): Promise<SugestaoEnderecoCondominio | null> {
  const nome = entrada.nome.trim();
  if (!nome) return null;
  if (!openRouterConfigured()) return null;

  const administradora = entrada.administradora?.trim();
  const resposta = await chatCompletion(
    [
      { role: "system", content: INSTRUCAO_SISTEMA },
      {
        role: "user",
        content: `Nome do condomínio: ${nome}${administradora ? `\nAdministradora no cadastro: ${administradora}` : ""}`,
      },
    ],
    { maxTokens: 480, temperature: 0.15 },
  );

  try {
    return normalizarSugestao(extrairJsonRespostaIa(resposta), "Sugestão gerada pelo assistente a partir do nome.");
  } catch {
    return null;
  }
}

export async function sugerirEnderecoCondominiosEmLote(
  entradas: Array<EntradaSugestaoEnderecoCondominio & { id: number }>,
): Promise<Map<number, SugestaoEnderecoCondominio | null>> {
  const resultado = new Map<number, SugestaoEnderecoCondominio | null>();
  for (const item of entradas) {
    try {
      const sugestao = await sugerirComplementoCadastroCondominio(item);
      resultado.set(item.id, sugestao);
    } catch {
      resultado.set(item.id, null);
    }
  }
  return resultado;
}