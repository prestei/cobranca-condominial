#!/usr/bin/env node
/** Emite JSON { chunks: string[] } para injetar Code.gs no Monaco via CDP em 2 passos. */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const code = readFileSync(
  resolve(process.cwd(), "google-apps-script/termo-acordo-confissao-divida/Code.gs"),
  "utf8",
);
const b64 = Buffer.from(code, "utf8").toString("base64");
const chunkSize = 12_000;
const chunks = [];
for (let i = 0; i < b64.length; i += chunkSize) {
  chunks.push(b64.slice(i, i + chunkSize));
}
const build = code.match(/SCRIPT_BUILD_MINUTA_\s*=\s*"([^"]+)"/)?.[1] ?? "?";
console.log(JSON.stringify({ build, chunkCount: chunks.length, chunks }));