import type { acordo_modelo_minuta } from "@prisma/client";
import { parseCondominioIdsJson } from "@/lib/minutas/json-condominios";

export function selecionarMinutaParaCondominio(
  templates: acordo_modelo_minuta[],
  condominioId: number,
): acordo_modelo_minuta | null {
  const especifica = templates.find(
    (item) => !item.padrao && parseCondominioIdsJson(item.condominios_json).includes(condominioId),
  );
  if (especifica) return especifica;
  return templates.find((item) => item.padrao) ?? null;
}

/** Remove IDs de outras minutas não padrão (exclusividade). */
export function removerCondominiosDeOutrasMinutas(
  templates: acordo_modelo_minuta[],
  minutaId: string,
  condominioIds: number[],
): Array<{ id: string; condominios_json: string | null }> {
  const idsAlvo = new Set(condominioIds);
  const patches: Array<{ id: string; condominios_json: string | null }> = [];
  for (const item of templates) {
    if (item.id === minutaId || item.padrao) continue;
    const atuais = parseCondominioIdsJson(item.condominios_json);
    const filtrados = atuais.filter((id) => !idsAlvo.has(id));
    if (filtrados.length !== atuais.length) {
      patches.push({
        id: item.id,
        condominios_json: filtrados.length > 0 ? JSON.stringify(filtrados) : null,
      });
    }
  }
  return patches;
}