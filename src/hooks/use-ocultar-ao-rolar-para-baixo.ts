"use client";

import { useEffect, useRef, useState } from "react";

const DELTA_MINIMO_PX = 12;
/** Perto do topo o botão permanece visível (ex.: filtros no cabeçalho da lista). */
const SCROLL_TOPO_VISIVEL_PX = 48;

const CHAVE_SCROLL_DOCUMENTO = "__documento__";

function chaveOrigemScroll(alvo: EventTarget): string | EventTarget {
  if (
    alvo === document ||
    alvo === document.documentElement ||
    alvo === document.body
  ) {
    return CHAVE_SCROLL_DOCUMENTO;
  }
  return alvo;
}

function lerPosicaoScroll(alvo: EventTarget | null | undefined): number | null {
  if (alvo == null) return window.scrollY;
  if (
    alvo === document ||
    alvo === document.documentElement ||
    alvo === document.body
  ) {
    return window.scrollY;
  }
  if (alvo instanceof HTMLElement) {
    const podeRolar =
      alvo.scrollHeight > alvo.clientHeight + 1 || alvo.scrollWidth > alvo.clientWidth + 1;
    if (!podeRolar) return null;
    return alvo.scrollTop;
  }
  return null;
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

    const chaveDoc = CHAVE_SCROLL_DOCUMENTO;
    ultimoY.current.set(chaveDoc, window.scrollY);
    acumuladoDelta.current.set(chaveDoc, 0);

    const sincronizar = () => {
      const alvo = alvoPendente.current ?? document;
      const y = lerPosicaoScroll(alvo);
      if (y == null) {
        aguardandoFrame.current = false;
        return;
      }

      const chave = chaveOrigemScroll(alvo);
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

    window.addEventListener("scroll", onScroll, { passive: true });
    document.addEventListener("scroll", onScroll, { passive: true, capture: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      document.removeEventListener("scroll", onScroll, { capture: true });
    };
  }, [ativo]);

  return oculto;
}