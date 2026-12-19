"use client";
import dynamic from "next/dynamic";
import { useEffect, useRef, useState, type ComponentType } from "react";

// The charting library is the largest script on the admin pages (~160 kB), and drawing a chart is
// heavy work for a phone. So each chart loads and draws only when it is about to scroll into view,
// with a placeholder of the same height until then. On a phone the page is ready to use sooner.
const placeholder = (height = 240) => <div style={{ height }} className="w-full animate-pulse rounded-xl bg-slate-100" />;

const Bar = dynamic(() => import("./charts").then((m) => m.SimpleBarChart), { ssr: false, loading: () => placeholder() });
const Donut = dynamic(() => import("./charts").then((m) => m.DonutChart), { ssr: false, loading: () => placeholder(220) });
const Trend = dynamic(() => import("./charts").then((m) => m.TrendChart), { ssr: false, loading: () => placeholder() });

function whenVisible<P extends { height?: number }>(Chart: ComponentType<P>, defaultHeight: number) {
  function VisibleChart(props: P) {
    const ref = useRef<HTMLDivElement>(null);
    const [show, setShow] = useState(false);
    useEffect(() => {
      const el = ref.current;
      if (!el || typeof IntersectionObserver === "undefined") { setShow(true); return; }
      const io = new IntersectionObserver((entries) => {
        if (entries.some((e) => e.isIntersecting)) { setShow(true); io.disconnect(); }
      }, { rootMargin: "200px" });
      io.observe(el);
      return () => io.disconnect();
    }, []);
    const height = props.height ?? defaultHeight;
    if (show) return <Chart {...props} />;
    return <div ref={ref}>{placeholder(height)}</div>;
  }
  return VisibleChart;
}

export const SimpleBarChart = whenVisible(Bar, 240);
export const DonutChart = whenVisible(Donut, 220);
export const TrendChart = whenVisible(Trend, 240);
