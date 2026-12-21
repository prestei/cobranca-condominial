"use client";

import { useEffect, useId, useMemo, useState } from "react";
import { FileText, Link2, RefreshCw, Search } from "lucide-react";
import { FormField, Input, Select } from "@/components/ui/input";
import { Icon } from "@/components/ui/icon";
import { SheetHelpText } from "@/components/ui/sheet";

function idGoogleDocsDoValor(valor: string): string | null {
  const texto = valor.trim();
  if (!texto) return null;
  const daUrl = /\/document\/d\/([a-zA-Z0-9_-]+)/.exec(texto);
  if (daUrl?.[1]) return daUrl[1];
  if (/^[a-zA-Z0-9_-]{10,}$/.test(texto)) return texto;
  return null;
}

type DocumentoDrive = {
  id: string;
  titulo: string;
  editUrl: string;
};

type MinutaGoogleDocsFieldProps = {
  idPrefix: string;
  value: string;
  onChange: (linkOuId: string) => void;
  ativo: boolean;
  required?: boolean;
};

export function MinutaGoogleDocsField({
  idPrefix,
  value,
  onChange,
  ativo,
  required = true,
}: MinutaGoogleDocsFieldProps) {
  const buscaId = useId();
  const [documentos, setDocumentos] = useState<DocumentoDrive[]>([]);
  const [carregando, setCarregando] = useState(false);
  const [erroLista, setErroLista] = useState<string | null>(null);
  const [busca, setBusca] = useState("");
  const [modoManual, setModoManual] = useState(false);
  const [reloadToken, setReloadToken] = useState(0);

  const idSelecionado = useMemo(() => idGoogleDocsDoValor(value), [value]);

  useEffect(() => {
    if (!ativo || modoManual) return;
    let cancelado = false;

    async function carregar() {
      setCarregando(true);
      setErroLista(null);
      try {
        const params = new URLSearchParams();
        const termo = busca.trim();
        if (termo) params.set("busca", termo);
        const qs = params.toString();
        const res = await fetch(`/api/minutas/google-docs${qs ? `?${qs}` : ""}`, { credentials: "same-origin" });
        const data = (await res.json()) as { error?: string; documentos?: DocumentoDrive[] };
        if (!res.ok) throw new Error(data.error ?? "Não foi possível carregar os documentos.");
        if (cancelado) return;
        setDocumentos(Array.isArray(data.documentos) ? data.documentos : []);
      } catch (error) {
        if (cancelado) return;
        setDocumentos([]);
        setErroLista(error instanceof Error ? error.message : "Falha ao carregar documentos.");
      } finally {
        if (!cancelado) setCarregando(false);
      }
    }

    const timer = window.setTimeout(() => {
      void carregar();
    }, busca.trim() ? 350 : 0);

    return () => {
      cancelado = true;
      window.clearTimeout(timer);
    };
  }, [ativo, busca, modoManual, reloadToken]);

  const opcoes = useMemo(() => {
    const mapa = new Map<string, DocumentoDrive>();
    for (const doc of documentos) {
      mapa.set(doc.id, doc);
    }
    if (idSelecionado && !mapa.has(idSelecionado)) {
      mapa.set(idSelecionado, {
        id: idSelecionado,
        titulo: "Documento vinculado (fora da lista)",
        editUrl: value.startsWith("http") ? value : `https://docs.google.com/document/d/${idSelecionado}/edit`,
      });
    }
    return [...mapa.values()].sort((a, b) => a.titulo.localeCompare(b.titulo, "pt-BR"));
  }, [documentos, idSelecionado, value]);

  function aoEscolherDocumento(event: React.ChangeEvent<HTMLSelectElement>) {
    const escolhido = event.target.value;
    if (!escolhido) {
      onChange("");
      return;
    }
    const doc = opcoes.find((item) => item.id === escolhido);
    onChange(doc?.editUrl ?? escolhido);
  }

  if (modoManual) {
    return (
      <>
        <FormField label="Link ou ID do Google Docs" htmlFor={`${idPrefix}-google-manual`} required={required}>
          <Input
            id={`${idPrefix}-google-manual`}
            icon={Link2}
            value={value}
            onChange={(event) => onChange(event.target.value)}
            placeholder="https://docs.google.com/document/d/…/edit"
            required={required}
          />
        </FormField>
        <button
          type="button"
          className="text-body-sm text-primary underline-offset-2 hover:underline"
          onClick={() => setModoManual(false)}
        >
          Escolher na lista do Google Drive
        </button>
      </>
    );
  }

  return (
    <>
      <FormField label="Buscar no Google Drive" htmlFor={buscaId}>
        <Input
          id={buscaId}
          icon={Search}
          value={busca}
          onChange={(event) => setBusca(event.target.value)}
          placeholder="Filtrar pelo nome do documento…"
          autoComplete="off"
        />
      </FormField>
      <FormField label="Documento no Google Docs" htmlFor={`${idPrefix}-google`} required={required}>
        <div className="flex flex-col gap-sm">
          <Select
            id={`${idPrefix}-google`}
            icon={FileText}
            value={idSelecionado ?? ""}
            onChange={aoEscolherDocumento}
            required={required && !carregando}
            disabled={carregando && opcoes.length === 0}
          >
            <option value="">{carregando ? "Carregando documentos…" : "Selecione um documento"}</option>
            {opcoes.map((doc) => (
              <option key={doc.id} value={doc.id}>
                {doc.titulo}
              </option>
            ))}
          </Select>
          <button
            type="button"
            className="inline-flex items-center gap-xs self-start text-body-sm text-on-surface-variant hover:text-on-surface"
            disabled={carregando}
            onClick={() => setReloadToken((n) => n + 1)}
            title="Atualizar lista"
          >
            <Icon icon={RefreshCw} size="sm" className={carregando ? "animate-spin" : undefined} />
            Atualizar lista
          </button>
        </div>
      </FormField>
      {erroLista ?
        <SheetHelpText>{erroLista} Você pode colar o link manualmente abaixo.</SheetHelpText>
      :     <SheetHelpText>Lista os Google Docs da conta do escritório (Drive do Apps Script).</SheetHelpText>}
      <button
        type="button"
        className="text-body-sm text-primary underline-offset-2 hover:underline"
        onClick={() => setModoManual(true)}
      >
        Colar link manualmente
      </button>
    </>
  );
}