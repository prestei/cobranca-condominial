import "server-only";

import { hostClicksignApi, normalizarAccessTokenClicksign } from "@/shared/constants/clicksign";
import type { ClicksignAmbiente } from "@/shared/types/clicksign-integracao";

export { normalizarAccessTokenClicksign };

/** Cabeçalhos JSON:API exigidos pela API v3 (Envelope). */
export const CLICKSIGN_JSONAPI_ACCEPT = "application/vnd.api+json";

export function headersClicksignApi(accessToken: string, incluirContentType = true): HeadersInit {
  const token = normalizarAccessTokenClicksign(accessToken);
  const headers: Record<string, string> = {
    Authorization: token,
    Accept: CLICKSIGN_JSONAPI_ACCEPT,
  };
  if (incluirContentType) {
    headers["Content-Type"] = CLICKSIGN_JSONAPI_ACCEPT;
  }
  return headers;
}

export type ClicksignRequestInit = Omit<RequestInit, "headers"> & {
  headers?: HeadersInit;
};

export async function requisicaoClicksignApi(
  ambiente: ClicksignAmbiente,
  path: string,
  accessToken: string,
  init?: ClicksignRequestInit,
): Promise<Response> {
  const base = hostClicksignApi(ambiente);
  const url = path.startsWith("http") ? path : `${base}${path.startsWith("/") ? path : `/${path}`}`;
  const mergedHeaders = new Headers(init?.headers);
  const method = (init?.method ?? "GET").toUpperCase();
  const comCorpo = method !== "GET" && method !== "HEAD";
  const padrao = headersClicksignApi(accessToken, comCorpo);
  for (const [key, value] of Object.entries(padrao)) {
    if (!mergedHeaders.has(key)) mergedHeaders.set(key, value);
  }
  return fetch(url, {
    ...init,
    headers: mergedHeaders,
    cache: "no-store",
  });
}

/**
 * Fluxo de envelope (próxima etapa do produto): criar envelope → documento → signatário →
 * requisitos (qualificação/autenticação) → ativar (draft → running) → notificar.
 * @see https://developers.clicksign.com/docs/primeiros-passos
 */

/** Teste de autenticação recomendado em Primeiros passos. */
export async function testarAutenticacaoClicksign(
  ambiente: ClicksignAmbiente,
  accessToken: string,
  signal?: AbortSignal,
): Promise<Response> {
  return requisicaoClicksignApi(ambiente, "/api/v3/envelopes?page[size]=1", accessToken, {
    method: "GET",
    signal,
  });
}