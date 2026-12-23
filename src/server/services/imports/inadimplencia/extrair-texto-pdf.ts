import { spawn } from "node:child_process";
import path from "node:path";
import { inflateSync } from "node:zlib";
import { textoPareceRelatorioInadimplencia } from "@/lib/importacoes/inadimplencia/detectar-layout-relatorio-pdf";

export type ResultadoExtracaoTextoPdf = {
  texto: string;
  metodo: "pdftotext" | "pdfjs" | "flate_layout";
  paginas?: number;
};

function desescaparTextoPdf(raw: string): string {
  return raw
    .replace(/\\n/g, "\n")
    .replace(/\\r/g, "\r")
    .replace(/\\t/g, "\t")
    .replace(/\\\(/g, "(")
    .replace(/\\\)/g, ")")
    .replace(/\\\\/g, "\\");
}

type ElementoTextoPdf = { x: number; y: number; text: string };

function extrairElementosDeStream(conteudo: string): ElementoTextoPdf[] {
  const elementos: ElementoTextoPdf[] = [];
  const reTj = /\(([^()\\]*(?:\\.[^()\\]*)*)\)\s*Tj/g;
  let x = 0;
  let y = 0;

  const tokens = conteudo.split(/[\s\r\n]+/).filter(Boolean);
  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i];
    if (token === "Tm" && i >= 6) {
      x = Number(tokens[i - 2]);
      y = Number(tokens[i - 1]);
      continue;
    }
    if (token === "Td" && i >= 2) {
      x += Number(tokens[i - 2]);
      y += Number(tokens[i - 1]);
      continue;
    }
    if (token === "Tj" && i >= 1) {
      let raw = tokens[i - 1];
      if (raw.startsWith("(") && raw.endsWith(")")) {
        raw = raw.slice(1, -1);
      }
      const text = desescaparTextoPdf(raw).trim();
      if (text) elementos.push({ x, y, text });
      continue;
    }
    if (token === "TJ" && i >= 1) {
      const arr = tokens[i - 1];
      for (const m of arr.matchAll(/\(([^()\\]*(?:\\.[^()\\]*)*)\)/g)) {
        const text = desescaparTextoPdf(m[1]).trim();
        if (text) elementos.push({ x, y, text });
      }
    }
  }

  if (elementos.length === 0) {
    for (const m of conteudo.matchAll(reTj)) {
      const text = desescaparTextoPdf(m[1]).trim();
      if (text) elementos.push({ x: 0, y: 0, text });
    }
  }

  return elementos;
}

function inflarStreamsPdf(buffer: Buffer): string[] {
  const latin = buffer.toString("latin1");
  const streams: string[] = [];
  let pos = 0;
  while (true) {
    const inicio = latin.indexOf("stream", pos);
    if (inicio < 0) break;
    const fim = latin.indexOf("endstream", inicio);
    if (fim < 0) break;
    let data = Buffer.from(latin.slice(inicio + 6, fim), "latin1");
    if (data[0] === 10) data = data.subarray(1);
    if (streams.length >= 200) break;
    try {
      streams.push(inflateSync(data, { maxOutputLength: 8 * 1024 * 1024 }).toString("latin1"));
    } catch {
      /* stream não-Flate, incompleto ou acima do limite */
    }
    pos = fim + 9;
  }
  return streams;
}

function montarLayoutPorCoordenadas(elementos: ElementoTextoPdf[]): string {
  if (elementos.length === 0) return "";
  const ordenados = [...elementos].sort((a, b) => b.y - a.y || a.x - b.x);
  const linhas: Array<{ y: number; partes: Array<{ x: number; text: string }> }> = [];
  const toleranciaY = 6;

  for (const item of ordenados) {
    const ultima = linhas[linhas.length - 1];
    if (ultima && Math.abs(ultima.y - item.y) <= toleranciaY) {
      ultima.partes.push({ x: item.x, text: item.text });
      ultima.y = (ultima.y + item.y) / 2;
    } else {
      linhas.push({ y: item.y, partes: [{ x: item.x, text: item.text }] });
    }
  }

  return linhas
    .map((linha) => {
      const partes = linha.partes.sort((a, b) => a.x - b.x);
      return partes.map((p) => p.text).join("\t");
    })
    .join("\n");
}

function extrairTextoViaFlateLayout(buffer: Buffer): string {
  const streams = inflarStreamsPdf(buffer);
  const elementos = streams.flatMap((stream) => extrairElementosDeStream(stream));
  return montarLayoutPorCoordenadas(elementos);
}

function pdftotextPareceRelatorioInadimplencia(texto: string): boolean {
  return textoPareceRelatorioInadimplencia(texto);
}

async function executarStdin(
  command: string,
  args: readonly string[],
  input: Buffer,
  maxBuffer: number,
  cwd?: string,
): Promise<{ status: number | null; stdout: string }> {
  return new Promise((resolve) => {
    const child = spawn(command, [...args], { stdio: ["pipe", "pipe", "pipe"], cwd });
    const chunks: Buffer[] = [];
    let total = 0;
    let estouro = false;
    child.stdout.on("data", (chunk: Buffer) => {
      total += chunk.length;
      if (total > maxBuffer) {
        estouro = true;
        child.kill("SIGKILL");
        return;
      }
      chunks.push(chunk);
    });
    child.stderr.resume();
    child.on("error", () => resolve({ status: 1, stdout: "" }));
    child.on("close", (status) => {
      if (estouro) {
        resolve({ status: 1, stdout: "" });
        return;
      }
      resolve({ status, stdout: Buffer.concat(chunks).toString("utf8") });
    });
    child.stdin.on("error", () => undefined);
    child.stdin.end(input);
  });
}

