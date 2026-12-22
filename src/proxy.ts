import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { SESSION_COOKIE_NAME } from "@/lib/auth/constants";
import { readSessionToken } from "@/lib/auth/jwt";
import { destinoSeguroAposLogin } from "@/lib/auth/destino-pos-login";
import { resolverPermissoesUsuario } from "@/lib/permissions/access";
import { podeAcessarRota } from "@/lib/permissions/check";
import { moduloDaRota } from "@/lib/permissions/modulos";
import { rotaMinutaVariaveisScript, tokenMinutaScriptValido } from "@/lib/auth/minuta-script-token";

const PUBLIC_PREFIXES = [
  "/login",
  "/api/auth/",
  "/api/integrations/v1/whatsapp",
  "/design-system",
  "/acesso-negado",
];

/** Atalhos legados → abas em /atendimentos (T08 integrado à palitagem). */
const REDIRECT_ROTAS_REMOVIDAS: Record<string, string> = {
  "/fila": "/atendimentos",
  "/distribuicao": "/atendimentos",
  "/retornos": "/atendimentos?retorno=hoje",
};

function isPublicPath(pathname: string) {
  return PUBLIC_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(prefix));
}

function isApiRoute(pathname: string) {
  return pathname.startsWith("/api/");
}

function respostaNaoAutenticadoApi() {
  return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (isApiRoute(pathname) && rotaMinutaVariaveisScript(pathname) && tokenMinutaScriptValido(request)) {
    return NextResponse.next();
  }

  if (isPublicPath(pathname)) {
    if (pathname === "/login" || pathname.startsWith("/login/")) {
      const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
      if (token) {
        const session = await readSessionToken(token);
        if (session) {
          const permissoes = await resolverPermissoesUsuario(session.userId);
          const destino = destinoSeguroAposLogin("/", permissoes);
          return NextResponse.redirect(new URL(destino, request.url));
        }
      }
    }
    return NextResponse.next();
  }

  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (!token) {
    if (isApiRoute(pathname)) {
      return respostaNaoAutenticadoApi();
    }
    const loginUrl = new URL("/login", request.url);
    if (pathname !== "/") {
      loginUrl.searchParams.set("from", pathname);
    }
    return NextResponse.redirect(loginUrl);
  }

  const session = await readSessionToken(token);
  if (!session) {
    if (isApiRoute(pathname)) {
      const response = respostaNaoAutenticadoApi();
      response.cookies.delete(SESSION_COOKIE_NAME);
      return response;
    }
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("from", pathname);
    const response = NextResponse.redirect(loginUrl);
    response.cookies.delete(SESSION_COOKIE_NAME);
    return response;
  }

  const destinoRemovido = REDIRECT_ROTAS_REMOVIDAS[pathname];
  if (destinoRemovido) {
    const url = new URL(destinoRemovido, request.url);
    if (!destinoRemovido.includes("?")) {
      url.search = request.nextUrl.search;
    }
    return NextResponse.redirect(url);
  }

  // APIs respondem 403 no handler; evita redirect HTML que quebra fetch no cliente.
  if (!isApiRoute(pathname)) {
    const modulo = moduloDaRota(pathname);
    const permissoes = await resolverPermissoesUsuario(session.userId);
    if (!podeAcessarRota(permissoes, modulo)) {
      const destino = new URL("/acesso-negado", request.url);
      destino.searchParams.set("modulo", modulo);
      if (pathname !== "/") {
        destino.searchParams.set("from", pathname);
      }
      return NextResponse.redirect(destino);
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|sw\\.js|manifest\\.webmanifest|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
