import {
  chaveComemoracaoHome,
  type ComemoracaoHome,
  type FaseComemoracaoHome,
  type IdComemoracaoHome,
} from "@/shared/lib/comemoracao-home";
import { hojeIsoOperacional } from "@/lib/datetime/fuso-operacional";
import { chatCompletion, openRouterConfigured } from "@/lib/openrouter/client";

const MODELO_COMEMORACAO_HOME = "meta-llama/llama-3.2-3b-instruct:free";

const cacheFrases = new Map<string, FraseComemoracaoHomeResultado>();

const ROTULO_FASE: Record<FaseComemoracaoHome, string> = {
  antecipacao: "vésperas da data (um ou dois dias antes)",
  vespera: "véspera da data",
  dia: "dia da comemoração",
};

const FALLBACK: Record<IdComemoracaoHome, Record<FaseComemoracaoHome, string>> = {
  "ano-novo": {
    antecipacao: "A virada está perto. Boa reta final de ano para você.",
    vespera: "Último dia do ano. Desejamos uma virada leve e um ótimo recomeço.",
    dia: "Feliz Ano Novo! Sucesso na sua operação neste novo ciclo.",
  },
  pascoa: {
    antecipacao: "Feliz Páscoa!",
    vespera: "Amanhã é Páscoa. Um bom descanso para você.",
    dia: "Feliz Páscoa!",
  },
  natal: {
    antecipacao: "Feliz Natal!",
    vespera: "Véspera de Natal. Boas festas para você.",
    dia: "Feliz Natal!",
  },
  "sao-joao": {
    antecipacao: "Feliz São João!",
    vespera: "Amanhã é São João. Boas festas juninas!",
    dia: "Feliz São João!",
  },
  "dia-trabalhador": {
    antecipacao: "Feliz Dia do Trabalhador!",
    vespera: "Amanhã é Dia do Trabalhador. Parabéns a quem faz a operação rodar.",
    dia: "Feliz Dia do Trabalhador!",
  },
  "consciencia-negra": {
    antecipacao: "Dia da Consciência Negra.",
    vespera: "Amanhã é Dia da Consciência Negra. Respeito, memória e dignidade.",
    dia: "Dia da Consciência Negra. Igualdade e reconhecimento.",
  },
};

export function sanitizarFraseComemoracaoHome(text: string): string {
  return text
    .replace(/^["'“”`]+|["'“”`]+$/g, "")
    .replace(/\s*—\s*/g, ". ")
    .replace(/\s*-\s*(?=\S)/g, ", ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 140);
}

function fallbackFrase(comemoracao: ComemoracaoHome): string {
  return FALLBACK[comemoracao.id][comemoracao.fase];
}

async function gerarFraseIa(comemoracao: ComemoracaoHome): Promise<string> {
  const fase = ROTULO_FASE[comemoracao.fase];
  const raw = await chatCompletion(
    [
      {
        role: "system",
        content:
          "Você escreve UMA frase curta em português do Brasil para um painel profissional de cobrança condominial. Tom cordial, sem exageros. Trate o leitor no singular (você); não mencione equipe, time ou colegas. Não use emoji, aspas, hashtags nem travessão longo (—). Máximo 110 caracteres. Responda só com a frase.",
      },
      {
        role: "user",
        content: `Comemoração: ${comemoracao.titulo}. Momento: ${fase}.`,
      },
    ],
    {
      model: MODELO_COMEMORACAO_HOME,
      maxTokens: 80,
      temperature: 0.85,
    },
  );
  const limpa = sanitizarFraseComemoracaoHome(raw);
  if (limpa.length < 12) {
    throw new Error("FRASE_CURTA");
  }
  return limpa;
}

export type FraseComemoracaoHomeResultado = {
  frase: string;
  geradaPorIa: boolean;
};

export async function obterFraseComemoracaoHome(
  comemoracao: ComemoracaoHome,
  isoDia = hojeIsoOperacional(),
): Promise<FraseComemoracaoHomeResultado> {
  const chave = chaveComemoracaoHome(isoDia, comemoracao);
  const emCache = cacheFrases.get(chave);
  if (emCache) {
    return emCache;
  }

  if (openRouterConfigured()) {
    try {
      const frase = await gerarFraseIa(comemoracao);
      const resultado: FraseComemoracaoHomeResultado = { frase, geradaPorIa: true };
      cacheFrases.set(chave, resultado);
      return resultado;
    } catch {
      // fallback abaixo
    }
  }

  const frase = fallbackFrase(comemoracao);
  return { frase, geradaPorIa: false };
}