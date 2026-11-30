import Link from "next/link";

const TABS = [
  { href: "/desempenho", label: "Painel" },
  { href: "/desempenho/metas", label: "Metas da equipe" },
];

/** Cabeçalho do Desempenho comercial (Etapa 5b). */
export function PerformanceShell({ active, title, description, children }: { active: string; title: string; description: string; children: React.ReactNode }) {
  return (
    <div className="space-y-5">
      <section className="block-navy-3d rounded-2xl p-5 md:p-6">
        <p className="text-label font-bold uppercase text-primary">Comercial</p>
        <h1 className="mt-2 text-h1 font-bold tracking-[-0.04em] text-secondary-foreground">{title}</h1>
        <p className="mt-2 max-w-3xl text-body text-secondary-foreground/75">{description}</p>
        <nav className="mt-4 flex flex-wrap gap-1.5" aria-label="Desempenho comercial">
          {TABS.map((t) => (
            <Link
              key={t.href}
              href={t.href}
              aria-current={active === t.href ? "page" : undefined}
              className={[
                "rounded-lg border px-3.5 py-1.5 text-xs font-bold transition-all duration-150",
                active === t.href
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-white/20 bg-white/5 text-secondary-foreground/85 hover:-translate-y-0.5 hover:border-primary/60",
              ].join(" ")}
            >
              {t.label}
            </Link>
          ))}
        </nav>
      </section>
      {children}
    </div>
  );
}
