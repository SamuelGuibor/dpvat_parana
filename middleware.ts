import { NextRequest, NextResponse } from "next/server";
import { getToken } from "next-auth/jwt";

// Gate global de autenticação.
//
// Antes deste middleware, ~40 rotas de /api (kanban, labels, prompts, logs,
// uploads, automations…) aceitavam requisições anônimas. Agora TUDO exige
// sessão NextAuth, exceto o que está explicitamente listado abaixo:
//
//  - Páginas públicas: site institucional, blog, área do cliente e login.
//  - APIs com autenticação própria: webhook da Meta (HMAC), cron (CRON_SECRET),
//    webhooks externos BotConversa/Trello (shared secret validado na rota).
//  - GETs públicos usados pela área do cliente (status por processo/CPF).
//
// Server actions: o POST de uma action chega na URL da própria página com o
// header "next-action". Em páginas públicas só as páginas do fluxo do cliente
// podem invocar actions sem sessão — em qualquer outro caminho exige login.

const NEXTAUTH_SECRET = process.env.NEXT_AUTH_SECRET ?? process.env.NEXTAUTH_SECRET;

/** Páginas do site institucional + área do cliente (acesso anônimo). */
const PUBLIC_PAGE_PREFIXES = [
  "/login",
  "/blog",
  "/documents",
  "/exclusao-de-dados",
  "/faq",
  "/nossa-equipe",
  "/politica-de-privacidade",
  "/politica-privacidade",
  "/termos-de-uso",
  "/area-do-cliente",
  "/status",
  "/assinar", // página pública de assinatura (o token do link é a credencial)
  "/verificar", // conferência do documento assinado (QR do manifesto)
];

/** APIs com mecanismo de autenticação próprio (secret/HMAC na própria rota). */
const PUBLIC_API_PREFIXES = [
  "/api/auth", // NextAuth + login legado (rate-limited na rota)
  "/api/whatsapp/webhook", // assinatura HMAC da Meta
  "/api/whatsapp/cron", // CRON_SECRET
  "/api/whatsapp/brain-prompt", // CHATBOT_SECRET (o microserviço busca o prompt aqui)
  "/api/afastamentos/check", // GET: CRON_SECRET; POST: sessão (validados na rota)
  "/api/documents/trash/purge", // CRON_SECRET (validado na rota)
  "/api/botconversa/contratado", // shared secret (validado na rota)
  "/api/automations/cron/time-check", // CRON_SECRET (validado na rota) — sem isto o Vercel Cron tomava 401 e nenhuma automação por tempo disparava
  "/api/costs/sync", // CRON_SECRET (validado na rota) — Vercel Cron chega sem cookie
  "/api/op", // token do operador (Bearer, hash em operator_tokens) validado na rota — o Claude Code não tem cookie
  "/api/external", // sistema externo: token de API (Bearer, hash em api_tokens) validado na rota (resolveApiToken)
];

/** GETs consumidos pela área do cliente sem login (consulta de status). */
const PUBLIC_GET_APIS = ["/api/process-status", "/api/user-status", "/api/documents"];

/** APIs públicas por PREFIXO com credencial na própria URL (token do link). */
const PUBLIC_GET_API_PREFIXES = ["/api/signature/pdf"];

/** Páginas públicas cujo fluxo legítimo usa server actions anônimas. */
const PUBLIC_ACTION_PAGES = ["/area-do-cliente", "/status", "/documents", "/login/recuperar-senha", "/assinar"];

function matchesPrefix(pathname: string, prefixes: string[]): boolean {
  return prefixes.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const isApi = pathname.startsWith("/api");
  const isServerAction = req.headers.has("next-action");

  if (isApi) {
    if (matchesPrefix(pathname, PUBLIC_API_PREFIXES)) return NextResponse.next();
    if (req.method === "GET" && PUBLIC_GET_APIS.includes(pathname)) return NextResponse.next();
    if (req.method === "GET" && matchesPrefix(pathname, PUBLIC_GET_API_PREFIXES)) return NextResponse.next();
  } else {
    const isPublicPage = pathname === "/" || matchesPrefix(pathname, PUBLIC_PAGE_PREFIXES);
    if (isPublicPage && (!isServerAction || matchesPrefix(pathname, PUBLIC_ACTION_PAGES))) {
      return NextResponse.next();
    }
  }

  // Em HTTPS (produção) o NextAuth grava o cookie de sessão como
  // "__Secure-next-auth.session-token"; em HTTP (localhost) como
  // "next-auth.session-token". O getToken precisa procurar o nome certo — se
  // errar, não acha a sessão e redireciona pro login mesmo com o usuário logado
  // (era o bug: funcionava no localhost e falhava no domínio https). Derivamos
  // do protocolo real da requisição (x-forwarded-proto atrás do proxy/CDN) e,
  // por segurança, tentamos o nome alternativo caso o primeiro não encontre.
  const proto = req.headers.get("x-forwarded-proto") ?? req.nextUrl.protocol.replace(":", "");
  const secureCookie = proto === "https";
  let token = await getToken({ req, secret: NEXTAUTH_SECRET, secureCookie });
  if (!token) token = await getToken({ req, secret: NEXTAUTH_SECRET, secureCookie: !secureCookie });
  if (token) return NextResponse.next();

  if (isApi || isServerAction) {
    return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  }

  const loginUrl = new URL("/login", req.url);
  // Query preservada: links diretos tipo /nova-dash?wa=<contato> voltam
  // inteiros depois do login (antes o callbackUrl só guardava o pathname).
  loginUrl.searchParams.set("callbackUrl", pathname + req.nextUrl.search);
  return NextResponse.redirect(loginUrl);
}

export const config = {
  // Ignora estáticos do Next e qualquer arquivo com extensão (public/, vídeos…).
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\..*).*)"],
};
