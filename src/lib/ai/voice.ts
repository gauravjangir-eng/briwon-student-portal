/** Safe for browser code: no database, no knowledge base. */

/** Short spoken replies to a waiting card: "haan", "confirm", "save karo" / "nahi", "cancel". */
export function voiceDecision(text: string): "confirm" | "cancel" | null {
  const t = text.toLowerCase().replace(/[^\p{L}\p{N} ]+/gu, " ").replace(/\s+/g, " ").trim();
  if (!t || t.split(" ").length > 6) return null;
  if (/^(no|nahi|nahin|nhi|mat karo|cancel|cancel karo|rehne do|rahne do|ruko|stop|mat|band karo|chhodo|chodo|na)( .*)?$|नहीं|रद्द/.test(t)) return "cancel";
  if (/^(yes|haan|han|ha|haa|hanji|haan ji|ji haan|ok|okay|theek hai|thik hai|sahi hai|confirm|confirmed|save|save karo|save kar do|kar do|karo|done|go ahead|proceed|bilkul|punch|punch in|send|bhej do|bhejo)( .*)?$|हाँ|हां|ठीक/.test(t)) return "confirm";
  return null;
}
