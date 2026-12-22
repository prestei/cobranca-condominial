/**
 * Referência da conta WhatsApp oficial padrão do escritório (disparos em `/disparos-whatsapp`).
 * Persistida em `configuracao_app` (`conexao_whatsapp_padrao`) pelo `prisma/seed.ts`.
 * A conexão Meta (token) continua no assistente — este registro é só metadado de fábrica.
 */
export const CHAVE_APP_SETTING_CONEXAO_WHATSAPP_PADRAO = "conexao_whatsapp_padrao";

export type ConexaoWhatsappPadraoConfig = {
  verifiedName: string;
  /** Formato exibido pela Meta / painel (ex.: `+55 75 9965-1216`). */
  displayPhone: string;
  /** Apenas dígitos, com DDI (ex.: `557599651216`). */
  telefoneE164: string;
};

/** Conta conectada em produção: Acordos condominiais Fsa — (55) 75996-5121. */
export const CONEXAO_WHATSAPP_OFICIAL_PADRAO: ConexaoWhatsappPadraoConfig = {
  verifiedName: "Acordos condominiais Fsa",
  displayPhone: "+55 75 9965-1216",
  telefoneE164: "557599651216",
};

export function conexaoWhatsappPadraoFabrica(): ConexaoWhatsappPadraoConfig {
  return { ...CONEXAO_WHATSAPP_OFICIAL_PADRAO };
}