"use client";

import type { FormEvent } from "react";
import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { BarChart3, FileText, Home, KeyRound, Lock, Users } from "lucide-react";
import { Button } from "@/components/button";
import { FormField, Input } from "@/components/input";
import { SkeletonLogin } from "@/components/skeleton";
import { useAuthOptional } from "@/context/auth-context";
import { destinoSeguroAposLogin } from "@/lib/auth/destino-pos-login";
import type { PermissoesCargo } from "@/lib/permissions/modulos";

const LOGIN_BRAND_LOGO_SRC = "/images/login/logo-painel.png";
const LOGIN_BG_SRC = "/images/login/bg-split.jpg";
const LOGIN_BG_OBJECT_CLASS = "object-cover object-center";

const LOGIN_FEATURES = [
  { icon: Home, label: "Controle de unidades" },
  { icon: Users, label: "Gestão de moradores" },
  { icon: FileText, label: "Financeiro completo" },
  { icon: BarChart3, label: "Relatórios em tempo real" },
] as const;

function LoginMarketingPanel() {
  return (
    <aside className="relative hidden overflow-hidden lg:flex lg:min-h-screen lg:items-center lg:justify-start lg:pl-[clamp(2.75rem,5.5vw,5rem)] lg:pr-[clamp(1rem,8vw,6rem)]">
      <div
        className="pointer-events-none absolute inset-0 bg-gradient-to-r from-primary/50 via-primary/15 to-transparent"
        aria-hidden
      />
      <div className="relative z-10 flex w-full max-w-[30rem] flex-col items-start gap-2xl text-left xl:max-w-[32rem] xl:gap-[3rem]">
        <img
          src={LOGIN_BRAND_LOGO_SRC}
          alt="Daniel Jorge Condomínios"
          className="m-0 block h-[5.25rem] w-auto max-w-[26rem] object-contain object-left mix-blend-lighten xl:h-[6rem] xl:max-w-[28rem]"
          width={640}
          height={160}
          decoding="async"
        />

        <div className="flex flex-col gap-md">
          <h2 className="m-0 flex flex-col gap-sm p-0">
            <span className="text-[1.625rem] font-normal leading-[1.35] tracking-[-0.01em] text-on-primary xl:text-[1.875rem]">
              Sua gestão condominial
            </span>
            <span className="text-[2.375rem] font-bold leading-[1.12] tracking-[-0.02em] text-brass xl:text-[2.625rem]">
              mais simples e eficiente
            </span>
          </h2>
          <p className="max-w-[26rem] text-[1.125rem] font-normal leading-relaxed text-on-primary/95 xl:text-[1.25rem]">
            Tecnologia e praticidade para administrar seu condomínio.
          </p>
        </div>

        <ul className="flex flex-col gap-lg xl:gap-xl">
          {LOGIN_FEATURES.map(({ icon: Icon, label }) => (
            <li key={label} className="flex items-center gap-md">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md border-2 border-brass bg-inverse-surface/90 text-brass xl:h-12 xl:w-12">
                <Icon className="h-5 w-5 text-brass" strokeWidth={2} aria-hidden />
              </span>
              <span className="text-[1.125rem] font-normal text-on-primary xl:text-[1.25rem]">{label}</span>
            </li>
          ))}
        </ul>

        <div className="border-t border-brass pt-lg">
          <p className="text-[0.8125rem] font-bold uppercase tracking-[0.24em] text-on-primary xl:text-label-md">
            Condomínios <span className="text-brass">•</span> Organização{" "}
            <span className="text-brass">•</span> Tranquilidade
          </p>
        </div>
      </div>
    </aside>
  );
}

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const auth = useAuthOptional();
  const [codigo, setCodigo] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [montado, setMontado] = useState(false);

  useEffect(() => {
    setMontado(true);
  }, []);

  const destino = searchParams?.get("from") ?? null;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSubmitting(true);

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ codigo: codigo.trim(), password }),
      });

      const data: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const message =
          data && typeof data === "object" && typeof (data as { error?: string }).error === "string"
            ? (data as { error: string }).error
            : "Não foi possível entrar. Tente novamente.";
        setError(message);
        return;
      }

      const permissoes =
        data &&
        typeof data === "object" &&
        (data as { permissoes?: PermissoesCargo }).permissoes &&
        typeof (data as { permissoes?: PermissoesCargo }).permissoes === "object"
          ? (data as { permissoes: PermissoesCargo }).permissoes
          : {};
      const redirectTo = destinoSeguroAposLogin(destino, permissoes);

      await auth?.refresh();
      router.replace(redirectTo);
      router.refresh();
    } catch {
      setError("Falha de conexão. Verifique a rede e tente de novo.");
    } finally {
      setSubmitting(false);
    }
  }

  if (!montado) {
    return <SkeletonLogin />;
  }

  return (
    <div className="relative min-h-screen overflow-hidden">
      <img
        src={LOGIN_BG_SRC}
        alt=""
        className={`pointer-events-none absolute inset-0 h-full w-full ${LOGIN_BG_OBJECT_CLASS}`}
        aria-hidden
        decoding="async"
      />

      <div className="relative z-10 grid min-h-screen lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <LoginMarketingPanel />

        <main className="flex min-h-screen items-center justify-center px-md py-xl lg:justify-start lg:pl-[clamp(0.5rem,2.5vw,1.75rem)] lg:pr-sm lg:py-3xl xl:pl-[clamp(0.75rem,3vw,2.25rem)]">
          <div className="w-full max-w-[29.5rem] rounded-xl border border-white/10 bg-[#121e2c] p-lg shadow-[0_24px_64px_rgb(9_30_49/55%)] lg:p-10">
            <div className="mb-lg flex flex-col items-center gap-md border-b border-brass/25 pb-md text-center">
              <img
                src={LOGIN_BRAND_LOGO_SRC}
                alt="Daniel Jorge Condomínios"
                className="h-[4.5rem] w-auto max-w-[20rem] object-contain object-center lg:h-20 lg:max-w-[22rem]"
                width={640}
                height={160}
                decoding="async"
              />
              <h1 className="text-body-lg font-medium text-on-primary">Entrar no sistema</h1>
            </div>

            <form className="flex flex-col gap-md" onSubmit={handleSubmit}>
              <FormField
                label="Código RE"
                className="gap-sm [&>label]:!text-body-md [&>label]:!font-bold [&>label]:!text-on-primary"
              >
                <Input
                  icon={KeyRound}
                  type="text"
                  name="codigo"
                  autoComplete="username"
                  value={codigo}
                  onChange={(event) => setCodigo(event.target.value)}
                  invalid={Boolean(error)}
                  disabled={submitting}
                  placeholder="Ex.: 10000 ou RE-10000"
                  className="rounded-md border-border-subtle bg-surface-card text-body-md text-on-surface placeholder:text-on-surface-variant"
                />
              </FormField>
              <FormField
                label="Senha"
                className="gap-sm [&>label]:!text-body-md [&>label]:!font-bold [&>label]:!text-on-primary"
              >
                <Input
                  icon={Lock}
                  type="password"
                  name="password"
                  placeholder="Sua senha"
                  autoComplete="current-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  invalid={Boolean(error)}
                  disabled={submitting}
                  className="rounded-md border-border-subtle bg-surface-card text-body-md text-on-surface placeholder:text-on-surface-variant"
                />
              </FormField>
              {error ? (
                <p className="text-body-sm text-status-critical" role="alert">
                  {error}
                </p>
              ) : null}
              <Button
                type="submit"
                variant="secondary"
                size="md"
                className="mt-xs h-control w-full !border-transparent !bg-brass !from-brass !to-brass !text-primary !text-body-md !font-bold shadow-button hover:!translate-y-0 hover:!bg-brass-hover hover:!from-brass-hover hover:!to-brass-hover hover:!text-primary"
                disabled={submitting}
              >
                {submitting ? "Entrando…" : "Entrar"}
              </Button>
            </form>
          </div>
        </main>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<SkeletonLogin />}>
      <LoginForm />
    </Suspense>
  );
}