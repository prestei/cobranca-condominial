import { isErrorResponse, requirePermissao, requireSession } from "@/lib/api/require-auth";
import {
  FilaServiceError,
  listarFilaCobrancaPaginadaComResumo,
  type FilaCobrancaFiltros,
  type FilaCobrancaPerfMark,
  type FilaOrdenacaoCampo,
} from "@/lib/fila/service";

const CAMPOS_ORDENACAO: FilaOrdenacaoCampo[] = [
  "condominio",
  "unidade",
  "inadimplencia",
  "situacao",
  "re",
  "ultimoAtendimento",
  "proximoRetorno",
];

const PAGE_SIZE_DEFAULT = 20;

function parseFiltros(searchParams: URLSearchParams): FilaCobrancaFiltros {
  const filtros: FilaCobrancaFiltros = {};
  const condominioId = Number(searchParams.get("condominioId"));
  if (Number.isFinite(condominioId) && condominioId > 0) filtros.condominioId = condominioId;
  const unidadeDestaque = Number(searchParams.get("unidadeDestaque") ?? searchParams.get("unidade"));
  if (Number.isFinite(unidadeDestaque) && unidadeDestaque > 0) filtros.unidadeDestaque = unidadeDestaque;
  const situacao = searchParams.get("situacao");
  if (situacao && situacao !== "todos") filtros.situacao = situacao;
  const atendente = searchParams.get("atendente");
  if (atendente && atendente !== "todos") {
    const id = Number(atendente);
    if (Number.isFinite(id)) filtros.atendenteId = id;
  }
  if (searchParams.get("semResponsavel") === "1") filtros.semResponsavel = true;
  const codigoRe = searchParams.get("codigoRe");
  if (codigoRe?.trim()) filtros.codigoRe = codigoRe.trim();
  const retorno = searchParams.get("retorno");
  if (retorno && retorno !== "todos") filtros.retorno = retorno as FilaCobrancaFiltros["retorno"];
  const busca = searchParams.get("q") ?? searchParams.get("busca");
  if (busca?.trim()) filtros.busca = busca.trim();
  const sort = searchParams.get("sort");
  if (sort && CAMPOS_ORDENACAO.includes(sort as FilaOrdenacaoCampo)) {
    filtros.sort = sort as FilaOrdenacaoCampo;
  }
  const order = searchParams.get("order");
  if (order === "asc" || order === "desc") filtros.order = order;
  const recorte = searchParams.get("recorte")?.trim();
  if (recorte === "com_proposta" || recorte === "todos") filtros.recorte = recorte;
  return filtros;
}

function montarServerTiming(perf: FilaCobrancaPerfMark, extra: FilaCobrancaPerfMark): string {
  const merged = { ...perf, ...extra };
  return Object.entries(merged)
    .map(([name, dur]) => `${name};dur=${dur.toFixed(2)}`)
    .join(", ");
}

export async function GET(request: Request) {
  const perfTotal = process.env.NODE_ENV !== "production";
  const perfMarks: FilaCobrancaPerfMark = {};
  const mark = (name: string, start: number) => {
    perfMarks[name] = performance.now() - start;
  };

  const t0 = performance.now();
  let t = performance.now();
  const session = await requireSession();
  mark("authSessionMs", t);
  if (isErrorResponse(session)) return session;

  t = performance.now();
  const denied = await requirePermissao(session, "atendimentos", "ler");
  mark("authPermissaoMs", t);
  if (denied) return denied;

  const { searchParams } = new URL(request.url);
  const page = Number(searchParams.get("page") ?? "1");
  const pageSize = Number(searchParams.get("pageSize") ?? String(PAGE_SIZE_DEFAULT));

  try {
    const filtros = parseFiltros(searchParams);
    const listagemAgrupada = searchParams.get("listagemAgrupada") === "1";
    if (!listagemAgrupada && !filtros.condominioId) {
      return Response.json(
        { error: "Informe o condomínio (condominioId) para carregar a fila." },
        { status: 400 },
      );
    }
    const servicePerf: FilaCobrancaPerfMark = {};

    t = performance.now();
    const paginado = await listarFilaCobrancaPaginadaComResumo(
      session.userId,
      filtros,
      page,
      pageSize,
      { listagemAgrupada, perf: perfTotal ? servicePerf : undefined },
    );
    mark("serviceMs", t);

    t = performance.now();
    const body = JSON.stringify(paginado);
    mark("serializacaoMs", t);
    perfMarks.totalMs = performance.now() - t0;

    const headers: HeadersInit = { "Content-Type": "application/json" };
    if (perfTotal) {
      headers["Server-Timing"] = montarServerTiming(servicePerf, perfMarks);
      headers["X-Fila-Perf"] = JSON.stringify({ ...servicePerf, ...perfMarks });
    }

    return new Response(body, { headers });
  } catch (error) {
    if (error instanceof FilaServiceError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    return Response.json({ error: "Não foi possível carregar a fila de cobranças." }, { status: 500 });
  }
}