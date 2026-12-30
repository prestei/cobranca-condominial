"use client";

import type { ButtonHTMLAttributes, HTMLAttributes, InputHTMLAttributes, KeyboardEvent, ReactNode, TableHTMLAttributes, TdHTMLAttributes, ThHTMLAttributes } from "react";
import { createContext, useContext, useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import {
  ChevronDown,
  Download,
  EllipsisVertical,
  FileSpreadsheet,
  FileText,
  Sheet,
  Upload,
  type LucideIcon,
} from "lucide-react";
import { ActionToolbarLayout } from "@/components/ui/action-toolbar-layout";
import { Icon } from "@/components/ui/icon";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/input";

const TableLayoutContext = createContext({ fitContainer: false });

const formatosExportacao: Array<{ id: string; label: string; description: string; icon: LucideIcon }> = [
  {
    id: "csv",
    label: "CSV",
    description: "Planilha com separador ; (Excel pt-BR)",
    icon: FileSpreadsheet,
  },
  {
    id: "xls",
    label: "XLS",
    description: "Arquivo Excel (.xlsx)",
    icon: Sheet,
  },
  {
    id: "pdf",
    label: "PDF",
    description: "Documento para impressão ou envio",
    icon: FileText,
  },
];

export type TableExportFormat = "csv" | "xls" | "pdf";

function contemNoMenuOuBotao(node: Node | null, path: EventTarget[], button: HTMLButtonElement | null, menu: HTMLDivElement | null) {
  if (!node) return false;
  if (button?.contains(node) || menu?.contains(node)) return true;
  return path.some((alvo) => alvo instanceof Node && (button?.contains(alvo) || menu?.contains(alvo)));
}

type TableToolbarButtonSize = "sm" | "md" | "lg";

/** Marcador lido por `ActionToolbarLayout` (evita import circular com `table.tsx`). */
type ToolbarActionComponent = { toolbarSecondary?: boolean };

function TableExport({
  onExport,
  size = "md",
}: {
  onExport?: (format: TableExportFormat) => void;
  size?: TableToolbarButtonSize;
}) {
  const menuId = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const isClient = useSyncExternalStore(
    () => () => undefined,
    () => true,
    () => false,
  );

  useLayoutEffect(() => {
    if (!open) return;
    const button = buttonRef.current;
    const menu = menuRef.current;
    if (!button || !menu) return;

    function place() {
      if (!button || !menu) return;
      const buttonRect = button.getBoundingClientRect();
      const menuHeight = menu.offsetHeight;
      const menuWidth = menu.offsetWidth;
      const gap = 4;
      const spaceBelow = window.innerHeight - buttonRect.bottom;
      const openUp = spaceBelow < menuHeight + gap && buttonRect.top > spaceBelow;
      const top = openUp ? buttonRect.top - gap - menuHeight : buttonRect.bottom + gap;
      let left = buttonRect.right - menuWidth;
      const minLeft = 8;
      const maxLeft = window.innerWidth - menuWidth - 8;
      if (left < minLeft) left = minLeft;
      if (left > maxLeft) left = Math.max(minLeft, maxLeft);
      menu.style.top = `${Math.max(8, top)}px`;
      menu.style.left = `${left}px`;
    }

    place();
    menu.querySelector<HTMLButtonElement>('[role="menuitem"]')?.focus();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;

    function onPointerDown(event: PointerEvent) {
      const target = event.target;
      const path = typeof event.composedPath === "function" ? event.composedPath() : [];
      if (!(target instanceof Node)) return;
      if (contemNoMenuOuBotao(target, path, buttonRef.current, menuRef.current)) return;
      setOpen(false);
    }

    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  useEffect(() => {
    if (!open) return;

    function closeIfHidden() {
      const button = buttonRef.current;
      if (!button || button.getClientRects().length === 0) setOpen(false);
    }

    closeIfHidden();
    window.addEventListener("resize", closeIfHidden);
    return () => window.removeEventListener("resize", closeIfHidden);
  }, [open]);

  function selecionarFormato(formato: TableExportFormat) {
    onExport?.(formato);
    setOpen(false);
  }

  function onMenuKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const menu = menuRef.current;
    if (!menu) return;
    const items = [...menu.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')];
    const current = items.findIndex((item) => item === document.activeElement);

    if (event.key === "ArrowDown") {
      event.preventDefault();
      items[(current + 1) % items.length]?.focus();
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      items[current <= 0 ? items.length - 1 : current - 1]?.focus();
    } else if (event.key === "Home") {
      event.preventDefault();
      items[0]?.focus();
    } else if (event.key === "End") {
      event.preventDefault();
      items[items.length - 1]?.focus();
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      const ativo = document.activeElement;
      const item = items.find((entry) => entry === ativo);
      if (item) {
        const index = items.indexOf(item);
        const formato = formatosExportacao[index]?.id as TableExportFormat | undefined;
        if (formato) selecionarFormato(formato);
      }
    } else if (event.key === "Escape") {
      event.preventDefault();
      setOpen(false);
      buttonRef.current?.focus();
    } else if (event.key === "Tab") {
      setOpen(false);
    }
  }

  const exportDesabilitado = !onExport;

  return (
    <>
      <Button
        ref={buttonRef}
        type="button"
        variant="surface"
        size={size}
        disabled={exportDesabilitado}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => setOpen((current) => !current)}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            setOpen(true);
          } else if (event.key === "Escape" && open) {
            event.preventDefault();
            setOpen(false);
          }
        }}
      >
        <Icon icon={Download} size="sm" />
        Exportar
        <Icon icon={ChevronDown} size="sm" className={open ? "rotate-180 transition-transform" : "transition-transform"} />
      </Button>
      {open && isClient
        ? createPortal(
            <div
              ref={menuRef}
              id={menuId}
              role="menu"
              aria-label="Formato do arquivo"
              onKeyDown={onMenuKeyDown}
              className="fixed z-40 w-80 overflow-hidden rounded-lg border border-border-subtle bg-surface-card py-xs shadow-popover"
            >
              <p className="px-md pb-xs pt-sm text-label-md text-on-surface-variant">Formato do arquivo</p>
              {formatosExportacao.map((formato) => (
                <button
                  key={formato.id}
                  type="button"
                  role="menuitem"
                  className="flex w-full cursor-pointer items-center gap-sm px-md py-sm text-left hover:bg-surface-subtle focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-brass"
                  onPointerDown={(event) => {
                    event.preventDefault();
                    event.stopPropagation();
                    selecionarFormato(formato.id as TableExportFormat);
                  }}
                >
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-surface-subtle text-primary-container">
                    <Icon icon={formato.icon} size="sm" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-label-lg text-on-surface">{formato.label}</span>
                    <span className="block text-body-sm text-on-surface-variant">{formato.description}</span>
                  </span>
                </button>
              ))}
            </div>,
            document.body,
          )
        : null}
    </>
  );
}

