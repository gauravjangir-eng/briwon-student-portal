import type { Tone } from "@/components/ui/badge";

export const STATUS_TONE: Record<string, Tone> = { open: "blue", in_progress: "violet", waiting_on_requester: "amber", resolved: "green", closed: "gray" };
export const PRIORITY_TONE: Record<string, Tone> = { low: "gray", normal: "blue", high: "amber", urgent: "red" };
