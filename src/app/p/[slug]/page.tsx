import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { createClient as createPublic } from "@supabase/supabase-js";
import { Award, BadgeCheck, ExternalLink } from "lucide-react";
import { BrandLogo } from "@/components/layout/brand";
import { env, isSupabaseConfigured } from "@/lib/env";

export const dynamic = "force-dynamic";

type PublicPortfolio = {
  display_name: string; headline: string | null; about: string | null; slug: string; skills: string[];
  certificates: { course: string; number: string; issued: string; grade: string | null; token: string }[];
  items: { title: string; description: string | null; link: string | null; verified: boolean }[];
};

/** Anonymous client: can only call public_portfolio(), which returns published, consented, non-sensitive fields. */
const load = cache(async (slug: string): Promise<PublicPortfolio | null> => {
  if (!isSupabaseConfigured || !/^[a-z0-9-]{3,40}$/i.test(slug)) return null;
  const supabase = createPublic(env.supabaseUrl, env.supabaseAnonKey, { auth: { persistSession: false } });
  const { data } = await supabase.rpc("public_portfolio", { p_slug: slug });
  return (data as PublicPortfolio | null) ?? null;
});

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const p = await load((await params).slug);
  return p ? { title: `${p.display_name} · Portfolio`, description: p.headline ?? undefined } : { title: "Portfolio not found", robots: { index: false } };
}

export default async function PublicPortfolioPage({ params }: { params: Promise<{ slug: string }> }) {
  const p = await load((await params).slug);
  if (!p) notFound();
  return (
    <div className="min-h-dvh bg-canvas">
      <div className="brand-gradient px-6 py-5"><div className="mx-auto max-w-3xl"><BrandLogo light /></div></div>
      <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
        <h1 className="text-3xl font-bold text-ink">{p.display_name}</h1>
        {p.headline && <p className="mt-1 text-lg text-muted">{p.headline}</p>}
        {p.about && <p className="mt-4 whitespace-pre-line">{p.about}</p>}
        {!!p.skills.length && (
          <section className="mt-6"><h2 className="text-sm font-bold uppercase tracking-wide text-muted">Skills</h2>
            <div className="mt-2 flex flex-wrap gap-2">{p.skills.map((s) => <span key={s} className="rounded-full bg-brand-50 px-3 py-1 text-sm font-medium text-brand-700">{s}</span>)}</div>
          </section>
        )}
        {!!p.items.length && (
          <section className="mt-8"><h2 className="text-sm font-bold uppercase tracking-wide text-muted">Projects</h2>
            <div className="mt-2 grid gap-3 sm:grid-cols-2">
              {p.items.map((i, n) => (
                <div key={n} className="rounded-xl border border-line bg-white p-4 shadow-card">
                  <p className="font-semibold">{i.title}</p>
                  {i.verified && <p className="mt-1 flex items-center gap-1 text-xs font-semibold text-green-700"><BadgeCheck className="size-3.5" /> Project approved by Briwon Academy</p>}
                  {i.description && <p className="mt-2 text-sm text-muted">{i.description}</p>}
                  {i.link && <a href={i.link} target="_blank" rel="noopener nofollow" className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-brand-700 hover:underline">Open <ExternalLink className="size-3.5" /></a>}
                </div>
              ))}
            </div>
          </section>
        )}
        {!!p.certificates.length && (
          <section className="mt-8"><h2 className="text-sm font-bold uppercase tracking-wide text-muted">Certificates</h2>
            <ul className="mt-2 space-y-2">
              {p.certificates.map((c) => (
                <li key={c.number} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-white p-4">
                  <span className="flex items-center gap-2"><Award className="size-4 text-brand-700" /><b>{c.course}</b>{c.grade && <span className="text-sm text-muted">· {c.grade}</span>}</span>
                  <Link href={`/verify/${c.token}`} className="text-sm font-semibold text-brand-700 hover:underline">Verify {c.number}</Link>
                </li>
              ))}
            </ul>
          </section>
        )}
        <p className="mt-10 text-center text-xs text-muted">Published by the student with their consent. Briwon Academy checks portfolios before they go public.</p>
      </main>
    </div>
  );
}
