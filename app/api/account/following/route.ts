import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { bad, pickLocale, requireUser, unauthorized } from "@/lib/account/api";

async function load(userId: string, locale: "en" | "am") {
  const [followed, topics, categories] = await Promise.all([
    prisma.followedTopic.findMany({
      where: { userId },
      select: { topicSlug: true },
    }),
    prisma.topic.findMany({
      where: { published: true },
      orderBy: { title: "asc" },
      select: { slug: true, title: true },
    }),
    prisma.category.findMany({
      where: { parentId: null },
      orderBy: { name_en: "asc" },
      select: { slug: true, name_en: true, name_am: true },
    }),
  ]);
  return {
    followed: followed.map((f) => f.topicSlug),
    // Sections (categories) and editorial topics — remove one group if you only use one.
    available: [
      ...categories.map((c) => ({
        slug: c.slug,
        kind: "category" as const,
        title: locale === "am" && c.name_am ? c.name_am : c.name_en,
      })),
      ...topics.map((t) => ({
        slug: t.slug,
        kind: "topic" as const,
        title: t.title,
      })),
    ],
  };
}

export async function GET(req: Request) {
  const u = await requireUser();
  if (!u) return unauthorized();
  const { followed, available } = await load(u.id, pickLocale(req));
  return NextResponse.json({ topics: followed, available });
}

/** Replace the whole set: PUT { topics: string[] } */
export async function PUT(req: Request) {
  const u = await requireUser();
  if (!u) return unauthorized();
  const body = (await req.json().catch(() => null)) as {
    topics?: unknown;
  } | null;
  if (
    !Array.isArray(body?.topics) ||
    body.topics.some((t) => typeof t !== "string")
  ) {
    return bad("Invalid topics");
  }
  const wanted = [...new Set(body.topics as string[])];
  if (wanted.length > 200) return bad("Too many topics");

  const { followed, available } = await load(u.id, "en");
  // Allow anything currently available, or already followed (so it can still be removed).
  const allowed = new Set([...available.map((a) => a.slug), ...followed]);
  if (wanted.some((s) => !allowed.has(s))) return bad("Unknown topic");

  await prisma.$transaction([
    prisma.followedTopic.deleteMany({
      where: { userId: u.id, topicSlug: { notIn: wanted } },
    }),
    prisma.followedTopic.createMany({
      data: wanted.map((topicSlug) => ({ userId: u.id, topicSlug })),
      skipDuplicates: true,
    }),
  ]);
  return NextResponse.json({ topics: wanted });
}
