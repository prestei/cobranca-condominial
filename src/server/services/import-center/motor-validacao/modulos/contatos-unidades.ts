import { tiposVinculo } from "@/data/catalogo";
import type { ContextoImportacaoContatosUnidades } from "@/lib/importacao-centro/adaptadores/contatos-unidades-types";
import { normalizarCabecalhoPlanilha } from "@/lib/importacao-centro/normalizacao";
import {
  ehDocumentoProvisorioImportacaoContato,
  normalizarCpfCnpjImportacao,
} from "@/lib/importacao-centro/normalizacao-campos";
import {
  inconsistenciaDocumentoInvalido,
  validarEmailQuandoInformado,
  validarNomeInformado,
} from "@/lib/importacao-centro/motor-validacao/cadastral";
import { CODIGOS_VALIDACAO, REGRAS_CADASTRAIS_MOTOR, REGRAS_NEGOCIO_MOTOR, REGRAS_RELACIONAIS_MOTOR } from "@/lib/importacao-centro/motor-validacao/codigos";
import { inconsistenciaDeErroParse } from "@/lib/importacao-centro/motor-validacao/registro";
import {
  extrairCabecalhoNormalizado,
  montarDadosOriginaisLinha,
  validarCabecalhoEstrutural,
} from "@/lib/importacao-centro/motor-validacao/estrutural";
import { validarClassificacaoPermitida } from "@/lib/importacao-centro/motor-validacao/negocio";
import { validarResponsavelComUnidade } from "@/lib/importacao-centro/motor-validacao/relacional";
import type {
  EntradaValidacaoRegistro,
  InconsistenciaValidacao,
  ValidadorModuloImportacao,
} from "@/lib/importacao-centro/motor-validacao/types";
import type { ResponsavelVinculoImportPayload } from "@/shared/types/spreadsheet-import";

const COLUNAS_RECONHECIDAS = new Set(
  [
    "unidade",
    "bloco",
    "condominio",
    "condomínio",
    "nome",
    "cpf cnpj",
    "cpf/cnpj",
    "telefone",
    "email",
    "e-mail",
    "tipo",
    "tipo vinculo",
    "tipo vínculo",
    "endereco",
    "endereço",
    "principal",
    "pagina",
    "página",
    "linha relatorio",
    "linha relatório",
  ].map(normalizarCabecalhoPlanilha),
);

export const validadorImportacaoContatosUnidades: ValidadorModuloImportacao<
  ResponsavelVinculoImportPayload,
  ContextoImportacaoContatosUnidades
> = {
  modulo: "contatos-unidades",
  colunasReconhecidas: COLUNAS_RECONHECIDAS,
  colunasObrigatorias: ["unidade", "nome"],
  regrasDoModulo: [...REGRAS_CADASTRAIS_MOTOR, ...REGRAS_RELACIONAIS_MOTOR, ...REGRAS_NEGOCIO_MOTOR],

  validarEstruturaArquivo(matriz) {
    const cabecalho = extrairCabecalhoNormalizado(matriz);
    return validarCabecalhoEstrutural({
      cabecalho,
      colunasReconhecidas: COLUNAS_RECONHECIDAS,
      colunasObrigatorias: ["unidade", "nome"].map(normalizarCabecalhoPlanilha),
    });
  },

  validarRegistro(entrada: EntradaValidacaoRegistro<ResponsavelVinculoImportPayload, ContextoImportacaoContatosUnidades>) {
    const inconsistencias: InconsistenciaValidacao[] = [];
    const dadosOriginais = montarDadosOriginaisLinha(entrada.cabecalho, entrada.linhaBruta);

    if (entrada.erroParse) {
      inconsistencias.push(inconsistenciaDeErroParse(entrada.erroParse));
    }

    if (entrada.payload) {
      inconsistencias.push(
        ...validarNomeInformado(entrada.payload.responsavel.nome, "nome", "Nome do responsável"),
      );
      inconsistencias.push(...validarEmailQuandoInformado(entrada.payload.responsavel.email));
      const doc = entrada.payload.responsavel.cpfCnpj?.trim() ?? "";
      if (doc && !ehDocumentoProvisorioImportacaoContato(doc)) {
        const norm = normalizarCpfCnpjImportacao(doc);
        if (norm.erro) {
          inconsistencias.push(inconsistenciaDocumentoInvalido("cpfCnpj", norm.erro));
        }
      }
      inconsistencias.push(
        ...validarResponsavelComUnidade({
          unidadeId: entrada.payload.unidadeId,
          unidades: entrada.contexto.unidades,
        }),
      );
      inconsistencias.push(
        ...validarClassificacaoPermitida(
          entrada.payload.tipoVinculo,
          tiposVinculo,
          "tipoVinculo",
          "Tipo de vínculo",
        ),
      );
    }

    return {
      dadosOriginais,
      dadosNormalizados: entrada.payload ?? null,
      inconsistencias,
      regrasAplicadas: [CODIGOS_VALIDACAO.motor.validarRegistro],
    };
  },
};