"use client";

import type {
  ButtonHTMLAttributes,
  FormHTMLAttributes,
  HTMLAttributes,
  ReactNode,
} from "react";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useSyncExternalStore,
} from "react";
import { createPortal } from "react-dom";
import { Check, Info, X } from "lucide-react";
import { Button } from "@/components/ui/button";

type SheetContextValue = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

const SheetContext = createContext<SheetContextValue | null>(null);

function useSheetContext() {
  const context = useContext(SheetContext);
  if (!context) {
    throw new Error("Sheet components must be used within Sheet.");
  }
  return context;
}

function useIsClient() {
  return useSyncExternalStore(
    () => () => undefined,
    () => true,
    () => false,
  );
}

type SheetProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: ReactNode;
};

export function Sheet({ open, onOpenChange, children }: SheetProps) {
  return (
    <SheetContext.Provider value={{ open, onOpenChange }}>{children}</SheetContext.Provider>
  );
}

type SheetContentProps = HTMLAttributes<HTMLDialogElement> & {
  children: ReactNode;
  /** Padrão `max-w-sheet` (32rem + 150px); `wide`/`xl`/`conferencia` só onde a tela documentar. */
  size?: "default" | "wide" | "xl" | "conferencia";
};

export function SheetContent({ children, className, size = "default", ...props }: SheetContentProps) {
  const maxWidthClass =
    size === "conferencia"
      ? "max-w-[80vw]"
      : size === "xl"
        ? "max-w-[min(96vw,80rem)]"
        : size === "wide"
          ? "max-w-[52rem]"
          : "max-w-sheet";
  const layoutClassName =
    `m-0 ml-auto flex h-dvh max-h-dvh w-full ${maxWidthClass} min-h-0 flex-col rounded-tl-xl rounded-bl-xl border border-border-subtle border-r-0 bg-surface-card p-0 shadow-modal transition-[max-width] duration-300 ease-in-out [&::backdrop]:bg-overlay`;
  const { open, onOpenChange } = useSheetContext();
  const ref = useRef<HTMLDialogElement>(null);
  const ignoreCloseRef = useRef(false);
  const isClient = useIsClient();

  const assignDialogRef = useCallback(
    (node: HTMLDialogElement | null) => {
      ref.current = node;
      if (!node || !open) return;
      ignoreCloseRef.current = false;
      if (!node.open) node.showModal();
    },
    [open],
  );

  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open) {
      ignoreCloseRef.current = false;
      if (!dialog.open) dialog.showModal();
      return;
    }
    if (dialog.open) {
      ignoreCloseRef.current = true;
      dialog.close();
    }
  }, [open]);

  useLayoutEffect(() => {
    if (!open) return;
    const root = document.documentElement;
    const previous = root.style.overflow;
    root.style.overflow = "hidden";
    return () => {
      root.style.overflow = previous;
    };
  }, [open]);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;

    const handleCancel = (event: Event) => {
      event.preventDefault();
      onOpenChange(false);
    };
    const handleClose = () => {
      if (ignoreCloseRef.current) {
        ignoreCloseRef.current = false;
        return;
      }
      onOpenChange(false);
    };

    dialog.addEventListener("cancel", handleCancel);
    dialog.addEventListener("close", handleClose);
    return () => {
      dialog.removeEventListener("cancel", handleCancel);
      dialog.removeEventListener("close", handleClose);
    };
  }, [isClient, onOpenChange, open]);

  useEffect(() => {
    return () => {
      const dialog = ref.current;
      if (!dialog?.open) return;
      ignoreCloseRef.current = true;
      dialog.close();
    };
  }, []);

  // Sem portal quando fechado: evita <dialog> fechado visível no top layer (faixa estreita com texto vertical).
  if (!isClient || !open) return null;

  return createPortal(
    <dialog
      ref={assignDialogRef}
      role="dialog"
      aria-modal="true"
      className={`${layoutClassName} ${className ?? ""}`}
      {...props}
    >
      <div className="flex min-h-0 flex-1 flex-col">{children}</div>
    </dialog>,
    document.body,
  );
}

export function SheetForm({ className, ...props }: FormHTMLAttributes<HTMLFormElement>) {
  return <form className={`flex min-h-0 flex-1 flex-col ${className ?? ""}`} {...props} />;
}

export function SheetHeader({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={`flex shrink-0 items-start justify-between gap-md border-b border-border-subtle px-md py-md min-[768px]:px-lg ${className ?? ""}`}
      {...props}
    />
  );
}

export function SheetHeaderLead({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={`flex min-w-0 flex-1 items-start gap-md ${className ?? ""}`} {...props} />
  );
}

export function SheetHeaderIcon({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={`flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-surface-subtle text-primary-container ${className ?? ""}`}
      {...props}
    />
  );
}

type SheetHeaderTextProps = HTMLAttributes<HTMLDivElement>;

export function SheetHeaderText({ className, ...props }: SheetHeaderTextProps) {
  return <div className={`flex min-w-0 flex-1 flex-col gap-xs ${className ?? ""}`} {...props} />;
}

