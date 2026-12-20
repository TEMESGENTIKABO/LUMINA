import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { bad, requireUser, unauthorized } from "@/lib/account/api";

export async function GET() {
  const u = await requireUser();
  if (!u) return unauthorized();
  const user = await prisma.user.findUnique({
    where: { id: u.id },
    select: { name: true, bio: true },
  });
  return NextResponse.json({ name: user?.name ?? "", bio: user?.bio ?? "" });
}

export async function PUT(req: Request) {
  const u = await requireUser();
  if (!u) return unauthorized();

  let body: { name?: unknown; bio?: unknown };
  try {
    body = await req.json();
  } catch {
    return bad("Invalid request");
  }
  if (typeof body.name !== "string" || typeof body.bio !== "string") {
    return bad("Name and bio are required");
  }
  const name = body.name.trim();
  const bio = body.bio.trim();
  if (name.length > 60) return bad("Name must be 60 characters or fewer");
  if (bio.length > 280) return bad("Bio must be 280 characters or fewer");

  const user = await prisma.user.update({
    where: { id: u.id },
    data: { name: name || null, bio: bio || null },
    select: { name: true, bio: true },
  });
  return NextResponse.json({ name: user.name ?? "", bio: user.bio ?? "" });
}
