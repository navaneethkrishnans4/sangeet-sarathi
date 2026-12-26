import { initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";

const [, , uid, role] = process.argv;
if (!uid || !["admin", "staff", "remove"].includes(role)) {
  throw new Error("Usage: node scripts/set-role.mjs UID admin|staff|remove");
}
const auth = getAuth(initializeApp());
const user = await auth.getUser(uid);
const claims = { ...user.customClaims };
if (role === "remove") delete claims.role;
else claims.role = role;
await auth.setCustomUserClaims(uid, claims);
await auth.revokeRefreshTokens(uid);
console.log("Role updated. Sign in again.");
