"use client";
import dynamic from "next/dynamic";

// The assistant is a floating button that most page views never open. Load its code after the
// page is interactive instead of shipping it with every admin page.
export const BriwonAssistant = dynamic(() => import("./assistant").then((m) => m.BriwonAssistant), { ssr: false });
