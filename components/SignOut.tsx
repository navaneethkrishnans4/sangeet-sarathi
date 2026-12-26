"use client";

import { auth } from "@/lib/firebase";
import { signOut } from "firebase/auth";

export default function SignOut() {
  return <button style={{ padding: "8px 16px", cursor: "pointer" }} onClick={async () => {
    const result = await fetch("/api/session", { method: "DELETE" });
    if (!result.ok) return alert("Could not sign out. Please try again.");
    await signOut(auth);
    window.location.replace("/admin/login");
  }}>Sign out</button>;
}
