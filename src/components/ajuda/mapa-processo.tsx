"use client";

import { Fragment, useState, type ReactNode } from "react";
import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import {
  ArrowDown,
  ArrowRight,
  BarChart3,
  Bell,
  Building2,
  CalendarClock,
  Check,
  CheckCircle2,
  ClipboardList,
  Cloud,
  DoorOpen,
  FileUp,
  Handshake,
  Headset,
  LayoutDashboard,
  ListOrdered,
  Route,
  Scale,
  ScrollText,
  Shield,
  Split,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { Icon } from "@/components/ui/icon";
import type { IconeMapaProcesso } from "@/lib/ajuda/mapa-processo-etapas";
import {
  ABAS_MAPA_LOGICO,
  DECISAO_ACORDO,
  DECISAO_QUITACAO,
  LEGENDA_MAPA,
  NOS_PROTOTIPO,
  PAINEL_EXCECOES,
  PAINEL_EXEMPLO,
  PAINEL_REGRAS,
  type ModoMapaLogico,
  type NoPrototipo,
  type PaletaPrototipo,
} from "@/lib/ajuda/mapa-logico-dados";
import { MAPA_BLOCOS_FLUXO, MAPA_GOVERNANCA, type NoMapaSistema } from "@/lib/ajuda/mapa-sistema-grafo";
import {
  DESTAQUE_PRINCIPIO,
  FLUXO_NEGOCIACAO,
  NOTA_JURIDICO,
  PERMISSOES_JURIDICO,
  REGRA_NEGOCIACAO_FILA,
  SITUACOES_FILA,
  SITUACOES_FORA_FILA,
  TRES_CONCEITOS,
} from "@/lib/ajuda/mapa-regras-conteudo";
import type { ModuloPermissao } from "@/lib/permissions/modulos";

export const MAPA_PROCESSO_ICONES: Record<IconeMapaProcesso, LucideIcon> = {
  building: Building2,
  fileUp: FileUp,
  wallet: Wallet,
  door: DoorOpen,
  users: Users,
  clipboard: ClipboardList,
  calendar: CalendarClock,
  layout: LayoutDashboard,
  handshake: Handshake,
  scale: Scale,
  checkCircle: CheckCircle2,
  barChart: BarChart3,
  shield: Shield,
  scroll: ScrollText,
  bell: Bell,
  cloud: Cloud,
  headset: Headset,
};

const PALETA_CAIXA: Record<PaletaPrototipo, string> = {
  neutro: "bg-surface-container-high",
  laranja: "bg-secondary-fixed/75",
  roxo: "bg-primary-fixed/85",
  teal: "bg-primary-fixed/65",
  verde: "bg-primary-fixed",
  azul: "bg-primary-container",
};
const PALETA_ICONE: Record<PaletaPrototipo, string> = {
  neutro: "bg-surface-card text-on-surface-variant",
  laranja: "bg-surface-card text-secondary-container",
  roxo: "bg-surface-card text-primary-container",
  teal: "bg-surface-card text-primary-container",
  verde: "bg-primary-container text-on-primary",
  azul: "bg-primary-fixed text-primary-container",
};
const PALETA_LEGENDA: Record<PaletaPrototipo, string> = {
  neutro: "bg-outline-variant",
  laranja: "bg-secondary-container",
  roxo: "bg-primary-container",
  teal: "bg-primary-container",
  verde: "bg-primary-container",
  azul: "bg-primary-container",
};
function destacado(no: NoPrototipo, modo: ModoMapaLogico) {
  return modo === "completo" || no.foco.includes(modo);
}
function RotuloRamo({ children }: { children: ReactNode }) {
  return (
    <span className="rounded-md bg-surface-card px-sm py-0.5 text-[0.625rem] font-semibold uppercase tracking-wide text-on-surface-variant shadow-card">
      {children}
    </span>
  );
}
function ConectoresEntreItens() {
  return (
    <>
      <span className="inline-flex py-xs text-on-surface-variant/45 min-[900px]:hidden" aria-hidden>
        <Icon icon={ArrowDown} size="sm" />
      </span>
      <span className="hidden shrink-0 px-xs text-on-surface-variant/45 min-[900px]:inline-flex" aria-hidden>
        <Icon icon={ArrowRight} size="sm" />
      </span>
    </>
  );
}
function CaixaPrototipo({ no, modo, className = "" }: { no: NoPrototipo; modo: ModoMapaLogico; className?: string }) {
  const Icone = MAPA_PROCESSO_ICONES[no.icone];
  const ativo = destacado(no, modo);
  return (
    <article
      className={`flex w-full max-w-[11.5rem] min-w-[9.5rem] flex-col items-center rounded-2xl px-sm pb-md pt-md shadow-card transition-opacity ${PALETA_CAIXA[no.paleta]} ${
        ativo ? "opacity-100" : "opacity-40 saturate-50"
      } ${className}`}
    >
      <span
        className={`inline-flex size-12 items-center justify-center rounded-full shadow-card ${PALETA_ICONE[no.paleta]}`}
      >
        <Icon icon={Icone} size="md" aria-hidden />
      </span>
      <h3 className="mt-sm text-center text-body-sm font-bold leading-tight text-on-surface">{no.titulo}</h3>
      <p className="mt-xs px-xs text-center text-[0.6875rem] leading-snug text-on-surface-variant">{no.descricao}</p>
    </article>
  );
}
function DecisaoPrototipo({
  titulo,
  modo,
  idFoco,
}: {
  titulo: string;
  modo: ModoMapaLogico;
  idFoco: ModoMapaLogico[];
}) {
  const ativo = modo === "completo" || idFoco.includes(modo);
  return (
    <div
      className={`flex w-full max-w-[7rem] min-w-[5.5rem] flex-col items-center justify-center px-xs ${ativo ? "opacity-100" : "opacity-45"}`}
    >
      <div className="relative flex size-16 items-center justify-center sm:size-[4.5rem]">
        <div className="absolute inset-0 rotate-45 rounded-lg bg-primary-container shadow-card" />
        <p className="relative z-[1] max-w-[4.25rem] text-center text-[0.625rem] font-bold leading-tight text-on-primary sm:text-[0.6875rem]">
          {titulo}
        </p>
      </div>
    </div>
  );
}
function FaixaFluxo({ children }: { children: ReactNode[] }) {
  return (
    <div className="w-full overflow-x-auto pb-xs [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      <div className="mx-auto flex w-max max-w-full flex-col items-center gap-sm min-[900px]:flex-row min-[900px]:flex-nowrap min-[900px]:items-center min-[900px]:justify-center min-[900px]:gap-lg">
        {children.map((child, index) => (
          <Fragment key={index}>
            <div className="flex w-full flex-col items-center min-[900px]:w-auto min-[900px]:shrink-0">{child}</div>
            {index < children.length - 1 ? <ConectoresEntreItens /> : null}
          </Fragment>
        ))}
      </div>
    </div>
  );
}
function RamosDecisao({
  sim,
  nao,
}: {
  sim: ReactNode;
  nao: ReactNode;
}) {
  return (
    <div className="flex w-full flex-col items-stretch gap-md border-y border-border-subtle/80 py-md min-[640px]:flex-row min-[640px]:items-start min-[640px]:justify-center min-[640px]:gap-xl">
      <div className="flex min-w-0 flex-1 flex-col items-center gap-sm min-[640px]:max-w-[13rem] min-[640px]:flex-initial">
        <RotuloRamo>Sim</RotuloRamo>
        {sim}
      </div>
      <div
        className="hidden w-px shrink-0 self-stretch bg-border-subtle/80 min-[640px]:block"
        aria-hidden
      />
      <div className="flex min-w-0 flex-1 flex-col items-center gap-sm min-[640px]:max-w-[13rem] min-[640px]:flex-initial">
        <RotuloRamo>Não</RotuloRamo>
        {nao}
      </div>
    </div>
  );
}
function RotuloFaixa({ children }: { children: ReactNode }) {
  return (
    <p className="w-full text-center text-[0.6875rem] font-semibold uppercase tracking-wide text-on-surface-variant">
      {children}
    </p>
  );
}
function FluxoPrototipo({ modo }: { modo: ModoMapaLogico }) {
  const cad = NOS_PROTOTIPO.cadastro;
  const imp = NOS_PROTOTIPO.importacao;
  const u = NOS_PROTOTIPO.unidade;
  const i = NOS_PROTOTIPO.inadimplencia;
  const q = NOS_PROTOTIPO.quitacao;
  const f = NOS_PROTOTIPO.fila;
  const a = NOS_PROTOTIPO.atendimento;
  const n = NOS_PROTOTIPO.negociacao;
  const ac = NOS_PROTOTIPO.acordo;
  const j = NOS_PROTOTIPO.juridico;
  return (
    <div className="w-full rounded-2xl border border-border-subtle bg-surface-container-low/95 p-md pb-lg min-[768px]:p-lg min-[768px]:pr-20">
      <div className="flex w-full flex-col gap-xl">
        <div className="flex w-full flex-col gap-sm">
          <RotuloFaixa>Entrada de dados</RotuloFaixa>
          <FaixaFluxo>
            <CaixaPrototipo no={cad} modo={modo} />
            <CaixaPrototipo no={imp} modo={modo} />
            <CaixaPrototipo no={u} modo={modo} />
          </FaixaFluxo>
        </div>
        <div className="flex w-full flex-col gap-sm">
          <RotuloFaixa>Inadimplência e cobrança</RotuloFaixa>
          <FaixaFluxo>
            <CaixaPrototipo no={i} modo={modo} />
            <DecisaoPrototipo titulo={DECISAO_QUITACAO.titulo} modo={modo} idFoco={["completo", "inadimplencia"]} />
          </FaixaFluxo>
        </div>
        <RamosDecisao
          sim={<CaixaPrototipo no={q} modo={modo} />}
          nao={
            <p className="w-full max-w-[13rem] text-center text-body-sm leading-relaxed text-on-surface-variant">
              Segue para a fila de cobrança e carteira do RE.
            </p>
          }
        />
        <div className="flex w-full flex-col gap-sm">
          <RotuloFaixa>Fila, atendimento e desfechos</RotuloFaixa>
          <FaixaFluxo>
            <CaixaPrototipo no={f} modo={modo} />
            <CaixaPrototipo no={a} modo={modo} />
            <CaixaPrototipo no={n} modo={modo} />
            <DecisaoPrototipo titulo={DECISAO_ACORDO.titulo} modo={modo} idFoco={["completo", "negociacao"]} />
          </FaixaFluxo>
        </div>
        <RamosDecisao sim={<CaixaPrototipo no={ac} modo={modo} />} nao={<CaixaPrototipo no={j} modo={modo} />} />
      </div>
    </div>
  );
}
function PainelRodape() {
  return (
    <div className="grid w-full grid-cols-1 gap-md min-[960px]:grid-cols-3">
      <div className="rounded-2xl border border-border-subtle bg-surface-card p-lg shadow-card">
        <h3 className="text-body-md font-bold text-on-surface">Regras importantes</h3>
        <ul className="mt-md space-y-sm text-body-sm text-on-surface-variant">
          {PAINEL_REGRAS.map((item) => (
            <li key={item} className="flex gap-sm">
              <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-primary-container" aria-hidden />
              {item}
            </li>
          ))}
        </ul>
      </div>
      <div className="rounded-2xl border border-border-subtle bg-surface-card p-lg shadow-card">
        <h3 className="text-body-md font-bold text-on-surface">Exemplo prático</h3>
        <p className="mt-md text-body-sm leading-relaxed text-on-surface-variant">{PAINEL_EXEMPLO}</p>
      </div>
      <div className="rounded-2xl border border-border-subtle bg-surface-card p-lg shadow-card">
        <h3 className="text-body-md font-bold text-on-surface">Exceções</h3>
        <ul className="mt-md space-y-sm text-body-sm text-on-surface-variant">
          {PAINEL_EXCECOES.map((item) => (
            <li key={item} className="flex gap-sm">
              <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-secondary-container" aria-hidden />
              {item}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
function MapaLogicoView() {
  const [modo, setModo] = useState<ModoMapaLogico>("completo");
  return (
    <div className="flex w-full min-w-0 flex-col gap-lg">
      <div
        className="flex w-full flex-wrap gap-1 rounded-xl border border-border-subtle bg-surface-container-low p-1"
        role="tablist"
        aria-label="Recorte do mapa"
      >
        {ABAS_MAPA_LOGICO.map((aba) => {
          const selecionada = modo === aba.id;
          return (
            <button
              key={aba.id}
              type="button"
              role="tab"
              aria-selected={selecionada}
              onClick={() => setModo(aba.id)}
              className={`cursor-pointer rounded-lg px-md py-sm text-body-sm font-medium transition-colors focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brass ${
                selecionada
                  ? "bg-primary-container text-on-primary shadow-card"
                  : "text-on-surface-variant hover:bg-surface-card hover:text-on-surface"
              }`}
            >
              {aba.rotulo}
            </button>
          );
        })}
      </div>
      <FluxoPrototipo modo={modo} />
      <div className="flex w-full flex-wrap items-center gap-md border-t border-border-subtle pt-md">
        <span className="text-body-sm font-semibold text-on-surface">Legenda</span>
        <ul className="flex flex-wrap gap-md text-body-sm text-on-surface-variant">
          {LEGENDA_MAPA.map((item) => (
            <li key={item.rotulo} className="inline-flex items-center gap-xs">
              <span className={`size-2.5 rounded-full ${PALETA_LEGENDA[item.paleta]}`} aria-hidden />
              {item.rotulo}
            </li>
          ))}
        </ul>
      </div>
      <PainelRodape />
    </div>
  );
}

const FAIXA_BLOCO: Record<string, string> = {
  cadastro: "border-l-primary-container",
  dados: "border-l-secondary-container",
  operacao: "border-l-primary-container",
  desfechos: "border-l-tertiary-container",
  analise: "border-l-outline",
};
type MapaSistemaDiagramaProps = {
  podeAcessarModulo: (modulo: ModuloPermissao) => boolean;
};
type ChipModuloProps = {
  no: NoMapaSistema;
  podeAcessarModulo: (modulo: ModuloPermissao) => boolean;
};
function ChipModulo({ no, podeAcessarModulo }: ChipModuloProps) {
  const Icone = MAPA_PROCESSO_ICONES[no.icone];
  const podeIr = Boolean(no.href && no.modulo && podeAcessarModulo(no.modulo));
  const hub = no.hub;
  const informativo = no.informativo;
  const classChip = `inline-flex min-w-0 max-w-full items-center gap-xs rounded-lg border px-sm py-xs text-body-sm ${
    hub
      ? "border-primary-container bg-primary-fixed/40 font-semibold text-on-surface shadow-card ring-1 ring-primary-container/20"
      : informativo
        ? "border-dashed border-border-subtle bg-transparent text-on-surface-variant"
        : "border-border-subtle bg-surface-card text-on-surface shadow-card hover:border-primary-container/35"
  }`;
  const conteudo = (
    <>
      <span
        className={`inline-flex size-7 shrink-0 items-center justify-center rounded-md ${
          hub ? "bg-primary-container text-on-primary" : "bg-primary-fixed/45 text-primary-container"
        }`}
      >
        <Icon icon={Icone} size="sm" aria-hidden />
      </span>
      <span className="truncate">{no.titulo}</span>
    </>
  );
  if (podeIr && no.href) {
    return (
      <Link
        href={no.href}
        className={`${classChip} transition-[border-color,transform] hover:-translate-y-px focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brass`}
      >
        {conteudo}
      </Link>
    );
  }
  return (
    <span
      className={classChip}
      title={no.href && no.modulo ? "Sem permissão" : informativo ? "Integração externa" : undefined}
    >
      {conteudo}
    </span>
  );
}
function SetaHorizontal() {
  return (
    <span className="inline-flex shrink-0 px-0.5 text-primary-container/50" aria-hidden>
      <Icon icon={ArrowRight} size="sm" />
    </span>
  );
}
function LinhaFluxo({
  nos,
  podeAcessarModulo,
}: {
  nos: readonly NoMapaSistema[];
  podeAcessarModulo: (modulo: ModuloPermissao) => boolean;
}) {
  if (nos.length === 0) return null;
  return (
    <>
      <div className="hidden min-w-0 flex-wrap items-center gap-0.5 min-[560px]:flex">
        {nos.map((no, index) => (
          <div key={no.id} className="flex min-w-0 items-center">
            <ChipModulo no={no} podeAcessarModulo={podeAcessarModulo} />
            {index < nos.length - 1 ? <SetaHorizontal /> : null}
          </div>
        ))}
      </div>
      <div className="flex flex-col items-stretch gap-xs min-[560px]:hidden">
        {nos.map((no, index) => (
          <div key={no.id} className="flex flex-col items-center gap-xs">
            <ChipModulo no={no} podeAcessarModulo={podeAcessarModulo} />
            {index < nos.length - 1 ? (
              <Icon icon={ArrowDown} size="sm" className="text-primary-container/50" aria-hidden />
            ) : null}
          </div>
        ))}
      </div>
    </>
  );
}
export function MapaSistemaDiagrama({ podeAcessarModulo }: MapaSistemaDiagramaProps) {
  return (
    <div className="flex w-full min-w-0 flex-col gap-sm">
      <div className="rounded-xl border border-dashed border-border-subtle bg-surface-muted/35 px-md py-sm">
        <p className="text-[0.6875rem] font-semibold uppercase tracking-wide text-on-surface-variant">
          Apoio — permissões e auditoria
        </p>
        <div className="mt-xs flex flex-wrap gap-xs">
          {MAPA_GOVERNANCA.map((no) => (
            <ChipModulo key={no.id} no={no} podeAcessarModulo={podeAcessarModulo} />
          ))}
        </div>
      </div>
      <ol className="m-0 flex list-none flex-col gap-sm p-0">
        {MAPA_BLOCOS_FLUXO.map((bloco) => (
          <li
            key={bloco.id}
            className={`flex gap-sm rounded-card border border-border-subtle border-l-4 bg-surface-card px-md py-sm shadow-card ${FAIXA_BLOCO[bloco.id] ?? "border-l-outline"}`}
          >
            <span
              className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary-container text-body-sm font-bold text-on-primary tabular-nums shadow-button"
              aria-hidden
            >
              {bloco.ordem}
            </span>
            <div className="min-w-0 flex-1">
              <h3 className="text-body-md font-semibold text-on-surface">{bloco.titulo}</h3>
              <p className="text-body-sm text-on-surface-variant">{bloco.subtitulo}</p>
              {bloco.nos.length > 0 ? (
                <div className="mt-sm">
                  <LinhaFluxo nos={bloco.nos} podeAcessarModulo={podeAcessarModulo} />
                </div>
              ) : null}
              {bloco.ramificacoes && bloco.ramificacoes.length > 0 ? (
                <div className="mt-sm flex flex-wrap gap-xs border-t border-border-subtle/80 pt-sm">
                  {bloco.ramificacoes.map((no) => (
                    <ChipModulo key={no.id} no={no} podeAcessarModulo={podeAcessarModulo} />
                  ))}
                </div>
              ) : null}
            </div>
          </li>
        ))}
      </ol>
      <p className="flex items-start gap-xs text-body-sm text-on-surface-variant">
        <Icon icon={Route} size="sm" className="mt-0.5 shrink-0 text-primary-container" aria-hidden />
        <span>
          Siga do <strong className="font-semibold text-on-surface">1 ao 5</strong>. No passo 3, toque em{" "}
          <strong className="font-semibold text-on-surface">Fila e palitagem</strong> para abrir seu dia a dia.
        </span>
      </p>
    </div>
  );
}

function SecaoRegra({
  id,
  titulo,
  descricao,
  icon,
  children,
  className = "",
}: {
  id: string;
  titulo: string;
  descricao?: string;
  icon: LucideIcon;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      aria-labelledby={id}
      className={`overflow-hidden rounded-card border border-border-subtle bg-surface-card shadow-card ${className}`}
    >
      <div className="flex gap-sm border-b border-border-subtle bg-surface-container-low/70 px-md py-sm">
        <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary-fixed/45 text-primary-container">
          <Icon icon={icon} size="sm" aria-hidden />
        </span>
        <div className="min-w-0">
          <h2 id={id} className="text-body-md font-semibold text-on-surface">
            {titulo}
          </h2>
          {descricao ? <p className="text-body-sm text-on-surface-variant">{descricao}</p> : null}
        </div>
      </div>
      <div className="px-md py-md">{children}</div>
    </section>
  );
}
function Selo({ children, variante }: { children: ReactNode; variante: "fila" | "fora" }) {
  const cls =
    variante === "fila"
      ? "border-primary-container/35 bg-primary-fixed/35 text-on-surface"
      : "border-border-subtle bg-surface-muted text-on-surface-variant";
  return (
    <span className={`inline-flex rounded-full border px-sm py-0.5 text-[0.6875rem] font-medium leading-snug ${cls}`}>
      {children}
    </span>
  );
}
function IconePermissao({ ativo, rotulo }: { ativo: boolean; rotulo: string }) {
  return (
    <span className="inline-flex items-center gap-xs text-body-sm">
      <span
        className={`inline-flex size-7 items-center justify-center rounded-full ${
          ativo ? "bg-primary-container text-on-primary" : "bg-surface-muted text-on-surface-variant"
        }`}
      >
        <Icon icon={ativo ? Check : X} size="sm" aria-hidden />
      </span>
      <span className={ativo ? "font-medium text-on-surface" : "text-on-surface-variant"}>{rotulo}</span>
    </span>
  );
}
const ACCENT_CONCEITO: Record<(typeof TRES_CONCEITOS)[number]["id"], string> = {
  inadimplencia: "border-l-secondary-container",
  fila: "border-l-primary-container",
  atendimento: "border-l-tertiary-container",
};
export function MapaRegrasVisuais() {
  return (
    <div className="flex flex-col gap-md">
      <div className="rounded-card border border-primary-container/20 bg-primary-fixed/25 px-md py-md shadow-card">
        <p className="text-body-md font-medium leading-snug text-on-surface">{DESTAQUE_PRINCIPIO}</p>
      </div>
      <SecaoRegra
        id="regra-tres-conceitos"
        titulo="Não confunda estes três"
        descricao="Cada um responde a uma pergunta diferente."
        icon={Split}
      >
        <ul className="grid grid-cols-1 gap-sm min-[720px]:grid-cols-3">
          {TRES_CONCEITOS.map((item) => {
            const Icone = MAPA_PROCESSO_ICONES[item.icone];
            return (
              <li
                key={item.id}
                className={`flex min-w-0 flex-col rounded-lg border border-border-subtle border-l-4 bg-surface-container-lowest/90 p-md ${ACCENT_CONCEITO[item.id]}`}
              >
                <span className="inline-flex size-10 items-center justify-center rounded-xl bg-surface-card text-primary-container shadow-card">
                  <Icon icon={Icone} size="sm" aria-hidden />
                </span>
                <h3 className="mt-sm text-body-md font-semibold text-on-surface">{item.titulo}</h3>
                <p className="mt-xs text-body-sm text-on-surface">{item.resumo}</p>
                <p className="mt-sm text-[0.6875rem] leading-snug text-on-surface-variant">{item.onde}</p>
              </li>
            );
          })}
        </ul>
      </SecaoRegra>
      <SecaoRegra id="regra-fila" titulo="Quem aparece na fila?" icon={ListOrdered}>
        <div className="grid grid-cols-1 gap-sm min-[560px]:grid-cols-2">
          <div className="rounded-xl border border-primary-container/25 bg-primary-fixed/20 p-md">
            <p className="text-label-md font-semibold text-primary-container">Entra na fila</p>
            <div className="mt-sm flex flex-wrap gap-xs">
              {SITUACOES_FILA.map((s) => (
                <Selo key={s} variante="fila">
                  {s}
                </Selo>
              ))}
            </div>
          </div>
          <div className="rounded-xl border border-border-subtle bg-surface-muted/50 p-md">
            <p className="text-label-md font-semibold text-on-surface-variant">Fica fora</p>
            <div className="mt-sm flex flex-wrap gap-xs">
              {SITUACOES_FORA_FILA.map((s) => (
                <Selo key={s} variante="fora">
                  {s}
                </Selo>
              ))}
            </div>
            <p className="mt-md text-body-sm text-on-surface-variant">
              Dá para ter débito em aberto e ainda assim estar fora (ex.: Prescrita).
            </p>
          </div>
        </div>
      </SecaoRegra>
      <SecaoRegra
        id="regra-negociacao"
        titulo="Negociação"
        descricao="Proposta e acordo não substituem a fila."
        icon={Handshake}
      >
        <ol className="grid grid-cols-1 gap-sm min-[640px]:grid-cols-3">
          {FLUXO_NEGOCIACAO.map((item, index) => (
            <li
              key={item.passo}
              className="relative flex flex-col rounded-lg border border-border-subtle bg-surface-container-lowest/80 p-sm"
            >
              <span className="text-[0.6875rem] font-bold uppercase tracking-wide text-on-surface-variant">
                Passo {index + 1}
              </span>
              <span className="mt-xs text-body-sm font-semibold text-on-surface">{item.passo}</span>
              <span className="mt-xs text-body-sm text-on-surface-variant">{item.efeito}</span>
            </li>
          ))}
        </ol>
        <p className="mt-md flex gap-sm rounded-lg border border-primary-container/30 bg-primary-fixed/30 px-sm py-sm text-body-sm text-on-surface">
          <Icon icon={Handshake} size="sm" className="mt-0.5 shrink-0 text-primary-container" aria-hidden />
          {REGRA_NEGOCIACAO_FILA}
        </p>
      </SecaoRegra>
      <SecaoRegra
        id="regra-juridico"
        titulo="Jurídico — quem faz o quê"
        descricao="Solicitar exige jurídico · criar. Aprovação é da gestão. Acompanhar usa ler / editar no seu escopo."
        icon={Scale}
      >
        <ul className="grid grid-cols-1 gap-sm min-[560px]:grid-cols-3">
          {PERMISSOES_JURIDICO.map((row) => (
            <li
              key={row.perfil}
              className="flex flex-col gap-sm rounded-xl border border-border-subtle bg-surface-container-lowest/90 p-md"
            >
              <div className="flex items-center gap-xs">
                <span className="inline-flex size-8 items-center justify-center rounded-lg bg-primary-fixed/40 text-primary-container">
                  <Icon icon={Shield} size="sm" aria-hidden />
                </span>
                <span className="text-body-md font-semibold text-on-surface">{row.perfil}</span>
              </div>
              <IconePermissao
                ativo={row.encaminhar}
                rotulo={row.perfil === "Administradora" ? "Encaminhar / aprovar" : "Solicitar encaminhamento"}
              />
              <IconePermissao ativo={row.acompanhar} rotulo="Acompanhar" />
            </li>
          ))}
        </ul>
        <p className="mt-md text-body-sm text-on-surface-variant">{NOTA_JURIDICO}</p>
      </SecaoRegra>
    </div>
  );
}

type MapaProcessoViewProps = {
  podeAcessarModulo: (modulo: ModuloPermissao) => boolean;
};
export function MapaProcessoView(_props: MapaProcessoViewProps) {
  return (
    <div className="flex w-full min-w-0 flex-col">
      <MapaLogicoView />
    </div>
  );
}
