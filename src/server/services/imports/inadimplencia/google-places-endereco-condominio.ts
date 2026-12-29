type ComponenteEnderecoGoogle = {
  long_name: string;
  short_name: string;
  types: string[];
};

export type EnderecoGooglePlacesCondominio = {
  cidade: string;
  estado: string;
  cep: string;
  logradouro: string;
  complemento: string;
  explicacao: string;
};

function lerComponente(components: ComponenteEnderecoGoogle[], tipo: string, curto = false): string {
  const item = components.find((c) => c.types.includes(tipo));
  const valor = curto ? item?.short_name : item?.long_name;
  return valor?.trim() ?? "";
}

/** Converte `address_components` do Google Places (Brasil) para campos do cadastro. */
export function enderecoDeComponentesGooglePlaces(
  components: ComponenteEnderecoGoogle[],
  nomeLocal?: string,
): EnderecoGooglePlacesCondominio | null {
  const route = lerComponente(components, "route");
  const numero = lerComponente(components, "street_number");
  const logradouro = [route, numero].filter(Boolean).join(", ");
  const cidade =
    lerComponente(components, "locality") || lerComponente(components, "administrative_area_level_2");
  const estado = lerComponente(components, "administrative_area_level_1", true).toUpperCase();
  const cep = lerComponente(components, "postal_code").replace(/\D/g, "").slice(0, 8);
  const complemento =
    lerComponente(components, "sublocality") ||
    lerComponente(components, "sublocality_level_1") ||
    lerComponente(components, "neighborhood");

  if (!cidade && !estado && !cep && !logradouro) return null;

  const rotulo = nomeLocal?.trim();
  return {
    cidade,
    estado: /^[A-Z]{2}$/.test(estado) ? estado : "",
    cep,
    logradouro,
    complemento,
    explicacao: rotulo
      ? `Endereço obtido no Google Maps (${rotulo}). Confira antes de salvar.`
      : "Endereço obtido no Google Maps. Confira antes de salvar.",
  };
}

export function googleMapsPlacesConfigured(): boolean {
  const key = process.env.GOOGLE_MAPS_API_KEY?.trim();
  return Boolean(key && key.length > 10);
}

/**
 * Busca condomínio por nome no Google Places (Text Search + Details).
 * Não retorna CNPJ — o Google Maps não expõe esse dado.
 */
export async function buscarEnderecoCondominioGooglePlaces(nome: string): Promise<EnderecoGooglePlacesCondominio | null> {
  const key = process.env.GOOGLE_MAPS_API_KEY?.trim();
  if (!key || !nome.trim()) return null;

  const query = `${nome.trim()} condomínio`;
  const searchUrl = new URL("https://maps.googleapis.com/maps/api/place/textsearch/json");
  searchUrl.searchParams.set("query", query);
  searchUrl.searchParams.set("language", "pt-BR");
  searchUrl.searchParams.set("region", "br");
  searchUrl.searchParams.set("key", key);

  const searchRes = await fetch(searchUrl.toString());
  if (!searchRes.ok) return null;

  const searchJson = (await searchRes.json()) as {
    status?: string;
    results?: Array<{ place_id?: string }>;
  };
  if (searchJson.status !== "OK" && searchJson.status !== "ZERO_RESULTS") return null;

  const placeId = searchJson.results?.[0]?.place_id;
  if (!placeId) return null;

  const detailsUrl = new URL("https://maps.googleapis.com/maps/api/place/details/json");
  detailsUrl.searchParams.set("place_id", placeId);
  detailsUrl.searchParams.set("language", "pt-BR");
  detailsUrl.searchParams.set("fields", "address_component,name");
  detailsUrl.searchParams.set("key", key);

  const detailsRes = await fetch(detailsUrl.toString());
  if (!detailsRes.ok) return null;

  const detailsJson = (await detailsRes.json()) as {
    status?: string;
    result?: { address_components?: ComponenteEnderecoGoogle[]; name?: string };
  };
  if (detailsJson.status !== "OK" || !detailsJson.result?.address_components?.length) return null;

  return enderecoDeComponentesGooglePlaces(detailsJson.result.address_components, detailsJson.result.name);
}