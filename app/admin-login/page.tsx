import type { Metadata } from "next";
import { AdminLoginForm } from "./AdminLoginForm";
import { getSiteSettings } from "@/content/cms/fetchers/getSiteSettings";

export const metadata: Metadata = {
  title: "Staff sign-in",
  robots: { index: false, follow: false },
};

/** Only ever send people back into /admin — never to another site or protocol. */
function safeCallback(raw?: string) {
  if (!raw) return "/admin";
  if (!/^\/admin(?:[/?#]|$)/.test(raw)) return "/admin";
  if (raw.includes("//") || raw.includes("\\")) return "/admin";
  return raw;
}

export default async function AdminLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ callbackUrl?: string; error?: string }>;
}) {
  const params = await searchParams;
  const settings = await getSiteSettings(); // same source as the header and footer
  return (
    <AdminLoginForm
      siteName={settings.siteName}
      callbackUrl={safeCallback(params.callbackUrl)}
      forbidden={params.error === "forbidden"}
    />
  );
}