function TableImport({
  onImport,
  disabled,
  size = "md",
}: {
  onImport?: () => void;
  disabled?: boolean;
  size?: TableToolbarButtonSize;
}) {
  return (
    <Button type="button" variant="surface" size={size} disabled={disabled} onClick={() => onImport?.()}>
      <Icon icon={Upload} size="sm" />
      Importar
    </Button>
  );
}

(TableExport as ToolbarActionComponent).toolbarSecondary = true;
(TableImport as ToolbarActionComponent).toolbarSecondary = true;

type TableDataBarProps = {
  onExport?: (format: TableExportFormat) => void;
  onImport?: () => void;
  showImport?: boolean;
  importDisabled?: boolean;
};

function TableDataBar({
  onExport,
  onImport,
  showImport = false,
  importDisabled,
  className,
}: TableDataBarProps & { className?: string }) {
  const importNode =
    showImport && onImport ? <TableImport onImport={onImport} disabled={importDisabled} /> : null;
  const exportNode = onExport ? <TableExport onExport={onExport} /> : null;
  if (!importNode && !exportNode) return null;

  return (
    <ActionToolbarLayout className={`justify-stretch min-[768px]:justify-end ${className ?? ""}`}>
      {importNode}
      {exportNode}
    </ActionToolbarLayout>
  );
}

type TableProps = TableHTMLAttributes<HTMLTableElement> & {
  containerClassName?: string;
  showExport?: boolean;
  onExport?: (format: TableExportFormat) => void;
  onImport?: () => void;
  showImport?: boolean;
  importDisabled?: boolean;
  /** Preenche a largura do container sem scroll horizontal (ex.: listagem de cargos). */
  fitContainer?: boolean;
};

