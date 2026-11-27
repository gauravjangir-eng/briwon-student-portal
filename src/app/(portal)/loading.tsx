import { PageSkeleton } from "@/components/ui/misc";

// Shown inside the portal layout (sidebar and header stay) while any page loads,
// so navigation responds at once instead of waiting for the server render.
export default function Loading() {
  return <PageSkeleton />;
}
