"use client";

import { motion } from "motion/react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

const TOOLTIP_STYLE = {
  borderRadius: 14,
  border: "1px solid var(--border)",
  boxShadow: "var(--shadow-card-lg)",
  background: "var(--popover)",
  color: "var(--popover-foreground)",
};
const TICK = { fill: "var(--card-beige-muted-foreground)", fontSize: 11 };

function HorizontalBars({ data, color }: { data: { name: string; total: number }[]; color: string }) {
  const height = Math.max(140, data.length * 38 + 40);
  return (
    <div className="w-full" style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ left: 8, right: 20 }}>
          <CartesianGrid horizontal={false} stroke="var(--border)" strokeDasharray="4 4" />
          <XAxis type="number" tickLine={false} axisLine={false} tick={TICK} allowDecimals={false} />
          <YAxis type="category" dataKey="name" tickLine={false} axisLine={false} width={130} tick={{ ...TICK, fontSize: 12 }} />
          <Tooltip cursor={{ fill: "rgba(46, 204, 155, 0.08)" }} contentStyle={TOOLTIP_STYLE} formatter={(v) => [String(v), "Cartas"]} />
          <Bar dataKey="total" fill={color} radius={[0, 6, 6, 0]} maxBarSize={22} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

function ChartCard({ title, children, index }: { title: string; children: React.ReactNode; index: number }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, delay: index * 0.05 }}
      whileHover={{ y: -2 }}
      className="card-premium rounded-2xl p-5"
    >
      <h3 className="mb-3 text-sm font-bold text-foreground">{title}</h3>
      {children}
    </motion.div>
  );
}

export function OverviewCharts({
  byCategory,
  byAdministrator,
  byStatus,
  contemplated,
  notContemplated,
}: {
  byCategory: { name: string; total: number }[];
  byAdministrator: { name: string; total: number }[];
  byStatus: { name: string; total: number }[];
  contemplated: number;
  notContemplated: number;
}) {
  const total = contemplated + notContemplated;
  if (total === 0) return null;
  const pct = Math.round((contemplated / total) * 100);
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <ChartCard title="Contempladas × não contempladas" index={0}>
        <div className="space-y-3">
          <div className="flex h-4 overflow-hidden rounded-full bg-black/10" role="img" aria-label={`${contemplated} contempladas de ${total}`}>
            <motion.div
              className="h-full bg-primary"
              initial={{ width: 0 }}
              animate={{ width: `${pct}%` }}
              transition={{ duration: 0.6, ease: "easeOut" }}
            />
          </div>
          <div className="flex flex-wrap justify-between gap-2 text-sm">
            <span className="font-semibold text-foreground">{contemplated} contempladas ({pct}%)</span>
            <span className="text-card-beige-muted-foreground">{notContemplated} não contempladas</span>
          </div>
        </div>
      </ChartCard>
      <ChartCard title="Cartas por situação" index={1}>
        <HorizontalBars data={byStatus} color="var(--accent)" />
      </ChartCard>
      <ChartCard title="Cartas por categoria" index={2}>
        <HorizontalBars data={byCategory} color="var(--primary)" />
      </ChartCard>
      <ChartCard title="Cartas por administradora" index={3}>
        <HorizontalBars data={byAdministrator} color="var(--primary)" />
      </ChartCard>
    </div>
  );
}
