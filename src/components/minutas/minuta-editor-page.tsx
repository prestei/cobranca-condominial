"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Bold, Download, FileText, Plus, RefreshCw, Save, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { FormField, Input, Switch } from "@/components/ui/input";
import { SkeletonListPage } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import { WorkspaceShell } from "@/components/layout/workspace-shell";
import { useCadastros } from "@/context/cadastros-context";
import { usePermissao } from "@/hooks/use-permissao";
import { downloadBlob } from "@/lib/download-blob";
import {
  MARCADOR_TABELA_COMPOSICAO,
  removerCabecalhoDuplicadoDoHtml,
  resolverHtmlMinuta,
} from "@/lib/minutas/template-termo-padrao-html";
import { MARCADORES_MINUTA_UI, TIPOS_MINUTA_UI } from "@/shared/constants/minuta-marcadores";
import { condominioAtivo } from "@/data/catalogo";

const BLOCO_CABECALHO_EDITOR = `<div data-minuta-cabecalho="1" contenteditable="false" style="text-align: center; margin: 0 0 12px 0;">
<img src="/api/minutas/cabecalho" width="481" alt="Daniel Jorge Advocacia — termo de acordo" style="display: block; width: 100%; max-width: 481px; height: auto; margin: 0 auto;" />
</div>`;

const BLOCO_TABELA_EDITOR =
  '<p style="text-align: center; border: 1px dashed #94a3b8; padding: 8px; margin: 8px 0; background: #f1f5f9; font-size: 11pt;">Tabela de composição do débito (preenchida automaticamente na negociação)</p>';

type Minuta = {
  id: string;
  titulo: string;
  tipo: string;
  conteudoHtml: string;
  temPdf: boolean;
  padrao: boolean;
  condominioIds: number[];
};

type PainelEditor = "texto" | "previa";

type Props = {
  minutaId?: string;
  padraoFabrica?: boolean;
};

function htmlParaEditor(html: string): string {
  const corpo = removerCabecalhoDuplicadoDoHtml(html).replace(MARCADOR_TABELA_COMPOSICAO, BLOCO_TABELA_EDITOR);
  return `${BLOCO_CABECALHO_EDITOR}${corpo}`;
}

function htmlDoEditor(html: string): string {
  let resultado = removerCabecalhoDuplicadoDoHtml(html);
  resultado = resultado.replace(
    /<p[^>]*Tabela de composição do débito \(preenchida automaticamente na negociação\)[\s\S]*?<\/p>/gi,
    MARCADOR_TABELA_COMPOSICAO,
  );
  if (!resultado.includes(MARCADOR_TABELA_COMPOSICAO)) {
    resultado = resultado.replace(
      /(<p[^>]*>\s*<strong>Anexo I[–-]Composição do débito:<\/strong>\s*<\/p>)/i,
      `$1\n${MARCADOR_TABELA_COMPOSICAO}`,
    );
  }
  return resultado;
}

