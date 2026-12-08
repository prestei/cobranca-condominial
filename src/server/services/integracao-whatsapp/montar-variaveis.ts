export type VariaveisTemplateDisparo = {
  nome: string;
  condominio: string;
  unidade: string;
};

export function montarVariaveisDisparo(params: {
  nomeTitular: string;
  nomeCondominio: string;
  rotuloUnidade: string;
}): VariaveisTemplateDisparo {
  const primeiroNome = params.nomeTitular.trim().split(/\s+/)[0] ?? "";
  return {
    nome: primeiroNome || "condômino",
    condominio: params.nomeCondominio.trim(),
    unidade: params.rotuloUnidade.trim(),
  };
}

export function montarComponentsMeta(
  variaveisOrdem: string[],
  vars: Record<string, string>,
): Record<string, unknown>[] {
  const parameters = variaveisOrdem.map((chave) => ({
    type: "text",
    text: (vars[chave] ?? "").slice(0, 1024),
  }));
  if (parameters.length === 0) return [];
  return [{ type: "body", parameters }];
}