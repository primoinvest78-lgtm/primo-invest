"use client";

import { useRouter } from "next/navigation";

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const ALL = "__todas__";

/** Escolha da carta nas páginas do módulo (troca o ?carta= do endereço). */
export function LetterPicker({
  options,
  selectedId,
  basePath = "/cartas-de-credito/extratos",
}: {
  options: { id: string; label: string }[];
  selectedId: string | null;
  basePath?: string;
}) {
  const router = useRouter();
  return (
    <div className="card-premium flex flex-wrap items-end gap-3 rounded-2xl p-4">
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <label className="text-[10px] font-bold uppercase text-card-beige-muted-foreground">Carta</label>
        <Select
          value={selectedId ?? ALL}
          onValueChange={(v) => router.push(!v || v === ALL ? basePath : `${basePath}?carta=${v}`)}
        >
          <SelectTrigger className="w-full sm:max-w-xl">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>Todas as cartas (resumo)</SelectItem>
            {options.map((o) => (
              <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}
