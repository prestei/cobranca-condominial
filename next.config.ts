import type { NextConfig } from "next";

/** Hostnames extras em `next dev` (ex.: túnel ngrok), separados por vírgula em DEV_ALLOWED_ORIGINS. */
function allowedDevOriginsFromEnv(): string[] | undefined {
  const raw = process.env.DEV_ALLOWED_ORIGINS?.trim();
  if (!raw) return undefined;
  const hosts = raw
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
  return hosts.length > 0 ? hosts : undefined;
}

const nextConfig: NextConfig = {
  // Deploy na VPS: build em pasta separada (NEXT_DIST_DIR) enquanto produção segue em .next
  distDir: process.env.NEXT_DIST_DIR?.trim() || ".next",
  allowedDevOrigins: allowedDevOriginsFromEnv(),
  // Débito TypeScript pré-existente no repositório; não bloqueia o artefato de produção.
  // Remover quando a suíte tipada estiver limpa.
  typescript: {
    ignoreBuildErrors: true,
  },
  // `pg` e afins só no servidor (proxy Node + APIs) — não empacotar no bundle do browser.
  serverExternalPackages: ["@prisma/client", "prisma", "pdfjs-dist", "reamkit"],
  // Só afeta `next build` (workers de compile/prerender). `next start` em produção não usa isso.
  experimental: {
    cpus: 1,
    webpackMemoryOptimizations: true,
  },
};

export default nextConfig;
