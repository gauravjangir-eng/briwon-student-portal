"use client";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

export const CHART_COLORS = ["#244879", "#4C89C8", "#82acdc", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6", "#94a3b8"];

const compactInr = new Intl.NumberFormat("en-IN", { notation: "compact", maximumFractionDigits: 1 });
const fullInr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });

export function SimpleBarChart({ data, height = 240, color = "#4C89C8", currency = false }: { data: { label: string; value: number }[]; height?: number; color?: string; currency?: boolean }) {
  if (!data.length) return <p className="py-10 text-center text-sm text-muted">No data yet</p>;
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
          <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#5b6b80" }} tickLine={false} axisLine={false} interval={0} />
          <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#5b6b80" }} tickLine={false} axisLine={false} tickFormatter={currency ? (v: number) => `₹${compactInr.format(v)}` : undefined} width={currency ? 64 : 60} />
          <Tooltip cursor={{ fill: "#eef4fb" }} contentStyle={{ borderRadius: 12, border: "1px solid #e2e8f0", fontSize: 12 }} formatter={currency ? (v) => [fullInr.format(Number(v)), "Received"] : undefined} />
          <Bar dataKey="value" name="Count" fill={color} radius={[6, 6, 0, 0]} maxBarSize={44} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function DonutChart({ data, height = 220, centerLabel }: { data: { label: string; value: number; color?: string }[]; height?: number; centerLabel?: string }) {
  const total = data.reduce((s, d) => s + d.value, 0);
  if (!total) return <p className="py-10 text-center text-sm text-muted">No data yet</p>;
  return (
    <div className="flex flex-wrap items-center gap-4">
      <div style={{ height, width: height }} className="relative shrink-0">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={data} dataKey="value" nameKey="label" innerRadius="62%" outerRadius="95%" paddingAngle={2} stroke="none">
              {data.map((d, i) => <Cell key={d.label} fill={d.color ?? CHART_COLORS[i % CHART_COLORS.length]} />)}
            </Pie>
            <Tooltip contentStyle={{ borderRadius: 12, border: "1px solid #e2e8f0", fontSize: 12 }} />
          </PieChart>
        </ResponsiveContainer>
        {centerLabel && <div className="pointer-events-none absolute inset-0 grid place-items-center text-center"><span className="font-display text-xl font-bold">{centerLabel}</span></div>}
      </div>
      <ul className="min-w-[140px] flex-1 space-y-1.5 text-sm">
        {data.map((d, i) => (
          <li key={d.label} className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-2"><span className="size-2.5 rounded-full" style={{ background: d.color ?? CHART_COLORS[i % CHART_COLORS.length] }} />{d.label}</span>
            <span className="font-semibold">{d.value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

const tooltipStyle = { borderRadius: 12, border: "1px solid #e2e8f0", fontSize: 12, boxShadow: "0 8px 24px -12px rgb(15 28 46 / 0.25)" };

/** One series over time. `unit` is appended in the tooltip (e.g. "%"). */
export function TrendChart({ data, height = 240, color = "#2f5d93", unit = "", name = "Value", max }: { data: { label: string; value: number | null }[]; height?: number; color?: string; unit?: string; name?: string; max?: number }) {
  if (!data.length) return <p className="py-10 text-center text-sm text-muted">No data yet</p>;
  const id = `trend-${color.replace("#", "")}`;
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
          <defs>
            <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity={0.18} />
              <stop offset="100%" stopColor={color} stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
          <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#5b6b80" }} tickLine={false} axisLine={false} />
          <YAxis allowDecimals={false} domain={max ? [0, max] : [0, "auto"]} tick={{ fontSize: 11, fill: "#5b6b80" }} tickLine={false} axisLine={false} />
          <Tooltip contentStyle={tooltipStyle} cursor={{ stroke: "#b3cdeb", strokeWidth: 1 }} formatter={(v) => [v === null || v === undefined ? "No classes" : `${v}${unit}`, name]} />
          <Area type="monotone" dataKey="value" name={name} stroke={color} strokeWidth={2} fill={`url(#${id})`} connectNulls dot={{ r: 3, fill: color, strokeWidth: 0 }} activeDot={{ r: 5, stroke: "#fff", strokeWidth: 2 }} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
