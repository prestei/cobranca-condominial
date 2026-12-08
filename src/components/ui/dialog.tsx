"use client";

import type { HTMLAttributes, ReactNode } from "react";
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

type DialogContextValue = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

const DialogContext = createContext<DialogContextValue | null>(null);

function useDialogContext() {
  const context = useContext(DialogContext);
  if (!context) {
    throw new Error("Dialog components must be used within Dialog.");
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

type DialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: ReactNode;
};

export function Dialog({ open, onOpenChange, children }: DialogProps) {
  return (
    <DialogContext.Provider value={{ open, onOpenChange }}>{children}</DialogContext.Provider>
  );
}

type DialogContentProps = HTMLAttributes<HTMLDialogElement> & {
  children: ReactNode;
};

const dialogLayoutClassName =
  "m-auto flex max-h-[min(92vh,40rem)] open:w-[min(28rem,calc(100%-var(--spacing-xl)))] flex-col overflow-hidden rounded-xl border border-border-subtle bg-surface-card p-0 shadow-modal sm:max-w-none [&::backdrop]:bg-overlay";

export function DialogContent({ children, className, ...props }: DialogContentProps) {
  const { open, onOpenChange } = useDialogContext();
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

  useEffect(() => {
    return () => {
      const dialog = ref.current;
      if (!dialog?.open) return;
      ignoreCloseRef.current = true;
      dialog.close();
    };
  }, []);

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
  }, [onOpenChange, open]);

  // Sem portal quando fechado: evita <dialog> no top layer como faixa estreita (texto vertical).
  if (!isClient || !open) return null;

  return createPortal(
    <dialog
      ref={assignDialogRef}
      role="dialog"
      aria-modal="true"
      className={`${dialogLayoutClassName} ${className ?? ""}`}
      {...props}
    >
      {children}
    </dialog>,
    document.body,
  );
}

export function DialogHeader({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={`flex flex-col gap-xs border-b border-border-subtle px-lg py-md ${className ?? ""}`}
      {...props}
    />
  );
}

export function DialogTitle({ className, ...props }: HTMLAttributes<HTMLHeadingElement>) {
  return <h2 className={`text-headline-sm text-on-surface ${className ?? ""}`} {...props} />;
}

export function DialogDescription({ className, ...props }: HTMLAttributes<HTMLParagraphElement>) {
  return <p className={`text-body-sm text-on-surface-variant ${className ?? ""}`} {...props} />;
}

export function DialogBody({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={`px-lg py-md text-body-md text-on-surface ${className ?? ""}`} {...props} />;
}

export function DialogFooter({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={`flex flex-wrap justify-end gap-sm border-t border-border-subtle px-lg py-md ${className ?? ""}`}
      {...props}
    />
  );
}
