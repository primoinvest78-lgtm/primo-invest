"use client";

import { useMemo, useState } from "react";

import { PortfolioFilterBar } from "@/components/credit-letters/portfolio/portfolio-filter-bar";
import { PortfolioKpis } from "@/components/credit-letters/portfolio/portfolio-kpis";
import { PortfolioTable } from "@/components/credit-letters/portfolio/portfolio-table";
import type { CreditLetter, TeamMember } from "@/lib/data/credit-letters";
import {
  applyCreditLetterFilters,
  DEFAULT_CREDIT_LETTER_FILTERS,
  type CreditLetterFilters,
} from "@/lib/utils/credit-letter-filters";

export function PortfolioView({
  letters,
  team,
  canEdit,
}: {
  letters: CreditLetter[];
  team: TeamMember[];
  canEdit: boolean;
}) {
  const [filters, setFilters] = useState<CreditLetterFilters>(DEFAULT_CREDIT_LETTER_FILTERS);
  const filtered = useMemo(() => applyCreditLetterFilters(letters, filters), [letters, filters]);

  return (
    <div className="space-y-6">
      <PortfolioKpis letters={letters} onFilter={(patch) => setFilters({ ...DEFAULT_CREDIT_LETTER_FILTERS, ...patch })} />
      <PortfolioFilterBar letters={letters} filters={filters} onChange={setFilters} />
      <PortfolioTable letters={filtered} team={team} total={letters.length} canEdit={canEdit} />
    </div>
  );
}
