import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { requireUser, unauthorized } from "@/lib/account/api";

const COOKIES = [
  "authjs.session-token",
  "__Secure-authjs.session-token",
  "next-auth.session-token",
  "__Secure-next-auth.session-token",
];

/**
 * Lists database sessions. NOTE: if your app uses JWT sessions (the default when
 * the Credentials provider is enabled) the Session table stays empty, so this
 * returns [] and the UI hides the device list.
 */
export async function GET() {
  const u = await requireUser();
  if (!u) return unauthorized();

  const jar = await cookies();
  const mine = COOKIES.map((n) => jar.get(n)?.value).find(Boolean);

  const rows = await prisma.session.findMany({
    where: { userId: u.id, expires: { gt: new Date() } },
    orderBy: { expires: "desc" },
    select: { id: true, sessionToken: true, expires: true },
  });
  const items = rows.map((s) => ({
    id: s.id,
    current: !!mine && s.sessionToken === mine,
    device:
      !!mine && s.sessionToken === mine
        ? "This browser"
        : "Another browser or device",
    expires: s.expires.toISOString(),
  }));
  return NextResponse.json({ items });
}

/** DELETE ?id=… signs one device out; with no id, signs out every device. */
export async function DELETE(req: Request) {
  const u = await requireUser();
  if (!u) return unauthorized();
  const id = new URL(req.url).searchParams.get("id");
  await prisma.session.deleteMany({
    where: id ? { id, userId: u.id } : { userId: u.id },
  });
  return NextResponse.json({ ok: true });
}
