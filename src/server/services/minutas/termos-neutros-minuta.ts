/** Rótulo de assinatura do devedor no termo (linguagem neutra). */
export const ROTULO_ASSINATURA_DEVEDOR_NEUTRO = "CONDÔMINO(A) DEVEDOR(A)";

/** Qualificação na cláusula 1ª e trechos equivalentes («A CONDÔMINA DEVEDORA» → neutro). */
export const QUALIFICACAO_DEVEDOR_CLAUSULA_NEUTRO = "O(A) CONDÔMINO(A) DEVEDOR(A)";

export const FRASE_RESIDENTE_DOMICILIO_NEUTRO = "residente e domiciliado(a) na";

/** Título da cláusula 1ª para negrito (formas legadas e neutra). */
export const RE_TITULO_CLAUSULA_1 =
  /CLÁUSULA\s*1ª\s*[–—-]\s*(?:O\s*\(A\)\s+COND[ÔO]MINO\s*\(A\)\s+DEVEDOR\s*\(A\)|A\s+COND[ÔO]MINA\s+DEVEDORA|O?\s*COND[ÔO]MINO\s+DEVEDOR)/i;

/** Reconhece rótulo devedor no bloco de assinatura (legado ou neutro). */
export const RE_ROTULO_ASSINATURA_DEVEDOR =
  /COND[ÔO]MIN[OA](?:\s*\(A\))?\s+DEVEDOR(?:\s*\(A\))?/i;

const PARES_LITERAL_XML_NEUTRO: Array<[string, string]> = [
  ["A CONDÔMINA DEVEDORA", QUALIFICACAO_DEVEDOR_CLAUSULA_NEUTRO],
  ["O CONDÔMINO DEVEDOR", QUALIFICACAO_DEVEDOR_CLAUSULA_NEUTRO],
  ["CONDÔMINA DEVEDORA", ROTULO_ASSINATURA_DEVEDOR_NEUTRO],
  ["CONDÔMINO DEVEDOR", ROTULO_ASSINATURA_DEVEDOR_NEUTRO],
  ["residente e domiciliada na", FRASE_RESIDENTE_DOMICILIO_NEUTRO],
  ["residente e domiciliado na", FRASE_RESIDENTE_DOMICILIO_NEUTRO],
];

function jaUsaRotuloNeutroAssinatura(texto: string): boolean {
  return /COND[ÔO]MINO\s*\(A\)\s+DEVEDOR\s*\(A\)/i.test(texto);
}

/** Ajusta trechos do termo para linguagem neutra com (a), sem alterar marcadores [CHAVE]. */
export function normalizarTermosNeutrosMinutaNoTexto(texto: string): string {
  let t = texto;
  t = t.replace(/residente e domiciliad[oa] na/gi, FRASE_RESIDENTE_DOMICILIO_NEUTRO);
  t = t.replace(/\bA\s+COND[ÔO]MINA\s+DEVEDORA\b/gi, QUALIFICACAO_DEVEDOR_CLAUSULA_NEUTRO);
  t = t.replace(/\bO\s+COND[ÔO]MINO\s+DEVEDOR\b/gi, QUALIFICACAO_DEVEDOR_CLAUSULA_NEUTRO);
  if (!jaUsaRotuloNeutroAssinatura(t)) {
    t = t.replace(/\bCOND[ÔO]MINA\s+DEVEDORA\b/gi, ROTULO_ASSINATURA_DEVEDOR_NEUTRO);
    t = t.replace(/\bCOND[ÔO]MINO\s+DEVEDOR\b/gi, ROTULO_ASSINATURA_DEVEDOR_NEUTRO);
  }
  return t;
}

export function normalizarTermosNeutrosMinutaNoXml(xml: string): string {
  let t = xml;
  for (const [de, para] of PARES_LITERAL_XML_NEUTRO) {
    if (t.includes(de)) t = t.split(de).join(para);
  }
  return t.replace(/(<w:t[^>]*>)([^<]*)(<\/w:t>)/g, (bloco, abre: string, texto: string, fecha: string) => {
    const novo = normalizarTermosNeutrosMinutaNoTexto(texto);
    return novo === texto ? bloco : `${abre}${novo}${fecha}`;
  });
}