"use client";

import type { ButtonHTMLAttributes, HTMLAttributes, ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/context/auth-context";
import { useCadastrosStatus } from "@/context/cadastros-context";
import { moduloLeveParaPrefetch } from "@/lib/client/modulos-por-rota";
import {
  HelpCircle,
  LogOut,
  Menu,
  MoreVertical,
  Smartphone,
  Sparkles,
  UserRound,
  X,
} from "lucide-react";
import { useAssistenteAjudaOpcional } from "@/components/ajuda/assistente-ajuda-context";
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useState,
  createContext,
  useContext,
  type MouseEvent,
} from "react";
import { Icon } from "@/components/ui/icon";
import { SkeletonAppHeader } from "@/components/ui/skeleton";
import { useContaProfile } from "@/context/conta-profile-context";
import { usePwaInstall } from "@/hooks/use-pwa-install";

type AppShellUser = {
  name: string;
  initials: string;
  menuSubtitle?: string;
  avatarUrl?: string | null;
};

type AppShellContextValue = {
  mobileNavOpen: boolean;
  toggleMobileNav: () => void;
  closeMobileNav: () => void;
  closeHeaderMenus: () => void;
};

const AppShellContext = createContext<AppShellContextValue | null>(null);

export function useAppShell() {
  const ctx = useContext(AppShellContext);
  if (!ctx) {
    throw new Error("useAppShell deve ser usado dentro de AppShell.");
  }
  return ctx;
}

type AppShellHeaderPage = {
  label: string;
  icon: LucideIcon;
};

type AppShellProps = {
  sidebar: ReactNode;
  children: ReactNode;
  user?: AppShellUser;
  headerPage?: AppShellHeaderPage;
  headerCarregando?: boolean;
  onLogout?: () => void | Promise<void>;
  className?: string;
  /** Trava a altura da viewport (inbox estilo WhatsApp) — só usar em rotas dedicadas. */
  viewportLocked?: boolean;
  /** Barra fixa inferior no mobile (abas principais). */
  mobileTabBar?: ReactNode;
};

export function AppShell({
  sidebar,
  children,
  user,
  headerPage,
  headerCarregando = false,
  onLogout,
  className,
  viewportLocked = false,
  mobileTabBar,
}: AppShellProps) {
  const pathname = usePathname();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [userOpen, setUserOpen] = useState(false);
  const mobileNavId = useId();

  const closeMenus = useCallback(() => {
    setUserOpen(false);
  }, []);

  useEffect(() => {
    if (!mobileNavOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMobileNavOpen(false);
      }
    };

    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [mobileNavOpen]);

  useEffect(() => {
    setMobileNavOpen(false);
  }, [pathname]);

  const closeMobileNav = useCallback(() => setMobileNavOpen(false), []);

  const toggleMobileNav = useCallback(() => {
    closeMenus();
    setMobileNavOpen((open) => !open);
  }, [closeMenus]);

  const shellContext = useMemo(
    () => ({
      mobileNavOpen,
      toggleMobileNav,
      closeMobileNav,
      closeHeaderMenus: closeMenus,
    }),
    [closeMobileNav, closeMenus, mobileNavOpen, toggleMobileNav],
  );

  return (
    <AppShellContext.Provider value={shellContext}>
      <div
        className={`app-layout flex bg-[#F6F8FB] ${viewportLocked ? "h-dvh overflow-hidden" : "min-h-screen"} ${className ?? ""}`}
      >
        <div
          id={mobileNavId}
          className={`pointer-events-auto z-[100] shrink-0 overflow-hidden transition-[transform] duration-200 ease-out max-[960px]:fixed max-[960px]:inset-0 max-[960px]:w-full min-[961px]:sticky min-[961px]:top-0 min-[961px]:h-screen min-[961px]:w-[264px] min-[961px]:self-start ${
            mobileNavOpen ? "max-[960px]:translate-x-0" : "max-[960px]:-translate-x-full"
          } min-[961px]:translate-x-0`}
        >
          <div className="h-full">{sidebar}</div>
        </div>

        <div
          className={`app-main relative z-0 flex min-w-0 flex-1 flex-col ${
            viewportLocked ? "h-dvh min-h-0 w-full overflow-hidden" : ""
          } ${mobileTabBar ? "max-[960px]:pb-[calc(4.25rem+env(safe-area-inset-bottom,0px))]" : ""}`}
        >
          {userOpen && (
            <button
              type="button"
              className="absolute inset-0 top-16 z-10 border-0 bg-transparent"
              aria-label="Fechar menus"
              onClick={closeMenus}
            />
          )}
          <AppShellHeader
            user={user}
            headerPage={headerPage}
            headerCarregando={headerCarregando}
            userOpen={userOpen}
            onLogout={onLogout}
            onToggleUser={() => {
              setUserOpen((open) => !open);
            }}
          />
          {children}
          {mobileTabBar}
        </div>
      </div>
    </AppShellContext.Provider>
  );
}

