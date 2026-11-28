import { describe, expect, it } from 'vitest';
import { canViewChatbotDashboard, canViewLeadOrigin } from '@/app/_shared/lib/chatbot-access';

// T-HG7MP / T-50FHX (28/11/2026): o acesso era por e-mail fixo e sumiu para os
// sócios quando o e-mail mudou na troca de marca. Agora vale o cargo do banco.
describe('chatbot-access', () => {
  it('ADMIN++ vê o painel do chatbot e a origem dos leads, qualquer que seja o e-mail', () => {
    const ctx = { email: 'qualquer@brasilbeneficiosbr.com', role: 'ADMIN++', permissions: { dashboard_only: false } };
    expect(canViewChatbotDashboard(ctx)).toBe(true);
    expect(canViewLeadOrigin(ctx)).toBe(true);
  });

  it('Somente Dashboard vê a origem dos leads, mas não as métricas/custos da IA', () => {
    const ctx = { email: 'leads@exemplo.com', role: 'ADMIN', permissions: { dashboard_only: true } };
    expect(canViewChatbotDashboard(ctx)).toBe(false);
    expect(canViewLeadOrigin(ctx)).toBe(true);
  });

  it('ADMIN e ADMIN+ comuns não veem nenhum dos dois', () => {
    for (const role of ['ADMIN', 'ADMIN+']) {
      const ctx = { email: 'equipe@exemplo.com', role, permissions: { dashboard_only: false } };
      expect(canViewChatbotDashboard(ctx)).toBe(false);
      expect(canViewLeadOrigin(ctx)).toBe(false);
    }
  });

  it('cliente (sem cargo de equipe) não vê', () => {
    expect(canViewLeadOrigin({ email: 'cliente@exemplo.com', role: 'CLIENT', permissions: null })).toBe(false);
  });
});
