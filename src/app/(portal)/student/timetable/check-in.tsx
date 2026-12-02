"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, MapPin, Wifi } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { checkIn } from "@/lib/actions/student";

/**
 * Reads the device location ONCE, only when the student taps the button. No background tracking.
 * When the academy uses "WiFi only" check-in, no location is read: the server checks the network instead.
 */
export function CheckInButton({ sessionId, needsLocation = true, size, label = "Check in now", className, onCheckedIn }: {
  sessionId: string; needsLocation?: boolean; size?: "sm" | "md" | "lg"; label?: string; className?: string;
  /** Called after a successful check-in with the saved status, so the card can update at once. */
  onCheckedIn?: (status: string) => void;
}) {
  const [pending, start] = useTransition();
  const [locating, setLocating] = useState(false);
  const router = useRouter();

  const submit = (coords: { lat: number; lng: number; accuracy: number } | null) =>
    start(async () => {
      const r = await checkIn(sessionId, coords);
      if (r.ok) { toast.success(r.message); if (typeof r.data?.status === "string") onCheckedIn?.(r.data.status); }
      else toast.error(r.message);
      router.refresh();
    });

  const onClick = () => {
    if (!needsLocation) return submit(null);
    if (!("geolocation" in navigator)) return toast.error("Your browser does not support location. Ask your trainer to mark you.");
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        submit({ lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: pos.coords.accuracy });
      },
      (err) => {
        setLocating(false);
        toast.error(err.code === err.PERMISSION_DENIED ? "Location permission was denied. Allow location for this site to check in." : "Could not get your location. Move to an open area and try again.");
      },
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 },
    );
  };

  const busy = pending || locating;
  return (
    <Button variant="accent" size={size} className={className} onClick={onClick} disabled={busy} aria-busy={busy}>
      {busy ? <Loader2 className="animate-spin" /> : needsLocation ? <MapPin /> : <Wifi />} {locating ? "Getting location…" : pending ? "Checking in…" : label}
    </Button>
  );
}