export function Table({
  className,
  containerClassName,
  children,
  showExport = true,
  onExport,
  onImport,
  showImport = false,
  importDisabled,
  fitContainer = false,
  ...props
}: TableProps) {
  return (
    <div className="flex min-w-0 w-full flex-col gap-sm">
      {showExport && (onExport || (showImport && onImport)) ? (
        <TableDataBar
          onExport={onExport}
          onImport={onImport}
          showImport={showImport}
          importDisabled={importDisabled}
        />
      ) : null}
      <div
        className={`min-w-0 w-full rounded-lg border border-border-subtle bg-surface-card shadow-card ${fitContainer ? "overflow-x-hidden" : "overflow-x-auto"} ${containerClassName ?? ""}`}
      >
        <TableLayoutContext.Provider value={{ fitContainer }}>
          <table
            className={`w-full border-collapse text-left text-body-md ${fitContainer ? "min-w-0 table-fixed" : "min-w-max"} ${className ?? ""}`}
            {...props}
          >
            {children}
          </table>
        </TableLayoutContext.Provider>
      </div>
    </div>
  );
}

export { TableDataBar, TableExport, TableImport };

export function TableCaption({ className, ...props }: HTMLAttributes<HTMLTableCaptionElement>) {
  return (
    <caption className={`px-md pb-sm pt-md text-body-sm text-on-surface-variant ${className ?? ""}`} {...props} />
  );
}

export function TableHeader({ className, ...props }: HTMLAttributes<HTMLTableSectionElement>) {
  return <thead className={`bg-surface-subtle ${className ?? ""}`} {...props} />;
}

export function TableBody({ className, ...props }: HTMLAttributes<HTMLTableSectionElement>) {
  return <tbody className={className} {...props} />;
}

export function TableFooter({ className, ...props }: HTMLAttributes<HTMLTableSectionElement>) {
  return (
    <tfoot className={`border-t border-border-subtle/40 bg-surface-subtle font-medium ${className ?? ""}`} {...props} />
  );
}

const rowBorderClass = "border-b border-border-subtle/30";

export function TableRow({ className, ...props }: HTMLAttributes<HTMLTableRowElement>) {
  return (
    <tr
      className={`group/row ${rowBorderClass} transition-colors last:border-b-0 hover:bg-gold-subtle/25 ${className ?? ""}`}
      {...props}
    />
  );
}

const alignClass = {
  left: "text-left",
  center: "text-center",
  right: "text-right",
} as const;

type Align = keyof typeof alignClass;

export type TableSortDirection = "asc" | "desc" | "none";

type TableHeadProps = ThHTMLAttributes<HTMLTableCellElement> & {
  align?: Align;
  sortable?: boolean;
  sortDirection?: TableSortDirection;
  onSort?: () => void;
  actions?: boolean;
  selection?: boolean;
  selectionChecked?: boolean;
  selectionIndeterminate?: boolean;
  onSelectionChange?: (checked: boolean) => void;
  selectionLabel?: string;
  selectionDisabled?: boolean;
};

function TableSelectionCheckbox({
  checked,
  indeterminate,
  onChange,
  label,
  ...props
}: Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "onChange"> & {
  indeterminate?: boolean;
  onChange?: InputHTMLAttributes<HTMLInputElement>["onChange"];
  label: string;
}) {
  const ref = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (ref.current) {
      ref.current.indeterminate = Boolean(indeterminate);
    }
  }, [indeterminate, checked]);

  return (
    <Checkbox
      ref={ref}
      checked={checked}
      onChange={onChange}
      aria-label={label}
      {...props}
    />
  );
}

function SortIcon({ direction }: { direction: TableSortDirection }) {
  const inactiveClass = "fill-on-primary-container";
  const activeClass = "fill-brass";

  return (
    <svg
      viewBox="0 0 8 10"
      className="h-2.5 w-2 shrink-0"
      aria-hidden="true"
    >
      <path
        d="M4 0 8 3.5H0Z"
        className={direction === "asc" ? activeClass : inactiveClass}
      />
      <path
        d="M4 10 0 6.5h8Z"
        className={direction === "desc" ? activeClass : inactiveClass}
      />
    </svg>
  );
}

