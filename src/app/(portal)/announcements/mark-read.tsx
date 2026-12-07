"use client";
import { useEffect } from "react";
import { markNoticesRead } from "@/lib/actions/common";

/** Records that the notices on screen were seen (read / unread tracking). Runs once per page view. */
export function MarkRead({ ids }: { ids: string[] }) {
  useEffect(() => {
    if (ids.length) void markNoticesRead(ids);
  }, [ids]);
  return null;
}
