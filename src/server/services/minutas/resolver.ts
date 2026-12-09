import type { AgreementMinutaTemplate } from "@prisma/client";
import { parseCondominioIdsJson } from "@/lib/minutas/json-condominios";

export function selecionarMinutaParaCondominio(
  templates: AgreementMinutaTemplate[],
  condominioId: number,
): AgreementMinutaTemplate | null {
  const especifica = templates.find(
    (item) => !item.isDefault && parseCondominioIdsJson(item.condominiumsJson).includes(condominioId),
  );
  if (especifica) return especifica;
  return templates.find((item) => item.isDefault) ?? null;
}

/** Remove IDs de outras minutas não padrão (exclusividade). */
export function removerCondominiosDeOutrasMinutas(
  templates: AgreementMinutaTemplate[],
  minutaId: string,
  condominioIds: number[],
): Array<{ id: string; condominiumsJson: string | null }> {
  const idsAlvo = new Set(condominioIds);
  const patches: Array<{ id: string; condominiumsJson: string | null }> = [];
  for (const item of templates) {
    if (item.id === minutaId || item.isDefault) continue;
    const atuais = parseCondominioIdsJson(item.condominiumsJson);
    const filtrados = atuais.filter((id) => !idsAlvo.has(id));
    if (filtrados.length !== atuais.length) {
      patches.push({
        id: item.id,
        condominiumsJson: filtrados.length > 0 ? JSON.stringify(filtrados) : null,
      });
    }
  }
  return patches;
}