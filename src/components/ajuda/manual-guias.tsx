"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowUpRight,
  BookOpen,
  ChevronRight,
  Expand,
  ImageOff,
  Lightbulb,
  Route,
  Scale,
} from "lucide-react";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
import { PageContent, PageHeader } from "@/components/layout/page-header";
import { WorkspaceShell } from "@/components/layout/workspace-shell";
import { capturaAjudaSrc } from "@/lib/ajuda/capture-screen-context";
import type { GuiaManual } from "@/lib/ajuda/manual-guias";

const dimensoesCaptura = { width: 1440, height: 900 } as const;

const sizesCapturaPorVariante = {
  hero: "(min-width: 1024px) 720px, 100vw",
  card: "(min-width: 768px) 320px, 100vw",
  thumb: "280px",
  cover: "(min-width: 768px) 33vw, 100vw",
} as const;

function MolduraNavegador({
  children,
  className,
  chromeClassName,
}: {
  children: ReactNode;
  className?: string;
  chromeClassName?: string;
}) {
  return (
    <div
      className={`overflow-hidden rounded-xl border border-outline-variant bg-surface-muted/30 shadow-card ${className ?? ""}`}
    >
      <div
        className={`flex items-center gap-1.5 border-b border-border-subtle bg-surface-muted px-sm py-xs ${chromeClassName ?? ""}`}
        aria-hidden
      >
        <span className="size-2.5 rounded-full bg-status-error/75" />
        <span className="size-2.5 rounded-full bg-status-pending/90" />
        <span className="size-2.5 rounded-full bg-status-success/80" />
        <span className="ml-xs h-5 min-w-0 flex-1 rounded-md bg-surface-card/80" />
      </div>
      {children}
    </div>
  );
}

function CapturaImagem({
  src,
  alt,
  sizes,
  priority,
  className,
}: {
  src: string;
  alt: string;
  sizes: string;
  priority?: boolean;
  className?: string;
}) {
  const [indisponivel, setIndisponivel] = useState(false);

  if (indisponivel) {
    return (
      <div
        className="absolute inset-0 flex flex-col items-center justify-center gap-xs bg-gradient-to-br from-primary-fixed/35 via-surface-muted to-surface-subtle px-sm text-center"
        role="img"
        aria-label={alt}
      >
        <Icon icon={ImageOff} size="md" className="text-on-surface-variant/80" aria-hidden />
        <span className="text-label-sm font-medium text-on-surface-variant">Captura em breve</span>
      </div>
    );
  }

  return (
    <Image
      src={src}
      alt={alt}
      fill
      unoptimized
      priority={priority}
      quality={90}
      sizes={sizes}
      className={className}
      onError={() => setIndisponivel(true)}
    />
  );
}

function AjudaCapturaTela({
  capturaId,
  titulo,
  className,
  variante = "hero",
  priority = false,
}: {
  capturaId: string;
  titulo: string;
  className?: string;
  variante?: "hero" | "card" | "thumb" | "cover";
  priority?: boolean;
}) {
  const [ampliado, setAmpliado] = useState(false);
  const src = capturaAjudaSrc(capturaId);
  const alt = `Captura real da tela ${titulo}`;

  if (variante === "cover") {
    return (
      <figure
        className={`relative aspect-[16/10] w-full shrink-0 overflow-hidden border-b border-border-subtle bg-surface-muted ${className ?? ""}`}
      >
        <CapturaImagem
          src={src}
          alt={alt}
          priority={priority}
          sizes={sizesCapturaPorVariante.cover}
          className="object-cover object-top"
        />
        <figcaption className="sr-only">{alt}</figcaption>
      </figure>
    );
  }

  const areaPreviaClass =
    variante === "card"
      ? "relative h-[168px] w-full bg-surface-muted"
      : variante === "thumb"
        ? "relative h-[120px] w-full bg-surface-muted"
        : "relative h-[min(48vh,20rem)] min-h-[11rem] w-full bg-surface-muted";

  const figura = (
    <figure className={className}>
      <MolduraNavegador>
        <div className={areaPreviaClass}>
          <CapturaImagem
            src={src}
            alt={alt}
            priority={priority}
            sizes={sizesCapturaPorVariante[variante]}
            className="object-contain object-top"
          />
        </div>
      </MolduraNavegador>
      {variante === "hero" ? (
        <div className="mt-sm flex flex-wrap items-center justify-between gap-sm">
          <p className="text-body-sm text-on-surface-variant">
            Prévia da tela — detalhes ficam nítidos ao ampliar.
          </p>
          <Button type="button" size="sm" variant="secondary" onClick={() => setAmpliado(true)}>
            <Icon icon={Expand} size="sm" className="mr-xs" aria-hidden />
            Ampliar captura
          </Button>
        </div>
      ) : null}
      <figcaption className="sr-only">{alt}</figcaption>
    </figure>
  );

  return (
    <>
      {figura}
      {variante === "hero" ? (
        <Dialog open={ampliado} onOpenChange={setAmpliado}>
          <DialogContent
            className="open:w-[min(96vw,64rem)] max-h-[min(92vh,56rem)] overflow-hidden sm:max-w-none"
            aria-label={`Captura ampliada: ${titulo}`}
          >
            <DialogHeader>
              <DialogTitle className="text-title-md">{titulo}</DialogTitle>
            </DialogHeader>
            <DialogBody className="max-h-[calc(92vh-9rem)] overflow-y-auto px-md pb-md pt-0">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={src}
                alt={alt}
                width={dimensoesCaptura.width}
                height={dimensoesCaptura.height}
                className="h-auto w-full"
              />
            </DialogBody>
            <DialogFooter>
              <Button type="button" size="sm" variant="ghost" onClick={() => setAmpliado(false)}>
                Fechar
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      ) : null}
    </>
  );
}

