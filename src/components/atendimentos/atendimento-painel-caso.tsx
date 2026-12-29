"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, ChevronLeft, ClipboardList, Handshake, Scale } from "lucide-react";
import { AtendimentoLinhaTempoOperacao } from "@/components/atendimentos/atendimento-linha-tempo-operacao";
import { UnidadeIdentificacaoCirculo } from "@/components/atendimentos/unidade-identificacao-circulo";
import { AtalhosContatoAtendente } from "@/components/atendimentos/atalhos-contato-atendente";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { nomeCondominio } from "@/data/catalogo";
import { useCadastros, useCadastrosAtendimentos } from "@/context/cadastros-context";
import { usePermissao } from "@/hooks/use-permissao";
import {
  podeNovaPropostaNaFila,
  podeRegistrarPalitagemNaFila,
  podeSolicitarJuridicoNaFila,
} from "@/lib/permissions/check";
import { contatoResponsavelDaUnidade } from "@/lib/contato-responsavel";
import {
  copyAtendimentoOperacao,
  type CopyAtendimentoOperacao,
  type VisaoOperacaoAtendimentos,
} from "@/shared/lib/atendimentos-visao-operacao-copy";
import {
  formatarProximoRetorno,
  rotuloIdentificacaoUnidade,
  rotuloSituacaoFila,
  variantBadgeSituacaoFila,
} from "@/shared/lib/fila-helpers";
import { FilaNegociacaoIndicador } from "@/components/atendimentos/fila-negociacao-indicador";
import type { FilaCobrancaItem } from "@/shared/types/fila";

type Props = {
  visao?: VisaoOperacaoAtendimentos;
  copy?: CopyAtendimentoOperacao;
  item: FilaCobrancaItem | null;
  onNovaProposta?: () => void;
  onEncaminharJuridico?: () => void;
  onConcluirRetorno?: () => void;
  onSalvo?: () => void;
  onRegistrarCompleto?: (unidadeId: number, canal?: "WhatsApp" | "E-mail" | "Telefone") => void;
  /** Volta para a fila no layout mobile (estilo conversa). */
  onVoltar?: () => void;
};

function ChipSituacao({ situacao }: { situacao: string }) {
  return (
    <Badge variant={variantBadgeSituacaoFila(situacao)} className="shrink-0">
      {rotuloSituacaoFila(situacao)}
    </Badge>
  );
}

