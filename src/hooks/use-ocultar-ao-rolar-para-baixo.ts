"use client";

import { useEffect, useRef, useState } from "react";

const DELTA_MINIMO_PX = 12;
/** Perto do topo o botão permanece visível (ex.: filtros no cabeçalho da lista). */
const SCROLL_TOPO_VISIVEL_PX = 48;

/**
 * Recolhe um FAB ao rolar a página para baixo; reaparece ao rolar para cima ou voltar ao topo.
 * Escuta `window` (scroll do documento nas telas de listagem).
 */
export function useOcultarAoRolarParaBaixo(ativo: boolean): boolean {
  const [oculto, setOculto] = useState(false);
  const ultimoY = useRef(0);
  const aguardandoFrame = useRef(false);

  useEffect(() => {
    if (!ativo) {
      setOculto(false);
      return;
    }

    ultimoY.current = window.scrollY;

    const sincronizar = () => {
      const y = window.scrollY;
      const delta = y - ultimoY.current;

      if (y <= SCROLL_TOPO_VISIVEL_PX) {
        setOculto(false);
      } else if (delta > DELTA_MINIMO_PX) {
        setOculto(true);
      } else if (delta < -DELTA_MINIMO_PX) {
        setOculto(false);
      }

      ultimoY.current = y;
      aguardandoFrame.current = false;
    };

    const onScroll = () => {
      if (aguardandoFrame.current) return;
      aguardandoFrame.current = true;
      requestAnimationFrame(sincronizar);
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [ativo]);

  return oculto;
}