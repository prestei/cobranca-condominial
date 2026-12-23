import { chatCompletion, openRouterConfigured, resolveAssistenteModel } from "@/lib/openrouter/client";
import {
  ESTILOS_UNIDADE_COMPOSICAO_IA,
  normalizarPerfilLayoutInadimplenciaIa,
  PAGINAS_AMOSTRA_IA_PADRAO,
  type PerfilLayoutInadimplenciaIa,
} from "@/lib/importacoes/inadimplencia/perfil-layout-inadimplencia-ia";
import { extrairTextoAmostraInicioPdf } from "@/lib/importacoes/inadimplencia/extrair-texto-pdf";

function extrairJsonRespostaIa(texto: string): unknown {
  const trimmed = texto.trim();
  const fence = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const bruto = fence ? fence[1].trim() : trimmed;
  return JSON.parse(bruto);
}

const INSTRUCAO_SISTEMA = `Você classifica o FORMATO de relatórios de inadimplência condominial em PDF.
Analise apenas a amostra (início do documento). NÃO liste unidades, linhas, valores, nomes nem JSON bloco a bloco.
NÃO invente regex. Responda SOMENTE JSON válido (sem markdown):
{
  "familia": "composicao" | "gestao",
  "estilosUnidade": [<estilos em ordem de prioridade>],
  "responsavelNaLinhaSeguinte": boolean,
  "indiciosColunaCod": true | false | null
}

familia:
- "composicao": tabela com Venc./Comp./Descrição/Valor/Juros/Multa (Superlógica, W002C, inadimplência com composição).
- "gestao": layout Gestão Condominial / UNIDADES INADIMPLENTES / Unidade: MB-0102.

estilosUnidade (somente se familia=composicao; use os ids exatos):
${ESTILOS_UNIDADE_COMPOSICAO_IA.map((item) => `- "${item}"`).join("\n")}

responsavelNaLinhaSeguinte: true se o nome do responsável costuma vir na linha logo abaixo do código da unidade.
indiciosColunaCod: true/false se a tabela tem coluna Cód.; null se não tiver certeza na amostra.`;

export async function solicitarPerfilLayoutInadimplenciaIa(
  buffer: Buffer,
  paginasAmostra = PAGINAS_AMOSTRA_IA_PADRAO,
): Promise<{ perfil: PerfilLayoutInadimplenciaIa; paginasAmostra: number } | null> {
  if (!openRouterConfigured()) return null;

  const amostra = await extrairTextoAmostraInicioPdf(buffer, paginasAmostra);
  if (!amostra.trim()) return null;

  const resposta = await chatCompletion(
    [
      { role: "system", content: INSTRUCAO_SISTEMA },
      {
        role: "user",
        content: `Amostra das primeiras ${paginasAmostra} página(s) do PDF (texto extraído):\n\n${amostra.slice(0, 12_000)}`,
      },
    ],
    { maxTokens: 600, temperature: 0.1 },
  );

  try {
    const json = extrairJsonRespostaIa(resposta);
    const perfil = normalizarPerfilLayoutInadimplenciaIa(json);
    if (!perfil) return null;
    return { perfil, paginasAmostra };
  } catch {
    return null;
  }
}

export function modeloOpenRouterAssistenteAtual(): string {
  return resolveAssistenteModel(process.env.OPENROUTER_MODEL);
}