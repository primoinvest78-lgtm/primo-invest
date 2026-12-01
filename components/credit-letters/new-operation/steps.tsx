"use client";

import { AlertTriangle, CheckCircle2, ExternalLink, Loader2, RefreshCw, Search, UserPlus, UserRound } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";

import { Input } from "@/components/ui/input";
import type { Administrator, ClientOption, TeamMember } from "@/lib/data/credit-letters";
import {
  CONSORTIUM_TYPE_OPTIONS,
  CONTEMPLATION_METHOD_LABEL,
  CONTEMPLATION_SOURCE_LABEL,
  OPERATION_TYPE_LABEL,
  choiceOptions,
  ORIGIN_CHANNEL_LABEL,
  PRIMO_ROLE_LABEL,
  SELECTABLE_ORIGIN_CHANNELS,
  SELECTABLE_PRIMO_ROLES,
  STATEMENT_CONFIDENCE_LABEL,
  STATEMENT_SOURCE_LABEL,
} from "@/lib/utils/credit-letter-labels";
import { formatCnpj } from "@/lib/utils/cnpj";
import { formatCurrencyBRL, formatDate } from "@/lib/utils/format";
import { buildPayload, matchClient, type NewOperationForm } from "@/lib/utils/new-operation";

import { AreaField, ChoiceField, Field, MoneyField, SectionTitle, TextField, type FormSetter } from "./fields";

type StepProps = { form: NewOperationForm; set: FormSetter; today: string };

const REFRESH_BTN =
  "inline-flex items-center gap-1 rounded-lg border border-black/15 px-2.5 py-1 text-xs font-semibold text-foreground transition-colors hover:border-primary";

/**
 * Recarrega a lista vinda do servidor e MOSTRA que recarregou ("Atualizando…"
 * e depois "Lista atualizada · N …"), para o operador ver que funcionou.
 */
function RefreshListButton({ count, noun, label = "Atualizar lista" }: { count: number; noun: string; label?: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [done, setDone] = useState<string | null>(null);
  const wasPending = useRef(false);
  useEffect(() => {
    if (wasPending.current && !pending) {
      const id = window.setTimeout(() => setDone(`Lista atualizada · ${count} ${noun}`), 0);
      wasPending.current = false;
      return () => window.clearTimeout(id);
    }
    wasPending.current = pending;
  }, [pending, count, noun]);
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          setDone(null);
          startTransition(() => router.refresh());
        }}
        className={REFRESH_BTN}
      >
        {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
        {pending ? "Atualizando..." : label}
      </button>
      {done ? <span className="font-semibold text-success" role="status">{done}</span> : null}
    </span>
  );
}

/* ── Etapa A · Cliente ─────────────────────────────────────────────── */
export function StepClient({ form, set, clients }: StepProps & { clients: ClientOption[] }) {
  const [query, setQuery] = useState("");
  const found = useMemo(() => clients.filter((c) => matchClient(c, query)).slice(0, 30), [clients, query]);
  const selected = clients.find((c) => c.id === form.clientId) ?? null;

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 rounded-2xl border-2 border-primary/40 bg-primary/[0.07] p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="text-sm font-bold text-foreground">O cliente ainda não tem cadastro?</p>
          <p className="text-xs text-card-beige-muted-foreground">
            Cadastre agora com todos os dados. Vai para a base única de clientes — a mesma pessoa nunca tem dois cadastros — e você volta
            para cá com o cliente já escolhido.
          </p>
        </div>
        <Link
          href="/cartas-de-credito/novo-cliente"
          className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-primary px-5 text-sm font-bold text-primary-foreground shadow-lg shadow-primary/30 transition-all hover:-translate-y-0.5 hover:bg-primary/90"
        >
          <UserPlus className="h-4 w-4" /> Cadastrar cliente novo
        </Link>
      </div>
      <p className="text-sm text-card-beige-muted-foreground">Ou localize o cliente já cadastrado:</p>
      {selected ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/50 bg-primary/10 px-4 py-3">
          <span className="flex min-w-0 items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-success" />
            <span className="min-w-0">
              <span className="block line-clamp-2 break-words text-sm font-bold text-foreground">{selected.fullName}</span>
              <span className="block text-xs text-card-beige-muted-foreground">{selected.document ?? "CPF/CNPJ não informado"}</span>
            </span>
          </span>
          <span className="flex gap-2">
            <Link href={`/clientes/${selected.id}`} target="_blank" className={REFRESH_BTN}>
              <ExternalLink className="h-3.5 w-3.5" /> Abrir cadastro
            </Link>
            <button type="button" onClick={() => set("clientId", "")} className={REFRESH_BTN}>Trocar</button>
          </span>
        </div>
      ) : null}
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-card-beige-muted-foreground" />
        <Input
          id="nova-operacao-busca-cliente"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Nome, CPF ou CNPJ"
          className="pl-9"
        />
      </div>
      <ul className="max-h-[320px] space-y-1.5 overflow-y-auto pr-1">
        {found.map((c) => (
          <li key={c.id}>
            <button
              type="button"
              onClick={() => set("clientId", c.id)}
              className={`flex w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-colors ${
                c.id === form.clientId ? "border-primary bg-primary/10" : "border-black/10 bg-black/5 hover:bg-black/10"
              }`}
            >
              <span className="flex min-w-0 items-center gap-2">
                <UserRound className="h-4 w-4 shrink-0 text-card-beige-muted-foreground" />
                <span className="line-clamp-2 break-words text-sm font-semibold text-foreground">{c.fullName}</span>
              </span>
              <span className="shrink-0 text-xs tabular-nums text-card-beige-muted-foreground">{c.document ?? "—"}</span>
            </button>
          </li>
        ))}
        {found.length === 0 ? <li className="px-1 text-sm text-card-beige-muted-foreground">Nenhum cliente encontrado.</li> : null}
      </ul>
      <div className="flex flex-wrap items-center gap-2 border-t border-black/10 pt-3 text-xs text-card-beige-muted-foreground">
        <span>Cadastrou o cliente em outra aba?</span>
        <RefreshListButton count={clients.length} noun="clientes" />
      </div>
    </div>
  );
}

