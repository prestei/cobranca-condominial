import "server-only";

import {
  concluirCadastroWhatsappIntegracao,
  consultarConexaoIntegracaoWhatsapp,
  desconectarWhatsappIntegracao,
  iniciarCadastroWhatsappIntegracao,
  integracaoWhatsappAssistenteConfigurada,
  obterConfigCadastroMetaAssistente,
  type MetaSignupPublicConfig,
  salvarProgressoCadastroWhatsappIntegracao,
} from "./cliente-assistente";

const META_CADASTRO_INDISPONIVEL: MetaSignupPublicConfig = {
  configurado: false,
  appId: "",
  configId: "",
  graphVersion: "v25.0",
  coexistenceEnabled: false,
  signupExtras: {
    version: "v4",
    sessionInfoVersion: "3",
    setup: {},
  },
};

export class IntegracaoWhatsappExternaError extends Error {
  constructor(
    message: string,
    readonly status: number = 400,
  ) {
    super(message);
    this.name = "IntegracaoWhatsappExternaError";
  }
}

function exigirAssistenteConfigurado() {
  if (!integracaoWhatsappAssistenteConfigurada()) {
    throw new IntegracaoWhatsappExternaError("Integração com o assistente não configurada.", 503);
  }
}

async function chamarAssistente<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (error) {
    throw new IntegracaoWhatsappExternaError(
      error instanceof Error ? error.message : "Falha na integração com o assistente.",
      502,
    );
  }
}

async function metaCadastroIncorporado() {
  if (!integracaoWhatsappAssistenteConfigurada()) {
    return META_CADASTRO_INDISPONIVEL;
  }
  try {
    return await obterConfigCadastroMetaAssistente();
  } catch {
    return META_CADASTRO_INDISPONIVEL;
  }
}

export async function obterPainelConexaoWhatsappExterna() {
  const integracaoBackendConfigurada = integracaoWhatsappAssistenteConfigurada();
  const meta = await metaCadastroIncorporado();

  let conexao = null;
  if (integracaoBackendConfigurada) {
    try {
      conexao = await consultarConexaoIntegracaoWhatsapp();
    } catch {
      conexao = null;
    }
  }

  return {
    integracaoBackendConfigurada,
    meta,
    conexao,
  };
}

export async function iniciarConexaoWhatsappExterna() {
  exigirAssistenteConfigurado();
  return chamarAssistente(() => iniciarCadastroWhatsappIntegracao());
}

export async function registrarProgressoConexaoWhatsappExterna(payload: {
  waba_id?: string;
  phone_number_id?: string;
  coexistence?: boolean;
}) {
  exigirAssistenteConfigurado();
  return chamarAssistente(() => salvarProgressoCadastroWhatsappIntegracao(payload));
}

export async function concluirConexaoWhatsappExterna(payload: {
  code: string;
  waba_id?: string;
  phone_number_id?: string;
  coexistence?: boolean;
}) {
  exigirAssistenteConfigurado();
  if (!payload.code.trim()) {
    throw new IntegracaoWhatsappExternaError("Código de autorização ausente.");
  }
  return chamarAssistente(() =>
    concluirCadastroWhatsappIntegracao({
      code: payload.code.trim(),
      waba_id: payload.waba_id,
      phone_number_id: payload.phone_number_id,
      coexistence: payload.coexistence === true,
    }),
  );
}

export async function desconectarConexaoWhatsappExterna(connectionId?: string) {
  exigirAssistenteConfigurado();
  return chamarAssistente(() => desconectarWhatsappIntegracao(connectionId));
}