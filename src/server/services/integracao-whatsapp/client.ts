/** Cliente HTTP do assistente — implementação em `integracao-whatsapp-externa`. */
export {
  concluirCadastroWhatsappIntegracao,
  consultarConexaoIntegracaoWhatsapp,
  consultarSaudeIntegracaoWhatsapp,
  desconectarWhatsappIntegracao,
  enviarMensagensIntegracaoWhatsapp,
  iniciarCadastroWhatsappIntegracao,
  integracaoWhatsappAssistenteConfigurada,
  integracaoWhatsappConfigurada,
  listarTemplatesIntegracaoWhatsapp,
  solicitarAprovacaoTemplateIntegracaoWhatsapp,
  salvarProgressoCadastroWhatsappIntegracao,
  type WhatsappAssistantHealth,
  type WhatsappAssistantSendResult,
  type WhatsappAssistantTemplate,
  type WhatsappOfficialConnectionStatus,
} from "@/lib/integracao-whatsapp-externa/cliente-assistente";