/* ── Etapa B · Tipo da operação ────────────────────────────────────── */
export function StepType({ form, set, team }: StepProps & { team: TeamMember[] }) {
  const cards: { value: "NEW_ADHESION" | "CONTEMPLATED_PURCHASE"; title: string; text: string }[] = [
    { value: "NEW_ADHESION", title: OPERATION_TYPE_LABEL.NEW_ADHESION, text: "O cliente adquiriu uma cota ainda não contemplada." },
    {
      value: "CONTEMPLATED_PURCHASE",
      title: OPERATION_TYPE_LABEL.CONTEMPLATED_PURCHASE,
      text: "Cota já contemplada por sorteio ou lance. A transferência precisa ser validada com a administradora antes da conclusão.",
    },
  ];
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        {cards.map((c) => (
          <button
            key={c.value}
            type="button"
            onClick={() => set("operationType", c.value)}
            className={`rounded-2xl border p-4 text-left transition-all hover:-translate-y-0.5 ${
              form.operationType === c.value ? "border-primary bg-primary/10 shadow-card" : "border-black/10 bg-black/5"
            }`}
          >
            <p className="text-sm font-bold text-foreground">{c.title}</p>
            <p className="mt-1 text-xs text-card-beige-muted-foreground">{c.text}</p>
          </button>
        ))}
      </div>
      {form.operationType === "CONTEMPLATED_PURCHASE" ? (
        <p className="rounded-xl border border-warning/40 bg-warning/10 px-3 py-2 text-xs text-foreground">
          Cota contemplada não é crédito livre nem dinheiro em conta. Ela fica com a situação <strong>Documentação incompleta</strong> até a
          ata, a declaração da administradora e a confirmação da transferência serem anexadas.
        </p>
      ) : null}
      <div className="grid gap-3 sm:grid-cols-2">
        <ChoiceField form={form} set={set} name="originChannel" label="Origem *" emptyLabel="Escolha" options={choiceOptions(ORIGIN_CHANNEL_LABEL, SELECTABLE_ORIGIN_CHANNELS)} />
        <TextField form={form} set={set} name="originDetails" label="Detalhe da origem" placeholder="Ex.: nome de quem indicou ou da campanha" />
        <ChoiceField form={form} set={set} name="primoRole" label="Papel da Primo Invest nesta operação" options={choiceOptions(PRIMO_ROLE_LABEL, SELECTABLE_PRIMO_ROLES)} />
        <ChoiceField
          form={form}
          set={set}
          name="responsibleId"
          label="Responsável pela operação"
          emptyLabel="Sem responsável"
          options={team.map((m) => [m.id, m.fullName])}
        />
      </div>
      <TextField form={form} set={set} name="primoRoleDetails" label="Observação sobre o papel da Primo Invest" placeholder="Opcional" />
    </div>
  );
}

