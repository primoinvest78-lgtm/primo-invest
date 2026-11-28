"use client";

import { Search, X } from "lucide-react";
import { useMemo } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { CreditLetter } from "@/lib/data/credit-letters";
import { CONTRACT_STATUS_LABEL } from "@/lib/utils/consortium-helpers";
import {
  DEFAULT_CREDIT_LETTER_FILTERS,
  hasActiveCreditLetterFilters,
  type CreditLetterFilters,
} from "@/lib/utils/credit-letter-filters";

function distinct(values: (string | null)[]): string[] {
  return Array.from(new Set(values.filter((v): v is string => Boolean(v)))).sort((a, b) => a.localeCompare(b, "pt-BR"));
}

function FilterSelect({
  label,
  value,
  onChange,
  options,
  width = "w-[160px]",
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: [string, string][];
  width?: string;
}) {
  return (
    <div className="flex flex-col gap-1">
      <label className="text-[10px] font-bold uppercase text-card-beige-muted-foreground">{label}</label>
      <Select value={value} onValueChange={(v) => onChange(v ?? "all")}>
        <SelectTrigger className={width} size="sm">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map(([v, text]) => (
            <SelectItem key={v} value={v}>
              {text}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

export function PortfolioFilterBar({
  letters,
  filters,
  onChange,
}: {
  letters: CreditLetter[];
  filters: CreditLetterFilters;
  onChange: (filters: CreditLetterFilters) => void;
}) {
  const administrators = useMemo(() => distinct(letters.map((l) => l.administratorName)), [letters]);
  const categories = useMemo(() => distinct(letters.map((l) => l.consortiumType)), [letters]);
  const clients = useMemo(() => {
    const map = new Map<string, string>();
    for (const l of letters) map.set(l.clientId ?? "none", l.clientName ?? "Sem cliente vinculado");
    return Array.from(map.entries()).sort((a, b) => a[1].localeCompare(b[1], "pt-BR"));
  }, [letters]);

  function set<K extends keyof CreditLetterFilters>(key: K, value: CreditLetterFilters[K]) {
    onChange({ ...filters, [key]: value });
  }

  return (
    <div className="card-premium flex flex-wrap items-end gap-2.5 rounded-2xl p-4">
      <div className="flex min-w-0 flex-col gap-1">
        <label className="text-[10px] font-bold uppercase text-card-beige-muted-foreground">Buscar</label>
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-card-beige-muted-foreground" />
          <Input
            placeholder="Nome, CPF/CNPJ, grupo, cota ou contrato"
            value={filters.search}
            onChange={(e) => set("search", e.target.value)}
            className="h-7 w-full pl-8 text-sm sm:w-[280px]"
          />
        </div>
      </div>

      <FilterSelect
        label="Administradora"
        value={filters.administrator}
        onChange={(v) => set("administrator", v)}
        options={[["all", "Todas"], ...administrators.map((a) => [a, a] as [string, string])]}
        width="w-[170px]"
      />
      <FilterSelect
        label="Categoria"
        value={filters.category}
        onChange={(v) => set("category", v)}
        options={[["all", "Todas"], ...categories.map((c) => [c, c] as [string, string])]}
      />
      <FilterSelect
        label="Cliente"
        value={filters.clientId}
        onChange={(v) => set("clientId", v)}
        options={[["all", "Todos"], ...clients]}
        width="w-[180px]"
      />
      <FilterSelect
        label="Contemplação"
        value={filters.contemplation}
        onChange={(v) => set("contemplation", v as CreditLetterFilters["contemplation"])}
        options={[["all", "Todas"], ["yes", "Contempladas"], ["no", "Não contempladas"]]}
      />
      <FilterSelect
        label="Situação"
        value={filters.status}
        onChange={(v) => set("status", v)}
        options={[["all", "Todas as vigentes"], ...Object.entries(CONTRACT_STATUS_LABEL).filter(([k]) => k !== "completed")]}
        width="w-[170px]"
      />
      <FilterSelect
        label="Situação operacional"
        value={filters.operational}
        onChange={(v) => set("operational", v as CreditLetterFilters["operational"])}
        options={[["all", "Todas"], ["transfer_pending", "Transferência pendente"], ["documentation_incomplete", "Documentação incompleta"], ["closed", "Operação encerrada"]]}
        width="w-[190px]"
      />
      <FilterSelect
        label="Valores"
        value={filters.financial}
        onChange={(v) => set("financial", v as CreditLetterFilters["financial"])}
        options={[["all", "Todos"], ["stale", "Desatualizados"], ["ok", "Em dia"]]}
      />

      <label className="flex h-7 items-center gap-2 text-xs font-medium text-card-beige-muted-foreground">
        <input
          type="checkbox"
          checked={filters.includeNotCurrent}
          onChange={(e) => set("includeNotCurrent", e.target.checked)}
          className="h-3.5 w-3.5 accent-[var(--primary)]"
        />
        Incluir transferidas e canceladas
      </label>

      {hasActiveCreditLetterFilters(filters) ? (
        <Button type="button" size="sm" variant="ghost" onClick={() => onChange(DEFAULT_CREDIT_LETTER_FILTERS)} className="gap-1 text-xs">
          <X className="h-3.5 w-3.5" />
          Limpar filtros
        </Button>
      ) : null}
    </div>
  );
}
