import { chatCompletion, openRouterConfigured, resolveAssistenteModel } from "@/lib/openrouter/client";
import {
  ESTILOS_UNIDADE_COMPOSICAO_IA,
  normalizarPerfilLayoutInadimplenciaIa,
  PAGINAS_AMOSTRA_IA_PADRAO,
  type PerfilLayoutInadimplenciaIa,
} from "@/lib/importacoes/inadimplencia/perfil-layout-inadimplencia-ia";
import {
  formatarContextoFalhaParaPromptIa,
  type ContextoFalhaLeituraDeterministicaInadimplencia,
} from "@/lib/importacoes/inadimplencia/contexto-falha-leitura-deterministica";
import { extrairTextoAmostraInicioPdf } from "@/lib/importacoes/inadimplencia/extrair-texto-pdf";

function extrairJsonRespostaIa(texto: string): unknown {
  const trimmed = texto.trim();
  const fence = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const bruto = fence ? fence[1].trim() : trimmed;
  return JSON.parse(bruto);
}

const INSTRUCAO_SISTEMA = `Você classifica o FORMATO de relatórios de inadimplência condominial em PDF.
O parser determinístico já tentou ler o arquivo e falhou; você receberá o resumo dessa falha e uma amostra do início do PDF.
Sua resposta define o perfil que o mesmo parser usará na segunda tentativa — escolha opções que expliquem e corrijam a falha (ex.: sem coluna Comp., estilo de unidade errado).
Analise a amostra e o contexto da falha. NÃO liste unidades, linhas, valores, nomes nem JSON bloco a bloco.
NÃO invente regex. Responda SOMENTE JSON válido (sem markdown):
{
  "familia": "composicao" | "gestao",
  "estilosUnidade": [<estilos em ordem de prioridade>],
  "responsavelNaLinhaSeguinte": boolean,
  "indiciosColunaCod": true | false | null,
  "temColunaCompetencia": true | false | null
}

familia:
- "composicao": tabela com Venc./Comp./Descrição/Valor/Juros/Multa (Superlógica, W002C, inadimplência com composição).
- "gestao": layout Gestão Condominial / UNIDADES INADIMPLENTES / Unidade: MB-0102.

estilosUnidade (somente se familia=composicao; use os ids exatos):
${ESTILOS_UNIDADE_COMPOSICAO_IA.map((item) => `- "${item}"`).join("\n")}

responsavelNaLinhaSeguinte: true se o nome do responsável costuma vir na linha logo abaixo do código da unidade.
indiciosColunaCod: true/false se a tabela tem coluna Cód.; null se não tiver certeza na amostra.
temColunaCompetencia: true se o cabeçalho ou as linhas têm coluna Comp./competência (mm/aaaa) entre vencimento e código/descrição; false se após a data de vencimento vem direto o código numérico (ex.: 10/09/17 6880 Taxa…); null se incerto.`;

export async function solicitarPerfilLayoutInadimplenciaIa(
  buffer: Buffer,
  paginasAmostra = PAGINAS_AMOSTRA_IA_PADRAO,
  contextoFalhaDeterministica?: ContextoFalhaLeituraDeterministicaInadimplencia,
): Promise<{ perfil: PerfilLayoutInadimplenciaIa; paginasAmostra: number } | null> {
  if (!openRouterConfigured()) return null;

  const amostra = await extrairTextoAmostraInicioPdf(buffer, paginasAmostra);
  if (!amostra.trim()) return null;

  const blocoFalha = contextoFalhaDeterministica
    ? `${formatarContextoFalhaParaPromptIa(contextoFalhaDeterministica)}\n\n`
    : "";

  const resposta = await chatCompletion(
    [
      { role: "system", content: INSTRUCAO_SISTEMA },
      {
        role: "user",
        content: `${blocoFalha}Amostra das primeiras ${paginasAmostra} página(s) do PDF (texto extraído):\n\n${amostra.slice(0, 12_000)}`,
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