import { ExternalLink, Layers } from "lucide-react";
import Link from "next/link";

import { BackLink } from "@/components/ui/back-link";
import { GROUP_STATUS_LABEL } from "@/lib/consortium-engine/labels";
import { getGroupTracking } from "@/lib/data/credit-letter-contemplations";
import { requireActiveMembership } from "@/lib/supabase/session";

export default async function GruposECotasPage() {
  const { organizationId } = await requireActiveMembership();
  const groups = await getGroupTracking(organizationId);

  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-4 block-navy-3d rounded-2xl p-5 md:flex-row md:items-end md:justify-between md:p-6">
        <div className="min-w-0">
          <p className="text-label font-bold uppercase text-primary">Cartas de Crédito</p>
          <h1 className="mt-2 text-h1 font-bold tracking-[-0.04em] text-secondary-foreground">Grupos e Cotas</h1>
          <p className="mt-2 max-w-2xl text-body text-secondary-foreground/75">
            Grupos acompanhados, quantas cotas têm, quantas estão ligadas a cartas da carteira e a situação delas. Grupos, numeração e cotas
            são cadastrados no conferência de apuração.
          </p>
        </div>
        <BackLink href="/cartas-de-credito" label="Voltar à Visão geral" />
      </section>

      {groups.length === 0 ? (
        <div className="card-premium rounded-2xl p-8 text-center">
          <Layers className="mx-auto mb-2 h-6 w-6 text-card-beige-muted-foreground" />
          <p className="text-body-sm text-card-beige-muted-foreground">
            Nenhum grupo cadastrado. Cadastre no <Link href="/consorcios/motor" className="font-semibold text-accent hover:underline">conferência de apuração</Link>.
          </p>
        </div>
      ) : (
        <div className="card-premium overflow-x-auto rounded-2xl">
          <table className="w-full min-w-[860px] text-sm">
            <thead>
              <tr className="border-b border-black/10 bg-black/5 text-left">
                {["Grupo", "Administradora", "Situação", "Cotas", "Cadastradas", "Ligadas a cartas", "Inadimplentes", "Contempladas", "Prazo", ""].map((h) => (
                  <th key={h} className="px-3 py-3 text-label font-bold uppercase text-card-beige-muted-foreground">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {groups.map((g) => (
                <tr key={g.id} className="border-b border-black/10 last:border-b-0 hover:bg-black/5">
                  <td className="px-3 py-3 font-semibold text-foreground">{g.groupCode}<p className="text-xs font-normal text-card-beige-muted-foreground">{g.productType ?? "—"}</p></td>
                  <td className="px-3 py-3 text-foreground">{g.administratorName}</td>
                  <td className="px-3 py-3 text-xs">{GROUP_STATUS_LABEL[g.status] ?? g.status}</td>
                  <td className="px-3 py-3 tabular-nums">{g.quotaCount}</td>
                  <td className="px-3 py-3 tabular-nums">{g.registeredQuotas}</td>
                  <td className="px-3 py-3 tabular-nums">{g.linkedLetters}</td>
                  <td className={`px-3 py-3 tabular-nums ${g.delinquent ? "text-destructive" : ""}`}>{g.delinquent}</td>
                  <td className="px-3 py-3 tabular-nums">{g.contemplated}</td>
                  <td className="px-3 py-3 text-xs">{g.termMonths ? `${g.termMonths} meses` : "—"}</td>
                  <td className="px-3 py-3 text-right">
                    <Link href={`/consorcios/motor/grupos/${g.id}`} className="inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline">
                      <ExternalLink className="h-3.5 w-3.5" /> Abrir no motor
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