/* ── Etapa C · Administradora ──────────────────────────────────────── */
export function StepAdministrator({ form, set, today, administrators }: StepProps & { administrators: Administrator[] }) {
  const admin = administrators.find((a) => a.id === form.administratorId) ?? null;
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
        <ChoiceField
          form={form}
          set={set}
          name="administratorId"
          label="Administradora *"
          emptyLabel="Escolha a administradora"
          options={administrators.map((a) => [a.id, a.name])}
        />
        <div className="flex gap-2">
          <Link href="/cartas-de-credito/administradoras" target="_blank" className={REFRESH_BTN}>
            <ExternalLink className="h-3.5 w-3.5" /> Cadastrar administradora
          </Link>
          <RefreshListButton count={administrators.length} noun="administradoras" label="Atualizar" />
        </div>
      </div>
      {admin ? (
        <p className="text-xs text-card-beige-muted-foreground">
          CNPJ da administradora: {admin.cnpj ? formatCnpj(admin.cnpj) : "não informado (complete em Administradoras)"}
        </p>
      ) : null}
      <div className="grid gap-3 sm:grid-cols-2">
        <TextField form={form} set={set} name="contractNumber" label="Número do contrato" />
        <ChoiceField
          form={form}
          set={set}
          name="consortiumType"
          label="Tipo de consórcio *"
          emptyLabel="Escolha"
          options={CONSORTIUM_TYPE_OPTIONS.map((t) => [t, t])}
        />
        <TextField form={form} set={set} name="category" label="Categoria" placeholder="Ex.: residencial, comercial, leve" />
        <TextField form={form} set={set} name="assetDescription" label="Bem ou serviço de referência" />
        <TextField form={form} set={set} name="regulationReference" label="Regulamento aplicável" placeholder="Ex.: Regulamento geral v.2024" />
        <TextField form={form} set={set} name="informationSource" label="Origem da informação" placeholder="Ex.: contrato de adesão, portal da administradora" />
        <TextField form={form} set={set} name="informationCheckedAt" label="Data de conferência" type="date" max={today} />
      </div>
      <p className="text-[11px] text-card-beige-muted-foreground">
        O documento do regulamento é anexado depois, nos documentos da carta.
      </p>
    </div>
  );
}

/* ── Etapa D · Carta / cota ────────────────────────────────────────── */
export function StepLetter({
  form, set, today, quotaCheck,
}: StepProps & { quotaCheck: { checking: boolean; existing: { id: string; clientName: string | null } | null } }) {
  return (
    <div className="space-y-4">
      <SectionTitle>Identificação</SectionTitle>
      <div className="grid gap-3 sm:grid-cols-3">
        <TextField form={form} set={set} name="groupNumber" label="Grupo *" />
        <TextField form={form} set={set} name="quotaNumber" label="Cota *" />
        <TextField form={form} set={set} name="quotaIdentifier" label="Identificação da cota" hint="Se diferente do número" />
      </div>
      {quotaCheck.existing ? (
        <p className="flex items-start gap-2 rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-foreground" role="alert">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
          <span>
            Esta cota já pertence a outra carta vigente ({quotaCheck.existing.clientName ?? "cliente não vinculado"}).{" "}
            <Link href={`/cartas-de-credito/carteira/${quotaCheck.existing.id}`} target="_blank" className="font-semibold underline">Abrir carta</Link>.
            Para trocar o titular, registre uma transferência.
          </span>
        </p>
      ) : quotaCheck.checking ? (
        <p className="text-xs text-card-beige-muted-foreground">Conferindo se a cota já está cadastrada…</p>
      ) : null}

      <SectionTitle>Contrato</SectionTitle>
      <div className="grid gap-3 sm:grid-cols-3">
        <MoneyField form={form} set={set} name="creditAmount" label="Valor original do crédito *" />
        <TextField form={form} set={set} name="startDate" label="Data de adesão" type="date" max={today} />
        <TextField form={form} set={set} name="installmentDueDay" label="Dia de vencimento" inputMode="numeric" placeholder="1 a 31" />
        <TextField form={form} set={set} name="totalInstallments" label="Quantidade de parcelas *" inputMode="numeric" />
        <TextField form={form} set={set} name="paidInstallments" label="Parcelas pagas" inputMode="numeric" />
        <MoneyField form={form} set={set} name="installmentAmount" label="Valor atual da parcela" />
        <TextField form={form} set={set} name="adjustmentIndex" label="Índice de reajuste" placeholder="Ex.: INCC, IPCA" />
      </div>

      <SectionTitle>Valores atuais (opcional)</SectionTitle>
      <p className="text-xs text-card-beige-muted-foreground">
        Se você tem o extrato, informe os valores com a data de referência e a fonte — eles viram o primeiro registro de
        <strong> Extratos e Valores</strong>. O sistema não calcula o líquido disponível por conta própria.
      </p>
      <div className="grid gap-3 sm:grid-cols-3">
        <TextField form={form} set={set} name="stReferenceDate" label="Data de referência" type="date" max={today} />
        <ChoiceField form={form} set={set} name="stSource" label="Fonte" options={Object.entries(STATEMENT_SOURCE_LABEL)} />
        <ChoiceField form={form} set={set} name="stConfidence" label="Grau de confirmação" options={Object.entries(STATEMENT_CONFIDENCE_LABEL)} />
        <MoneyField form={form} set={set} name="stUpdatedCredit" label="Crédito atualizado" />
        <MoneyField form={form} set={set} name="stOutstandingBalance" label="Saldo devedor" />
        <MoneyField form={form} set={set} name="stTotalPaid" label="Total efetivamente pago" />
        <TextField form={form} set={set} name="stOverdueInstallments" label="Parcelas vencidas" inputMode="numeric" />
        <MoneyField form={form} set={set} name="stBidAmount" label="Valor de lance" />
        <MoneyField form={form} set={set} name="stEmbeddedBidAmount" label="Lance embutido" />
        <MoneyField form={form} set={set} name="stNetAvailableEstimate" label="Líquido estimado (informado)" />
      </div>
      <AreaField form={form} set={set} name="notes" label="Observações internas" />
    </div>
  );
}

