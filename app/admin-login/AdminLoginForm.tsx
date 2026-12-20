"use client";

import "./admin-login.css";
import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { signIn, signOut } from "next-auth/react";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  ShieldCheck,
} from "lucide-react";
import { Emblem } from "@/components/layout/header/Emblem";
import { GoogleIcon, MicrosoftIcon, GitHubIcon } from "./ProviderIcons";

type Mode = "password" | "link";
type Provider = "google" | "microsoft-entra-id" | "github";

const RESEND_SECONDS = 30;

// Remove any provider you don't use (and its entry in auth.ts).
const PROVIDERS: { id: Provider; label: string; icon: React.ReactNode }[] = [
  { id: "google", label: "Google", icon: <GoogleIcon /> },
  { id: "microsoft-entra-id", label: "Microsoft", icon: <MicrosoftIcon /> },
  { id: "github", label: "GitHub", icon: <GitHubIcon /> },
];

export function AdminLoginForm({
  siteName,
  callbackUrl,
  forbidden,
}: {
  siteName: string;
  callbackUrl: string;
  forbidden: boolean;
}) {
  const [mode, setMode] = useState<Mode>("password");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [caps, setCaps] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [oauth, setOauth] = useState<Provider | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const emailRef = useRef<HTMLInputElement>(null);
  const id = useId();

  useEffect(() => emailRef.current?.focus(), [mode, sent]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = window.setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => window.clearTimeout(t);
  }, [cooldown]);

  // If the user comes back with the Back button, clear the provider spinner.
  useEffect(() => {
    const reset = () => setOauth(null);
    window.addEventListener("pageshow", reset);
    return () => window.removeEventListener("pageshow", reset);
  }, []);

  function switchMode(next: Mode) {
    setMode(next);
    setError("");
    setSent(false);
  }

  async function handleOAuth(provider: Provider) {
    if (loading || oauth) return;
    setError("");
    setOauth(provider);
    try {
      await signIn(provider, { redirectTo: callbackUrl });
    } catch {
      setError(
        "Couldn't reach the server. Check your connection and try again.",
      );
      setOauth(null);
    }
  }

  async function handlePassword(e: React.FormEvent) {
    e.preventDefault();
    if (loading || oauth) return;
    setError("");
    setLoading(true);
    try {
      const result = await signIn("credentials", {
        email: email.trim(),
        password,
        redirect: false,
      });
      if (result?.error) {
        // Same message for "no such user" and "wrong password" on purpose.
        setError("Invalid email or password.");
        setPassword("");
        setLoading(false);
        return;
      }
      window.location.href = callbackUrl;
    } catch {
      setError(
        "Couldn't reach the server. Check your connection and try again.",
      );
      setLoading(false);
    }
  }

  async function sendLink(e?: React.FormEvent) {
    e?.preventDefault();
    if (loading || oauth) return;
    setError("");
    setLoading(true);
    try {
      const result = await signIn("nodemailer", {
        email: email.trim(),
        redirect: false,
        redirectTo: callbackUrl,
      });
      if (result?.error) setError("Could not send the sign-in link.");
      else {
        setSent(true);
        setCooldown(RESEND_SECONDS);
      }
    } catch {
      setError(
        "Couldn't reach the server. Check your connection and try again.",
      );
    }
    setLoading(false);
  }

  const emailId = `${id}-email`;
  const passId = `${id}-pass`;
  const busy = loading || oauth !== null;

  return (
    <main className="al">
      {/* ---------- brand panel ---------- */}
      <section className="al-brand">
        <div className="al-rings" aria-hidden="true">
          <i />
          <i />
          <i />
        </div>

        <Link href="/" className="al-logo" aria-label={`${siteName} home`}>
          <Emblem className="al-emb" />
          <span>{siteName}</span>
        </Link>

        <div className="al-pitch">
          <h2>The newsroom, in one place.</h2>
          <p>
            Write, review and publish stories for readers across Ethiopia and
            the world.
          </p>
          <ul>
            <li>
              <ShieldCheck size={16} /> Secure staff-only access
            </li>
            <li>
              <KeyRound size={16} /> Google, password or one-time email link
            </li>
          </ul>
        </div>

        <small className="al-motto">TRUTH · INSIGHT · IMPACT</small>
      </section>

      {/* ---------- form ---------- */}
      <section className="al-side">
        <div className="al-card">
          <p className="al-eyebrow">{siteName} Admin</p>
          <h1>Staff sign-in</h1>
          <p className="al-sub">Use your newsroom account to continue.</p>

          {forbidden && (
            <div className="al-warn" role="alert">
              <AlertCircle size={18} />
              <div>
                This account doesn&apos;t have admin access.
                <button
                  type="button"
                  onClick={() => signOut({ redirectTo: "/admin-login" })}
                >
                  Sign out and use a different account
                </button>
              </div>
            </div>
          )}

          <div className="al-oauth">
            {PROVIDERS.map((p) => (
              <button
                key={p.id}
                type="button"
                className="al-prov"
                disabled={busy}
                onClick={() => handleOAuth(p.id)}
              >
                {oauth === p.id ? (
                  <span className="al-spin" aria-hidden="true" />
                ) : (
                  p.icon
                )}
                Continue with {p.label}
              </button>
            ))}
          </div>
          <div className="al-or">
            <span>or use email</span>
          </div>

          <div
            className="al-tabs"
            data-mode={mode}
            role="group"
            aria-label="Sign-in method"
          >
            <button
              type="button"
              aria-pressed={mode === "password"}
              onClick={() => switchMode("password")}
            >
              <Lock size={15} /> Password
            </button>
            <button
              type="button"
              aria-pressed={mode === "link"}
              onClick={() => switchMode("link")}
            >
              <Mail size={15} /> Email link
            </button>
          </div>

          {mode === "password" && (
            <form
              key="pw"
              onSubmit={handlePassword}
              className="al-form"
              aria-busy={loading}
            >
              <label htmlFor={emailId}>Email</label>
              <div className="al-field">
                <Mail size={17} />
                <input
                  ref={emailRef}
                  id={emailId}
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@newsroom.com"
                  autoComplete="email"
                  inputMode="email"
                  autoCapitalize="none"
                  spellCheck={false}
                />
              </div>

              <label htmlFor={passId}>Password</label>
              <div className="al-field">
                <Lock size={17} />
                <input
                  id={passId}
                  type={show ? "text" : "password"}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  onKeyUp={(e) => setCaps(e.getModifierState("CapsLock"))}
                  onKeyDown={(e) => setCaps(e.getModifierState("CapsLock"))}
                  onBlur={() => setCaps(false)}
                  placeholder="Your password"
                  autoComplete="current-password"
                />
                <button
                  type="button"
                  className="al-eye"
                  onClick={() => setShow(!show)}
                  aria-label={show ? "Hide password" : "Show password"}
                  aria-pressed={show}
                >
                  {show ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
              {caps && <p className="al-hint">Caps Lock is on.</p>}

              {error && (
                <p className="al-err" role="alert">
                  <AlertCircle size={15} /> {error}
                </p>
              )}

              <button type="submit" disabled={busy} className="al-go">
                {loading ? (
                  <span className="al-spin" aria-hidden="true" />
                ) : (
                  <>
                    Sign in <ArrowRight size={17} />
                  </>
                )}
                <span className="al-sr">{loading ? "Signing in…" : ""}</span>
              </button>
            </form>
          )}

          {mode === "link" && !sent && (
            <form
              key="link"
              onSubmit={sendLink}
              className="al-form"
              aria-busy={loading}
            >
              <label htmlFor={emailId}>Email</label>
              <div className="al-field">
                <Mail size={17} />
                <input
                  ref={emailRef}
                  id={emailId}
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@newsroom.com"
                  autoComplete="email"
                  inputMode="email"
                  autoCapitalize="none"
                  spellCheck={false}
                />
              </div>
              <p className="al-note">
                We&apos;ll email you a link that signs you in — no password
                needed.
              </p>
              {error && (
                <p className="al-err" role="alert">
                  <AlertCircle size={15} /> {error}
                </p>
              )}
              <button type="submit" disabled={busy} className="al-go">
                {loading ? (
                  <span className="al-spin" aria-hidden="true" />
                ) : (
                  <>
                    Send sign-in link <ArrowRight size={17} />
                  </>
                )}
                <span className="al-sr">{loading ? "Sending…" : ""}</span>
              </button>
            </form>
          )}

          {mode === "link" && sent && (
            <div className="al-sent" role="status" aria-live="polite">
              <span className="al-tick">
                <Check size={26} />
              </span>
              <h2>Check your email</h2>
              <p>
                If <b>{email.trim()}</b> belongs to a staff account, a sign-in
                link is on its way. Open it on this device.
              </p>
              <div className="al-sentbtns">
                <button
                  type="button"
                  className="al-ghost"
                  disabled={cooldown > 0 || busy}
                  onClick={() => sendLink()}
                >
                  {cooldown > 0 ? `Resend in ${cooldown}s` : "Resend link"}
                </button>
                <button
                  type="button"
                  className="al-ghost"
                  onClick={() => {
                    setSent(false);
                    setError("");
                  }}
                >
                  Use a different email
                </button>
              </div>
            </div>
          )}

          <Link href="/" className="al-back">
            <ArrowLeft size={15} /> Back to {siteName}
          </Link>
        </div>
      </section>
    </main>
  );
}
