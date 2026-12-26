/** Evita requisições simultâneas redundantes (mesma chave) e cancela a anterior quando a chave muda. */
export function createCoalescedFetcher() {
  let generation = 0;
  let abortController: AbortController | null = null;
  let inflightKey: string | null = null;
  let inflightPromise: Promise<unknown> | null = null;

  return async function coalescedFetch<T>(
    key: string,
    execute: (signal: AbortSignal) => Promise<T>,
  ): Promise<T | undefined> {
    if (inflightKey === key && inflightPromise) {
      return inflightPromise as Promise<T>;
    }

    abortController?.abort();
    const controller = new AbortController();
    abortController = controller;
    const myGeneration = ++generation;
    inflightKey = key;
    const promise = execute(controller.signal).finally(() => {
      if (inflightKey === key) {
        inflightKey = null;
        inflightPromise = null;
      }
    });
    inflightPromise = promise;

    try {
      const result = await promise;
      if (myGeneration !== generation) return undefined;
      return result;
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return undefined;
      throw error;
    }
  };
}