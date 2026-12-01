import { ArrowRight, Search } from "lucide-react";
import Link from "next/link";

import { BackButton } from "@/components/ui/back-button";
import { globalSearch } from "@/lib/data/search";
import { requireActiveMembership } from "@/lib/supabase/session";

/** Resultados da busca do topo. Cada item abre a página de origem. */
export default async function BuscaPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q = "" } = await searchParams;
  const { organizationId } = await requireActiveMembership();
  const groups = await globalSearch(organizationId, q);
  const total = groups.reduce((s, g) => s + g.hits.length, 0);
  const term = q.trim();

  return (
    <div className="space-y-6">
      <section className="block-navy-3d flex flex-col gap-4 rounded-2xl p-5 md:flex-row md:items-end md:justify-between md:p-6">
        <div className="min-w-0">
          <p className="text-label font-bold uppercase text-primary">Busca</p>
          <h1 className="mt-2 text-h1 font-bold tracking-[-0.04em] text-secondary-foreground">
            {term ? `Resultados para “${term}”` : "Buscar no sistema"}
          </h1>
          <p className="mt-2 max-w-2xl text-body text-secondary-foreground/75">
            Clientes (nome, CPF/CNPJ, e-mail, telefone), cartas de crédito (grupo, cota, contrato, administradora), leads, oportunidades e
            documentos.
          </p>
        </div>
        <BackButton />
      </section>

      <form action="/busca" className="card-premium flex flex-col gap-2 rounded-2xl p-4 sm:flex-row">
        <label className="relative flex flex-1 items-center">
          <Search className="pointer-events-none absolute left-4 h-[17px] w-[17px] text-muted-foreground" />
          <input
            id="busca-pagina"
            name="q"
            type="search"
            defaultValue={term}
            autoFocus={!term}
            placeholder="Digite pelo menos 2 letras ou números"
            className="h-11 w-full rounded-xl border border-border bg-muted pl-11 pr-4 text-sm font-medium text-foreground outline-none focus:ring-4 focus:ring-ring/20"
          />
        </label>
        <button type="submit" className="h-11 rounded-xl bg-primary px-5 text-sm font-bold text-primary-foreground shadow-lg shadow-primary/30 transition-all hover:-translate-y-0.5">
          Buscar
        </button>
      </form>

      {term.length > 0 && term.length < 2 ? (
        <p className="text-body-sm text-card-beige-muted-foreground">Digite pelo menos 2 caracteres.</p>
      ) : null}

      {term.length >= 2 && total === 0 ? (
        <div className="card-premium rounded-2xl p-8 text-center">
          <p className="text-body font-semibold text-foreground">Nada encontrado para “{term}”.</p>
          <p className="mt-1 text-body-sm text-card-beige-muted-foreground">Confira a grafia ou busque por outra informação (CPF, e-mail, número da cota).</p>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {groups
          .filter((g) => g.hits.length > 0)
          .map((g) => (
            <section key={g.key} className="card-premium min-w-0 rounded-2xl p-4 md:p-5">
              <h2 className="mb-2 text-sm font-bold text-foreground">
                {g.label} <span className="text-card-beige-muted-foreground">· {g.hits.length}</span>
              </h2>
              <ul className="space-y-1.5">
                {g.hits.map((h) => (
                  <li key={h.id}>
                    <Link
                      href={h.href}
                      className="group flex items-center justify-between gap-3 rounded-xl border border-black/10 px-3.5 py-2.5 transition-all hover:-translate-y-0.5 hover:border-primary/50 hover:bg-primary/5"
                    >
                      <span className="min-w-0">
                        <span className="block line-clamp-2 break-words text-sm font-semibold text-foreground">{h.title}</span>
                        <span className="block line-clamp-2 break-words text-xs text-card-beige-muted-foreground">{h.subtitle}</span>
                      </span>
                      <ArrowRight className="h-4 w-4 shrink-0 text-card-beige-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
      </div>
    </div>
  );
}
