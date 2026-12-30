"use client";

import type { ReactNode } from "react";
import { Suspense, useEffect, useMemo, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import {
  Building2,
  CalendarClock,
  ClipboardList,
  DoorOpen,
  FileBarChart,
  FileText,
  FileUp,
  HelpCircle,
  LayoutDashboard,
  Receipt,
  Scale,
  ScrollText,
  Shield,
  Handshake,
  UserRound,
  Wallet,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { WhatsAppIcon } from "@/components/icons/whatsapp-icon";
import {
  AppShell,
  AppShellBrand,
  AppShellMain,
  AppShellNav,
  AppShellNavLink,
  AppShellNavSection,
  AppShellSidebar,
} from "@/components/layout/app-shell";
import { AppShellMobileNavClose, AppShellMobileTabBar } from "@/components/layout/app-shell-mobile-tab-bar";
import { SkeletonAppShellBrand, SkeletonSidebarNav } from "@/components/ui/skeleton";
import { useAuth } from "@/context/auth-context";
import { retornoPendente, usuarioSessaoApp } from "@/data/catalogo";
import { useCadastrosAtendimentos, useCadastrosStatus } from "@/context/cadastros-context";
import { usePermissao } from "@/hooks/use-permissao";
import { resolverPerfilOperacional } from "@/lib/perfil-operacional";
import { podeVerModuloNoMenu } from "@/lib/permissions/check";
import type { ModuloPermissao } from "@/lib/permissions/modulos";

type NavLink = {
  href: string;
  label: string;
  icon: LucideIcon;
  modulo: ModuloPermissao;
  count?: "retornos";
  /** Destaque quando a fila de atendimentos está aberta sem filtro de retorno na URL. */
  atendimentosSemRetorno?: boolean;
  /** Destaque na rota de agenda (`/atendimentos?retorno=…`). */
  agendaRetornos?: boolean;
};

const secoesAdvogado: Array<{ title: string; links: NavLink[] }> = [
  {
    title: "Rotina",
    links: [
      { href: "/", label: "Início", icon: LayoutDashboard, modulo: "dashboard" },
      {
        href: "/atendimentos",
        label: "Casos em cobrança",
        icon: ClipboardList,
        modulo: "atendimentos",
        atendimentosSemRetorno: true,
      },
      { href: "/juridico", label: "Jurídico", icon: Scale, modulo: "juridico" },
      { href: "/negociacoes", label: "Negociações", icon: Handshake, modulo: "negociacoes" },
    ],
  },
  {
    title: "Carteira",
    links: [
      { href: "/debitos", label: "Inadimplência", icon: Wallet, modulo: "debitos" },
      { href: "/condominios", label: "Condomínios", icon: Building2, modulo: "condominios" },
      { href: "/unidades", label: "Unidades", icon: DoorOpen, modulo: "unidades" },
    ],
  },
  {
    title: "Análise",
    links: [
      { href: "/relatorios", label: "Relatórios", icon: FileBarChart, modulo: "relatorios" },
      { href: "/minutas", label: "Minutas", icon: FileText, modulo: "minutas" },
    ],
  },
  {
    title: "Conta",
    links: [{ href: "/ajuda", label: "Ajuda e suporte", icon: HelpCircle, modulo: "dashboard" }],
  },
];

const secoesAtendente: Array<{ title: string; links: NavLink[] }> = [
  {
    title: "Rotina",
    links: [
      { href: "/", label: "Início", icon: LayoutDashboard, modulo: "dashboard" },
      {
        href: "/atendimentos",
        label: "Atendimentos",
        icon: ClipboardList,
        count: "retornos",
        modulo: "atendimentos",
        atendimentosSemRetorno: true,
      },
      {
        href: "/minha-agenda",
        label: "Minha agenda",
        icon: CalendarClock,
        modulo: "atendimentos",
        agendaRetornos: true,
      },
    ],
  },
  {
    title: "Cobrança",
    links: [
      { href: "/debitos", label: "Inadimplência", icon: Wallet, modulo: "debitos" },
      { href: "/negociacoes", label: "Negociações", icon: Handshake, modulo: "negociacoes" },
      { href: "/importacoes", label: "Importações", icon: FileUp, modulo: "importacoes" },
      {
        href: "/disparos-whatsapp",
        label: "Disparo de cobrança",
        icon: WhatsAppIcon,
        modulo: "disparos_whatsapp",
      },
    ],
  },
  {
    title: "Carteira",
    links: [
      { href: "/condominios", label: "Condomínios", icon: Building2, modulo: "condominios" },
      { href: "/unidades", label: "Unidades", icon: DoorOpen, modulo: "unidades" },
    ],
  },
  {
    title: "Conta",
    links: [{ href: "/ajuda", label: "Ajuda e suporte", icon: HelpCircle, modulo: "dashboard" }],
  },
];

const secoes: Array<{ title: string; links: NavLink[] }> = [
  {
    title: "Cobrança",
    links: [
      { href: "/", label: "Início", icon: LayoutDashboard, modulo: "dashboard" },
      { href: "/debitos", label: "Inadimplência", icon: Receipt, modulo: "debitos" },
      { href: "/atendimentos", label: "Atendimentos", icon: ClipboardList, count: "retornos", modulo: "atendimentos" },
      { href: "/negociacoes", label: "Negociações", icon: Handshake, modulo: "negociacoes" },
      { href: "/juridico", label: "Jurídico", icon: Scale, modulo: "juridico" },
      {
        href: "/disparos-whatsapp",
        label: "Disparo de cobrança",
        icon: WhatsAppIcon,
        modulo: "disparos_whatsapp",
      },
    ],
  },
  {
    title: "Carteira",
    links: [
      { href: "/condominios", label: "Condomínios", icon: Building2, modulo: "condominios" },
      { href: "/unidades", label: "Unidades", icon: DoorOpen, modulo: "unidades" },
    ],
  },
  {
    title: "Análise",
    links: [
      { href: "/relatorios", label: "Relatórios", icon: FileBarChart, modulo: "relatorios" },
      { href: "/importacoes", label: "Importações", icon: FileUp, modulo: "importacoes" },
    ],
  },
  {
    title: "Operação",
    links: [
      { href: "/usuarios", label: "Colaboradores", icon: UserRound, modulo: "usuarios" },
      { href: "/cargos", label: "Cargos", icon: Shield, modulo: "cargos" },
      { href: "/minutas", label: "Minutas", icon: FileText, modulo: "minutas" },
      { href: "/auditoria", label: "Auditoria", icon: ScrollText, modulo: "auditoria" },
    ],
  },
  {
    title: "Conta",
    links: [{ href: "/ajuda", label: "Ajuda e suporte", icon: HelpCircle, modulo: "dashboard" }],
  },
];

function navLinkAtivo(pathname: string, retornoNaUrl: string | null, link: NavLink) {
  if (link.agendaRetornos) {
    return pathname === "/minha-agenda" || pathname.startsWith("/minha-agenda/");
  }
  if (link.atendimentosSemRetorno) {
    return (pathname === "/atendimentos" || pathname.startsWith("/atendimentos/")) && !retornoNaUrl;
  }
  const base = link.href.split("?")[0] ?? link.href;
  if (base === "/") return pathname === "/";
  return pathname === base || pathname.startsWith(`${base}/`);
}

function WorkspaceShellInner({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { user: sessao, loading: sessaoCarregando, logout } = useAuth();
  const [layoutMontado, setLayoutMontado] = useState(false);
  useEffect(() => {
    setLayoutMontado(true);
  }, []);
  const { permissoes, pode } = usePermissao();
  const perfil = useMemo(() => resolverPerfilOperacional(permissoes), [permissoes]);
  const retornoNaUrl = searchParams?.get("retorno") ?? null;
  const menuSecoes =
    perfil === "atendente" ? secoesAtendente : perfil === "advogado" ? secoesAdvogado : secoes;
  const { modulosCarregados } = useCadastrosStatus();
  const atendimentos = useCadastrosAtendimentos();
  const [retornos, setRetornos] = useState(0);
  useEffect(() => {
    if (!layoutMontado || sessaoCarregando || !sessao?.userId || !pode("atendimentos", "ler")) {
      setRetornos(0);
      return;
    }
    if (modulosCarregados.has("atendimentos")) {
      setRetornos(atendimentos.filter(retornoPendente).length);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      void (async () => {
        try {
          const response = await fetch("/api/atendimentos?operacional=aguardando_retorno", {
            credentials: "same-origin",
          });
          if (!response.ok || cancelled) return;
          const body = (await response.json()) as { atendimentos?: Array<Parameters<typeof retornoPendente>[0]> };
          const pendentes = (body.atendimentos ?? []).filter(retornoPendente);
          if (!cancelled) setRetornos(pendentes.length);
        } catch {
          if (!cancelled) setRetornos(0);
        }
      })();
    }, 400);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [atendimentos, layoutMontado, modulosCarregados, pode, sessao?.userId, sessaoCarregando]);
  const usuario =
    sessaoCarregando || !sessao?.userId
      ? undefined
      : usuarioSessaoApp({ usuarios: [], cargos: [] }, sessao.userId, sessao);
  const rotaAtendimentos =
    pathname === "/atendimentos" || (pathname?.startsWith("/atendimentos/") ?? false);
  /** Fila operacional (admin e atendente): viewport fixa para rolagem só no conteúdo. */
  const layoutViewportFilaAtendimentos = rotaAtendimentos;

  return (
    <AppShell
      viewportLocked={layoutViewportFilaAtendimentos}
      onLogout={logout}
      headerCarregando={sessaoCarregando}
      mobileTabBar={
        !sessaoCarregando && sessao?.userId ? (
          <AppShellMobileTabBar
            retornoNaUrl={retornoNaUrl}
            podeAcessar={(modulo, href) => podeVerModuloNoMenu(permissoes, modulo, href)}
            retornosPendentes={retornos}
          />
        ) : undefined
      }
      sidebar={
        <AppShellSidebar>
          {sessaoCarregando ? <SkeletonAppShellBrand /> : <AppShellBrand />}
          <AppShellMobileNavClose />
          <AppShellNav>
            {sessaoCarregando ? (
              <SkeletonSidebarNav />
            ) : (
              menuSecoes.map((secao) => {
                const links = secao.links.filter((link) =>
                  podeVerModuloNoMenu(permissoes, link.modulo, link.href),
                );
                if (links.length === 0) return null;
                return (
                  <AppShellNavSection key={secao.title} title={secao.title}>
                    {links.map((link) => (
                      <AppShellNavLink
                        key={link.href}
                        href={link.href}
                        icon={link.icon}
                        active={navLinkAtivo(pathname ?? "", retornoNaUrl, link)}
                        count={link.count === "retornos" && retornos > 0 ? retornos : undefined}
                      >
                        {link.label}
                      </AppShellNavLink>
                    ))}
                  </AppShellNavSection>
                );
              })
            )}
          </AppShellNav>
        </AppShellSidebar>
      }
      user={usuario}
    >
      <AppShellMain
        className={
          layoutViewportFilaAtendimentos
            ? "flex min-h-0 flex-1 flex-col overflow-hidden bg-surface-card"
            : undefined
        }
      >
        {children}
      </AppShellMain>
    </AppShell>
  );
}

export function WorkspaceShell({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={null}>
      <WorkspaceShellInner>{children}</WorkspaceShellInner>
    </Suspense>
  );
}