type AppShellSidebarProps = HTMLAttributes<HTMLElement> & {
  children: ReactNode;
};

export function AppShellSidebar({ children, className, ...props }: AppShellSidebarProps) {
  return (
    <aside
      className={`relative flex h-full min-h-0 w-full flex-col overflow-hidden bg-primary-container text-on-primary-container ${className ?? ""}`}
      {...props}
    >
      {children}
    </aside>
  );
}

type AppShellBrandProps = {
  className?: string;
};

export function AppShellBrand({ className }: AppShellBrandProps) {
  return (
    <div className={`flex h-16 shrink-0 items-center px-[18px] ${className ?? ""}`}>
      <img
        src="/logo-daniel-jorge.webp"
        alt="Daniel Jorge Advocacia"
        width={918}
        height={216}
        decoding="async"
        className="block h-12 w-auto max-w-full object-contain object-left"
      />
    </div>
  );
}

export function AppShellCarteiraBadge({ className }: { className?: string }) {
  return (
    <div
      className={`mx-[14px] mt-md flex items-center gap-sm rounded-[10px] bg-primary-hover px-md py-sm text-body-sm text-[#C3CFDF] ${className ?? ""}`}
    >
      <span className="size-2 shrink-0 rounded-full bg-[#4FC38A]" aria-hidden="true" />
      Carteira ativa
    </div>
  );
}

type AppShellNavSectionProps = HTMLAttributes<HTMLDivElement> & {
  title: string;
  children: ReactNode;
};

export function AppShellNavSection({
  title,
  children,
  className,
  ...props
}: AppShellNavSectionProps) {
  return (
    <div className={`flex flex-col gap-0.5 ${className ?? ""}`} {...props}>
      <p className="px-[14px] pb-xs pt-[18px] text-label-sm font-bold uppercase tracking-[0.14em] text-[#8FA3BF]">
        {title}
      </p>
      {children}
    </div>
  );
}

type AppShellNavProps = HTMLAttributes<HTMLElement> & {
  children: ReactNode;
  label?: string;
};

export function AppShellNav({ children, className, label = "Principal", ...props }: AppShellNavProps) {
  return (
    <nav
      className={`flex min-h-0 flex-1 flex-col overflow-y-auto px-[14px] py-xs max-[960px]:pb-[calc(4.25rem+env(safe-area-inset-bottom,0px))] ${className ?? ""}`}
      aria-label={label}
      {...props}
    >
      {children}
    </nav>
  );
}

type AppShellNavLinkProps = {
  href: string;
  icon?: LucideIcon;
  iconClassName?: string;
  active?: boolean;
  count?: number;
  children: ReactNode;
  className?: string;
  onNavigate?: () => void;
};

export function AppShellNavLink({
  href,
  icon,
  iconClassName,
  active = false,
  count,
  children,
  className,
  onNavigate,
}: AppShellNavLinkProps) {
  const shell = useContext(AppShellContext);
  const router = useRouter();
  const { user, loading: sessaoCarregando } = useAuth();
  const { ensureModulo, loading: referenciasCarregando } = useCadastrosStatus();

  const handlePrefetch = useCallback(() => {
    router.prefetch(href);
    if (sessaoCarregando || referenciasCarregando || !user?.userId) return;
    const base = href.split("?")[0] ?? href;
    const modulo = moduloLeveParaPrefetch(base);
    if (modulo) void ensureModulo(modulo);
  }, [ensureModulo, href, referenciasCarregando, router, sessaoCarregando, user?.userId]);

  const handleClick = useCallback(
    (event: MouseEvent<HTMLAnchorElement>) => {
      onNavigate?.();
      shell?.closeMobileNav();
      shell?.closeHeaderMenus();

      if (
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey ||
        event.button !== 0
      ) {
        return;
      }
    },
    [onNavigate, shell],
  );

  return (
    <Link
      href={href}
      onClick={handleClick}
      onMouseEnter={handlePrefetch}
      onFocus={handlePrefetch}
      aria-current={active ? "page" : undefined}
      className={`relative flex min-h-10 items-center gap-md rounded-xl px-3 text-[15px] font-medium text-[#C3CFDF] transition-colors hover:bg-white/10 hover:text-on-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brass ${
        active ? "bg-white/15 font-semibold text-on-primary" : ""
      } ${className ?? ""}`}
    >
      {icon ? (
        <Icon icon={icon} size="md" className={iconClassName ?? "text-current"} />
      ) : null}
      <span className="min-w-0 flex-1">{children}</span>
      {count !== undefined ? (
        <span className="ml-auto rounded-full bg-[#2C4166] px-sm py-[2px] text-label-md font-bold text-[#E6EDF7]">
          {count}
        </span>
      ) : null}
    </Link>
  );
}

