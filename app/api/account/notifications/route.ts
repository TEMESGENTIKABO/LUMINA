import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { bad, requireUser, unauthorized } from "@/lib/account/api";

const KEYS = [
  "breaking",
  "daily",
  "replies",
  "membership",
  "newsletter",
] as const;

async function read(userId: string) {
  const [pref, user] = await Promise.all([
    prisma.notificationPreference.findUnique({ where: { userId } }),
    prisma.user.findUnique({ where: { id: userId }, select: { email: true } }),
  ]);
  // "Newsletter" is the same list the footer signup form writes to.
  const sub = user?.email
    ? await prisma.newsletterSubscriber.findFirst({
        where: { email: { equals: user.email, mode: "insensitive" } },
        select: { id: true },
      })
    : null;
  return {
    breaking: pref?.breaking ?? true,
    daily: pref?.daily ?? false,
    replies: pref?.replies ?? true,
    membership: pref?.membership ?? true,
    newsletter: !!sub,
    email: user?.email ?? null,
  };
}

export async function GET() {
  const u = await requireUser();
  if (!u) return unauthorized();
  const { email: _email, ...prefs } = await read(u.id);
  return NextResponse.json(prefs);
}

export async function PUT(req: Request) {
  const u = await requireUser();
  if (!u) return unauthorized();
  const body = (await req.json().catch(() => null)) as Record<
    string,
    unknown
  > | null;
  if (!body || KEYS.some((k) => typeof body[k] !== "boolean"))
    return bad("Invalid preferences");

  const next = body as Record<(typeof KEYS)[number], boolean>;
  const data = {
    breaking: next.breaking,
    daily: next.daily,
    replies: next.replies,
    membership: next.membership,
  };
  await prisma.notificationPreference.upsert({
    where: { userId: u.id },
    update: data,
    create: { userId: u.id, ...data },
  });

  const { email, newsletter: was } = await read(u.id);
  if (email && next.newsletter !== was) {
    if (next.newsletter) {
      await prisma.newsletterSubscriber.create({
        data: { email: email.toLowerCase(), confirmed: true },
      });
    } else {
      await prisma.newsletterSubscriber.deleteMany({
        where: { email: { equals: email, mode: "insensitive" } },
      });
    }
  }
  return NextResponse.json({ ok: true });
}
