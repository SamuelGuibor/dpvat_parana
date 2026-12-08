// Diagnóstico (SÓ LEITURA): automações por tempo de uma coluna + cards nela,
// com horas desde statusStartedAt e disparos já registrados.
// Uso: node -r dotenv/config scripts/diag-automacao-tempo.mjs "<trecho do nome da coluna>" ["<trecho do nome do card>"]
import { PrismaClient } from "@prisma/client";
const [coluna, cardNome] = process.argv.slice(2);
const db = new PrismaClient();
const fmt = (d) => d && new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" }).format(d);
try {
  const labels = await db.label.findMany({ where: { name: { contains: coluna, mode: "insensitive" } }, select: { id: true, name: true } });
  for (const l of labels) {
    console.log("COLUNA", l.name);
    const autos = await db.automation.findMany({ where: { triggerLabelId: l.id }, select: { id: true, name: true, isActive: true, cardType: true, conditions: true, actions: true, createdAt: true } });
    for (const a of autos) console.log(" AUTO", JSON.stringify({ ...a, createdAt: fmt(a.createdAt) }));
    const users = await db.user.findMany({ where: { labelId: l.id, archiveStatus: null, ...(cardNome ? { name: { contains: cardNome, mode: "insensitive" } } : {}) }, select: { id: true, name: true, statusStartedAt: true }, take: 15 });
    const procs = await db.process.findMany({ where: { labelId: l.id, archiveStatus: null, ...(cardNome ? { name: { contains: cardNome, mode: "insensitive" } } : {}) }, select: { id: true, name: true, statusStartedAt: true }, take: 15 });
    for (const [t, cs] of [["user", users], ["process", procs]]) for (const c of cs) {
      const fires = await db.automationFire.count({ where: { cardId: c.id } });
      const h = c.statusStartedAt ? ((Date.now() - c.statusStartedAt.getTime()) / 36e5).toFixed(1) : "-";
      console.log(`  ${t} ${c.name} | entrou ${fmt(c.statusStartedAt)} | ${h}h | fires ${fires}`);
    }
  }
  const fires = await db.automationFire.findMany({ orderBy: { createdAt: "desc" }, take: 3, select: { createdAt: true } }).catch(() => []);
  console.log("ÚLTIMOS FIRES (qualquer automação):", fires.map((f) => fmt(f.createdAt)));
} finally { await db.$disconnect(); }
