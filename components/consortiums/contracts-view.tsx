"use client";

import { useMemo, useState } from "react";

import { ContractsFilterBar } from "@/components/consortiums/contracts-filter-bar";
import { ContractsKpis } from "@/components/consortiums/contracts-kpis";
import { ContractsTable } from "@/components/consortiums/contracts-table";
import type { CreditLetter, TeamMember } from "@/lib/data/credit-letters";
import {
  applyCreditLetterFilters,
  DEFAULT_CREDIT_LETTER_FILTERS,
  type CreditLetterFilters,
} from "@/lib/utils/credit-letter-filters";

export function ContractsView({
  letters,
  clients,
  team,
}: {
  letters: CreditLetter[];
  clients: { id: string; fullName: string }[];
  team: TeamMember[];
}) {
  const [filters, setFilters] = useState<CreditLetterFilters>(DEFAULT_CREDIT_LETTER_FILTERS);
  const filtered = useMemo(() => applyCreditLetterFilters(letters, filters), [letters, filters]);

  return (
    <div className="space-y-6">
      <ContractsKpis letters={letters} onFilter={(patch) => setFilters({ ...DEFAULT_CREDIT_LETTER_FILTERS, ...patch })} />
      <ContractsFilterBar letters={letters} filters={filters} onChange={setFilters} />
      <ContractsTable letters={filtered} clients={clients} team={team} total={letters.length} />
    </div>
  );
}
