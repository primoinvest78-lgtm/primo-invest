import { Database } from "lucide-react";
import Link from "next/link";

import { NewClientWizard } from "@/components/clients/new-client/new-client-wizard";
import { BackLink } from "@/components/ui/back-link";
import { requireActiveMembership } from "@/lib/supabase/session";

/**
 * Cadastro de cliente dentro de Cartas de Crédito: o mesmo cadastro completo
 * da tela Clientes, já aberto na página. Grava na MESMA base de clientes —
 * não existe lista separada. Ao concluir, segue direto para a operação.
 */
export default async function NovoClienteCartaPage() {
  const { organizationId, role } = await requireActiveMembership();

  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-4 block-navy-3d rounded-2xl p-5 md:flex-row md:items-end md:justify-between md:p-6">
        <div className="min-w-0">
          <p className="text-label font-bold uppercase text-primary">Cartas de Crédito</p>
          <h1 className="mt-2 text-h1 font-bold tracking-[-0.04em] text-secondary-foreground">Cadastro de cliente</h1>
          <p className="mt-2 max-w-2xl text-body text-secondary-foreground/75">
            Cadastre aqui quem vai adquirir a carta de crédito. Ao concluir, siga direto para a nova operação já com o cliente escolhido.
          </p>
        </div>
        <BackLink href="/cartas-de-credito/carteira" label="Voltar à Carteira de Cartas" />
      </section>

      <p className="flex items-start gap-2 rounded-xl border border-primary/30 bg-primary/[0.06] px-4 py-3 text-body-sm text-foreground">
        <Database className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden />
        <span>
          É o <b>mesmo cadastro</b> da tela <Link href="/clientes" className="font-semibold text-accent hover:underline">Clientes</Link>: os dados vão
          para a base única de clientes da Primo Invest. Se o CPF ou CNPJ já estiver cadastrado, o sistema avisa e não deixa duplicar — nesse caso,
          vá direto para a <Link href="/cartas-de-credito/nova-operacao" className="font-semibold text-accent hover:underline">Nova operação</Link> e escolha o cliente.
        </span>
      </p>

      {role === "viewer" ? (
        <div className="card-premium rounded-2xl p-8 text-center">
          <p className="text-body-sm text-card-beige-muted-foreground">Seu perfil é somente leitura: não é possível cadastrar clientes.</p>
        </div>
      ) : (
        <NewClientWizard
          organizationId={organizationId}
          inline
          leaveHref="/cartas-de-credito/carteira"
          successAction={{ label: "Criar a operação de carta", hrefPrefix: "/cartas-de-credito/nova-operacao?cliente=" }}
        />
      )}
    </div>
  );
}
