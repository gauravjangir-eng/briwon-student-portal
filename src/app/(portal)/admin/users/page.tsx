import { UsersView, sectionFrom, type SP } from "./users-view";

export const metadata = { title: "User management" };

/** Old links (/admin/users?tab=…) keep working. */
export default async function UsersPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  return <UsersView sp={sp} tab={sectionFrom(sp.tab)} />;
}
