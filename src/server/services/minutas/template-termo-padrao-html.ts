/** Modelo editável (HTML) — placeholders [CREDOR_NOME] etc. e tabela dinâmica no marcador abaixo. */
export const MARCADOR_TABELA_COMPOSICAO = "<!--MINUTA_TABELA_COMPOSICAO-->";

export const TITULO_TERMO_ACORDO_PADRAO = "TERMO DE ACORDO EXTRAJUDICIAL E CONFISSÃO DE DÍVIDA";

const TITULO_REGEX = TITULO_TERMO_ACORDO_PADRAO.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Remove título e blocos de cabeçalho do corpo HTML (o PDF monta logo + linha + título). */
export function removerCabecalhoDuplicadoDoHtml(html: string): string {
  return html
    .replace(new RegExp(`<p[^>]*>\\s*${TITULO_REGEX}\\s*<\\/p>`, "gi"), "")
    .replace(/<div[^>]*data-minuta-cabecalho[^>]*>[\s\S]*?<\/div>/gi, "")
    .replace(/<p[^>]*data-minuta-cabecalho[^>]*>[\s\S]*?<\/p>/gi, "")
    .trim();
}

export function htmlTemplateTermoPadrao(): string {
  return `<p style="text-align: justify; font-size: 11pt; margin: 0 0 8px 0;"><strong>CREDOR:</strong> [CREDOR_NOME], pessoa jurídica de direito privado, inscrito no CNPJ sob o n.º [CREDOR_CNPJ], com sede à [CREDOR_ENDERECO].</p>
<p style="text-align: justify; font-size: 11pt; margin: 0 0 8px 0;"><strong>CONDÔMINO(A) DEVEDOR(A):</strong> [DEVEDOR_NOME], inscrito(a) no CPF/CNPJ sob o n° [DEVEDOR_DOCUMENTO], residente e domiciliado(a) em [DEVEDOR_ENDERECO].</p>
<p style="text-align: center; font-weight: bold; font-size: 11pt; margin: 10px 0;">UNIDADE [UNIDADE] - [CREDOR_NOME]</p>
<p style="text-align: justify; font-size: 11pt; margin: 0 0 8px 0;">As partes acima identificadas ajustam livre e consensualmente entre si e na melhor forma de direito, transação extrajudicial, regida pelas cláusulas abaixo consignadas, mediante o presente TERMO DE ACORDO EXTRAJUDICIAL E CONFISSÃO DE DÍVIDA, os quais fazem na forma abaixo:</p>
<p style="text-align: justify; font-size: 11pt; margin: 0 0 8px 0;"><strong>CLÁUSULA 1ª</strong> – O(A) CONDÔMINO(A) DEVEDOR(A) reconhece a dívida no valor de [VALOR_NEGOCIADO] ([VALOR_NEGOCIADO_EXTENSO]) referente as taxas condominiais atrasadas ordinárias/extraordinárias [PERIODO_DEBITOS], acrescidos de juros, multa, atualização monetária e honorários de cobrança, nos termos da Convenção, Regimento do condomínio e instrumento contratual.</p>
<p style="text-align: justify; font-size: 11pt; margin: 0 0 8px 0;"><strong>Parágrafo Único.</strong> O(A) CONDÔMINO(A) DEVEDOR(A), em decorrência da dívida ora confessada, promete e se obriga a pagar o débito:</p>
<p style="text-align: justify; font-size: 11pt; margin: 0 0 6px 0;"><strong>Anexo I–Composição do débito:</strong></p>
${MARCADOR_TABELA_COMPOSICAO}
<p style="text-align: justify; font-size: 11pt; margin: 0 0 8px 0; padding-left: 24px; text-indent: -18px;">a) A importância de [VALOR_ENTRADA] ([VALOR_ENTRADA_EXTENSO]) como entrada, a título de honorários advocatícios, para o advogado DANIEL CÂMERA JORGE OAB-BA 23-242, brasileiro, inscrito no CPF sob o n° 005.625.515-22, a ser recebido por meio de boleto bancário, com vencimento para o dia [PRIMEIRO_VENCIMENTO].</p>
<p style="text-align: justify; font-size: 11pt; margin: 0 0 8px 0; padding-left: 24px; text-indent: -18px;">b) Mais [QTD_PARCELAS] ([QTD_PARCELAS_EXTENSO]) parcelas de [VALOR_PARCELA] ([VALOR_PARCELA_EXTENSO]) cada, para o CONDOMÍNIO CREDOR, a ser recebida por meio de boletos bancários, com vencimento para todo o dia 20 dos meses subsequentes.</p>
<div style="page-break-before: always; margin: 0; padding: 0; height: 0;"></div>
<p style="text-align: justify; font-size: 11pt; margin: 0 0 8px 0;"><strong>CLÁUSULA 2ª</strong> - A plena, geral e irrevogável QUITAÇÃO da dívida só ocorrerá quando da compensação dos boletos emitidos para o pagamento da dívida e/ou efetiva compensação do (a) depósito / transferência bancário (a) realizado. Não poderá qualquer tolerância do CONDOMÍNIO CREDOR, ser jamais considerada novação ou modificação de qualquer cláusula deste acordo.</p>
<p style="text-align: justify; font-size: 11pt; margin: 0 0 8px 0;"><strong>CLÁUSULA 3ª</strong> - O não pagamento de qualquer parcela ora assumida, ensejará além de multa de 30% (trinta por cento) do valor do débito remanescente, o vencimento antecipado de toda a dívida e o pagamento de 20% (vinte por cento) à título de honorários advocatícios, podendo o CONDOMÍNIO CREDOR promover medida judicial, independentemente de nova notificação contra o(a) devedor(a).</p>
<p style="text-align: justify; font-size: 11pt; margin: 0 0 8px 0;"><strong>CLÁUSULA 4ª</strong> - Nenhuma das obrigações assumidas pelo(a) CONDÔMINO(A) DEVEDOR(A), no presente instrumento poderão ser cedidas ou transferidas a terceiros, a que título for, parcial ou integral sem a prévia anuência, por escrito, do CONDOMÍNIO CREDOR, ficando, no entanto, este desde já autorizado por todas as partes a ceder os direitos e obrigações contidas no presente contrato particular a qualquer empresa coligada, controladora/controlada, sem necessidade de comunicar essa intenção à Executada.</p>
<p style="text-align: justify; font-size: 11pt; margin: 0 0 8px 0;"><strong>CLÁUSULA 5ª</strong> - O direito ao uso das áreas comuns, que dependam da adimplência do(a) CONDÔMINO(A) DEVEDOR(A), deverá ser observado apenas quando do cumprimento integral do presente acordo, salvo opção facultativa do CONDOMÍNIO CREDOR.</p>
<p style="text-align: justify; font-size: 11pt; margin: 0 0 8px 0;"><strong>CLÁUSULA 6ª</strong> - Presumem-se válidas as intimações / citações / notificações dirigidas ao endereço do(a) CONDÔMINO(A) DEVEDOR(A) constante no cadastro da administração do condomínio, ainda que não recebidas pessoalmente pelo interessado, se a modificação temporária ou definitiva não tiver sido devidamente comunicada ao CONDOMÍNIO CREDOR, nos termos do art. 274, parágrafo único do CPC.</p>
<p style="text-align: justify; font-size: 11pt; margin: 0 0 8px 0;"><strong>CLÁUSULA 7ª</strong> - As partes elegem o foro da comarca de Feira de Santana- BA para dirimir quaisquer dúvidas oriundas do presente instrumento, facultando ao CONDOMÍNIO CREDOR o direito de optar pelo foro do domicílio do(a) CONDÔMINO(A) DEVEDOR(A).</p>
<p style="text-align: justify; font-size: 11pt; margin: 0 0 8px 0;"><strong>CLÁUSULA 8ª</strong> – Em caso de haver ações judiciais, somente será requerida a homologação/desistência do processo após o envio do Termo de Acordo devidamente assinado e/ou quitação total do débito.</p>
<p style="text-align: justify; font-size: 11pt; margin: 0 0 8px 0;">E por assim estarem justas e contratadas, declaram-se cientes e esclarecidas quanto aos termos das cláusulas deste instrumento, firmando-o em duas vias de igual teor e forma, na presença das testemunhas abaixo, para que produzam os devidos e legais efeitos.</p>
<p style="text-align: center; font-size: 11pt; margin: 12px 0 18px 0;">[DATA_ATUAL].</p>`;
}

export function conteudoMinutaEPlaceholder(conteudo: string): boolean {
  const t = conteudo.trim();
  return !t || t === "<!-- pdf -->" || t.startsWith("<!-- pdf:") || t === "<!-- pdf -->";
}

export function resolverHtmlMinuta(conteudo: string): string {
  if (!conteudoMinutaEPlaceholder(conteudo)) return conteudo;
  return htmlTemplateTermoPadrao();
}