/* ── Etapa E · Contemplação (só cota contemplada adquirida) ─────────── */
const REQUIRED_DOCS = [
  "Ata da assembleia que confirmou a contemplação",
  "Declaração da administradora confirmando a contemplação",
  "Extrato atualizado da cota",
  "Comprovantes de pagamentos",
  "Contrato original e regulamento aplicável",
  "Demonstrativo do saldo devedor",
  "Condições para utilização do crédito, documentos e garantias exigidos",
  "Documentação da transferência e comprovante da aprovação pela administradora",
];

export function StepContemplation({ form, set, today }: StepProps) {
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <TextField form={form} set={set} name="ctDate" label="Data da contemplação *" type="date" max={today} />
        <ChoiceField form={form} set={set} name="ctMethod" label="Forma *" emptyLabel="Escolha" options={Object.entries(CONTEMPLATION_METHOD_LABEL)} />
        <ChoiceField form={form} set={set} name="ctSource" label="Fonte da informação *" emptyLabel="Escolha" options={Object.entries(CONTEMPLATION_SOURCE_LABEL)} />
        <TextField form={form} set={set} name="ctAssemblyNumber" label="Número da assembleia" inputMode="numeric" />
        <TextField form={form} set={set} name="ctAssemblyDate" label="Data da assembleia" type="date" max={today} />
        <TextField form={form} set={set} name="ctMinutesNumber" label="Número da ata" />
        <MoneyField form={form} set={set} name="ctCreditAtContemplation" label="Crédito na contemplação" />
        <MoneyField form={form} set={set} name="ctUpdatedCredit" label="Crédito atualizado" />
        <MoneyField form={form} set={set} name="ctYieldsInformed" label="Rendimentos informados" />
        <MoneyField form={form} set={set} name="ctBidPaid" label="Lance pago" />
        <MoneyField form={form} set={set} name="ctEmbeddedBid" label="Lance embutido" />
        <MoneyField form={form} set={set} name="ctOutstandingBalance" label="Saldo devedor" />
        <TextField form={form} set={set} name="ctRemainingInstallments" label="Parcelas restantes" inputMode="numeric" />
      </div>
      <AreaField form={form} set={set} name="ctGuaranteesNotes" label="Garantias e restrições" placeholder="O que a administradora exige (ex.: alienação fiduciária do imóvel)" />
      <AreaField form={form} set={set} name="ctNotes" label="Observações" />
      {form.ctSource === "SELLER_INFORMED" ? (
        <p className="rounded-xl border border-warning/40 bg-warning/10 px-3 py-2 text-xs text-foreground">
          Informação do vendedor não comprova a contemplação. A carta fica como <strong>Informada (sem comprovação)</strong> até a ata e a
          declaração da administradora serem anexadas.
        </p>
      ) : null}
      <div className="rounded-xl border border-black/10 bg-black/5 p-4">
        <p className="mb-2 text-xs font-bold text-foreground">Documentos para a validação (anexados depois, na carta)</p>
        <ul className="grid gap-1 text-xs text-card-beige-muted-foreground sm:grid-cols-2">
          {REQUIRED_DOCS.map((d) => <li key={d}>• {d}</li>)}
        </ul>
      </div>
    </div>
  );
}

