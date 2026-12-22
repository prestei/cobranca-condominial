/** Libera o event loop para outras requisições durante importação grande. */
export function cederEventLoop(): Promise<void> {
  return new Promise((resolve) => setImmediate(resolve));
}

export const LOTE_CEDER_EVENT_LOOP_IMPORTACAO = 250;
