import { db } from '@/app/_shared/lib/prisma';
import { noStoreJson, teamRoute } from '@/app/_shared/lib/route-auth';
import { TEAM_ROLES } from '@/app/_shared/lib/permissions';
import { ROUTE_FAILURE_MESSAGE } from '@/app/_shared/utils/route-guards';

// Equipe mencionável (@): todo usuário com cargo ADMIN, ADMIN+ ou ADMIN++.
//
// Sem o force-dynamic o Next gera esta resposta NO BUILD e a congela: quem
// entrava na equipe só aparecia no @ depois do deploy seguinte.
export const dynamic = 'force-dynamic';

export async function GET() {
  const auth = await teamRoute();
  if ('res' in auth) return auth.res;

  try {
    const admins = await db.user.findMany({
      where: { role: { in: [...TEAM_ROLES] } },
      select: { id: true, name: true, role: true },
      orderBy: { name: 'asc' },
    });

    return noStoreJson(
      admins
        .filter((a) => a.name?.trim())
        .map((a) => ({ id: a.id, display: a.name as string, role: a.role })),
    );
  } catch (err) {
    console.error('[ADMINS GET]', err);
    return noStoreJson({ error: ROUTE_FAILURE_MESSAGE }, { status: 500 });
  }
}
