import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { bad, pickLocale, requireUser, unauthorized } from "@/lib/account/api";

export async function GET(req: Request) {
  const u = await requireUser();
  if (!u) return unauthorized();
  const locale = pickLocale(req);

  const rows = await prisma.savedArticle.findMany({
    where: { userId: u.id },
    orderBy: { createdAt: "desc" },
    take: 500,
    select: { articleSlug: true, createdAt: true },
  });
  const articles = await prisma.article.findMany({
    where: {
      slug: { in: rows.map((r) => r.articleSlug) },
      status: "PUBLISHED",
    },
    select: {
      slug: true,
      title_en: true,
      title_am: true,
      category: { select: { name_en: true, name_am: true } },
    },
  });
  const bySlug = new Map(articles.map((a) => [a.slug, a]));

  const items = rows.map((r) => {
    const a = bySlug.get(r.articleSlug);
    return {
      slug: r.articleSlug,
      savedAt: r.createdAt.toISOString(),
      gone: !a,
      title: a
        ? locale === "am" && a.title_am
          ? a.title_am
          : a.title_en
        : "This story is no longer available",
      category: a
        ? locale === "am" && a.category.name_am
          ? a.category.name_am
          : a.category.name_en
        : undefined,
    };
  });
  return NextResponse.json({ items });
}

/** Save a story: POST { slug }. Safe to call twice. */
export async function POST(req: Request) {
  const u = await requireUser();
  if (!u) return unauthorized();
  const body = (await req.json().catch(() => null)) as {
    slug?: unknown;
  } | null;
  if (typeof body?.slug !== "string" || !body.slug) return bad("Missing story");

  const exists = await prisma.article.findFirst({
    where: { slug: body.slug, status: "PUBLISHED" },
    select: { id: true },
  });
  if (!exists) return bad("Story not found", 404);

  await prisma.savedArticle.upsert({
    where: { userId_articleSlug: { userId: u.id, articleSlug: body.slug } },
    update: {},
    create: { userId: u.id, articleSlug: body.slug },
  });
  return NextResponse.json({ saved: true });
}

/** Remove one: DELETE ?slug=… */
export async function DELETE(req: Request) {
  const u = await requireUser();
  if (!u) return unauthorized();
  const slug = new URL(req.url).searchParams.get("slug");
  if (!slug) return bad("Missing story");
  await prisma.savedArticle.deleteMany({
    where: { userId: u.id, articleSlug: slug },
  });
  return NextResponse.json({ ok: true });
}
