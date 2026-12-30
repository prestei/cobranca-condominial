import {
  instantParaIsoDataOperacional,
  isoOperacionalParaInstant,
} from "@/lib/datetime/fuso-operacional";
import { type ComemoracaoHome, type IdComemoracaoHome } from "@/shared/lib/comemoracao-home";

function pad2(n: number) {
  return n < 10 ? `0${n}` : String(n);
}

function isoDoAno(ano: number, mes: number, dia: number) {
  return `${ano}-${pad2(mes)}-${pad2(dia)}`;
}

function anoDaData(iso: string): number {
  return Number(iso.slice(0, 4));
}

function viradaAnoNovoIso(hojeIso: string): string {
  const ano = anoDaData(hojeIso);
  const mes = Number(hojeIso.slice(5, 7));
  const alvoAno = mes === 1 && hojeIso.endsWith("-01-01") ? ano : ano + 1;
  return isoDoAno(alvoAno, 1, 1);
}

const TITULO_DESTAQUE: Record<
  IdComemoracaoHome,
  Partial<Record<ComemoracaoHome["fase"], string>> & { dia?: string; vespera?: string; antecipacao?: string }
> = {
  "ano-novo": {},
  pascoa: { vespera: "Véspera de Páscoa", dia: "Feliz Páscoa!" },
  natal: { vespera: "Véspera de Natal", dia: "Feliz Natal!" },
  "sao-joao": { vespera: "Véspera de São João", dia: "Feliz São João!" },
  "dia-trabalhador": { vespera: "Dia do Trabalhador", dia: "Feliz 1º de Maio!" },
  "consciencia-negra": { vespera: "Consciência Negra", dia: "Dia da Consciência Negra" },
};

export function tituloDestaqueComemoracao(
  comemoracao: ComemoracaoHome,
  referencia: Date = new Date(),
): string {
  if (comemoracao.id === "ano-novo") {
    const hoje = instantParaIsoDataOperacional(referencia);
    const anoVirada = anoDaData(viradaAnoNovoIso(hoje));
    if (comemoracao.fase === "dia") return `Feliz ${anoVirada}!`;
    return `Que venha ${anoVirada}`;
  }

  const mapa = TITULO_DESTAQUE[comemoracao.id];
  return mapa[comemoracao.fase] ?? comemoracao.titulo;
}

export function etiquetaComemoracaoHome(
  comemoracao: ComemoracaoHome,
  referencia: Date = new Date(),
): string {
  if (comemoracao.id === "ano-novo") {
    if (comemoracao.fase === "dia") return "Feliz Ano Novo!";
    return "";
  }

  if (comemoracao.fase === "vespera") return `Véspera de ${comemoracao.titulo}`;
  if (comemoracao.fase === "dia") return `Hoje é ${comemoracao.titulo}`;
  return comemoracao.titulo;
}

/** Cores do cartão comemorativo (base visual Ano Novo). */
export const COMEMORACAO_CARTAO = {
  fundo: "#fcefd2",
  borda: "#f0d49a",
  titulo: "#14233b",
  subtitulo: "#475067",
  etiquetaFundo: "#14233b",
  etiquetaTexto: "#ffe2a0",
} as const;

export function usaFogosNoCartao(id: IdComemoracaoHome): boolean {
  return id === "ano-novo" || id === "sao-joao";
}
