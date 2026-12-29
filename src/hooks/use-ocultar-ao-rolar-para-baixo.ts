"use client";

import { useEffect, useRef, useState } from "react";

const DELTA_MINIMO_PX = 12;
/** Perto do topo o botão permanece visível (ex.: filtros no cabeçalho da lista). */
const SCROLL_TOPO_VISIVEL_PX = 48;

const CHAVE_SCROLL_DOCUMENTO = "__documento__";

type OrigemScroll = {
  chave: string | EventTarget;
  y: number;
};

/**
 * Usa o painel que realmente rola na vertical; ignora containers só com scroll horizontal
 * (ex.: tabelas `overflow-x-auto` nas listagens), que disparam `scroll` sem mudar `scrollTop`.
 */
function resolverOrigemScrollVertical(alvo: EventTarget | null | undefined): OrigemScroll {
  let elemento: HTMLElement | null = null;

  if (alvo instanceof HTMLElement) {
    elemento = alvo;
  } else if (
    alvo === document ||
    alvo === document.documentElement ||
    alvo === document.body
  ) {
    elemento = document.documentElement;
  }

  if (elemento && elemento.scrollHeight > elemento.clientHeight + 1) {
    const y =
      elemento === document.documentElement || elemento === document.body
        ? window.scrollY
        : elemento.scrollTop;
    return { chave: elemento === document.documentElement ? CHAVE_SCROLL_DOCUMENTO : elemento, y };
  }

  return { chave: CHAVE_SCROLL_DOCUMENTO, y: window.scrollY };
}

/**
 * Recolhe um FAB ao rolar para baixo; reaparece ao rolar para cima ou voltar ao topo.
 * Escuta rolagem do documento e de painéis internos (`overflow-y-auto` no shell).
 */
export function useOcultarAoRolarParaBaixo(ativo: boolean): boolean {
  const [oculto, setOculto] = useState(false);
  const ultimoY = useRef(new Map<string | EventTarget, number>());
  const acumuladoDelta = useRef(new Map<string | EventTarget, number>());
  const aguardandoFrame = useRef(false);
  const alvoPendente = useRef<EventTarget | null>(null);

  useEffect(() => {
    if (!ativo) {
      setOculto(false);
      ultimoY.current.clear();
      acumuladoDelta.current.clear();
      return;
    }

    ultimoY.current.set(CHAVE_SCROLL_DOCUMENTO, window.scrollY);
    acumuladoDelta.current.set(CHAVE_SCROLL_DOCUMENTO, 0);

    const sincronizar = () => {
      const { chave, y } = resolverOrigemScrollVertical(alvoPendente.current);

      const anterior = ultimoY.current.get(chave) ?? y;
      const delta = y - anterior;
      const acumulado = (acumuladoDelta.current.get(chave) ?? 0) + delta;

      if (y <= SCROLL_TOPO_VISIVEL_PX) {
        setOculto(false);
        acumuladoDelta.current.set(chave, 0);
      } else if (acumulado > DELTA_MINIMO_PX) {
        setOculto(true);
        acumuladoDelta.current.set(chave, 0);
      } else if (acumulado < -DELTA_MINIMO_PX) {
        setOculto(false);
        acumuladoDelta.current.set(chave, 0);
      } else {
        acumuladoDelta.current.set(chave, acumulado);
      }

      ultimoY.current.set(chave, y);
      aguardandoFrame.current = false;
    };

    const onScroll = (event: Event) => {
      alvoPendente.current = event.target;
      if (aguardandoFrame.current) return;
      aguardandoFrame.current = true;
      requestAnimationFrame(sincronizar);
    };

    window.addEventListener("scroll", onScroll, { passive: true, capture: true });
    document.addEventListener("scroll", onScroll, { passive: true, capture: true });
    return () => {
      window.removeEventListener("scroll", onScroll, { capture: true });
      document.removeEventListener("scroll", onScroll, { capture: true });
    };
  }, [ativo]);

  return oculto;
}