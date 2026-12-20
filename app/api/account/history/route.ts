import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { pickLocale, requireUser, unauthorized } from "@/lib/account/api";

export async function GET(req: Request) {
  const u = await requireUser();
  if (!u) return unauthorized();
  const locale = pickLocale(req);

  const views = await prisma.pageView.findMany({
    where: { userId: u.id },
    orderBy: { createdAt: "desc" },
    take: 300,
    select: { articleSlug: true, createdAt: true },
  });
  // One row per story, most recent visit.
  const latest = new Map<string, Date>();
  for (const v of views)
    if (!latest.has(v.articleSlug)) latest.set(v.articleSlug, v.createdAt);
  const slugs = [...latest.keys()].slice(0, 50);

  const articles = await prisma.article.findMany({
    where: { slug: { in: slugs }, status: "PUBLISHED" },
    select: { slug: true, title_en: true, title_am: true },
  });
  const bySlug = new Map(articles.map((a) => [a.slug, a]));

  const items = slugs.flatMap((slug) => {
    const a = bySlug.get(slug);
    if (!a) return [];
    return [
      {
        slug,
        title: locale === "am" && a.title_am ? a.title_am : a.title_en,
        readAt: latest.get(slug)!.toISOString(),
      },
    ];
  });
  return NextResponse.json({ items });
}

/**
 * Detaches the views from the user instead of deleting them, so article view
 * counts and analytics stay intact while the personal history is gone.
 */
export async function DELETE() {
  const u = await requireUser();
  if (!u) return unauthorized();
  await prisma.pageView.updateMany({
    where: { userId: u.id },
    data: { userId: null },
  });
  return NextResponse.json({ ok: true });
}
