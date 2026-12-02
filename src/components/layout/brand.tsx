import Image from "next/image";
import { cn } from "@/lib/utils";

export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={cn("size-9", className)} aria-hidden>
      <rect width="40" height="40" rx="11" fill="#244879" />
      <path d="M11 10h10.5c4.4 0 7 2.2 7 5.6 0 2.3-1.3 3.9-3.3 4.6 2.6.6 4.3 2.5 4.3 5.2 0 3.8-2.9 6.1-7.6 6.1H11V10Zm5.2 4.3v4.4h4.6c1.6 0 2.6-.8 2.6-2.2s-1-2.2-2.6-2.2h-4.6Zm0 8.4v4.9h5.2c1.8 0 2.9-.9 2.9-2.5s-1.1-2.4-2.9-2.4h-5.2Z" fill="#fff" />
      <circle cx="31" cy="10" r="3.2" fill="#4C89C8" />
    </svg>
  );
}

/** The Briwon Academy logo (public/brand). `light` is the white version for dark backgrounds. */
export function BrandLogo({ light = false, large = false, className }: { light?: boolean; large?: boolean; className?: string }) {
  return (
    <span className={cn("flex items-center gap-3", className)}>
      <Image
        src={light ? "/brand/briwon-logo-light.png" : "/brand/briwon-logo.png"}
        alt="Briwon Academy"
        width={150}
        height={75}
        priority
        unoptimized
        className={large ? "h-14 w-auto" : "h-11 w-auto"}
      />
      <span className={cn("border-l pl-3 text-[10px] font-semibold uppercase leading-tight tracking-[0.14em]", light ? "border-white/20 text-brand-200" : "border-line text-brand-400")}>
        Student<br />Portal
      </span>
    </span>
  );
}
