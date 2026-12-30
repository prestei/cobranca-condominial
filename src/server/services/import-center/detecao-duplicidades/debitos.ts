import { Debito } from "@/data/catalogo";
import type { DebitoImportRow } from "@/lib/importacoes/importar-debitos-planilha";
import { chaveIdentificadorExterno } from "@/lib/importacao-centro/detecao-duplicidades/chaves";
import type { ResultadoDetecaoDuplicidade } from "@/lib/importacao-centro/detecao-duplicidades/types";
import { normalizarCategoriaImportacao } from "@/lib/importacao-centro/normalizacao-campos";

/** Chave natural: condomínio, unidade, categoria (descrição), referência, vencimento e valor principal. */
export function chaveNaturalDebito(row: Pick<DebitoImportRow, "condominioId" | "unidadeId" | "referencia" | "dataVencimento" | "valor" | "descricao">): string {
  const cat = normalizarCategoriaImportacao(row.descricao).normalizado ?? "";
  const ref = row.referencia.trim().toLocaleLowerCase("pt-BR");
  const valorPrincipal = row.valor.trim();
  return `${row.condominioId}:${row.unidadeId}:${cat}:${ref}:${row.dataVencimento}:${valorPrincipal}`;
}

function camposEquivalentes(a: Debito, row: DebitoImportRow): { iguais: boolean; coincidentes: string[]; divergentes: string[] } {
  const coincidentes: string[] = [];
  const divergentes: string[] = [];

  const comparar = (campo: string, va: string, vb: string) => {
    if (va.trim() === vb.trim()) coincidentes.push(campo);
    else divergentes.push(campo);
  };

  comparar("unidade", String(a.unidadeId), String(row.unidadeId));
  comparar("referencia", a.referencia, row.referencia);
  comparar("vencimento", a.dataVencimento, row.dataVencimento);
  comparar("valorPrincipal", a.valor, row.valor);
  comparar("valorAtualizado", a.valorAtualizado, row.valorAtualizado);
  comparar("status", a.status, row.status);

  const catA = normalizarCategoriaImportacao(a.descricao).normalizado ?? "";
  const catB = normalizarCategoriaImportacao(row.descricao).normalizado ?? "";
  if (catA === catB) coincidentes.push("categoria");
  else divergentes.push("categoria");

  return { iguais: divergentes.length === 0, coincidentes, divergentes };
}

function semCorrespondencia(): ResultadoDetecaoDuplicidade {
  return {
    correspondencia: "nenhuma",
    acoesPermitidas: ["importar_novo"],
    acaoPadrao: "importar_novo",
  };
}

function noMesmoEscopoUnidade(a: Pick<Debito, "condominioId" | "unidadeId">, row: Pick<DebitoImportRow, "condominioId" | "unidadeId">): boolean {
  return a.condominioId === row.condominioId && a.unidadeId === row.unidadeId;
}

/** Mesma unidade (condomínio + unidade) e todos os campos comparados idênticos. */
export function debitoJaNaBaseIdentico(existente: Debito, row: DebitoImportRow): boolean {
  if (!noMesmoEscopoUnidade(existente, row)) return false;
  return camposEquivalentes(existente, row).iguais;
}

export function encontrarDebitoCorrespondente(
  debitos: Debito[],
  row: DebitoImportRow,
): { debito?: Debito; via: "externo" | "natural" | null } {
  const noEscopo = debitos.filter((item) => noMesmoEscopoUnidade(item, row));
  const natural = chaveNaturalDebito(row);
  const porNatural = noEscopo.find((item) => chaveNaturalDebito(item) === natural);
  if (porNatural) return { debito: porNatural, via: "natural" };

  const ext = chaveIdentificadorExterno(row.identificadorExterno);
  if (ext) {
    const porExt = noEscopo.find((item) => chaveIdentificadorExterno(item.identificadorExterno) === ext);
    if (porExt) return { debito: porExt, via: "externo" };
  }

  return { via: null };
}

export function detectarDuplicidadeDebito(
  row: DebitoImportRow,
  debitos: Debito[],
): ResultadoDetecaoDuplicidade & { manualProtegido?: boolean } {
  const identico = debitos.find((item) => debitoJaNaBaseIdentico(item, row));
  if (identico) {
    const eq = camposEquivalentes(identico, row);
    return {
      correspondencia: "exata",
      registroExistenteId: identico.id,
      chaveComparacao: chaveNaturalDebito(row),
      criteriosCoincidentes:
        eq.coincidentes.length > 0
          ? eq.coincidentes
          : ["unidade", "categoria", "competencia", "vencimento", "valorPrincipal", "valorAtualizado", "status"],
      acoesPermitidas: ["ignorar_existente"],
      acaoPadrao: "ignorar_existente",
      mensagem:
        "Já salvo na base (mesma unidade, categoria, competência, vencimento, valores e status idênticos).",
    };
  }

  const natural = chaveNaturalDebito(row);
  const noEscopo = debitos.filter((item) => noMesmoEscopoUnidade(item, row));
  const porNatural = noEscopo.find((item) => chaveNaturalDebito(item) === natural);
  if (!porNatural) return semCorrespondencia();

  const eq = camposEquivalentes(porNatural, row);
  return {
    correspondencia: "possivel",
    registroExistenteId: porNatural.id,
    chaveComparacao: natural,
    criteriosCoincidentes: eq.coincidentes,
    criteriosDivergentes: eq.divergentes,
    acoesPermitidas: ["atualizar_existente", "importar_novo", "ignorar_existente", "revisao_manual"],
    acaoPadrao: "atualizar_existente",
    mensagem:
      eq.divergentes.length > 0
        ? `Débito já cadastrado (ID ${porNatural.id}); valores ou status do arquivo divergem — será atualizado na reimportação.`
        : `Débito correspondente na base (ID ${porNatural.id}).`,
  };
}

/** @deprecated use chaveNaturalDebito — mantido para testes legados */
export function chaveNaturalDebitoLegado(row: DebitoImportRow): string {
  return `${row.unidadeId}:${row.referencia.trim().toLocaleLowerCase("pt-BR")}:${row.dataVencimento}:${row.valorAtualizado}`;
}
