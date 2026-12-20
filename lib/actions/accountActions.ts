"use server";

import { auth, signOut } from "@/auth";
import { prisma } from "@/lib/prisma";
import { Prisma } from "@prisma/client";
import { cancelSubscription } from "@/lib/account/cancelSubscription";

export async function deleteOwnAccount() {
  const session = await auth();
  if (!session?.user?.id) return { error: "Not authorized" };
  const userId = session.user.id;

  // Prevent the last remaining Admin from deleting themselves and locking
  // everyone out of user management - same principle as the demotion guard.
  if (session.user.role === "ADMIN") {
    const adminCount = await prisma.user.count({ where: { role: "ADMIN" } });
    if (adminCount <= 1) {
      return {
        error:
          "You are the last Admin. Promote another user to Admin before deleting your account.",
      };
    }
  }

  // Article, Media, revisions, photo stories, videos and audit logs have no
  // cascade, so deleting someone who owns any of them would fail midway.
  // Check first so we never cancel a subscription for an account we can't delete.
  const owned = await Promise.all([
    prisma.article.count({ where: { authorId: userId } }),
    prisma.media.count({ where: { uploadedById: userId } }),
    prisma.articleRevision.count({ where: { editedById: userId } }),
    prisma.photoStory.count({ where: { authorId: userId } }),
    prisma.video.count({ where: { authorId: userId } }),
    prisma.adminAuditLog.count({ where: { actorId: userId } }),
  ]);
  if (owned.some((n) => n > 0)) {
    return {
      error:
        "This account has published content or an editorial history, so it can't be deleted automatically. Please contact an administrator.",
    };
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { email: true, stripeSubscriptionId: true },
  });

  // Stop billing first; if Stripe fails we abort rather than delete and keep charging.
  const stripeError = await cancelSubscription(user?.stripeSubscriptionId);
  if (stripeError) return { error: stripeError };

  try {
    await prisma.$transaction([
      // These tables have no relation to User, so they don't cascade by themselves.
      prisma.pushSubscription.deleteMany({ where: { userId } }),
      prisma.pageView.updateMany({ where: { userId }, data: { userId: null } }), // keep analytics, drop the link
      prisma.apiKey.deleteMany({ where: { userId } }),
      ...(user?.email
        ? [
            prisma.newsletterSubscriber.deleteMany({
              where: {
                email: { equals: user.email, mode: "insensitive" as const },
              },
            }),
          ]
        : []),
      prisma.user.delete({ where: { id: userId } }), // cascades sessions, accounts, saved, followed, comments, preferences
    ]);
  } catch (e) {
    if (
      e instanceof Prisma.PrismaClientKnownRequestError &&
      e.code === "P2003"
    ) {
      return {
        error:
          "This account is linked to other records and can't be deleted automatically. Please contact an administrator.",
      };
    }
    return {
      error:
        "Something went wrong while deleting your account. Please try again.",
    };
  }

  await signOut({ redirectTo: "/en" });
  return { success: true };
}
