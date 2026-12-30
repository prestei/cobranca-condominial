import {
  instantParaIsoDataOperacional,
  isoOperacionalParaInstant,
} from "@/lib/datetime/fuso-operacional";

export type IdComemoracaoHome =
  | "ano-novo"
  | "pascoa"
  | "natal"
  | "sao-joao"
  | "dia-trabalhador"
  | "consciencia-negra";

export type FaseComemoracaoHome = "antecipacao" | "vespera" | "dia";

export type ComemoracaoHome = {
  id: IdComemoracaoHome;
  fase: FaseComemoracaoHome;
  /** Compatível com checagens antigas: verdadeiro só na véspera. */
  vespera: boolean;
  titulo: string;
  /** SVG estático em `public/comemoracao/{id}.svg`. */
  iconeSrc: string;
  containerClass: string;
  decorClass: string;
};

/** Domingo de Páscoa (calendário ocidental), mês 1–12. */
export function pascoaOcidental(ano: number): { mes: number; dia: number } {
  const a = ano % 19;
  const b = Math.floor(ano / 100);
  const c = ano % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31);
  const dia = ((h + l - 7 * m + 114) % 31) + 1;
  return { mes, dia };
}

function pad2(n: number) {
  return n < 10 ? `0${n}` : String(n);
}

function isoDoAno(ano: number, mes: number, dia: number) {
  return `${ano}-${pad2(mes)}-${pad2(dia)}`;
}

export function isoMaisDias(iso: string, delta: number): string {
  const base = isoOperacionalParaInstant(`${iso}T12:00:00`);
  const proximo = new Date(base.getTime() + delta * 86_400_000);
  return instantParaIsoDataOperacional(proximo);
}

function montarComemoracao(
  id: IdComemoracaoHome,
  fase: FaseComemoracaoHome,
): Pick<ComemoracaoHome, "id" | "fase" | "vespera" | "titulo" | "iconeSrc" | "containerClass" | "decorClass"> {
  const tema = TEMAS[id];
  return {
    id,
    fase,
    vespera: fase === "vespera",
    titulo: tema.titulo,
    iconeSrc: `/comemoracao/${id}.svg`,
    containerClass: tema.containerClass,
    decorClass: tema.decorClass,
  };
}

const TEMAS: Record<IdComemoracaoHome, Omit<ComemoracaoHome, "id" | "fase" | "vespera" | "iconeSrc">> = {
  "ano-novo": {
    titulo: "Ano Novo",
    containerClass:
      "border-brass/35 bg-[linear-gradient(135deg,color-mix(in_srgb,var(--color-gold-subtle)_90%,white),color-mix(in_srgb,var(--color-brass)_12%,white))]",
    decorClass: "from-brass/20",
  },
  pascoa: {
    titulo: "Páscoa",
    containerClass:
      "border-status-settled/30 bg-[linear-gradient(135deg,color-mix(in_srgb,var(--color-status-settled)_10%,white),color-mix(in_srgb,var(--color-tertiary-fixed)_35%,white))]",
    decorClass: "from-status-settled/25",
  },
  natal: {
    titulo: "Natal",
    containerClass:
      "border-status-settled/35 bg-[linear-gradient(135deg,color-mix(in_srgb,var(--color-status-settled)_12%,white),color-mix(in_srgb,var(--color-status-critical)_8%,white))]",
    decorClass: "from-status-settled/20",
  },
  "sao-joao": {
    titulo: "São João",
    containerClass:
      "border-brass/40 bg-[linear-gradient(135deg,color-mix(in_srgb,var(--color-gold-subtle)_95%,white),color-mix(in_srgb,var(--color-status-pending)_18%,white))]",
    decorClass: "from-status-pending/25",
  },
  "dia-trabalhador": {
    titulo: "Dia do Trabalhador",
    containerClass:
      "border-primary-container/25 bg-[linear-gradient(135deg,color-mix(in_srgb,var(--color-primary-fixed)_45%,white),color-mix(in_srgb,var(--color-inverse-primary)_12%,white))]",
    decorClass: "from-primary-container/15",
  },
  "consciencia-negra": {
    titulo: "Consciência Negra",
    containerClass:
      "border-on-surface/15 bg-[linear-gradient(135deg,color-mix(in_srgb,var(--color-surface-subtle)_80%,#1a1a1a_8%),color-mix(in_srgb,var(--color-status-settled)_14%,white))]",
    decorClass: "from-on-surface/10",
  },
};

type OcorrenciaFixa = { id: IdComemoracaoHome; iso: string; fase: FaseComemoracaoHome };

/** Ano Novo na home: 30/12 a 01/01 (fuso operacional). */
function ocorrenciasAnoNovoNoAno(ano: number): OcorrenciaFixa[] {
  return [
    { id: "ano-novo", iso: isoDoAno(ano, 12, 30), fase: "antecipacao" },
    { id: "ano-novo", iso: isoDoAno(ano, 12, 31), fase: "vespera" },
    { id: "ano-novo", iso: isoDoAno(ano + 1, 1, 1), fase: "dia" },
  ];
}

function ocorrenciasFixasNoAno(ano: number): OcorrenciaFixa[] {
  const pascoa = pascoaOcidental(ano);
  const diaPascoa = isoDoAno(ano, pascoa.mes, pascoa.dia);

  return [
    { id: "dia-trabalhador", iso: isoDoAno(ano, 4, 30), fase: "vespera" },
    { id: "dia-trabalhador", iso: isoDoAno(ano, 5, 1), fase: "dia" },
    { id: "pascoa", iso: isoMaisDias(diaPascoa, -1), fase: "vespera" },
    { id: "pascoa", iso: diaPascoa, fase: "dia" },
    { id: "sao-joao", iso: isoDoAno(ano, 6, 23), fase: "vespera" },
    { id: "sao-joao", iso: isoDoAno(ano, 6, 24), fase: "dia" },
    { id: "consciencia-negra", iso: isoDoAno(ano, 11, 19), fase: "vespera" },
    { id: "consciencia-negra", iso: isoDoAno(ano, 11, 20), fase: "dia" },
    { id: "natal", iso: isoDoAno(ano, 12, 24), fase: "vespera" },
    { id: "natal", iso: isoDoAno(ano, 12, 25), fase: "dia" },
  ];
}

export function chaveComemoracaoHome(isoDia: string, comemoracao: ComemoracaoHome) {
  return `${isoDia}|${comemoracao.id}|${comemoracao.fase}`;
}

/** Comemoração ativa na home (véspera ou dia), no fuso operacional. */
export function resolverComemoracaoHome(referencia: Date = new Date()): ComemoracaoHome | null {
  const hoje = instantParaIsoDataOperacional(referencia);
  const ano = Number(hoje.slice(0, 4));

  const ocorrencias = [
    ...ocorrenciasAnoNovoNoAno(ano - 1),
    ...ocorrenciasAnoNovoNoAno(ano),
    ...ocorrenciasAnoNovoNoAno(ano + 1),
    ...ocorrenciasFixasNoAno(ano - 1),
    ...ocorrenciasFixasNoAno(ano),
    ...ocorrenciasFixasNoAno(ano + 1),
  ];

  const hojeOcorrencia = ocorrencias.find((item) => item.iso === hoje);
  if (!hojeOcorrencia) return null;

  return montarComemoracao(hojeOcorrencia.id, hojeOcorrencia.fase);
}