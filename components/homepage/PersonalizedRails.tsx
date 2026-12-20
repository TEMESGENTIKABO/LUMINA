"use client";

import "./home-next.css";
import { useEffect, useState } from "react";
import { ContinueReadingRail } from "./ContinueReadingRail";
import { ForYouRail } from "./ForYouRail";
import type { Article } from "@/content/types/Article";

// The project you uploaded has /api/home/personalized and no by-ids route.
// If your routes live elsewhere, change these two constants.
const PERSONALIZED_URL = "/api/home/personalized";
const BY_IDS_URL = "/api/articles/by-ids";

const HISTORY_KEY = "reading-history";
const HISTORY_MAX = 6;

type HistoryEntry = {
  id?: string;
  slug?: string;
  category?: string;
  title?: string;
  image?: string;
  dek?: string;
  locale?: string;
  ts?: number;
};

type ServerData = { forYou: Article[]; history: Article[] };

type RailsState =
  | { status: "loading" }
  | { status: "ready"; forYou: Article[]; history: Article[] };

export function PersonalizedRails({ locale }: { locale: string }) {
  const [state, setState] = useState<RailsState>({ status: "loading" });

  useEffect(() => {
    const ctrl = new AbortController();
    const { signal } = ctrl;

    // Both requests run at the same time, so one slow call does not delay the other.
    Promise.all([
      loadServer(signal),
      hydrateLocal(readLocalHistory(locale), locale, signal),
    ]).then(([server, local]) => {
      if (signal.aborted) return;
      const history = mergeHistory(server.history, local);
      const shown = new Set(history.map((a) => a.slug));
      setState({
        status: "ready",
        history,
        // A story in Continue Reading should not repeat in For You.
        forYou: server.forYou.filter((a) => !shown.has(a.slug)),
      });
    });

    return () => ctrl.abort();
  }, [locale]);

  if (state.status !== "ready") return null;
  if (state.forYou.length === 0 && state.history.length === 0) return null;

  return (
    <div className="hn-fade">
      {state.history.length > 0 && (
        <ContinueReadingRail articles={state.history} locale={locale} />
      )}
      {state.forYou.length > 0 && (
        <ForYouRail articles={state.forYou} locale={locale} />
      )}
    </div>
  );
}

/* ---------------- server data (signed-in readers) ---------------- */

async function loadServer(signal: AbortSignal): Promise<ServerData> {
  const empty: ServerData = { forYou: [], history: [] };
  try {
    const res = await fetch(PERSONALIZED_URL, {
      credentials: "include",
      signal,
    });
    if (!res.ok) return empty;
    const json = await res.json();
    return {
      forYou: Array.isArray(json?.forYou) ? json.forYou : [],
      history: Array.isArray(json?.history) ? json.history : [],
    };
  } catch {
    return empty;
  }
}

/* ---------------- local data (this browser) ---------------- */

function readLocalHistory(locale: string): HistoryEntry[] {
  try {
    const raw = window.localStorage.getItem(HISTORY_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];

    const seen = new Set<string>();
    return (parsed as HistoryEntry[])
      .filter((e) => e && typeof e === "object" && (e.slug || e.id))
      .filter((e) => !e.locale || e.locale === locale)
      .sort((a, b) => (b.ts ?? 0) - (a.ts ?? 0)) // newest first
      .filter((e) => {
        const key = (e.slug ?? e.id) as string;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .slice(0, HISTORY_MAX);
  } catch {
    return [];
  }
}

/**
 * A saved entry only holds title, image, dek and category. The story cards
 * expect a full Article (title_en, heroImageUrl, ...), so entries are converted
 * here instead of being cast.
 */
function entryToArticle(e: HistoryEntry): Article | null {
  if (!e.slug || !e.title) return null;
  return {
    slug: e.slug,
    category: e.category ?? "",
    title_en: e.title,
    dek_en: e.dek ?? "",
    heroImageUrl: e.image ?? "",
  } as unknown as Article;
}

async function hydrateLocal(
  entries: HistoryEntry[],
  locale: string,
  signal: AbortSignal,
): Promise<Article[]> {
  if (entries.length === 0) return [];

  const byId = new Map<string, Article>();

  // Ask the server for full records only when some saved entries are incomplete.
  const incompleteIds = entries
    .filter((e) => !entryToArticle(e))
    .map((e) => e.id)
    .filter((id): id is string => Boolean(id));

  if (incompleteIds.length > 0) {
    try {
      const res = await fetch(
        `${BY_IDS_URL}?ids=${encodeURIComponent(incompleteIds.join(","))}&locale=${locale}`,
        { credentials: "include", signal },
      );
      if (res.ok) {
        const json = (await res.json()) as { articles?: Article[] };
        for (const article of json.articles ?? []) {
          const id = (article as Article & { id?: string }).id;
          if (id) byId.set(id, article);
        }
      }
    } catch {
      // Missing route or offline: fall back to whatever the entry stored.
    }
  }

  return entries
    .map((e) => (e.id ? byId.get(e.id) : undefined) ?? entryToArticle(e))
    .filter((a): a is Article => Boolean(a));
}

/* ---------------- merge ---------------- */

function mergeHistory(fromServer: Article[], fromLocal: Article[]): Article[] {
  const seen = new Set<string>();
  const merged: Article[] = [];
  for (const a of [...fromServer, ...fromLocal]) {
    if (!a?.slug || seen.has(a.slug)) continue;
    seen.add(a.slug);
    merged.push(a);
  }
  return merged.slice(0, HISTORY_MAX);
}
