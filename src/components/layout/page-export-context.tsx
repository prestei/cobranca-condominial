"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { TableExport, type TableExportFormat } from "@/components/ui/table";

type ExportHandler = (format: TableExportFormat) => void;

type PageExportContextValue = {
  register: (handler: ExportHandler | null) => void;
  invoke: (format: TableExportFormat) => void;
  hasHandler: boolean;
};

const PageExportContext = createContext<PageExportContextValue | null>(null);

export function PageExportProvider({ children }: { children: ReactNode }) {
  const handlerRef = useRef<ExportHandler | null>(null);
  const [hasHandler, setHasHandler] = useState(false);

  const register = useCallback((next: ExportHandler | null) => {
    handlerRef.current = next;
    setHasHandler(next !== null);
  }, []);

  const invoke = useCallback((format: TableExportFormat) => {
    handlerRef.current?.(format);
  }, []);

  const value = useMemo(
    () => ({ register, invoke, hasHandler }),
    [register, invoke, hasHandler],
  );

  return <PageExportContext.Provider value={value}>{children}</PageExportContext.Provider>;
}

/** Registra exportação da listagem ativa para exibir no cabeçalho da página. */
export function usePageExport(onExport: ExportHandler) {
  const ctx = useContext(PageExportContext);
  const onExportRef = useRef(onExport);
  onExportRef.current = onExport;

  useEffect(() => {
    if (!ctx) return;
    const handler: ExportHandler = (format) => onExportRef.current(format);
    ctx.register(handler);
    return () => ctx.register(null);
  }, [ctx]);
}

export function PageHeaderExportAction() {
  const ctx = useContext(PageExportContext);
  if (!ctx?.hasHandler) return null;
  return <TableExport onExport={ctx.invoke} />;
}