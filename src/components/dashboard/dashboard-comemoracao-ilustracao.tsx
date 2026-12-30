import type { ComemoracaoHome } from "@/shared/lib/comemoracao-home";
import { usaFogosNoCartao } from "@/shared/lib/comemoracao-home-cartao";

const CONFETES: { x: number; y: number; fill: string; rotate: number }[] = [
  { x: 328, y: 73, fill: "#3b82c4", rotate: 25 },
  { x: 24, y: 127, fill: "#e8607a", rotate: -56 },
  { x: 471, y: 48, fill: "#e0a526", rotate: 59 },
  { x: 250, y: 71, fill: "#2f9e6e", rotate: 21 },
  { x: 62, y: 154, fill: "#e8607a", rotate: -68 },
  { x: 384, y: 63, fill: "#2f9e6e", rotate: -1 },
  { x: 103, y: 107, fill: "#e8607a", rotate: -38 },
  { x: 81, y: 166, fill: "#2f9e6e", rotate: -52 },
  { x: 77, y: 8, fill: "#e0a526", rotate: -73 },
  { x: 406, y: 63, fill: "#e8607a", rotate: -62 },
  { x: 158, y: 88, fill: "#e8607a", rotate: -68 },
  { x: 458, y: 168, fill: "#e8607a", rotate: -66 },
  { x: 491, y: 58, fill: "#2f9e6e", rotate: 6 },
  { x: 21, y: 100, fill: "#2f9e6e", rotate: -62 },
  { x: 489, y: 45, fill: "#3b82c4", rotate: -54 },
  { x: 179, y: 85, fill: "#e0a526", rotate: 15 },
  { x: 43, y: 87, fill: "#3b82c4", rotate: 8 },
  { x: 256, y: 88, fill: "#e8607a", rotate: 37 },
  { x: 251, y: 53, fill: "#e0a526", rotate: -5 },
  { x: 509, y: 13, fill: "#3b82c4", rotate: 57 },
  { x: 19, y: 148, fill: "#2f9e6e", rotate: 67 },
  { x: 202, y: 156, fill: "#e0a526", rotate: 45 },
  { x: 33, y: 54, fill: "#e8607a", rotate: -50 },
  { x: 396, y: 70, fill: "#2f9e6e", rotate: 17 },
  { x: 272, y: 98, fill: "#3b82c4", rotate: 42 },
  { x: 65, y: 158, fill: "#3b82c4", rotate: 5 },
  { x: 28, y: 118, fill: "#e0a526", rotate: -73 },
  { x: 184, y: 139, fill: "#3b82c4", rotate: -53 },
];

const FOGOS: { cx: number; cy: number; scale: number; cor: string }[] = [
  { cx: 430, cy: 36, scale: 1, cor: "#e0a526" },
  { cx: 470, cy: 120, scale: 0.85, cor: "#e8607a" },
  { cx: 380, cy: 150, scale: 0.7, cor: "#3b82c4" },
  { cx: 500, cy: 55, scale: 0.65, cor: "#f6c24a" },
];

function Fogos({ ativos }: { ativos: boolean }) {
  if (!ativos) return null;
  return (
    <g aria-hidden>
      {FOGOS.map((f, i) => (
        <g key={i} transform={`translate(${f.cx} ${f.cy}) scale(${f.scale})`}>
          <circle r="4" fill={f.cor} opacity="0.9" />
          <path
            d="M0 -18 V18 M-18 0 H18 M-12.7 -12.7 L12.7 12.7 M12.7 -12.7 L-12.7 12.7"
            stroke={f.cor}
            strokeWidth="3"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M0 -10 V10 M-10 0 H10"
            stroke="#14233b"
            strokeWidth="1.5"
            strokeLinecap="round"
            fill="none"
            opacity="0.35"
          />
        </g>
      ))}
    </g>
  );
}

function Taça({ transform }: { transform: string }) {
  return (
    <g transform={transform}>
      <path
        d="M-27 -68H27C29 -20 16 2 0 2S-29 -20 -27 -68Z"
        fill="#ffffff"
        stroke="#14233b"
        strokeWidth="3"
      />
      <path d="M-25 -48H25C24 -18 14 -3 0 -3S-24 -18 -25 -48Z" fill="#f6c24a" />
      <path d="M0 2V62M-22 65H22" stroke="#14233b" strokeWidth="3" strokeLinecap="round" />
      <g fill="#fff3cc">
        <circle cx="-8" cy="-20" r="3" />
        <circle cx="6" cy="-32" r="2.5" />
        <circle cx="10" cy="-13" r="2" />
      </g>
    </g>
  );
}

function CenaAnoNovo({ fogos }: { fogos: boolean }) {
  return (
  <>
      <path
        d="M278 4V16M258 9l7 9M298 9l-7 9"
        stroke="#e0a526"
        strokeWidth="3.5"
        strokeLinecap="round"
      />
      <g
        style={{ animation: "comemoracao-brinde 3s ease-in-out infinite", transformBox: "fill-box" }}
      >
        <Taça transform="translate(252 68) rotate(16) scale(0.72)" />
      </g>
      <g
        style={{ animation: "comemoracao-brinde2 3s ease-in-out infinite", transformBox: "fill-box" }}
      >
        <Taça transform="translate(322 68) rotate(-16) scale(0.72)" />
      </g>
      <Fogos ativos={fogos} />
    </>
  );
}

function CenaIcone({ iconeSrc }: { iconeSrc: string }) {
  return (
    <image
      href={iconeSrc}
      x="310"
      y="4"
      width="96"
      height="96"
      preserveAspectRatio="xMidYMid meet"
      aria-hidden
    />
  );
}

export function DashboardComemoracaoIlustracao({ comemoracao }: { comemoracao: ComemoracaoHome }) {
  const fogos = usaFogosNoCartao(comemoracao.id);
  const cenaAnoNovo = comemoracao.id === "ano-novo";

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-hidden
      viewBox="0 0 540 128"
      className="h-full w-full max-w-[540px] shrink-0"
      preserveAspectRatio="xMaxYMid slice"
    >
      <defs>
        <style>{`
          @keyframes comemoracao-brinde {
            0%, 100% { transform: translateX(0); }
            50% { transform: translateX(-4px); }
          }
          @keyframes comemoracao-brinde2 {
            0%, 100% { transform: translateX(0); }
            50% { transform: translateX(4px); }
          }
        `}</style>
      </defs>
      {CONFETES.map((c, i) => (
        <rect
          key={i}
          x={c.x}
          y={c.y}
          width="6"
          height="11"
          rx="2"
          fill={c.fill}
          transform={`rotate(${c.rotate} ${c.x + 3} ${c.y + 5.5})`}
        />
      ))}
      {cenaAnoNovo ? (
        <CenaAnoNovo fogos={fogos} />
      ) : (
        <>
          <CenaIcone iconeSrc={comemoracao.iconeSrc} />
          {fogos ? <Fogos ativos /> : null}
        </>
      )}
    </svg>
  );
}