export function AjudaGuiaCard({ guia }: { guia: GuiaManual }) {
  return (
    <Link
      href={`/ajuda/guia/${guia.id}`}
      className="group flex h-full w-full min-w-0 flex-col overflow-hidden rounded-xl border border-border-subtle bg-surface-card shadow-card transition-[border-color,box-shadow] hover:border-primary-container/30 hover:shadow-popover focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brass"
    >
      <AjudaCapturaTela capturaId={guia.id} titulo={guia.titulo} variante="cover" />

      <div className="flex min-w-0 flex-1 flex-col gap-xs p-md">
        <h3 className="flex min-w-0 items-center gap-xs">
          <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-primary-fixed/45 text-primary-container">
            <Icon icon={guia.icon} size="sm" aria-hidden />
          </span>
          <span className="min-w-0 flex-1 truncate text-body-md font-semibold text-on-surface">{guia.titulo}</span>
        </h3>

        <p className="line-clamp-2 text-body-md leading-snug text-on-surface-variant">{guia.resumo}</p>

        <span className="inline-flex w-fit items-center gap-xs text-body-md font-semibold text-primary-container">
          Ver passo a passo
          <Icon
            icon={ChevronRight}
            size="sm"
            className="transition-transform duration-200 group-hover:translate-x-0.5"
            aria-hidden
          />
        </span>
      </div>
    </Link>
  );
}

export function GuiaManualView({ guia }: { guia: GuiaManual }) {
  const router = useRouter();

  return (
    <WorkspaceShell>
      <PageHeader
        icon={guia.icon}
        title={guia.titulo}
        description={guia.resumo}
        actions={
          <div className="flex flex-wrap items-center gap-sm">
            <Button size="sm" variant="ghost" type="button" onClick={() => router.push("/ajuda")}>
              <Icon icon={ArrowLeft} size="sm" />
              Manual
            </Button>
            <Button size="sm" variant="primary" type="button" onClick={() => router.push(guia.href)}>
              <Icon icon={ArrowUpRight} size="sm" />
              Abrir tela
            </Button>
          </div>
        }
      />
      <PageContent>
        <div className="flex w-full min-w-0 flex-col gap-xl">
          <AjudaCapturaTela capturaId={guia.id} titulo={guia.titulo} variante="hero" priority />

          <section className="rounded-card border border-outline-variant bg-surface-card p-lg shadow-card">
            <h2 className="flex items-center gap-sm text-title-md font-bold text-on-surface">
              <Icon icon={BookOpen} size="md" className="text-primary-container" />
              Para que serve
            </h2>
            <p className="mt-md text-body-md leading-relaxed text-on-surface-variant">{guia.objetivo}</p>
          </section>

          <section className="rounded-card border border-primary-container/25 bg-primary-fixed/15 p-lg shadow-card">
            <h2 className="flex items-center gap-sm text-title-md font-bold text-on-surface">
              <Icon icon={Scale} size="md" className="text-primary-container" />
              Regras desta tela
            </h2>
            <p className="mt-sm text-body-sm text-on-surface-variant">
              O que o escritório combinou — leia antes de operar ou tirar dúvidas com a equipe.
            </p>
            <ul className="mt-lg space-y-md text-body-md text-on-surface-variant">
              {guia.regras.map((regra) => (
                <li key={regra} className="flex gap-md leading-relaxed">
                  <span className="mt-2 size-2 shrink-0 rounded-full bg-primary-container" aria-hidden />
                  <span>{regra}</span>
                </li>
              ))}
            </ul>
          </section>

          {guia.passos && guia.passos.length > 0 ? (
            <section className="rounded-card border border-outline-variant bg-surface-card p-lg shadow-card">
              <h2 className="flex items-center gap-sm text-title-md font-bold text-on-surface">
                <Icon icon={Route} size="md" className="text-primary-container" />
                Por onde começar
              </h2>
              <ol className="mt-lg space-y-lg">
                {guia.passos.map((passo, index) => (
                  <li key={passo.titulo} className="flex gap-md">
                    <span
                      className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary-fixed/55 text-body-sm font-bold text-primary-container"
                      aria-hidden
                    >
                      {index + 1}
                    </span>
                    <div className="min-w-0">
                      <h3 className="text-title-sm font-bold text-on-surface">{passo.titulo}</h3>
                      <p className="mt-xs text-body-sm leading-relaxed text-on-surface-variant">{passo.descricao}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </section>
          ) : null}

          {guia.dicas && guia.dicas.length > 0 ? (
            <section className="rounded-card border border-dashed border-primary-container/30 bg-primary-fixed/20 p-lg">
              <h2 className="flex items-center gap-sm text-title-md font-bold text-on-surface">
                <Icon icon={Lightbulb} size="md" className="text-status-pending" />
                Vale lembrar
              </h2>
              <ul className="mt-md space-y-sm text-body-sm text-on-surface-variant">
                {guia.dicas.map((dica) => (
                  <li key={dica} className="flex gap-sm">
                    <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-primary-container" aria-hidden />
                    {dica}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          <p className="text-body-sm text-on-surface-variant">
            Precisa de outro módulo?{" "}
            <Link href="/ajuda" className="font-semibold text-primary-container underline-offset-2 hover:underline">
              Voltar ao índice do manual
            </Link>
            .
          </p>
        </div>
      </PageContent>
    </WorkspaceShell>
  );
}