export function MinutaEditorPage({ minutaId, padraoFabrica = false }: Props) {
  const formId = useId();
  const router = useRouter();
  const { toast } = useToast();
  const cadastros = useCadastros();
  const { pode } = usePermissao();
  const podeEditar = pode("minutas", "editar");
  const podeLer = pode("minutas", "ler");
  const inputPdfRef = useRef<HTMLInputElement>(null);
  const editorRef = useRef<HTMLDivElement>(null);
  const menuVariavelRef = useRef<HTMLDivElement>(null);
  const previewTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [carregando, setCarregando] = useState(true);
  const [salvando, setSalvando] = useState(false);
  const [existePadrao, setExistePadrao] = useState(false);
  const [pdfCarregando, setPdfCarregando] = useState(false);
  const [pdfErro, setPdfErro] = useState("");
  const [pdfUrl, setPdfUrl] = useState("");
  const [pdfChave, setPdfChave] = useState(0);
  const [pdfNovoBase64, setPdfNovoBase64] = useState("");
  const [painel, setPainel] = useState<PainelEditor>("texto");
  const [menuVariavelAberto, setMenuVariavelAberto] = useState(false);
  const [conteudoHtml, setConteudoHtml] = useState("");
  const [editorVersao, setEditorVersao] = useState(0);

  const [idAtual, setIdAtual] = useState(minutaId ?? "");
  const [titulo, setTitulo] = useState("");
  const [tipo, setTipo] = useState(TIPOS_MINUTA_UI[0]?.id ?? "termo_acordo_extrajudicial");
  const [padrao, setPadrao] = useState(padraoFabrica);
  const [condominioIds, setCondominioIds] = useState<number[]>([]);
  const [modoPdfEstatico, setModoPdfEstatico] = useState(false);

  const condominiosAtivos = useMemo(
    () => [...cadastros.condominios].filter(condominioAtivo).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")),
    [cadastros.condominios],
  );

  const htmlPersistido = useCallback((html: string) => htmlDoEditor(html), []);

  const atualizarPrevia = useCallback(
    async (htmlCorpo?: string) => {
      if (!podeLer) return;
      if (modoPdfEstatico && pdfUrl) return;
      setPdfCarregando(true);
      setPdfErro("");
      try {
        const res = await fetch("/api/minutas/preview-pdf", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            minutaId: idAtual || undefined,
            conteudoHtml: modoPdfEstatico ? undefined : htmlPersistido(htmlCorpo ?? conteudoHtml),
          }),
          credentials: "same-origin",
        });
        if (!res.ok) {
          const data = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(data.error ?? "Prévia indisponível.");
        }
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        setPdfUrl((anterior) => {
          if (anterior) URL.revokeObjectURL(anterior);
          return url;
        });
      } catch (error) {
        setPdfUrl((anterior) => {
          if (anterior) URL.revokeObjectURL(anterior);
          return "";
        });
        setPdfErro(error instanceof Error ? error.message : "Não foi possível gerar a prévia.");
      } finally {
        setPdfCarregando(false);
      }
    },
    [conteudoHtml, htmlPersistido, idAtual, modoPdfEstatico, pdfUrl, podeLer],
  );

  useEffect(() => {
    return () => {
      setPdfUrl((anterior) => {
        if (anterior) URL.revokeObjectURL(anterior);
        return "";
      });
      if (previewTimerRef.current) clearTimeout(previewTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (carregando || !editorRef.current) return;
    const html = htmlParaEditor(resolverHtmlMinuta(conteudoHtml));
    editorRef.current.innerHTML = html;
  }, [carregando, editorVersao, conteudoHtml]);

  useEffect(() => {
    if (painel !== "previa" || carregando || modoPdfEstatico) return;
    if (previewTimerRef.current) clearTimeout(previewTimerRef.current);
    previewTimerRef.current = setTimeout(() => {
      void atualizarPrevia();
    }, 400);
    return () => {
      if (previewTimerRef.current) clearTimeout(previewTimerRef.current);
    };
  }, [atualizarPrevia, carregando, conteudoHtml, modoPdfEstatico, painel, pdfChave]);

  const carregarMinuta = useCallback(async () => {
    setCarregando(true);
    try {
      const url = padraoFabrica ? "/api/minutas/padrao" : `/api/minutas/${minutaId}`;
      const res = await fetch(url, { credentials: "same-origin" });
      const data = (await res.json()) as { error?: string; minuta?: Minuta };
      if (!res.ok) throw new Error(data.error ?? "Não foi possível abrir a minuta.");
      const item = data.minuta;
      if (!item) throw new Error("Minuta não encontrada.");
      setIdAtual(item.id);
      setTitulo(item.titulo);
      setTipo(item.tipo);
      setPadrao(item.padrao);
      setCondominioIds(item.condominioIds);
      setConteudoHtml(item.conteudoHtml);
      setEditorVersao((v) => v + 1);
      setPdfChave((v) => v + 1);
    } catch (error) {
      toast({
        variant: "error",
        title: "Minutas",
        description: error instanceof Error ? error.message : "Falha ao carregar.",
      });
      router.replace("/minutas");
    } finally {
      setCarregando(false);
    }
  }, [minutaId, padraoFabrica, router, toast]);

  useEffect(() => {
    if (!podeEditar) {
      router.replace("/minutas");
      return;
    }
    void carregarMinuta();
  }, [carregarMinuta, podeEditar, router]);

  useEffect(() => {
    if (!padraoFabrica && minutaId) {
      void fetch("/api/minutas", { credentials: "same-origin" })
        .then((res) => res.json())
        .then((data: { minutas?: Minuta[] }) => {
          if (data.minutas) {
            const temPadrao = data.minutas.some((m) => m.padrao && m.id !== minutaId);
            setExistePadrao(temPadrao);
          }
        })
        .catch(() => undefined);
    }
  }, [minutaId, padraoFabrica]);

  useEffect(() => {
    if (!menuVariavelAberto) return;
    function fechar(event: MouseEvent) {
      if (!menuVariavelRef.current?.contains(event.target as Node)) setMenuVariavelAberto(false);
    }
    document.addEventListener("mousedown", fechar);
    return () => document.removeEventListener("mousedown", fechar);
  }, [menuVariavelAberto]);

  function lerHtmlEditor(): string {
    return htmlDoEditor(editorRef.current?.innerHTML ?? "");
  }

  function onEditorInput() {
    setConteudoHtml(lerHtmlEditor());
    setModoPdfEstatico(false);
  }

  function inserirMarcador(token: string) {
    editorRef.current?.focus();
    document.execCommand("insertText", false, token);
    setMenuVariavelAberto(false);
    onEditorInput();
  }

  function aplicarNegrito() {
    editorRef.current?.focus();
    document.execCommand("bold");
    onEditorInput();
  }

  function toggleCondominio(id: number) {
    setCondominioIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  }

  async function arquivoPdfSelecionado(file: File | null) {
    if (!file || !podeEditar) return;
    if (!/\.pdf$/i.test(file.name)) {
      toast({ variant: "error", title: "Arquivo", description: "Use um arquivo .pdf." });
      return;
    }
    const buffer = await file.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    let binario = "";
    for (let i = 0; i < bytes.length; i++) binario += String.fromCharCode(bytes[i]!);
    setPdfNovoBase64(btoa(binario));
    setModoPdfEstatico(true);
    const blob = new Blob([buffer], { type: "application/pdf" });
    const url = URL.createObjectURL(blob);
    setPdfUrl((anterior) => {
      if (anterior) URL.revokeObjectURL(anterior);
      return url;
    });
    setPainel("previa");
    toast({
      title: "PDF anexado",
      description: "Salve para gravar. Para texto editável com variáveis, edite o termo na aba Texto.",
    });
  }

  async function baixarPdf() {
    try {
      if (modoPdfEstatico && pdfUrl) {
        const res = await fetch(pdfUrl);
        downloadBlob(await res.blob(), `${titulo || "minuta"}.pdf`);
        return;
      }
      const res = await fetch("/api/minutas/preview-pdf", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          minutaId: idAtual || undefined,
          conteudoHtml: htmlPersistido(lerHtmlEditor()),
        }),
        credentials: "same-origin",
      });
      if (!res.ok) throw new Error("Download indisponível.");
      downloadBlob(await res.blob(), `${titulo || "minuta"}.pdf`);
    } catch {
      toast({ variant: "error", title: "Download", description: "Não foi possível baixar o PDF." });
    }
  }

  async function salvar(event: FormEvent) {
    event.preventDefault();
    if (!podeEditar) return;
    setSalvando(true);
    try {
      const corpo = modoPdfEstatico ? "<!-- pdf -->" : lerHtmlEditor();
      const payload: Record<string, unknown> = {
        titulo,
        tipo,
        conteudoHtml: corpo,
        padrao,
        condominioIds,
      };
      if (pdfNovoBase64) payload.pdfBase64 = pdfNovoBase64;
      const urlSalvar = padraoFabrica ? "/api/minutas/padrao" : `/api/minutas/${idAtual}`;
      const res = await fetch(urlSalvar, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        credentials: "same-origin",
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error ?? "Não foi possível salvar.");
      setPdfNovoBase64("");
      setConteudoHtml(corpo);
      setModoPdfEstatico(corpo.trim() === "<!-- pdf -->");
      setPdfChave((v) => v + 1);
      toast({
        title: "Modelo salvo",
        description: modoPdfEstatico ? "O PDF do termo foi atualizado." : "O texto do termo foi atualizado.",
      });
    } catch (error) {
      toast({
        variant: "error",
        title: "Minutas",
        description: error instanceof Error ? error.message : "Falha ao salvar.",
      });
    } finally {
      setSalvando(false);
    }
  }

  if (!podeEditar) return null;

  return (
    <WorkspaceShell>
      <form
        id={formId}
        onSubmit={salvar}
        className="flex min-h-[calc(100dvh-4rem)] flex-col bg-[#E8ECF1] min-[961px]:min-h-[calc(100dvh-4.5rem)]"
      >
        <header className="shrink-0 border-b border-border-subtle bg-surface-card px-md py-sm min-[768px]:px-8">
          <div className="flex flex-col gap-sm min-[960px]:flex-row min-[960px]:items-center min-[960px]:justify-between">
            <div className="flex min-w-0 flex-wrap items-center gap-sm">
              <Button type="button" variant="ghost" size="sm" onClick={() => router.push("/minutas")}>
                <Icon icon={ArrowLeft} size="sm" />
                Voltar
              </Button>
              <span className="hidden size-9 items-center justify-center rounded-lg bg-primary-fixed/40 text-primary-container min-[480px]:inline-flex">
                <Icon icon={FileText} size="sm" />
              </span>
              <h1 className="text-headline-sm font-semibold">
                {padraoFabrica ? "Minuta padrão" : "Editar modelo"}
              </h1>
            </div>
            <div className="flex flex-wrap items-center gap-sm">
              <input
                ref={inputPdfRef}
                type="file"
                accept="application/pdf,.pdf"
                className="sr-only"
                onChange={(e) => void arquivoPdfSelecionado(e.target.files?.[0] ?? null)}
              />
              <Button type="button" variant="secondary" size="sm" onClick={() => inputPdfRef.current?.click()}>
                <Upload className="size-4" />
                Substituir PDF
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={pdfCarregando}
                onClick={() => void atualizarPrevia()}
              >
                <RefreshCw className="size-4" />
                Atualizar prévia
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={() => void baixarPdf()}>
                <Download className="size-4" />
                Baixar
              </Button>
              <Button type="button" variant="ghost" size="sm" onClick={() => router.push("/minutas")}>
                Cancelar
              </Button>
              <Button type="submit" size="sm" disabled={salvando}>
                <Icon icon={Save} size="sm" />
                {salvando ? "Salvando…" : "Salvar"}
              </Button>
            </div>
          </div>
        </header>

        <div className="flex min-h-0 flex-1 flex-col gap-0 min-[960px]:flex-row">
          <aside className="shrink-0 border-b border-border-subtle bg-surface-card p-md min-[960px]:w-[22rem] min-[960px]:overflow-y-auto min-[960px]:border-b-0 min-[960px]:border-r min-[768px]:p-6">
            {carregando ? (
              <SkeletonListPage rows={3} label="Carregando minuta" />
            ) : (
              <div className="flex flex-col gap-md">
                <p className="text-body-sm text-on-surface-variant">
                  Edite o texto do termo com os marcadores entre colchetes (ex.: [CREDOR_NOME]). Na negociação, eles são
                  preenchidos com os dados da proposta. Use a prévia para ver o PDF com exemplo.
                </p>
                <FormField label="Título" htmlFor={`${formId}-titulo`}>
                  <Input
                    id={`${formId}-titulo`}
                    value={titulo}
                    onChange={(event) => setTitulo(event.target.value)}
                    required
                  />
                </FormField>
                <FormField label="Tipo" htmlFor={`${formId}-tipo`}>
                  <select
                    id={`${formId}-tipo`}
                    className="h-10 w-full rounded-md border border-border bg-background px-3 text-body-sm"
                    value={tipo}
                    onChange={(event) => setTipo(event.target.value)}
                  >
                    {TIPOS_MINUTA_UI.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.label}
                      </option>
                    ))}
                  </select>
                </FormField>
                {padraoFabrica ? (
                  <p className="rounded-md border border-border-subtle bg-surface-subtle/60 px-md py-sm text-body-sm text-on-surface-variant">
                    Modelo padrão da carteira — vale para condomínios sem modelo específico.
                  </p>
                ) : (
                  <div className="flex items-center justify-between gap-sm rounded-md border border-border-subtle bg-surface-subtle/60 px-md py-sm">
                    <div>
                      <p className="text-body-sm font-medium">Minuta padrão</p>
                      <p className="text-body-sm text-on-surface-variant">
                        {existePadrao && !padrao
                          ? "Há outra minuta padrão na carteira."
                          : "Vale para condomínios sem modelo específico."}
                      </p>
                    </div>
                    <Switch
                      id={`${formId}-padrao`}
                      checked={padrao}
                      onChange={(event) => setPadrao(event.target.checked)}
                      aria-label="Minuta padrão"
                    />
                  </div>
                )}
                {!padrao && !padraoFabrica ? (
                  <FormField label="Condomínios">
                    <div className="max-h-40 overflow-y-auto rounded-md border border-border bg-background p-2">
                      {condominiosAtivos.map((c) => (
                        <label key={c.id} className="flex items-center gap-2 text-body-sm">
                          <input
                            type="checkbox"
                            checked={condominioIds.includes(c.id)}
                            onChange={() => toggleCondominio(c.id)}
                          />
                          {c.nome}
                        </label>
                      ))}
                    </div>
                  </FormField>
                ) : null}
              </div>
            )}
          </aside>

          <div className="flex min-h-[50vh] flex-1 flex-col min-[960px]:min-h-0">
            <div className="flex shrink-0 items-center gap-xs border-b border-border-subtle bg-surface-card px-md py-xs">
              <Button
                type="button"
                size="sm"
                variant={painel === "texto" ? "secondary" : "ghost"}
                onClick={() => setPainel("texto")}
              >
                Texto do termo
              </Button>
              <Button
                type="button"
                size="sm"
                variant={painel === "previa" ? "secondary" : "ghost"}
                onClick={() => {
                  setPainel("previa");
                  void atualizarPrevia();
                }}
              >
                Prévia PDF
              </Button>
            </div>

            {painel === "texto" ? (
              <div className="flex min-h-0 flex-1 flex-col bg-surface-subtle/40">
                <div className="flex shrink-0 flex-wrap items-center gap-xs border-b border-border-subtle bg-surface-card px-md py-sm">
                  <Button type="button" size="sm" variant="outline" aria-label="Negrito" onClick={aplicarNegrito}>
                    <Bold className="size-4" />
                  </Button>
                  <div ref={menuVariavelRef} className="relative">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      aria-expanded={menuVariavelAberto}
                      onClick={() => setMenuVariavelAberto((aberto) => !aberto)}
                    >
                      <Plus className="size-4" />
                      Inserir marcador
                    </Button>
                    {menuVariavelAberto ? (
                      <div className="absolute top-[calc(100%+4px)] left-0 z-[200] max-h-[min(16rem,50vh)] min-w-[14rem] overflow-y-auto rounded-lg border border-border-subtle bg-surface-card py-xs shadow-popover">
                        {MARCADORES_MINUTA_UI.map((item) => (
                          <button
                            key={item.token}
                            type="button"
                            className="flex w-full cursor-pointer px-md py-sm text-left text-body-sm hover:bg-surface-subtle"
                            onClick={() => inserirMarcador(item.token)}
                          >
                            <span className="font-medium text-primary-container">{item.token}</span>
                            <span className="ml-sm text-on-surface-variant">{item.rotulo}</span>
                          </button>
                        ))}
                      </div>
                    ) : null}
                  </div>
                </div>
                <div className="min-h-0 flex-1 overflow-y-auto p-md min-[768px]:p-8">
                  <div
                    ref={editorRef}
                    contentEditable
                    suppressContentEditableWarning
                    className="mx-auto min-h-[70vh] max-w-[210mm] rounded-sm bg-white px-[18mm] py-[15mm] text-[11pt] leading-relaxed text-on-surface shadow-sm outline-none focus:ring-2 focus:ring-primary/30 [&_p]:mb-2"
                    onInput={onEditorInput}
                  />
                </div>
              </div>
            ) : (
              <div className="flex min-h-[50vh] flex-1 flex-col bg-[#525659] min-[960px]:min-h-0">
                {pdfCarregando ? (
                  <p className="p-md text-body-sm text-white/90">Gerando prévia…</p>
                ) : pdfUrl ? (
                  <iframe title="Prévia do termo em PDF" src={pdfUrl} className="h-full min-h-[50vh] w-full flex-1 border-0" />
                ) : (
                  <p className="p-md text-body-sm text-white/90">
                    {pdfErro || "Atualize a prévia para ver o PDF com dados de exemplo."}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      </form>
    </WorkspaceShell>
  );
}