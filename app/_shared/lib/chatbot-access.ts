// Controle de acesso do "Desempenho do Chatbot" (aba Chatbot da Gestão
// Estratégica, Canto da IA) e da "Origem dos leads" (aba Analytics).
//
// Métricas da IA e GASTO da API do Claude são mais sensíveis que a visão da
// equipe: o painel é do Super Admin (ADMIN++), que já tem tudo pelo cargo.
// Antes (até 28/11/2026) era só uma allowlist fixa de e-mails — com a troca de
// marca os e-mails dos sócios mudaram no banco e o painel sumiu para todos
// menos um (T-HG7MP / T-50FHX; o suspeito era o app da Meta, mas não era).
// A env CHATBOT_DASHBOARD_EMAILS (vírgulas) continua liberando alguém de fora
// do ADMIN++ sem mexer no cargo.
//
// Decisão de acesso lê o cargo do banco (requireTeam/getSessionPermissions),
// nunca session.user.role.

import type { PermissionMap } from "./permissions";

function normalize(email?: string | null): string {
  return (email ?? "").trim().toLowerCase();
}

export const CHATBOT_DASHBOARD_EMAILS: Set<string> = new Set(
  (process.env.CHATBOT_DASHBOARD_EMAILS ?? "").split(",").map(normalize).filter(Boolean),
);

interface AccessCtx {
  email?: string | null;
  role?: string | null;
  permissions?: Pick<PermissionMap, "dashboard_only"> | null;
}

/** True se pode ver o dashboard do chatbot (métricas + custos da IA). */
export function canViewChatbotDashboard(ctx: AccessCtx): boolean {
  return ctx.role === "ADMIN++" || CHATBOT_DASHBOARD_EMAILS.has(normalize(ctx.email));
}

/**
 * Origem dos leads (campanha/anúncio do Click-to-WhatsApp): quem vê o painel do
 * chatbot OU quem está em "Somente Dashboard" (cuida dos leads de tráfego e vê
 * a origem sem abrir as métricas/custos da IA).
 */
export function canViewLeadOrigin(ctx: AccessCtx): boolean {
  return canViewChatbotDashboard(ctx) || ctx.permissions?.dashboard_only === true;
}
