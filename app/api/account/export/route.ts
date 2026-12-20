import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const session = await auth();
  if (!session?.user?.id)
    return NextResponse.json({ error: "Not authorized" }, { status: 401 });
  const userId = session.user.id;

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      email: true,
      emailVerified: true,
      bio: true,
      beat: true,
      role: true,
      membershipTier: true,
      createdAt: true,
    },
  });

  const [
    accounts,
    savedArticles,
    followedTopics,
    comments,
    readingHistory,
    notifications,
    pushDevices,
  ] = await Promise.all([
    // Provider names only — never tokens.
    prisma.account.findMany({
      where: { userId },
      select: { provider: true, type: true },
    }),
    prisma.savedArticle.findMany({
      where: { userId },
      select: { articleSlug: true, createdAt: true },
    }),
    prisma.followedTopic.findMany({
      where: { userId },
      select: { topicSlug: true, createdAt: true },
    }),
    prisma.comment.findMany({
      where: { userId },
      select: { content: true, articleSlug: true, createdAt: true },
    }),
    prisma.pageView.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take: 5000,
      select: { articleSlug: true, createdAt: true },
    }),
    prisma.notificationPreference.findUnique({
      where: { userId },
      select: { breaking: true, daily: true, replies: true, membership: true },
    }),
    prisma.pushSubscription.count({ where: { userId } }),
  ]);

  const newsletter = user?.email
    ? await prisma.newsletterSubscriber.findFirst({
        where: { email: { equals: user.email, mode: "insensitive" } },
        select: { topics: true, confirmed: true, createdAt: true },
      })
    : null;

  const exportData = {
    exportedAt: new Date().toISOString(),
    account: user,
    signInMethods: accounts,
    savedArticles,
    followedTopics,
    comments,
    readingHistory,
    notificationPreferences: notifications,
    newsletterSubscription: newsletter,
    pushNotificationDevices: pushDevices,
  };

  return new NextResponse(JSON.stringify(exportData, null, 2), {
    headers: {
      "Content-Type": "application/json",
      "Content-Disposition": `attachment; filename="aksum-data-export.json"`,
      "Cache-Control": "no-store",
    },
  });
}
