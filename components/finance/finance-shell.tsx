import Link from "next/link";

const TABS = [
  { href: "/financeiro", label: "Visão geral" },
  { href: "/financeiro/receitas", label: "Receitas" },
  { href: "/financeiro/despesas", label: "Despesas" },
  { href: "/financeiro/custos", label: "Custos fixos e variáveis" },
  { href: "/financeiro/contas-a-pagar", label: "Contas a pagar" },
  { href: "/financeiro/contas-a-receber", label: "Contas a receber" },
  { href: "/financeiro/fluxo-de-caixa", label: "Fluxo de caixa" },
  { href: "/financeiro/orcamento", label: "Orçamento" },
  { href: "/financeiro/resultado", label: "Resultado e relatórios" },
  { href: "/financeiro/retrato", label: "Retrato financeiro" },
  { href: "/financeiro/contadora", label: "IA contadora" },
  { href: "/financeiro/fechamento", label: "Fechamento do mês" },
  { href: "/financeiro/lancamentos", label: "Todos os lançamentos" },
  { href: "/financeiro/comissoes", label: "Comissões" },
  { href: "/financeiro/comissoes/regras", label: "Regras de comissão" },
  { href: "/financeiro/contas", label: "Contas" },
  { href: "/financeiro/categorias", label: "Categorias e centros de custo" },
];

/**
 * Cabeçalho comum da Gestão Financeira da Primo Invest: título, aviso de
 * que é o dinheiro DA INSTITUIÇÃO (não dos clientes) e a navegação.
 */
export function FinanceShell({
  active,
  title,
  description,
  canRead,
  children,
}: {
  active: string;
  title: string;
  description: string;
  canRead: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-5">
      <section className="block-navy-3d rounded-2xl p-5 md:p-6">
        <p className="text-label font-bold uppercase text-primary">Gestão Financeira · Primo Invest</p>
        <h1 className="mt-2 text-h1 font-bold tracking-[-0.04em] text-secondary-foreground">{title}</h1>
        <p className="mt-2 max-w-3xl text-body text-secondary-foreground/75">{description}</p>
        <nav className="mt-4 flex flex-wrap gap-1.5" aria-label="Gestão Financeira">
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
      {canRead ? (
        children
      ) : (
        <div className="card-premium rounded-2xl p-8 text-center">
          <p className="text-body font-semibold text-foreground">Seu perfil não tem acesso ao financeiro da Primo Invest.</p>
          <p className="mt-1 text-body-sm text-card-beige-muted-foreground">
            O acesso é dado pela permissão “Ver o financeiro da Primo Invest”, na Administração → Perfis e permissões.
          </p>
        </div>
      )}
    </div>
  );
}
