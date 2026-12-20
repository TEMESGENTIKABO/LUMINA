import { NextResponse } from "next/server";
import { auth } from "@/auth";

/** Returns the signed-in user's id, or null. Every /api/account route starts with this. */
export async function requireUser() {
  const session = await auth();
  const id = session?.user?.id;
  return id ? { id } : null;
}

export const unauthorized = () =>
  NextResponse.json({ error: "Not authorized" }, { status: 401 });

export const bad = (error: string, status = 400) =>
  NextResponse.json({ error }, { status });

export const pickLocale = (req: Request) =>
  new URL(req.url).searchParams.get("locale") === "am" ? "am" : "en";
