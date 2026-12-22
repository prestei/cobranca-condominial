import { Cadastros } from "@/data/catalogo";
import { digitosTelefone } from "@/lib/telefone";

export type ContatoResponsavelUnidade = {
  responsavelId: number | null;
  nome: string;
  telefone: string;
  whatsapp: string;
  email: string;
};

export type CanalAtalhoContato = "WhatsApp" | "E-mail" | "Telefone";

function contatoTemTelefone(telefone: string, whatsapp: string) {
  return digitosTelefone(whatsapp || telefone).length >= 10;
}

function contatoTemEmail(email: string) {
  return email.includes("@");
}

/**
 * Responsável da unidade para contato.
 * Prefere quem tem WhatsApp/telefone (ou e-mail); entre iguais, o vínculo principal.
 */
export function contatoResponsavelDaUnidade(
  cadastros: Pick<Cadastros, "vinculos" | "responsaveis">,
  unidadeId: number,
): ContatoResponsavelUnidade {
  const vinculos = cadastros.vinculos.filter((item) => item.unidadeId === unidadeId);
  const candidatos = vinculos
    .map((vinculo) => {
      const responsavel = cadastros.responsaveis.find((item) => item.id === vinculo.responsavelId);
      if (!responsavel) return null;
      return {
        vinculo,
        responsavelId: vinculo.responsavelId,
        nome: responsavel.nome?.trim() ?? "",
        telefone: responsavel.telefone?.trim() ?? "",
        whatsapp: responsavel.whatsapp?.trim() ?? "",
        email: responsavel.email?.trim() ?? "",
      };
    })
    .filter((item): item is NonNullable<typeof item> => item != null);

  if (candidatos.length === 0) {
    return { responsavelId: null, nome: "", telefone: "", whatsapp: "", email: "" };
  }

  const comTelefone = candidatos.filter((item) => contatoTemTelefone(item.telefone, item.whatsapp));
  const comEmail = candidatos.filter((item) => contatoTemEmail(item.email));
  const pool = comTelefone.length > 0 ? comTelefone : comEmail.length > 0 ? comEmail : candidatos;
  const escolhido = pool.find((item) => item.vinculo.principal) ?? pool[0];

  return {
    responsavelId: escolhido.responsavelId,
    nome: escolhido.nome,
    telefone: escolhido.telefone,
    whatsapp: escolhido.whatsapp,
    email: escolhido.email,
  };
}

function digitosInternacionaisBr(valor: string) {
  const digitos = digitosTelefone(valor);
  if (digitos.length < 10) return "";
  return digitos.length <= 11 ? `55${digitos}` : digitos;
}

/** Converte `\n` literais, `<br>` e CRLF em quebras reais, sem achatar parágrafos. */
export function preservarQuebrasLinhaMensagemWhatsapp(texto: string) {
  return texto
    .replace(/\\r\\n/g, "\n")
    .replace(/\\n/g, "\n")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/\u2028|\u2029/g, "\n")
    .replace(/<br\s*\/?>/gi, "\n");
}

function textoParaQueryWhatsApp(mensagem: string) {
  const texto = preservarQuebrasLinhaMensagemWhatsapp(mensagem).trim();
  if (!texto) return "";
  // wa.me / WhatsApp Desktop honram %0D%0A com mais consistência que %0A sozinho.
  return encodeURIComponent(texto.replace(/\n/g, "\r\n"));
}

export function hrefWhatsApp(whatsappOuTelefone: string, mensagem?: string) {
  const internacional = digitosInternacionaisBr(whatsappOuTelefone);
  if (!internacional) return null;
  const base = `https://wa.me/${internacional}`;
  const query = mensagem ? textoParaQueryWhatsApp(mensagem) : "";
  if (!query) return base;
  return `${base}?text=${query}`;
}

export function hrefMailto(email: string, assunto?: string, corpo?: string) {
  const destino = email.trim();
  if (!destino.includes("@")) return null;
  const params = new URLSearchParams();
  if (assunto?.trim()) params.set("subject", assunto.trim());
  if (corpo?.trim()) params.set("body", corpo.trim());
  const qs = params.toString();
  return qs ? `mailto:${destino}?${qs}` : `mailto:${destino}`;
}

export function hrefTelefone(telefone: string) {
  const internacional = digitosInternacionaisBr(telefone);
  if (!internacional) return null;
  return `tel:+${internacional}`;
}

export function numeroWhatsAppPreferido(contato: ContatoResponsavelUnidade) {
  return contato.whatsapp || contato.telefone;
}

export function mensagemCobrancaWhatsApp(params: {
  nomeTitular: string;
  condominio: string;
  unidade: string;
}) {
  const saudacao = params.nomeTitular
    ? `Olá, ${params.nomeTitular.split(" ")[0]}!`
    : "Olá!";
  return `${saudacao} Sou da equipe de cobrança referente à unidade ${params.unidade} do ${params.condominio}. Podemos conversar sobre o débito em aberto?`;
}

export function mensagemMinutaWhatsApp(params: {
  nomeTitular: string;
  condominio: string;
  unidade: string;
}) {
  const saudacao = params.nomeTitular
    ? `Olá, ${params.nomeTitular.split(" ")[0]}!`
    : "Olá!";
  return `${saudacao} Segue em anexo o termo de acordo referente à unidade ${params.unidade} do ${params.condominio}. Qualquer dúvida, estamos à disposição.`;
}

export function mensagemLinkAssinaturaClicksignWhatsApp(params: {
  nomeTitular: string;
  condominio: string;
  unidade: string;
  linkAssinatura: string;
}) {
  const saudacao = params.nomeTitular
    ? `Olá, ${params.nomeTitular.split(" ")[0]}!`
    : "Olá!";
  const link = params.linkAssinatura.trim();
  return `${saudacao} Para assinar o termo de acordo da unidade ${params.unidade} do ${params.condominio}, use o link abaixo:\n\n${link}\n\nQualquer dúvida, estamos à disposição.`;
}

/** Abre o WhatsApp com a mensagem; com telefone vai direto ao contato, senão o usuário escolhe o destinatário. */
export function hrefWhatsAppEnviarTexto(whatsappOuTelefone: string | undefined, mensagem: string) {
  const texto = preservarQuebrasLinhaMensagemWhatsapp(mensagem).trim();
  if (!texto) return null;
  const internacional = whatsappOuTelefone ? digitosInternacionaisBr(whatsappOuTelefone) : "";
  const query = textoParaQueryWhatsApp(texto);
  if (!query) return null;
  if (internacional) return `https://wa.me/${internacional}?text=${query}`;
  return `https://wa.me/?text=${query}`;
}