type AppShellSidebarFooterProps = HTMLAttributes<HTMLDivElement> & {
  children: ReactNode;
};

export function AppShellSidebarFooter({ children, className, ...props }: AppShellSidebarFooterProps) {
  return (
    <div
      className={`mt-auto flex flex-col gap-xs border-t border-[#31496C] px-[14px] pt-md ${className ?? ""}`}
      {...props}
    >
      {children}
    </div>
  );
}

type AppShellHeaderProps = {
  user?: AppShellUser;
  headerPage?: AppShellHeaderPage;
  headerCarregando: boolean;
  userOpen: boolean;
  onLogout?: () => void | Promise<void>;
  onToggleUser: () => void;
};

function AppShellHeader({
  user,
  headerPage,
  headerCarregando,
  userOpen,
  onLogout,
  onToggleUser,
}: AppShellHeaderProps) {
  const { openContaProfile } = useContaProfile();
  const { showInstallAction, install, isPreparingInstall } = usePwaInstall();
  const assistenteAjuda = useAssistenteAjudaOpcional();

  return (
    <header className="relative z-20 flex h-16 shrink-0 items-center justify-between gap-md border-b border-border-subtle bg-surface-card px-md min-[768px]:px-6">
      {headerCarregando ? (
        <>
          <SkeletonAppHeader />
        </>
      ) : (
      <>
      <div className="flex min-w-0 flex-1 items-center gap-sm">
        {user ? (
          <div className="flex min-w-0 items-center gap-sm px-xs">
            {user.avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- data URL / avatar local
              <img
                src={user.avatarUrl}
                alt=""
                className="size-10 shrink-0 rounded-full object-cover"
                aria-hidden="true"
              />
            ) : (
              <span
                className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-primary-container text-label-md font-bold text-on-primary"
                aria-hidden="true"
              >
                {user.initials}
              </span>
            )}
            <span className="truncate text-[15px] font-semibold text-[#1B2A41]">{user.name}</span>
          </div>
        ) : headerPage ? (
          <div className="flex min-w-0 items-center gap-sm">
            <span
              className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg bg-[#EDF1F6] text-primary-container"
              aria-hidden="true"
            >
              <Icon icon={headerPage.icon} size="sm" />
            </span>
            <p className="truncate text-body-lg font-bold leading-tight text-[#12213A]">{headerPage.label}</p>
          </div>
        ) : null}
      </div>

      <div className="flex shrink-0 items-center gap-sm">
        {assistenteAjuda?.disponivel ? (
          <button
            type="button"
            className={`${headerIconButtonClassName} min-[961px]:hidden ${
              assistenteAjuda.aberto ? "bg-primary-fixed/45 text-brass" : "text-primary-container"
            }`}
            aria-label="Assistente"
            aria-expanded={assistenteAjuda.aberto}
            onClick={() => {
              if (userOpen) onToggleUser();
              assistenteAjuda.toggleAssistente();
            }}
          >
            <Sparkles className="size-[22px]" strokeWidth={1.8} aria-hidden="true" />
          </button>
        ) : null}
        <Link
          href="/ajuda"
          aria-label="Ajuda"
          className={`${headerIconButtonClassName} ${assistenteAjuda?.disponivel ? "max-[960px]:hidden" : ""}`}
        >
          <HelpCircle className="size-[22px]" strokeWidth={1.8} aria-hidden="true" />
        </Link>

        {user ? (
          <div className="relative">
            <AppShellIconButton
              label={`Menu da conta de ${user.name}`}
              onClick={onToggleUser}
              aria-expanded={userOpen}
            >
              <MoreVertical className="size-[22px]" strokeWidth={1.8} aria-hidden="true" />
            </AppShellIconButton>

            {userOpen ? (
              <div
                className="absolute right-0 top-full z-30 mt-xs w-[260px] overflow-hidden rounded-[14px] border border-[#E3E8EF] bg-surface-card shadow-modal"
                role="menu"
                aria-label="Conta"
              >
                <div className="border-b border-[#EEF1F6] px-md py-md">
                  <p className="text-body-lg font-bold text-on-surface">{user.name}</p>
                  {user.menuSubtitle ? (
                    <p className="mt-[2px] text-body-sm text-[#52607A]">{user.menuSubtitle}</p>
                  ) : null}
                </div>
                <button
                  type="button"
                  role="menuitem"
                  className={accountMenuItemClassName}
                  onClick={() => {
                    onToggleUser();
                    openContaProfile();
                  }}
                >
                  <AppShellAccountMenuIcon icon={UserRound} />
                  Meu perfil
                </button>
                <AppShellMenuLink href="/ajuda" icon={HelpCircle}>
                  Ajuda e suporte
                </AppShellMenuLink>
                {showInstallAction ? (
                  <button
                    type="button"
                    role="menuitem"
                    className={accountMenuItemClassName}
                    disabled={isPreparingInstall}
                    onClick={() => {
                      onToggleUser();
                      void install();
                    }}
                  >
                    <AppShellAccountMenuIcon icon={Smartphone} />
                    {isPreparingInstall ? "Preparando instalação…" : "Instalar aplicativo"}
                  </button>
                ) : null}
                <button
                  type="button"
                  role="menuitem"
                  className={`${accountMenuItemClassName} border-t border-[#EEF1F6] font-semibold text-status-critical`}
                  onClick={(event) => {
                    event.stopPropagation();
                    onToggleUser();
                    void onLogout?.();
                  }}
                >
                  <AppShellAccountMenuIcon icon={LogOut} className="text-status-critical" />
                  Sair
                </button>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
      </>
      )}
    </header>
  );
}

const accountMenuItemClassName =
  "flex min-h-11 w-full cursor-pointer items-center gap-sm px-md text-left text-[15px] font-medium text-[#1B2A41] hover:bg-[#F3F6FA] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-brass";

function AppShellAccountMenuIcon({
  icon,
  className,
}: {
  icon: LucideIcon;
  className?: string;
}) {
  return <Icon icon={icon} size="sm" className={`text-[#52607A] ${className ?? ""}`} />;
}

function AppShellMenuLink({
  href,
  children,
  icon,
  className,
}: {
  href: string;
  children: ReactNode;
  icon?: LucideIcon;
  className?: string;
}) {
  return (
    <Link
      href={href}
      className={`${accountMenuItemClassName} ${className ?? ""}`}
      role="menuitem"
    >
      {icon ? <AppShellAccountMenuIcon icon={icon} /> : null}
      {children}
    </Link>
  );
}

const headerIconButtonClassName =
  "relative inline-flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full border border-border-subtle bg-surface-card text-[#33415C] hover:bg-[#F4F7FB] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brass";

function AppShellIconButton({
  label,
  children,
  onClick,
  className,
  "aria-expanded": ariaExpanded,
}: {
  label: string;
  children: ReactNode;
  onClick?: () => void;
  className?: string;
  "aria-expanded"?: boolean;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-expanded={ariaExpanded}
      onClick={onClick}
      className={`${headerIconButtonClassName} ${className ?? ""}`}
    >
      {children}
    </button>
  );
}

type AppShellMenuButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  expanded: boolean;
  controls: string;
};

export function AppShellMenuButton({
  expanded,
  controls,
  className,
  ...props
}: AppShellMenuButtonProps) {
  return (
    <button
      type="button"
      className={`inline-flex size-10 cursor-pointer items-center justify-center rounded-md text-on-surface-variant transition-colors hover:bg-surface-subtle hover:text-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brass ${className ?? ""}`}
      aria-expanded={expanded}
      aria-controls={controls}
      aria-label={expanded ? "Fechar menu" : "Abrir menu"}
      {...props}
    >
      {expanded ? (
        <X className="size-5" strokeWidth={2} aria-hidden="true" />
      ) : (
        <Menu className="size-5" strokeWidth={2} aria-hidden="true" />
      )}
    </button>
  );
}

type AppShellMainProps = HTMLAttributes<HTMLElement> & {
  children: ReactNode;
};

export function AppShellMain({ children, className, ...props }: AppShellMainProps) {
  return (
    <main className={`min-w-0 flex-1 bg-[#F6F8FB] ${className ?? ""}`} {...props}>
      {children}
    </main>
  );
}

/** @deprecated Use o header integrado do AppShell com a prop `user`. */
export function AppShellTopbar({ children, className, ...props }: HTMLAttributes<HTMLElement> & { children: ReactNode }) {
  return (
    <header className={`hidden ${className ?? ""}`} {...props}>
      {children}
    </header>
  );
}

/** @deprecated */
export function AppShellTopbarTitle({ children }: { children: ReactNode }) {
  return <p className="hidden">{children}</p>;
}

/** @deprecated */
export function AppShellTopbarActions({ children }: { children: ReactNode }) {
  return <div className="hidden">{children}</div>;
}

/** @deprecated Use a prop `user` no AppShell. */
export function AppShellUserChip({ name }: { name: string; initials: string }) {
  return <span className="sr-only">{name}</span>;
}

export function AppShellTopbarSpacer({ className }: { className?: string }) {
  return <div className={`min-w-0 flex-1 ${className ?? ""}`} />;
}
