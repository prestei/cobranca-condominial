import { getSession } from "@/lib/auth/session";
import { listarMinutasDoGoogleDrive, MinutaServiceError } from "@/lib/minutas/service";
import {
  MinutasListPage,
  type MinutaListItem,
  type MinutasListagemInicial,
} from "@/components/minutas/minutas-list-page";

function paraItemLista(
  minuta: Awaited<ReturnType<typeof listarMinutasDoGoogleDrive>>["minutas"][number],
): MinutaListItem {
  return {
    id: minuta.id,
    titulo: minuta.titulo,
    tipo: minuta.tipo,
    googleDocumentId: minuta.googleDocumentId,
    urlGoogleDocs: minuta.urlGoogleDocs,
    padrao: minuta.padrao,
    condominioIds: minuta.condominioIds,
    vinculada: minuta.vinculada,
    atualizadoEmDrive: minuta.atualizadoEmDrive,
  };
}

export default async function MinutasPage() {
  let inicial: MinutasListagemInicial | undefined;
  const sessao = await getSession();
  if (sessao?.userId) {
    try {
      const { minutas } = await listarMinutasDoGoogleDrive(sessao.userId);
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