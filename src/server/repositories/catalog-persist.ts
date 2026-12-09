import { saveImportConfirmationToPostgres } from "@/lib/db/repositories/catalog-bulk-persist";

export type { EscopoPersistenciaImportacao, CadastrosGravacaoImportacao } from "@/lib/importacao-centro/types";

/** Persistência parcial na confirmação de importação (volume alto). */
export { saveImportConfirmationToPostgres };