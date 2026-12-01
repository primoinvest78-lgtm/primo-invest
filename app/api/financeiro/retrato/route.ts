import { NextResponse, type NextRequest } from "next/server";

import { can, PERMISSION } from "@/lib/auth/permissions";
import { getFinancialSnapshot } from "@/lib/data/finance-snapshot";
import { requireActiveMembership } from "@/lib/supabase/session";

export const dynamic = "force-dynamic";

/**
 * Retrato financeiro em JSON (Etapa A2) — o formato que a futura IA
 * contadora vai ler, e que o contador pode baixar. Exige sessão e a
 * permissão "Ver o financeiro da Primo Invest"; o banco aplica as mesmas
 * regras de acesso. Parâmetros: ?de=AAAA-MM-DD&ate=AAAA-MM-DD&baixar=1.
 */
export async function GET(request: NextRequest) {
  let membership: Awaited<ReturnType<typeof requireActiveMembership>>;
  try {
    membership = await requireActiveMembership();
  } catch {
    return NextResponse.json({ erro: "Entre no sistema para ver o retrato financeiro." }, { status: 401 });
  }
  if (!can(membership.permissions, PERMISSION.financeRead)) {
    return NextResponse.json({ erro: "Seu perfil não tem acesso ao financeiro da Primo Invest." }, { status: 403 });
  }
  const sp = request.nextUrl.searchParams;
  try {
    const snapshot = await getFinancialSnapshot(membership.organizationId, sp.get("de"), sp.get("ate"));
    const headers: Record<string, string> = { "Cache-Control": "no-store" };
    if (sp.get("baixar") === "1") {
      headers["Content-Disposition"] = `attachment; filename="retrato-financeiro-${snapshot.periodo.de}-a-${snapshot.periodo.ate}.json"`;
    }
    return new NextResponse(JSON.stringify(snapshot, null, 2), { status: 200, headers: { ...headers, "Content-Type": "application/json; charset=utf-8" } });
  } catch (e) {
    console.error("[retrato financeiro] falhou:", e);
    return NextResponse.json({ erro: "Não foi possível montar o retrato financeiro." }, { status: 500 });
  }
}