export async function extrairTextoViaPdftotextLayout(buffer: Buffer): Promise<string | null> {
  const resultado = await executarStdin("pdftotext", ["-layout", "-", "-"], buffer, 24 * 1024 * 1024);
  if (resultado.status !== 0) return null;
  const texto = resultado.stdout.trim();
  return texto || null;
}

/** Amostra do início do PDF para classificação de layout (IA); não substitui leitura integral. */
export async function extrairTextoAmostraInicioPdf(buffer: Buffer, maxPaginas = 4): Promise<string> {
  const paginas = Math.max(1, Math.min(maxPaginas, 8));
  const resultado = await executarStdin(
    "pdftotext",
    ["-layout", "-f", "1", "-l", String(paginas), "-", "-"],
    buffer,
    8 * 1024 * 1024,
  );
  if (resultado.status === 0 && resultado.stdout.trim()) {
    return resultado.stdout;
  }

  const completo = await extrairTextoViaPdftotextLayout(buffer);
  if (!completo) return "";
  const porFormFeed = completo.split("\f").filter((parte) => parte.trim());
  if (porFormFeed.length > 1) {
    return porFormFeed.slice(0, paginas).join("\f");
  }
  const linhas = completo.split(/\r?\n/);
  const teto = Math.min(linhas.length, paginas * 55);
  return linhas.slice(0, teto).join("\n");
}

async function extrairTextoViaPdftotext(buffer: Buffer): Promise<string | null> {
  const texto = await extrairTextoViaPdftotextLayout(buffer);
  if (!texto || !pdftotextPareceRelatorioInadimplencia(texto)) return null;
  return texto;
}

type ParteTextoPdfJs = { x: number; y: number; str: string };

function montarLinhasPorCoordenadas(partes: ParteTextoPdfJs[], toleranciaY = 4): string[] {
  const linhasPartes: ParteTextoPdfJs[][] = [];
  for (const parte of partes) {
    const linha = linhasPartes.find((item) => Math.abs(item[0]!.y - parte.y) <= toleranciaY);
    if (linha) linha.push(parte);
    else linhasPartes.push([parte]);
  }
  const linhas: string[] = [];
  for (const linha of linhasPartes) {
    linha.sort((a, b) => a.x - b.x);
    const texto = linha
      .map((p) => p.str)
      .join(" ")
      .replace(/\s+/g, " ")
      .trim();
    if (texto) linhas.push(texto);
  }
  return linhas;
}

async function extrairTextoViaPdfJsWorker(buffer: Buffer): Promise<{ texto: string; paginas: number } | null> {
  const script = path.join(process.cwd(), "src/server/workers/extrair-texto-pdf-worker.mts");
  const resultado = await executarStdin(
    process.execPath,
    ["--import", "tsx", script],
    buffer,
    32 * 1024 * 1024,
    process.cwd(),
  );
  if (resultado.status !== 0 || !resultado.stdout.trim()) return null;
  try {
    const parsed = JSON.parse(resultado.stdout) as { texto?: string; paginas?: number } | null;
    if (!parsed?.texto?.trim()) return null;
    return { texto: parsed.texto, paginas: parsed.paginas ?? 1 };
  } catch {
    return null;
  }
}

/** pdfjs fica só no worker Node (`extrair-texto-pdf-interno.ts`) — fora do bundle Next. */
async function extrairTextoViaPdfJs(buffer: Buffer): Promise<{ texto: string; paginas: number } | null> {
  return extrairTextoViaPdfJsWorker(buffer);
}

function textoRelatorioInadimplenciaReconhecivel(texto: string): boolean {
  return textoPareceRelatorioInadimplencia(texto);
}

export async function extrairTextoLegivelPdf(buffer: Buffer): Promise<ResultadoExtracaoTextoPdf> {
  const viaPdftotext = await extrairTextoViaPdftotext(buffer);
  if (viaPdftotext && textoRelatorioInadimplenciaReconhecivel(viaPdftotext)) {
    const paginas = viaPdftotext.match(/Pág:\s*\d+\/\d+/g)?.length;
    return { texto: viaPdftotext, metodo: "pdftotext", paginas };
  }

  const viaPdfJs = await extrairTextoViaPdfJs(buffer);
  if (viaPdfJs && textoRelatorioInadimplenciaReconhecivel(viaPdfJs.texto)) {
    return { texto: viaPdfJs.texto, metodo: "pdfjs", paginas: viaPdfJs.paginas };
  }

  const layout = extrairTextoViaFlateLayout(buffer);
  if (layout.trim() && textoRelatorioInadimplenciaReconhecivel(layout)) {
    return { texto: layout, metodo: "flate_layout" };
  }

  if (viaPdfJs) return { texto: viaPdfJs.texto, metodo: "pdfjs", paginas: viaPdfJs.paginas };
  if (viaPdftotext) {
    const paginas = viaPdftotext.match(/Pág:\s*\d+\/\d+/g)?.length;
    return { texto: viaPdftotext, metodo: "pdftotext", paginas };
  }
  if (layout.trim()) return { texto: layout, metodo: "flate_layout" };

  return { texto: "", metodo: "flate_layout" };
}
