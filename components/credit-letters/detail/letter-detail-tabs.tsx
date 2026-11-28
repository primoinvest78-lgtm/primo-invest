"use client";

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

/** Abas da ficha da carta — só organizam a leitura; as ações ficam nas páginas próprias. */
export function LetterDetailTabs({
  panels,
  initial,
}: {
  panels: { key: string; label: string; content: React.ReactNode }[];
  initial?: string;
}) {
  const start = panels.some((p) => p.key === initial) ? (initial as string) : panels[0]?.key;
  return (
    <Tabs key={start} defaultValue={start}>
      <TabsList variant="line" className="w-full justify-start overflow-x-auto">
        {panels.map((p) => (
          <TabsTrigger key={p.key} value={p.key}>{p.label}</TabsTrigger>
        ))}
      </TabsList>
      {panels.map((p) => (
        <TabsContent key={p.key} value={p.key} className="mt-5">
          {p.content}
        </TabsContent>
      ))}
    </Tabs>
  );
}
