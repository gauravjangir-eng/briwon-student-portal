import { notFound } from "next/navigation";
import { SECTION_TITLE, USER_SECTIONS, UsersView, type SP, type UserSection } from "../users-view";

type Params = { section: string };

export async function generateMetadata({ params }: { params: Promise<Params> }) {
  const { section } = await params;
  return { title: SECTION_TITLE[section as UserSection] ?? "User management" };
}

export default async function UserSectionPage({ params, searchParams }: { params: Promise<Params>; searchParams: Promise<SP> }) {
  const [{ section }, sp] = await Promise.all([params, searchParams]);
  if (!(USER_SECTIONS as readonly string[]).includes(section)) notFound();
  return <UsersView sp={sp} tab={section as UserSection} />;
}