export function TableHead({
  className,
  align = "left",
  sortable = false,
  sortDirection = "none",
  onSort,
  actions = false,
  selection = false,
  selectionChecked = false,
  selectionIndeterminate = false,
  onSelectionChange,
  selectionLabel = "Selecionar todos",
  selectionDisabled = false,
  children,
  ...props
}: TableHeadProps) {
  const { fitContainer: tableFitsContainer } = useContext(TableLayoutContext);

  if (selection) {
    return (
      <th
        scope="col"
        className={`w-12 shrink-0 px-md py-md text-center ${className ?? ""}`}
        {...props}
      >
        <div className="flex justify-center">
          <TableSelectionCheckbox
            checked={selectionChecked}
            disabled={selectionDisabled}
            indeterminate={selectionIndeterminate}
            label={selectionLabel}
            onChange={(event) => onSelectionChange?.(event.target.checked)}
          />
        </div>
      </th>
    );
  }

  if (actions) {
    const stickyActionsClass = tableFitsContainer
      ? ""
      : "sticky right-0 z-[2] border-l border-border-subtle/40 bg-surface-subtle";
    const actionsWidthClass = tableFitsContainer ? "min-w-0 w-auto" : "w-14 shrink-0";
    return (
      <th
        scope="col"
        className={`${actionsWidthClass} whitespace-nowrap px-sm py-md text-center text-label-lg text-primary-container ${stickyActionsClass} ${className ?? ""}`}
        {...props}
      >
        Ação
      </th>
    );
  }

  const headWrapClass = tableFitsContainer ? "truncate" : "whitespace-nowrap";
  const headClass = `min-w-0 ${headWrapClass} px-md py-md text-label-lg text-primary-container ${alignClass[align]} ${className ?? ""}`;

  if (!sortable) {
    return (
      <th scope="col" className={headClass} {...props}>
        {children}
      </th>
    );
  }

  const sortControl = (
    <button
        type="button"
        onClick={onSort}
        className={`inline-flex max-w-full cursor-pointer items-center gap-0.5 rounded-sm text-label-lg text-primary-container transition-colors hover:text-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brass ${tableFitsContainer ? "min-w-0 truncate" : "whitespace-nowrap"} ${align === "center" ? "mx-auto" : ""}`}
        aria-label={
          sortDirection === "asc"
            ? `Ordenar ${children} decrescente`
            : sortDirection === "desc"
              ? `Remover ordenação de ${children}`
              : `Ordenar ${children} crescente`
        }
      >
        <span>{children}</span>
        <SortIcon direction={sortDirection} />
    </button>
  );

  return (
    <th scope="col" className={headClass} {...props}>
      {align === "center" ? <div className="flex justify-center">{sortControl}</div> : sortControl}
    </th>
  );
}

type TableCellProps = TdHTMLAttributes<HTMLTableCellElement> & {
  align?: Align;
};

export function TableCell({ className, align = "left", ...props }: TableCellProps) {
  return (
    <td
      className={`min-w-0 align-middle break-words px-md py-sm text-on-surface ${alignClass[align]} ${className ?? ""}`}
      {...props}
    />
  );
}

type TableSelectCellProps = Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "onChange"> & {
  checked: boolean;
  onCheckedChange?: (checked: boolean) => void;
  label: string;
  className?: string;
};

export function TableSelectCell({
  checked,
  onCheckedChange,
  label,
  className,
  ...props
}: TableSelectCellProps) {
  return (
    <TableCell align="center" className={`w-12 shrink-0 px-md ${className ?? ""}`}>
      <div className="flex justify-center">
        <Checkbox
          checked={checked}
          aria-label={label}
          onChange={(event) => onCheckedChange?.(event.target.checked)}
          {...props}
        />
      </div>
    </TableCell>
  );
}

export type TableAction = {
  label: string;
  onSelect: () => void;
  icon?: LucideIcon;
  destructive?: boolean;
  /** Rótulo de grupo no menu (não clicável). */
  section?: boolean;
  /** Ação da unidade inteira: no menu agrupado por lançamento aparece uma vez. */
  escopo?: "unidade";
};

type TableActionsButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "type" | "children"> & {
  label?: string;
  actions?: TableAction[];
};

export function TableActionsButton({
  className,
  label = "Abrir menu de ações",
  actions,
  onClick,
  onKeyDown,
  ...props
}: TableActionsButtonProps) {
  const menuId = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const isClient = useSyncExternalStore(
    () => () => undefined,
    () => true,
    () => false,
  );
  const hasMenu = Boolean(actions?.some((item) => !item.section));

  useLayoutEffect(() => {
    if (!open) return;
    const button = buttonRef.current;
    const menu = menuRef.current;
    if (!button || !menu) return;

    function place() {
      if (!button || !menu) return;
      const buttonRect = button.getBoundingClientRect();
      const gap = 4;
      const margin = 8;
      const spaceBelow = window.innerHeight - buttonRect.bottom - gap - margin;
      const spaceAbove = buttonRect.top - gap - margin;
      const openUp = spaceBelow < 220 && spaceAbove > spaceBelow;
      const available = Math.max(120, openUp ? spaceAbove : spaceBelow);
      menu.style.maxHeight = `${Math.min(available, window.innerHeight - margin * 2)}px`;
      const menuHeight = menu.offsetHeight;
      const menuWidth = menu.offsetWidth;
      const top = openUp
        ? Math.max(margin, buttonRect.top - gap - menuHeight)
        : Math.min(buttonRect.bottom + gap, window.innerHeight - margin - menuHeight);
      let left = buttonRect.right - menuWidth;
      const maxLeft = window.innerWidth - menuWidth - margin;
      if (left < margin) left = margin;
      if (left > maxLeft) left = Math.max(margin, maxLeft);
      menu.style.top = `${top}px`;
      menu.style.left = `${left}px`;
    }

    place();
    menu.querySelector<HTMLButtonElement>('[role="menuitem"]')?.focus();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;

    function onPointerDown(event: PointerEvent) {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (buttonRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
    }

    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  function onMenuKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const menu = menuRef.current;
    if (!menu) return;
    const items = [...menu.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')];
    const current = items.findIndex((item) => item === document.activeElement);

    if (event.key === "ArrowDown") {
      event.preventDefault();
      items[(current + 1) % items.length]?.focus();
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      items[current <= 0 ? items.length - 1 : current - 1]?.focus();
    } else if (event.key === "Home") {
      event.preventDefault();
      items[0]?.focus();
    } else if (event.key === "End") {
      event.preventDefault();
      items[items.length - 1]?.focus();
    } else if (event.key === "Escape") {
      event.preventDefault();
      setOpen(false);
      buttonRef.current?.focus();
    } else if (event.key === "Tab") {
      setOpen(false);
    }
  }

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        aria-label={label}
        aria-haspopup={hasMenu ? "menu" : undefined}
        aria-expanded={hasMenu ? open : undefined}
        aria-controls={hasMenu && open ? menuId : undefined}
        className={`inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-md text-on-surface-variant transition-colors hover:text-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brass ${className ?? ""}`}
        onClick={(event) => {
          event.stopPropagation();
          if (hasMenu) {
            setOpen((current) => !current);
            return;
          }
          onClick?.(event);
        }}
        onKeyDown={(event) => {
          onKeyDown?.(event);
          if (event.defaultPrevented || !hasMenu) return;
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            setOpen(true);
          } else if (event.key === "Escape" && open) {
            event.preventDefault();
            setOpen(false);
          }
        }}
        {...props}
      >
        <EllipsisVertical className="size-5" strokeWidth={2} aria-hidden="true" />
      </button>
      {hasMenu && open && isClient
        ? createPortal(
            <div
              ref={menuRef}
              id={menuId}
              role="menu"
              aria-label={label}
              onKeyDown={onMenuKeyDown}
              className="fixed z-[70] flex w-max min-w-44 max-w-[min(24rem,calc(100vw-1rem))] flex-col overflow-x-hidden overflow-y-auto overscroll-contain rounded-lg border border-border-subtle bg-surface-card py-xs shadow-popover"
            >
              {actions?.map((action, index) =>
                action.section ? (
                  <div
                    key={`${index}-${action.label}`}
                    role="presentation"
                    className={`shrink-0 truncate px-md py-xs text-label-sm font-semibold uppercase tracking-wide text-on-surface-variant ${
                      index > 0 ? "mt-xs border-t border-border-subtle pt-sm" : ""
                    }`}
                  >
                    {action.label}
                  </div>
                ) : (
                  <button
                    key={`${index}-${action.label}`}
                    type="button"
                    role="menuitem"
                    className={`flex min-h-11 shrink-0 cursor-pointer items-center gap-sm whitespace-nowrap px-md text-left text-body-md hover:bg-surface-subtle focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-brass ${
                      action.destructive ? "text-status-critical" : "text-on-surface"
                    }`}
                    onClick={() => {
                      setOpen(false);
                      action.onSelect();
                    }}
                  >
                    {action.icon ? <Icon icon={action.icon} size="sm" /> : null}
                    {action.label}
                  </button>
                ),
              )}
            </div>,
            document.body,
          )
        : null}
    </>
  );
}

export function TableActionsCell({
  className,
  label,
  actions,
  ...props
}: TableActionsButtonProps) {
  const { fitContainer: tableFitsContainer } = useContext(TableLayoutContext);
  const stickyActionsClass = tableFitsContainer
    ? "bg-inherit"
    : "sticky right-0 z-[1] border-l border-border-subtle/30 bg-surface-card group-hover/row:bg-gold-subtle/25";

  return (
    <TableCell
      align="center"
      className={`w-14 shrink-0 whitespace-nowrap px-sm ${stickyActionsClass} ${className ?? ""}`}
      onClick={(event) => event.stopPropagation()}
    >
      <div className="flex justify-center">
        <TableActionsButton label={label} actions={actions} {...props} />
      </div>
    </TableCell>
  );
}

type TableEmptyProps = {
  colSpan: number;
  children: ReactNode;
  className?: string;
};

export function TableEmpty({ colSpan, children, className }: TableEmptyProps) {
  return (
    <TableRow className="hover:bg-transparent">
      <TableCell colSpan={colSpan} className={`w-full p-0 ${className ?? ""}`}>
        <div className="w-full min-w-0">{children}</div>
      </TableCell>
    </TableRow>
  );
}

type ResponsiveTableProps = {
  desktop: ReactNode;
  mobile: ReactNode;
  className?: string;
  viewport?: "auto" | "desktop" | "mobile";
  onExport?: (format: TableExportFormat) => void;
  showExport?: boolean;
  onImport?: () => void;
  showImport?: boolean;
  importDisabled?: boolean;
  mobileDataBarClassName?: string;
  desktopDataBarClassName?: string;
};

export function ResponsiveTable({
  desktop,
  mobile,
  className,
  viewport = "auto",
  onExport,
  showExport = true,
  onImport,
  showImport = false,
  importDisabled,
  mobileDataBarClassName,
  desktopDataBarClassName,
}: ResponsiveTableProps) {
  const barDesktop =
    showExport && (onExport || (showImport && onImport)) ? (
      <TableDataBar
        className={desktopDataBarClassName}
        onExport={onExport}
        onImport={onImport}
        showImport={showImport}
        importDisabled={importDisabled}
      />
    ) : null;

  const barMobile =
    showExport && (onExport || (showImport && onImport)) ? (
      <TableDataBar
        className={mobileDataBarClassName}
        onExport={onExport}
        onImport={onImport}
        showImport={showImport}
        importDisabled={importDisabled}
      />
    ) : null;

  if (viewport === "mobile") {
    return (
      <div className={`flex w-full min-w-0 flex-col gap-sm ${tableMobileListGutterClassName} ${className ?? ""}`}>
        {barMobile}
        {mobile}
      </div>
    );
  }

  if (viewport === "desktop") {
    return (
      <div className={`flex min-w-0 w-full flex-col gap-sm ${className ?? ""}`}>
        {barDesktop}
        {desktop}
      </div>
    );
  }

  return (
    <div className={`flex min-w-0 w-full flex-col gap-sm ${className ?? ""}`}>
      {barDesktop ? <div className="hidden min-w-0 min-[768px]:block">{barDesktop}</div> : null}
      {barMobile ? <div className="min-[768px]:hidden">{barMobile}</div> : null}
      <div className="hidden min-w-0 min-[768px]:block">{desktop}</div>
      <div className={`flex w-full min-w-0 flex-col gap-sm min-[768px]:hidden ${tableMobileListGutterClassName}`}>
        {mobile}
      </div>
    </div>
  );
}

type TableMobileListProps = HTMLAttributes<HTMLDivElement> & {
  children: ReactNode;
};

/** Mobile: largura total dentro do `PageContent` (`px-md` = 16px nas laterais). */
export const tableMobileListGutterClassName = "max-md:min-w-0 max-md:w-full min-[768px]:min-w-0";

export function TableMobileList({ children, className, ...props }: TableMobileListProps) {
  return (
    <div className={`flex w-full min-w-0 flex-col gap-sm ${className ?? ""}`} {...props}>
      {children}
    </div>
  );
}

type TableMobileToolbarProps = HTMLAttributes<HTMLDivElement> & {
  children: ReactNode;
};

export function TableMobileToolbar({ children, className, ...props }: TableMobileToolbarProps) {
  return (
    <div
      className={`flex items-center gap-sm rounded-lg border border-border-subtle bg-surface-subtle px-md py-sm ${className ?? ""}`}
      {...props}
    >
      {children}
    </div>
  );
}

type TableMobileCardProps = HTMLAttributes<HTMLElement> & {
  children: ReactNode;
};

export function TableMobileCard({ children, className, ...props }: TableMobileCardProps) {
  return (
    <article
      className={`w-full min-w-0 rounded-xl border border-border-subtle bg-surface-card px-md pb-sm pt-sm shadow-card ${className ?? ""}`}
      {...props}
    >
      {children}
    </article>
  );
}

type TableMobileCardHeaderProps = HTMLAttributes<HTMLDivElement> & {
  children: ReactNode;
};

export function TableMobileCardHeader({ children, className, ...props }: TableMobileCardHeaderProps) {
  return (
    <div
      className={`grid w-full min-w-0 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-sm ${className ?? ""}`}
      {...props}
    >
      {children}
    </div>
  );
}

type TableMobileTitleProps = HTMLAttributes<HTMLParagraphElement> & {
  children: ReactNode;
};

export function TableMobileTitle({ children, className, ...props }: TableMobileTitleProps) {
  return (
    <p className={`min-w-0 text-label-lg leading-tight text-on-surface ${className ?? ""}`} {...props}>
      {children}
    </p>
  );
}

type TableMobileFieldsProps = HTMLAttributes<HTMLDListElement> & {
  children: ReactNode;
};

export function TableMobileFields({ children, className, ...props }: TableMobileFieldsProps) {
  return (
    <dl
      className={`mt-sm flex flex-col gap-sm border-t border-border-subtle/30 pt-sm ${className ?? ""}`}
      {...props}
    >
      {children}
    </dl>
  );
}

type TableMobileFieldProps = {
  label: string;
  children: ReactNode;
  className?: string;
  valueClassName?: string;
  /** Valor em bloco abaixo do rótulo (descrições longas, badges, chips). */
  stacked?: boolean;
};

export function TableMobileField({
  label,
  children,
  className,
  valueClassName,
  stacked = false,
}: TableMobileFieldProps) {
  const labelClass = `text-label-sm uppercase text-on-surface-variant${stacked ? "" : " shrink-0"}`;
  const containerClass = stacked
    ? `flex min-w-0 flex-col items-stretch gap-sm ${className ?? ""}`
    : `flex min-w-0 items-start justify-between gap-md ${className ?? ""}`;
  const valueClass = stacked
    ? `min-w-0 w-full text-body-md text-on-surface ${valueClassName ?? ""}`
    : `ml-auto min-w-0 max-w-[70%] shrink text-end text-body-md text-on-surface ${valueClassName ?? ""}`;

  return (
    <div className={containerClass}>
      <dt className={labelClass}>{label}</dt>
      <dd className={valueClass}>{children}</dd>
    </div>
  );
}

type TableMobileEmptyProps = {
  children: ReactNode;
  className?: string;
};

export function TableMobileEmpty({ children, className }: TableMobileEmptyProps) {
  return (
    <div
      className={`overflow-hidden rounded-lg border border-border-subtle bg-surface-card shadow-card ${className ?? ""}`}
    >
      {children}
    </div>
  );
}

type TableMobileCardBodyProps = HTMLAttributes<HTMLDivElement> & {
  children: ReactNode;
};

/** Corpo do card mobile — separado do cabeçalho por divisória suave. */
export function TableMobileCardBody({ children, className, ...props }: TableMobileCardBodyProps) {
  return (
    <div className={`mt-sm border-t border-border-subtle/30 pt-sm ${className ?? ""}`} {...props}>
      {children}
    </div>
  );
}

type TableMobileSpotlightProps = {
  icon: LucideIcon;
  label: string;
  children: ReactNode;
  className?: string;
};

/** Destaque principal (ex.: responsável) com ícone e rótulo. */
export function TableMobileSpotlight({ icon, label, children, className }: TableMobileSpotlightProps) {
  return (
    <div className={`flex items-start gap-sm ${className ?? ""}`}>
      <Icon icon={icon} size="sm" className="mt-0.5 shrink-0 text-on-surface-variant" aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="text-label-sm text-on-surface-variant">{label}</p>
        <div className="mt-0.5 min-w-0 text-body-md font-semibold leading-snug text-on-surface">{children}</div>
      </div>
    </div>
  );
}

type TableMobileMetricGridProps = HTMLAttributes<HTMLDivElement> & {
  children: ReactNode;
};

/** Grade 2×2 de métricas compactas no card mobile. */
export function TableMobileMetricGrid({ children, className, ...props }: TableMobileMetricGridProps) {
  return (
    <div className={`grid grid-cols-2 gap-xs ${className ?? ""}`} {...props}>
      {children}
    </div>
  );
}

type TableMobileMetricTileProps = {
  icon: LucideIcon;
  label: string;
  children: ReactNode;
  valueClassName?: string;
  className?: string;
};

/** Célula da grade de métricas (fundo suave, ícone + rótulo + valor). */
export function TableMobileMetricTile({
  icon,
  label,
  children,
  valueClassName,
  className,
}: TableMobileMetricTileProps) {
  return (
    <div
      className={`flex min-w-0 flex-col gap-0.5 rounded-md border border-border-subtle/40 bg-surface-subtle/70 px-sm py-xs ${className ?? ""}`}
    >
      <div className="flex min-w-0 items-center gap-1.5">
        <Icon icon={icon} size="sm" className="shrink-0 text-on-surface-variant" aria-hidden />
        <span className="truncate text-label-sm text-on-surface-variant">{label}</span>
      </div>
      <div className={`min-w-0 text-body-sm font-semibold leading-snug text-on-surface ${valueClassName ?? ""}`}>
        {children}
      </div>
    </div>
  );
}

type TableMobileCardFooterProps = HTMLAttributes<HTMLDivElement> & {
  children: ReactNode;
};

export function TableMobileCardFooter({ children, className, ...props }: TableMobileCardFooterProps) {
  return (
    <div
      className={`mt-sm flex items-stretch gap-sm border-t border-border-subtle/30 pt-sm ${className ?? ""}`}
      {...props}
    >
      {children}
    </div>
  );
}

export function TableMobileFooterDivider() {
  return <div className="w-px shrink-0 self-stretch bg-border-subtle/60" aria-hidden="true" />;
}

type TableMobileFooterItemProps = {
  icon?: LucideIcon;
  label: string;
  statusDot?: "success" | "error" | "warning";
  children: ReactNode;
  className?: string;
};

export function TableMobileFooterItem({ icon, label, statusDot, children, className }: TableMobileFooterItemProps) {
  return (
    <div className={`flex min-w-0 flex-1 flex-col gap-0.5 ${className ?? ""}`}>
      <div className="flex items-center gap-1.5">
        {icon ? <Icon icon={icon} size="sm" className="shrink-0 text-on-surface-variant" aria-hidden /> : null}
        <span className="text-label-sm text-on-surface-variant">{label}</span>
        {statusDot ? (
          <span
            className={`size-1.5 shrink-0 rounded-full ${
              statusDot === "success"
                ? "bg-success"
                : statusDot === "error"
                  ? "bg-error"
                  : "bg-warning"
            }`}
            aria-hidden
          />
        ) : null}
      </div>
      <div className="min-w-0 text-body-sm font-semibold leading-snug text-on-surface">{children}</div>
    </div>
  );
}
