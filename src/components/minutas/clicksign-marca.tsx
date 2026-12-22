type ClicksignMarcaProps = {
  className?: string;
};

export function ClicksignMarca({ className }: ClicksignMarcaProps) {
  return (
    <div className={`flex shrink-0 items-center gap-sm ${className ?? ""}`}>
      <svg width="36" height="36" viewBox="0 0 36 36" aria-hidden className="shrink-0">
        <circle cx="18" cy="18" r="18" fill="#1B4FD8" />
        <path
          fill="none"
          stroke="#fff"
          strokeWidth="2.75"
          strokeLinecap="round"
          d="M23.5 12.5a9 9 0 1 0 3.5 7.1"
        />
      </svg>
      <span className="text-[1.125rem] font-bold leading-none tracking-tight text-[#102a43]">
        Click<span className="font-extrabold">Sign</span>
      </span>
    </div>
  );
}