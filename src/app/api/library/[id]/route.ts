import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/auth";

/**
 * Opens a library item: the database checks access and logs the download
 * (record_library_download), then a 60-second signed URL is issued with the
 * caller's own session, so Storage policies check again.
 */
export async function GET(_: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  if (user.mfaSetupRequired) return NextResponse.json({ error: "Set up two-step sign-in on your Account page first" }, { status: 403 });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Invalid item" }, { status: 400 });
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("record_library_download", { p_item: id });
  if (error || !data) return NextResponse.json({ error: "Item not found or not available to you" }, { status: 404 });
  const item = data as { source: string; url: string | null; path: string | null };
  if (item.source === "link" && item.url) return NextResponse.redirect(item.url);
  const { data: signed, error: e } = await supabase.storage.from("library-files").createSignedUrl(item.path!, 60);
  if (e || !signed) return NextResponse.json({ error: "File not found or access denied" }, { status: 404 });
  return NextResponse.redirect(signed.signedUrl);
}
