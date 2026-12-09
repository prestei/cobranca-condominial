import { getSession } from "@/lib/auth/session";
import { listarMinutas, MinutaServiceError } from "@/lib/minutas/service-listar";
import {
  MinutasListPage,
  type MinutaListItem,
  type MinutasListagemInicial,
} from "@/components/minutas/minutas-list-page";

function paraItemLista(minuta: Awaited<ReturnType<typeof listarMinutas>>[number]): MinutaListItem {
  return {
    id: minuta.id,
    titulo: minuta.titulo,
    tipo: minuta.tipo,
    googleDocumentId: minuta.googleDocumentId,
    urlGoogleDocs: minuta.urlGoogleDocs,
    padrao: minuta.padrao,
    condominioIds: minuta.condominioIds,
  };
}

export default async function MinutasPage() {
  let inicial: MinutasListagemInicial | undefined;
  const sessao = await getSession();
  if (sessao?.userId) {
    try {
      const minutas = await listarMinutas(sessao.userId);
      inicial = { status: "ok", minutas: minutas.map(paraItemLista) };
    } catch (error) {
      const mensagem =
        error instanceof MinutaServiceError ?
          error.message
        : "Não foi possível carregar as minutas.";
      inicial = { status: "erro", mensagem };
    }
  }

  return <MinutasListPage inicial={inicial} />;
}