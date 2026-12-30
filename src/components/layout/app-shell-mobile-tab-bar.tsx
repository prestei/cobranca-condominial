"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { LucideIcon } from "lucide-react";
import { ClipboardList, FileUp, Handshake, Menu, X } from "lucide-react";
import { Icon } from "@/components/ui/icon";
import { useAppShell } from "@/components/layout/app-shell";
import type { ModuloPermissao } from "@/lib/permissions/modulos";

export const APP_SHELL_MOBILE_TAB_BAR_HEIGHT = "4.25rem";

type TabRoute = {
  kind: "route";
  id: string;
  label: string;
  href: string;
  icon: LucideIcon;
  modulo: ModuloPermissao;
  /** Destaque na fila de atendimentos sem `?retorno` na URL. */
  atendimentosSemRetorno?: boolean;
  count?: number;
};

type TabMenu = {
  kind: "menu";
  id: "menu";
  label: string;
  icon: LucideIcon;
};

export type AppShellMobileTab = TabRoute | TabMenu;

const TABS: AppShellMobileTab[] = [
  {
    kind: "route",
    id: "atendimento",
    label: "Atendimento",
    href: "/atendimentos",
    icon: ClipboardList,
    modulo: "atendimentos",
    atendimentosSemRetorno: true,
  },
  {
    kind: "route",
    id: "negociacao",
    label: "Negociação",
    href: "/negociacoes",
    icon: Handshake,
    modulo: "negociacoes",
  },
  {
    kind: "route",
    id: "importacao",
    label: "Importação",
    href: "/importacoes",
    icon: FileUp,
    modulo: "importacoes",
  },
  {
    kind: "menu",
    id: "menu",
    label: "Menu",
    icon: Menu,
  },
];

type Props = {
  retornoNaUrl: string | null;
  podeAcessar: (modulo: ModuloPermissao, href: string) => boolean;
  retornosPendentes?: number;
};

function rotaTabAtiva(pathname: string, retornoNaUrl: string | null, tab: TabRoute) {
  if (tab.atendimentosSemRetorno) {
    return (pathname === "/atendimentos" || pathname.startsWith("/atendimentos/")) && !retornoNaUrl;
  }
  const base = tab.href.split("?")[0] ?? tab.href;
  return pathname === base || pathname.startsWith(`${base}/`);
}

function TabItem({
  active,
  label,
  icon,
  count,
  onClick,
  href,
  disabled,
  onNavigate,
}: {
  active: boolean;
  label: string;
  icon: LucideIcon;
  count?: number;
  href?: string;
  onClick?: () => void;
  disabled?: boolean;
  onNavigate?: () => void;
}) {
  const className = [
    "relative flex h-full min-h-0 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 overflow-hidden px-1 py-1 text-[0.625rem] font-semibold leading-none transition-colors",
    disabled ? "cursor-not-allowed opacity-45" : "",
    active ? "text-on-primary" : "text-[#C3CFDF] hover:text-on-primary",
  ].join(" ");

  const content = (
    <>
      <span
        className={[
          "relative flex size-9 shrink-0 items-center justify-center rounded-full transition-colors",
          active ? "bg-white/15 text-on-primary" : "text-current",
        ].join(" ")}
        aria-hidden
      >
        <Icon icon={icon} size="sm" />
        {count !== undefined && count > 0 ? (
          <span className="pointer-events-none absolute right-0 top-0 flex h-4 min-w-4 max-w-[2.25rem] items-center justify-center rounded-full bg-status-critical px-0.5 text-[0.5625rem] font-bold leading-none text-on-primary">
            {count > 99 ? "99+" : count}
          </span>
        ) : null}
      </span>
      <span className="max-w-full truncate">{label}</span>
    </>
  );

  if (href) {
    if (disabled) {
      return (
        <span className={className} aria-disabled="true">
          {content}
        </span>
      );
    }
    return (
      <Link
        href={href}
        className={className}
        aria-current={active ? "page" : undefined}
        onClick={() => onNavigate?.()}
      >
        {content}
      </Link>
    );
  }

  return (
    <button type="button" className={className} aria-expanded={active} aria-label={label} onClick={onClick}>
      {content}
    </button>
  );
}

export function AppShellMobileTabBar({ retornoNaUrl, podeAcessar, retornosPendentes = 0 }: Props) {
  const pathname = usePathname() ?? "";
  const { mobileNavOpen, toggleMobileNav, closeMobileNav, closeHeaderMenus } = useAppShell();

  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-[110] flex flex-col overflow-hidden rounded-t-xl border-t border-[#31496C] bg-primary-container pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_16px_rgb(9_30_49_/12%)] min-[961px]:hidden"
      style={{
        height: `calc(${APP_SHELL_MOBILE_TAB_BAR_HEIGHT} + env(safe-area-inset-bottom, 0px))`,
        maxHeight: `calc(${APP_SHELL_MOBILE_TAB_BAR_HEIGHT} + env(safe-area-inset-bottom, 0px))`,
      }}
      aria-label="Navegação principal"
    >
      <div className="flex h-[4.25rem] min-h-0 max-h-[4.25rem] w-full min-w-0 shrink-0 items-stretch overflow-hidden">
        {TABS.map((tab) => {
          if (tab.kind === "menu") {
            return (
              <TabItem
                key={tab.id}
                active={mobileNavOpen}
                label={tab.label}
                icon={tab.icon}
                onClick={() => {
                  closeHeaderMenus();
                  toggleMobileNav();
                }}
              />
            );
          }

          const atendimento = tab.id === "atendimento";
          const permitido = podeAcessar(tab.modulo, tab.href);
          return (
            <TabItem
              key={tab.id}
              href={tab.href}
              active={permitido && !mobileNavOpen && rotaTabAtiva(pathname, retornoNaUrl, tab)}
              label={tab.label}
              icon={tab.icon}
              count={atendimento && retornosPendentes > 0 ? retornosPendentes : undefined}
              disabled={!permitido}
              onNavigate={() => {
                closeHeaderMenus();
                closeMobileNav();
              }}
            />
          );
        })}
      </div>
    </nav>
  );
}

export function AppShellMobileNavClose() {
  const { mobileNavOpen, closeMobileNav } = useAppShell();

  if (!mobileNavOpen) return null;

  return (
    <button
      type="button"
      className="absolute right-md top-4 z-10 inline-flex size-10 items-center justify-center rounded-md text-on-primary-container transition-colors hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brass min-[961px]:hidden"
      aria-label="Fechar menu"
      onClick={() => closeMobileNav()}
    >
      <X className="size-[22px]" strokeWidth={2} aria-hidden />
    </button>
  );
}