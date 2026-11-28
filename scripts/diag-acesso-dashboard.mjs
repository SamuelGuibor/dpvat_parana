// Diagnóstico (só leitura) de quem vê a Origem dos leads / aba Chatbot da
// Gestão Estratégica: lista a equipe com e-mail, cargo e os overrides que
// pesam (dashboard_only, manager_dashboard). Não imprime senha nem token.
//
// Uso (PRODUÇÃO: o .env aponta para o Neon):
//   node -r dotenv/config scripts/diag-acesso-dashboard.mjs
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();
try {
  await db.$transaction(async (tx) => {
    await tx.$executeRawUnsafe("SET TRANSACTION READ ONLY");
    const equipe = await tx.user.findMany({
      where: { role: { in: ["ADMIN", "ADMIN+", "ADMIN++"] } },
      select: { name: true, email: true, role: true, permissions: true },
      orderBy: { role: "desc" },
    });
    for (const u of equipe) {
      const p = u.permissions && typeof u.permissions === "object" ? u.permissions : {};
      const pick = ["dashboard_only", "manager_dashboard", "view_costs"]
        .filter((k) => k in p)
        .map((k) => `${k}=${p[k]}`)
        .join(" ");
      console.log(`${u.role.padEnd(7)} ${String(u.name).padEnd(32)} ${u.email}  ${pick}`);
    }
  });
} finally {
  await db.$disconnect();
}
