import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { AccountDashboard } from "@/components/account/AccountDashboard";

export const metadata: Metadata = {
  title: "My Account",
  robots: { index: false, follow: false },
};

export default async function AccountPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const { locale } = await params;
  const { tab } = await searchParams;

  const session = await auth();
  if (!session?.user?.id) redirect(`/${locale}/sign-in`);

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: {
      name: true,
      email: true,
      role: true,
      membershipTier: true,
      createdAt: true,
      emailVerified: true,
      hashedPassword: true, // used only to decide whether to show "Change password"; never sent to the client
      accounts: { select: { provider: true }, take: 1 },
    },
  });
  if (!user) redirect(`/${locale}/sign-in`);

  return (
    <AccountDashboard
      locale={locale}
      initialTab={tab}
      vapidPublicKey={process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? ""}
      user={{
        name: user.name,
        email: user.email ?? "",
        role: user.role,
        membership: user.membershipTier,
        createdAt: user.createdAt.toISOString(),
        emailVerified: !!user.emailVerified,
        // Password users get the password form; Google/other-only users don't.
        provider: user.hashedPassword
          ? "credentials"
          : (user.accounts[0]?.provider ?? null),
        renewsAt: null,
        status: null,
      }}
    />
  );
}
