/** Configuração pública Meta (Cadastro incorporado) — variáveis expostas ao browser via API. */

function envFlag(raw: string | undefined): boolean {
  const value = (raw ?? "0").trim().toLowerCase();
  return ["1", "true", "on", "yes"].includes(value);
}

export function obterMetaWhatsappPublicConfig() {
  const appId = (process.env.NEXT_PUBLIC_META_APP_ID ?? "").trim();
  const configId = (process.env.NEXT_PUBLIC_META_EMBEDDED_CONFIG_ID ?? "").trim();
  const coexistenceEnabled = envFlag(process.env.NEXT_PUBLIC_META_COEXISTENCE_ENABLED);
  const graphVersion = (process.env.NEXT_PUBLIC_META_GRAPH_VERSION ?? "v25.0").trim();

  const signupExtras: Record<string, unknown> = coexistenceEnabled
    ? {
        version: "v4",
        featureType: "whatsapp_business_app_onboarding",
        sessionInfoVersion: "3",
        setup: {},
      }
    : {
        version: "v4",
        sessionInfoVersion: "3",
        setup: {},
      };

  return {
    configurado: Boolean(appId && configId),
    appId,
    configId,
    graphVersion,
    coexistenceEnabled,
    signupExtras,
  };
}