export function AtendimentoPainelCaso({
  visao = "atendente",
  copy: copyProp,
  item,
  onNovaProposta,
  onEncaminharJuridico,
  onConcluirRetorno,
  onSalvo,
  onRegistrarCompleto,
  onVoltar,
}: Props) {
  const cadastros = useCadastros();
  const atendimentos = useCadastrosAtendimentos();
  const copy = copyProp ?? copyAtendimentoOperacao(visao);
  const visaoAdvogado = visao === "advogado";
  const { permissoes, carregando: permissoesCarregando } = usePermissao();
  const podeProposta = podeNovaPropostaNaFila(permissoes);
  const podeRegistrar = podeRegistrarPalitagemNaFila(permissoes);
  const podeJuridico = podeSolicitarJuridicoNaFila(permissoes);
  const [canalPreferido, setCanalPreferido] = useState<"WhatsApp" | "E-mail" | "Telefone">("WhatsApp");
  const [refreshLinhaTempo, setRefreshLinhaTempo] = useState(0);

  const contato = useMemo(() => {
    if (!item) return contatoResponsavelDaUnidade(cadastros, 0);
    return contatoResponsavelDaUnidade(cadastros, item.unidadeId);
  }, [cadastros, item]);

  const marcasAtendimentoUnidade = useMemo(() => {
    if (!item) return "";
    return atendimentos
      .filter((registro) => Number(registro.unidadeId) === item.unidadeId)
      .map((registro) => `${registro.id}:${registro.dataHora}`)
      .join("|");
  }, [atendimentos, item]);

  const marcasPropostaUnidade = useMemo(() => {
    if (!item) return "";
    return cadastros.propostasNegociacao
      .filter((registro) => registro.unidadeId === item.unidadeId)
      .map((registro) => `${registro.id}:${registro.criadoEm}:${registro.status}`)
      .join("|");
  }, [cadastros.propostasNegociacao, item]);

  useEffect(() => {
    setCanalPreferido("WhatsApp");
  }, [item?.unidadeId]);

  useEffect(() => {
    if (!item) return;
    setRefreshLinhaTempo((n) => n + 1);
  }, [item?.unidadeId, marcasAtendimentoUnidade, marcasPropostaUnidade]);

  if (!item) {
    return (
      <div className="flex h-full min-h-0 w-full min-w-0 flex-1 flex-col justify-center self-stretch bg-surface-container-low px-lg py-xl">
        <p className="mx-auto max-w-[22rem] text-center text-body-md leading-relaxed text-on-surface-variant">
          {copy.painelVazio}
        </p>
      </div>
    );
  }

  const rotulo = rotuloIdentificacaoUnidade(item.identificacao, item.bloco);
  const condominio = nomeCondominio(item.condominioId, cadastros);
  const nomeResponsavel = contato.nome.trim();
  const proximoRetorno = formatarProximoRetorno(item.proximoRetorno);
  const temRetorno = proximoRetorno !== "—" && item.retornoSituacao !== "concluido";

  const condominioVisivel = condominio.trim() && condominio !== "—" ? condominio : null;
  const partesContexto = [
    condominioVisivel,
    item.valorInadimplencia?.trim() ? item.valorInadimplencia : null,
    item.diasAtrasoMax > 0 ? `${item.diasAtrasoMax}d` : null,
    temRetorno ? `${copy.rotuloFollowUp} ${proximoRetorno}` : null,
    visaoAdvogado && item.codigoRe ? `Equipe ${item.codigoRe}` : null,
  ].filter((parte): parte is string => Boolean(parte));
  const partesSubtitulo = [rotulo, ...partesContexto];

  return (
    <article className="flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-surface-card">
      <header
        className={`flex shrink-0 items-center gap-sm border-b border-border-subtle px-sm py-2 min-[1024px]:px-md ${
          visaoAdvogado ? "bg-secondary-fixed/20" : "bg-surface-container-low"
        }`}
      >
        {onVoltar ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="!size-10 shrink-0 !p-0 max-[1023px]:inline-flex min-[1024px]:hidden"
            onClick={onVoltar}
            aria-label="Voltar para a fila"
          >
            <Icon icon={ChevronLeft} size="md" />
          </Button>
        ) : null}
        <UnidadeIdentificacaoCirculo identificacao={item.identificacao} className="max-[1023px]:size-12" />
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-center gap-2 max-[1023px]:flex-col max-[1023px]:items-start max-[1023px]:gap-1">
            <h2
              className="min-w-0 text-label-lg text-on-surface max-[1023px]:line-clamp-2 min-[1024px]:truncate"
              title={nomeResponsavel || undefined}
            >
              {nomeResponsavel || "Responsável não cadastrado"}
            </h2>
            <ChipSituacao situacao={item.situacao} />
          </div>
          <FilaNegociacaoIndicador negociacao={item.negociacao} className="mt-0.5 max-[1023px]:line-clamp-2" />
          <p
            className="text-body-sm text-on-surface-variant max-[1023px]:line-clamp-2 min-[1024px]:truncate"
            title={partesSubtitulo.join(" · ")}
          >
            <span className="min-[1024px]:hidden">{partesContexto.join(" · ")}</span>
            <span className="hidden min-[1024px]:inline">{partesSubtitulo.join(" · ")}</span>
          </p>
        </div>
        {podeRegistrar ? (
          <AtalhosContatoAtendente
            operacao
            unidadeId={item.unidadeId}
            condominioId={item.condominioId}
            identificacao={item.identificacao}
            bloco={item.bloco}
            onIniciar={(canal) => {
              setCanalPreferido(canal);
            }}
          />
        ) : null}
      </header>

      <AtendimentoLinhaTempoOperacao
        unidadeId={item.unidadeId}
        refreshNonce={refreshLinhaTempo}
        onSalvo={onSalvo}
        acaoTopo={
          onConcluirRetorno ? (
            <div className="mb-md flex justify-end">
              <Button type="button" size="sm" variant="outline" onClick={onConcluirRetorno}>
                <Icon icon={Check} size="sm" aria-hidden />
                {copy.concluirFollowUp}
              </Button>
            </div>
          ) : null
        }
      />

      <footer
        className={`shrink-0 border-t border-border-subtle px-md py-sm ${
          visaoAdvogado ? "bg-secondary-fixed/15" : "bg-surface-container-low"
        }`}
      >
        {podeProposta || podeJuridico || podeRegistrar ? (
          <div className="flex flex-col gap-2">
            {copy.rodapeAcoesTitulo ? (
              <p className="text-label-sm font-semibold uppercase tracking-wide text-on-secondary-fixed-variant">
                {copy.rodapeAcoesTitulo}
              </p>
            ) : null}
            <div className="flex flex-col gap-1.5 min-[480px]:flex-row min-[480px]:items-stretch">
              {visaoAdvogado ? (
                <>
                  {podeJuridico ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="primary"
                      className="!h-10 min-w-0 w-full min-[480px]:flex-1 !px-2"
                      disabled={!onEncaminharJuridico}
                      onClick={onEncaminharJuridico}
                    >
                      <Icon icon={Scale} size="sm" className="shrink-0" aria-hidden />
                      <span className="truncate">{copy.botaoJuridico}</span>
                    </Button>
                  ) : null}
                  {podeProposta ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="!h-10 min-w-0 w-full min-[480px]:flex-1 !px-2"
                      disabled={!onNovaProposta}
                      onClick={onNovaProposta}
                    >
                      <Icon icon={Handshake} size="sm" className="shrink-0" aria-hidden />
                      <span className="truncate">{copy.botaoNovaProposta}</span>
                    </Button>
                  ) : null}
                  {podeRegistrar ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="!h-10 min-w-0 w-full min-[480px]:flex-1 !px-2"
                      onClick={() => onRegistrarCompleto?.(item.unidadeId, canalPreferido)}
                    >
                      <Icon icon={ClipboardList} size="sm" className="shrink-0" aria-hidden />
                      <span className="truncate">{copy.botaoRegistrar}</span>
                    </Button>
                  ) : null}
                </>
              ) : (
                <>
                  {podeProposta ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="!h-10 min-w-0 w-full min-[480px]:flex-1 !px-2"
                      disabled={!onNovaProposta}
                      onClick={onNovaProposta}
                    >
                      <Icon icon={Handshake} size="sm" className="shrink-0" aria-hidden />
                      <span className="truncate">{copy.botaoNovaProposta}</span>
                    </Button>
                  ) : null}
                  {podeJuridico ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="!h-10 min-w-0 w-full min-[480px]:flex-1 !px-2"
                      disabled={!onEncaminharJuridico}
                      onClick={onEncaminharJuridico}
                    >
                      <Icon icon={Scale} size="sm" className="shrink-0" aria-hidden />
                      <span className="truncate">{copy.botaoJuridico}</span>
                    </Button>
                  ) : null}
                  {podeRegistrar ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="primary"
                      className="!h-10 min-w-0 w-full min-[480px]:flex-1 !px-2"
                      onClick={() => onRegistrarCompleto?.(item.unidadeId, canalPreferido)}
                    >
                      <Icon icon={ClipboardList} size="sm" className="shrink-0" aria-hidden />
                      <span className="truncate">{copy.botaoRegistrar}</span>
                    </Button>
                  ) : null}
                </>
              )}
            </div>
          </div>
        ) : permissoesCarregando ? (
          <p className="text-body-sm text-on-surface-variant">Carregando ações…</p>
        ) : (
          <p className="text-body-sm text-on-surface-variant">{copy.semPermissaoAcoes}</p>
        )}
      </footer>
    </article>
  );
}
