import { NextResponse } from "next/server";
import bcrypt from "bcryptjs"; // ← MUST match the library your sign-in code uses (see note)
import { prisma } from "@/lib/prisma";
import { bad, requireUser, unauthorized } from "@/lib/account/api";

export async function POST(req: Request) {
  const u = await requireUser();
  if (!u) return unauthorized();

  const body = (await req.json().catch(() => null)) as {
    currentPassword?: unknown;
    newPassword?: unknown;
  } | null;
  const current = body?.currentPassword;
  const next = body?.newPassword;
  if (typeof current !== "string" || typeof next !== "string")
    return bad("Invalid request");
  if (next.length < 8)
    return bad("Your new password must be at least 8 characters");
  if (next.length > 128) return bad("Your new password is too long");
  if (current === next)
    return bad("Choose a password you haven't used here before");

  const user = await prisma.user.findUnique({
    where: { id: u.id },
    select: { hashedPassword: true },
  });
  if (!user?.hashedPassword) {
    return bad(
      "Your account signs in with a social provider, so it has no password to change.",
    );
  }
  if (!(await bcrypt.compare(current, user.hashedPassword))) {
    return bad("Your current password is incorrect");
  }

  await prisma.user.update({
    where: { id: u.id },
    data: { hashedPassword: await bcrypt.hash(next, 12) },
  });
  return NextResponse.json({ ok: true });
}
