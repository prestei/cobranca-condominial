/**
 * Permite importar módulos que declaram `import "server-only"` nos testes Node (fora do Next).
 */
import Module from "node:module";

const originalLoad = Module._load as (
  request: string,
  parent: Module | undefined,
  isMain: boolean,
) => unknown;

Module._load = function (request, parent, isMain) {
  if (request === "server-only") {
    return {};
  }
  return originalLoad.call(this, request, parent, isMain);
};