export function SheetTitle({ className, ...props }: HTMLAttributes<HTMLHeadingElement>) {
  return <h2 className={`text-headline-sm text-on-surface ${className ?? ""}`} {...props} />;
}

export function SheetDescription({
  className,
  children,
  title,
  ...props
}: HTMLAttributes<HTMLParagraphElement>) {
  const dica =
    typeof title === "string"
      ? title
      : typeof children === "string"
        ? children
        : undefined;
  return (
    <p
      className={`min-w-0 truncate text-body-sm leading-snug text-on-surface-variant ${className ?? ""}`}
      title={dica}
      {...props}
    >
      {children}
    </p>
  );
}

export function SheetBody({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={`flex min-h-0 flex-1 flex-col gap-[calc(var(--spacing-sm)+2px)] overflow-y-auto px-md py-md min-[768px]:px-lg ${className ?? ""}`}
      {...props}
    />
  );
}

type SheetPanelProps = HTMLAttributes<HTMLDivElement> & {
  variant?: "subtle" | "tint";
};

export function SheetPanel({ variant = "subtle", className, ...props }: SheetPanelProps) {
  const variantClass =
    variant === "tint"
      ? "border-primary-fixed-dim/40 bg-primary-fixed/35"
      : "border-border-subtle bg-surface-subtle";

  return (
    <div
      className={`rounded-lg border px-sm py-sm min-[768px]:px-md min-[768px]:py-md ${variantClass} ${className ?? ""}`}
      {...props}
    />
  );
}

type SheetToggleRowProps = {
  label: string;
  htmlFor: string;
  description?: string;
  children: ReactNode;
  className?: string;
};

export function SheetToggleRow({
  label,
  htmlFor,
  description,
  children,
  className,
}: SheetToggleRowProps) {
  return (
    <label
      htmlFor={htmlFor}
      className={`flex cursor-pointer items-start justify-between gap-md ${className ?? ""}`}
    >
      <span className="flex min-w-0 flex-1 flex-col gap-xs">
        <span className="text-label-lg text-on-surface">{label}</span>
        {description ? <span className="text-body-sm text-on-surface-variant">{description}</span> : null}
      </span>
      <span className="shrink-0">{children}</span>
    </label>
  );
}

export function SheetHelpText({ className, children, ...props }: HTMLAttributes<HTMLParagraphElement>) {
  return (
    <p
      className={`flex items-center gap-xs text-body-sm leading-snug text-on-surface-variant ${className ?? ""}`}
      {...props}
    >
      <Info className="size-3 shrink-0 text-on-surface-variant" strokeWidth={2} aria-hidden="true" />
      <span className="min-w-0">{children}</span>
    </p>
  );
}

export function SheetFooter({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={`flex w-full min-w-0 shrink-0 flex-row flex-nowrap items-center justify-end gap-sm overflow-x-auto border-t border-border-subtle px-md py-md min-[768px]:px-lg ${className ?? ""}`}
      {...props}
    />
  );
}

type SheetCloseProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  /** Não ocupa coluna no flex do header (ex.: etapas em largura total). Use `SheetHeader` com `relative`. */
  overlay?: boolean;
};

export function SheetClose({ className, overlay = false, onClick, ...props }: SheetCloseProps) {
  const { onOpenChange } = useSheetContext();

  return (
    <button
      type="button"
      className={`inline-flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-md text-on-surface-variant transition-colors hover:bg-surface-subtle hover:text-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brass ${
        overlay ? "absolute right-md top-md z-10 min-[768px]:right-lg" : ""
      } ${className ?? ""}`}
      aria-label="Fechar"
      onClick={(event) => {
        onClick?.(event);
        if (!event.defaultPrevented) onOpenChange(false);
      }}
      {...props}
    >
      <X className="size-5" strokeWidth={2} aria-hidden="true" />
    </button>
  );
}

type SheetFooterFormProps = HTMLAttributes<HTMLDivElement> & {
  onClose: () => void;
  closeLabel?: string;
  saveLabel?: string;
  saveDisabled?: boolean;
  onBack?: () => void;
  backLabel?: string;
};

export function SheetFooterForm({
  onClose,
  closeLabel = "Fechar",
  saveLabel = "Salvar",
  saveDisabled,
  onBack,
  backLabel = "Voltar",
  className,
  ...props
}: SheetFooterFormProps) {
  return (
    <SheetFooter className={className} {...props}>
      <Button type="button" variant="outline" className="gap-sm" onClick={onBack ?? onClose}>
        {onBack ? null : <X className="size-4 shrink-0" strokeWidth={2.5} aria-hidden="true" />}
        {onBack ? backLabel : closeLabel}
      </Button>
      <Button type="submit" disabled={saveDisabled} className="gap-sm">
        {saveLabel === "Salvar" ? (
          <Check className="size-4 shrink-0" strokeWidth={2.5} aria-hidden="true" />
        ) : null}
        {saveLabel}
      </Button>
    </SheetFooter>
  );
}
