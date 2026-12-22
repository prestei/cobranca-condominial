/** Documento provisório gerado na importação (não é CPF/CNPJ real). */
export function documentoResponsavelProvisorioImportacao(valor: string | undefined | null): boolean {
  const t = (valor ?? "").trim();
  return /^IMPORT-/i.test(t);
}

/** Valor a gravar em `responsavel.cpf_cnpj` — nunca persiste marcadores IMPORT-. */
export function sanitizarCpfCnpjResponsavelParaPersistencia(valor: string | undefined | null): string {
  const t = (valor ?? "").trim();
  if (!t || documentoResponsavelProvisorioImportacao(t)) return "";
  return t;
}

/** Campo de formulário: oculta placeholders de importação. */
export function cpfCnpjResponsavelParaExibicaoFormulario(valor: string | undefined | null): string {
  return sanitizarCpfCnpjResponsavelParaPersistencia(valor);
}