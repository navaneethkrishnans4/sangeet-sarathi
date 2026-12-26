import { sessionRole } from "@/lib/access";
import EntriesPortal from "./EntriesPortal";

export default async function EntriesPage() {
  return <EntriesPortal admin={await sessionRole() === "admin"} />;
}
