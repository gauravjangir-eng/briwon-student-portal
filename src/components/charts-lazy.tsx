"use client";
import dynamic from "next/dynamic";

// The charting library is the largest script on the admin pages (~160 kB).
// Load it after the page is shown, with a placeholder of the same height.
const placeholder = (height = 240) => <div style={{ height }} className="w-full animate-pulse rounded-xl bg-slate-100" />;

export const SimpleBarChart = dynamic(() => import("./charts").then((m) => m.SimpleBarChart), { ssr: false, loading: () => placeholder() });
export const DonutChart = dynamic(() => import("./charts").then((m) => m.DonutChart), { ssr: false, loading: () => placeholder(220) });
export const TrendChart = dynamic(() => import("./charts").then((m) => m.TrendChart), { ssr: false, loading: () => placeholder() });