/* ── Revisão ───────────────────────────────────────────────────────── */
function Row({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div className="flex justify-between gap-3 border-b border-black/5 py-1.5 text-sm last:border-b-0">
      <span className="text-card-beige-muted-foreground">{label}</span>
      <span className="text-right font-medium text-foreground">{value || "—"}</span>
    </div>
  );
}

export function StepReview({
  form, clients, administrators, team,
}: StepProps & { clients: ClientOption[]; administrators: Administrator[]; team: TeamMember[] }) {
  const p = buildPayload(form);
  const money = (v: number | null) => (v === null ? null : formatCurrencyBRL(v));
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <div className="rounded-xl border border-black/10 p-4">
        <p className="mb-2 text-xs font-bold uppercase text-card-beige-muted-foreground">Operação</p>
        <Row label="Cliente" value={clients.find((c) => c.id === p.clientId)?.fullName} />
        <Row label="Tipo" value={OPERATION_TYPE_LABEL[p.operationType]} />
        <Row label="Origem" value={p.originChannel ? ORIGIN_CHANNEL_LABEL[p.originChannel] : null} />
        <Row label="Papel da Primo Invest" value={PRIMO_ROLE_LABEL[p.primoRole]} />
        <Row label="Responsável" value={team.find((m) => m.id === p.responsibleId)?.fullName ?? "Sem responsável"} />
      </div>
      <div className="rounded-xl border border-black/10 p-4">
        <p className="mb-2 text-xs font-bold uppercase text-card-beige-muted-foreground">Carta</p>
        <Row label="Administradora" value={administrators.find((a) => a.id === p.administratorId)?.name} />
        <Row label="Tipo de consórcio" value={p.consortiumType} />
        <Row label="Grupo · Cota" value={`${p.groupNumber} · ${p.quotaNumber}`} />
        <Row label="Crédito original" value={money(p.creditAmount)} />
        <Row label="Parcelas" value={`${p.paidInstallments ?? 0} pagas de ${p.totalInstallments ?? "—"}`} />
        <Row label="Adesão" value={p.startDate ? formatDate(p.startDate) : null} />
      </div>
      <div className="rounded-xl border border-black/10 p-4">
        <p className="mb-2 text-xs font-bold uppercase text-card-beige-muted-foreground">Primeiro extrato</p>
        {p.statement ? (
          <>
            <Row label="Referência" value={formatDate(p.statement.referenceDate)} />
            <Row label="Fonte" value={STATEMENT_SOURCE_LABEL[p.statement.source]} />
            <Row label="Crédito atualizado" value={money(p.statement.updatedCredit)} />
            <Row label="Saldo devedor" value={money(p.statement.outstandingBalance)} />
          </>
        ) : (
          <p className="text-sm text-card-beige-muted-foreground">Sem valores atuais — registre depois em Extratos e Valores.</p>
        )}
      </div>
      {p.contemplation ? (
        <div className="rounded-xl border border-black/10 p-4">
          <p className="mb-2 text-xs font-bold uppercase text-card-beige-muted-foreground">Contemplação informada</p>
          <Row label="Data" value={formatDate(p.contemplation.contemplationDate)} />
          <Row label="Forma" value={CONTEMPLATION_METHOD_LABEL[p.contemplation.method]} />
          <Row label="Fonte" value={CONTEMPLATION_SOURCE_LABEL[p.contemplation.source]} />
          <Row label="Assembleia · Ata" value={`${p.contemplation.assemblyNumber ?? "—"} · ${p.contemplation.minutesNumber || "—"}`} />
          <Row label="Situação inicial" value="Documentação incompleta" />
        </div>
      ) : null}
      <Field label="Antes de confirmar">
        <p className="text-xs text-card-beige-muted-foreground">
          A operação é gravada de uma vez: se algo falhar, nada fica pela metade.
        </p>
      </Field>
    </div>
  );
}
