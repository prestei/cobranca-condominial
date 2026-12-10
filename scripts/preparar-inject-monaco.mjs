#!/usr/bin/env node
/** Gera /tmp/cdp-set-code.expr para Runtime.evaluate no editor Apps Script. */
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const code = readFileSync(
  resolve(process.cwd(), "google-apps-script/termo-acordo-confissao-divida/Code.gs"),
  "utf8",
);
const build = code.match(/SCRIPT_BUILD_MINUTA_\s*=\s*"([^"]+)"/)?.[1] ?? "?";
const expr = `(() => {
  const code = ${JSON.stringify(code)};
  const m = monaco.editor.getModels().find(x => x.getValue().indexOf("function onOpen") >= 0) || monaco.editor.getModels()[0];
  if (!m) return "no-model";
  m.setValue(code);
  const b = (m.getValue().match(/SCRIPT_BUILD_MINUTA_\\s*=\\s*"([^"]+)"/) || [])[1];
  return "synced:" + (b || "?");
})()`;
writeFileSync("/tmp/cdp-set-code.expr", expr, "utf8");
console.log("build", build, "exprBytes", expr.length);