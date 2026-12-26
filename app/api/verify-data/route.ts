import { adminApp, requireRole } from "@/lib/access";
import { NextResponse } from 'next/server';
import { getFirestore } from "firebase-admin/firestore";

export async function GET() {
  const denied = await requireRole("admin");
  if (denied) return denied;
    try {
        const querySnapshot = await getFirestore(adminApp()).collection("products").limit(5).get();
        const products = querySnapshot.docs.map(doc => ({
            id: doc.id,
            ...doc.data()
        }));
        return NextResponse.json({ count: querySnapshot.size, products });
    } catch (error) {
        return NextResponse.json({ error: "Request failed" }, { status: 500 });
    }
}
