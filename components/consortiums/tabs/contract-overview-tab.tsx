import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { Kpi } from "@/components/consortiums/contract-shared";
import type { ConsortiumContract, ConsortiumInstallment } from "@/lib/data/consortiums";
import type { CreditLetterStatement } from "@/lib/data/credit-letters";
import type { TaskItem } from "@/lib/data/tasks";
import { STATEMENT_CONFIDENCE_LABEL, STATEMENT_SOURCE_LABEL } from "@/lib/utils/credit-letter-labels";
import {
  contractOutstandingBalance,
  contractProgressPct,
  contractRemainingInstallments,
  CONTRACT_STATUS_VARIANT,
  contractStatusLabel,
} from "@/lib/utils/consortium-helpers";
import { formatCurrencyBRL, formatDate } from "@/lib/utils/format";

/**
 * Próximo vencimento: a primeira parcela cadastrada ainda em aberto. Sem parcelas
 * cadastradas, uma previsão a partir da adesão (marcada como prevista). Datas em
 * UTC puro para não deslocar o dia.
 */
function nextDueDate(contract: ConsortiumContract, installments: ConsortiumInstallment[]): { date: string; estimated: boolean } | null {
  const open = installments
    .filter((i) => i.dueDate && !["paid", "exempt", "cancelled", "amortized"].includes(i.status))
    .sort((a, b) => (a.dueDate ?? "").localeCompare(b.dueDate ?? ""));
  if (open[0]?.dueDate) return { date: open[0].dueDate, estimated: false };
  if (!contract.startDate || contractRemainingInstallments(contract) === 0) return null;
  const d = new Date(`${contract.startDate.slice(0, 10)}T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + contract.paidInstallments + 1);
  return { date: d.toISOString().slice(0, 10), estimated: true };
}

export function ContractOverviewTab({
  contract,
  tasks,
  installments = [],
  latestStatement = null,
}: {
  contract: ConsortiumContract;
  tasks: TaskItem[];
  installments?: ConsortiumInstallment[];
  latestStatement?: CreditLetterStatement | null;
}) {
  const pct = contractProgressPct(contract);
  const estimatedOutstanding = contractOutstandingBalance(contract);
  const statementBalance = latestStatement?.outstandingBalance ?? null;
  const remaining = contractRemainingInstallments(contract);
  const due = nextDueDate(contract, installments);
  const openTasks = tasks.filter((t) => t.status !== "completed" && t.status !== "cancelled");

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <Kpi label="Crédito contratado" value={formatCurrencyBRL(contract.creditAmount)} />
        <Kpi
          label={statementBalance !== null ? "Saldo devedor (extrato)" : "Saldo devedor (estimado)"}
          value={
            statementBalance !== null
              ? formatCurrencyBRL(statementBalance)
              : estimatedOutstanding !== null
                ? formatCurrencyBRL(estimatedOutstanding)
                : "—"
          }
          valueClassName="text-destructive"
        />
        <Kpi label="% pago" value={`${pct.toFixed(0)}%`} animate={false} />
        <Kpi label="Parcelas restantes" value={String(remaining)} animate={false} />
        <Kpi label="Parcela atual" value={String(contract.paidInstallments + 1)} animate={false} />
        <Kpi
          label={due?.estimated ? "Próximo vencimento (previsto)" : "Próximo vencimento"}
          value={due ? formatDate(due.date) : "—"}
          animate={false}
        />
      </div>

      <div className="card-premium rounded-2xl p-5 md:p-6">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-h2 font-bold text-foreground">Valores conferidos</h3>
          <Link href="?aba=extratos" className="text-xs font-semibold text-accent hover:underline">
            Ver extratos e valores
          </Link>
        </div>
        {latestStatement ? (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div>
              <p className="text-label font-bold uppercase text-card-beige-muted-foreground">Crédito atualizado</p>
              <p className="mt-1 text-sm font-bold text-foreground">{formatCurrencyBRL(latestStatement.updatedCredit)}</p>
            </div>
            <div>
              <p className="text-label font-bold uppercase text-card-beige-muted-foreground">Saldo devedor</p>
              <p className="mt-1 text-sm font-bold text-foreground">{formatCurrencyBRL(latestStatement.outstandingBalance)}</p>
            </div>
            <div>
              <p className="text-label font-bold uppercase text-card-beige-muted-foreground">Data de referência</p>
              <p className="mt-1 text-sm font-medium text-foreground">{formatDate(latestStatement.referenceDate)}</p>
            </div>
            <div>
              <p className="text-label font-bold uppercase text-card-beige-muted-foreground">Fonte</p>
              <p className="mt-1 text-sm font-medium text-foreground">
                {STATEMENT_SOURCE_LABEL[latestStatement.source] ?? latestStatement.source} ·{" "}
                {STATEMENT_CONFIDENCE_LABEL[latestStatement.confidence] ?? latestStatement.confidence}
              </p>
            </div>
          </div>
        ) : (
          <p className="text-body-sm text-card-beige-muted-foreground">
            Nenhum extrato registrado. Os valores acima vêm do cadastro do contrato; o saldo devedor é uma estimativa
            (parcelas restantes × valor da parcela) até haver um extrato da administradora.
          </p>
        )}
      </div>

      <div className="card-premium rounded-2xl p-5 md:p-6">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-h2 font-bold text-foreground">Progresso do contrato</h3>
          <Badge variant={CONTRACT_STATUS_VARIANT[contract.status] ?? "outline"}>
            {contractStatusLabel(contract.status)}
          </Badge>
        </div>
        <div className="mb-2 flex items-end justify-between gap-2">
          <span className="text-2xl font-bold text-foreground">
            {contract.paidInstallments} de {contract.totalInstallments} parcelas
          </span>
          <span className="text-sm font-semibold text-card-beige-muted-foreground">{pct.toFixed(0)}%</span>
        </div>
        <div className="h-4 overflow-hidden rounded-full bg-black/10">
          <div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
        </div>
      </div>

      <div className="card-premium rounded-2xl p-5 md:p-6">
        <h3 className="mb-4 text-h2 font-bold text-foreground">Próximas ações</h3>
        {openTasks.length === 0 ? (
          <p className="text-body-sm text-card-beige-muted-foreground">
            Nenhuma tarefa pendente vinculada a este contrato.
          </p>
        ) : (
          <div className="space-y-2">
            {openTasks.map((task) => (
              <Link
                key={task.id}
                href="/tarefas"
                className="flex items-center justify-between gap-2 rounded-xl border border-black/10 bg-black/5 px-3.5 py-2.5 text-sm transition-colors duration-150 hover:bg-black/10"
              >
                <span className="min-w-0 truncate font-semibold text-foreground">{task.title}</span>
                <span className="shrink-0 text-xs text-card-beige-muted-foreground">
                  {task.dueAt ? formatDate(task.dueAt) : "Sem prazo"}
                </span>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
