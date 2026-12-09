/** Reconhece o relatório PDF "Contatos das unidades" (Gestão Condominial / administradoras no mesmo modelo). */

export function textoPareceRelatorioContatosUnidades(texto: string): boolean {
  const compacto = texto.replace(/\s+/g, " ");
  if (/contatos\s+das\s+unidades/i.test(compacto)) return true;
  if (/nome\/telefone\/celular/i.test(compacto) && /\bunidade\b/i.test(compacto) && /\btipo\b/i.test(compacto)) {
    return /propriet[aá]rio|dependente|residente/i.test(compacto);
  }
  return false;
}