import SignOut from "@/components/SignOut";
import Link from "next/link";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return <><nav><SignOut /><Link href="/trinityentries">Trinity dashboard</Link></nav>{children}</>;
}
