/** Processo cuja mensagem aprovada alimenta a fila em `/disparos-whatsapp`. */
export const PROCESSO_DISPARO_COBRANCA_PRAZO = "cobranca_prazo";

export const PROCESSO_DISPARO_USADO_NA_FILA = PROCESSO_DISPARO_COBRANCA_PRAZO;

export type MensagemStatusDisparoWhatsapp = "aprovada" | "em_aprovacao" | "rascunho";

export type DefinicaoProcessoDisparoWhatsapp = {
  id: string;
  titulo: string;
  descricao: string;
  /** Exibe selo “Usada na fila” quando o disparo automático usa este texto. */
  usadaNaFila: boolean;
};

export const MENSAGEM_MODELO_DISPARO_COBRANCA_PRAZO = `Olá, bom dia/boa tarde! Tudo bem?

Aqui é [NOME], do Daniel Jorge Advocacia, escritório responsável pelo jurídico do Condomínio [NOME DO CONDOMÍNIO].

Estou entrando em contato sobre a unidade [XXX]. Consultamos o sistema do condomínio e encontramos uma pendência financeira com mais de 60 dias de atraso. Ela se refere a [taxas condominiais / parcelas de acordo / taxas condominiais e parcelas de acordo] dos meses de [MÊS/ANO] a [MÊS/ANO].

Se esses valores já foram pagos, é só nos enviar os comprovantes por aqui. Vamos encaminhar para administradora conferir e, se estiver tudo certo, realizar a baixa no sistema. Se ainda estiverem em aberto, podemos conversar sobre a melhor forma de regularizar a situação.

Para eu direcionar o atendimento da forma certa, pode me dizer seu nome e qual é a sua relação com a unidade (proprietário, inquilino, responsável ou outro)?`;

const MENSAGEM_MODELO_COBRANCA_SEGUIMENTO = `Olá! Aqui é [NOME], do Daniel Jorge Advocacia.

Retomo o contato sobre a unidade [XXX] do Condomínio [NOME DO CONDOMÍNIO], referente à pendência que conversamos. Ainda consta em aberto no sistema do condomínio.

Pode me confirmar se já houve pagamento ou se prefere alinhar uma forma de regularização?`;

const MENSAGEM_MODELO_ACORDO_LEMBRETE = `Olá! Aqui é [NOME], do Daniel Jorge Advocacia.

Este é um lembrete sobre a parcela do acordo da unidade [XXX], Condomínio [NOME DO CONDOMÍNIO], com vencimento em [DATA].

Se já pagou, envie o comprovante por aqui. Se precisar renegociar, me avise para orientarmos os próximos passos.`;

/** Modelos sugeridos por processo (editáveis após salvar). */
export const MENSAGENS_MODELO_POR_PROCESSO_DISPARO: Record<string, string> = {
  [PROCESSO_DISPARO_COBRANCA_PRAZO]: MENSAGEM_MODELO_DISPARO_COBRANCA_PRAZO,
  cobranca_seguimento: MENSAGEM_MODELO_COBRANCA_SEGUIMENTO,
  acordo_lembrete: MENSAGEM_MODELO_ACORDO_LEMBRETE,
};

/** Catálogo de mensagens configuráveis (novos processos entram aqui). */
export const CATALOGO_PROCESSOS_DISPARO_WHATSAPP: DefinicaoProcessoDisparoWhatsapp[] = [
  {
    id: PROCESSO_DISPARO_COBRANCA_PRAZO,
    titulo: "Cobrança — primeiro contato",
    descricao: "Mensagem inicial após o prazo de inadimplência do condomínio. É a usada na fila desta tela.",
    usadaNaFila: true,
  },
  {
    id: "cobranca_seguimento",
    titulo: "Cobrança — seguimento",
    descricao: "Retomada de contato quando ainda há pendência após o primeiro aviso.",
    usadaNaFila: false,
  },
  {
    id: "acordo_lembrete",
    titulo: "Acordo — lembrete de parcela",
    descricao: "Aviso de vencimento ou cobrança amigável de parcela de acordo (outros fluxos no futuro).",
    usadaNaFila: false,
  },
];

/** @deprecated Preferir `CATALOGO_PROCESSOS_DISPARO_WHATSAPP` e `MENSAGENS_MODELO_POR_PROCESSO_DISPARO`. */
export const ROTULOS_PROCESSO_DISPARO_WHATSAPP: Record<string, string> = Object.fromEntries(
  CATALOGO_PROCESSOS_DISPARO_WHATSAPP.map((item) => [item.id, item.titulo]),
);

export function mensagemModeloExibicaoDisparo(processoId: string): string {
  return MENSAGENS_MODELO_POR_PROCESSO_DISPARO[processoId]?.trim() ?? "";
}

export function idsProcessosDisparoWhatsapp(): string[] {
  return CATALOGO_PROCESSOS_DISPARO_WHATSAPP.map((item) => item.id);
}