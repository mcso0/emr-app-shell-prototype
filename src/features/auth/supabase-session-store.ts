"use client";

import type { AuthChangeEvent, Session, User } from "@supabase/supabase-js";
import { create } from "zustand";
import { getBrowserSupabaseClient } from "@/lib/supabase/client";

export type SupabaseAuthSession = {
  provider: "supabase";
  id: string;
  userId: string;
  email: string | null;
  role: "supabase";
  roleLabel: string;
  storageMode: "cookie";
  issuedAt: string;
};

type SupabaseSessionStore = {
  hydrated: boolean;
  session: SupabaseAuthSession | null;
};

/** One verified session for the whole page, so every reader agrees on the user. */
export const useSupabaseSessionStore = create<SupabaseSessionStore>()(() => ({
  hydrated: false,
  session: null,
}));

// A newer check, sign-in or sign-out makes older answers void.
let epoch = 0;
let checking = false;
let eventUserId: string | null = null;
let listening = false;

function createSupabaseAuthSession(user: User): SupabaseAuthSession {
  return {
    provider: "supabase",
    id: `supabase-session-${user.id}`,
    userId: user.id,
    email: user.email ?? null,
    role: "supabase",
    roleLabel: user.email ?? "Supabase 사용자",
    storageMode: "cookie",
    issuedAt: new Date().toISOString(),
  };
}

/** Publish a user confirmed by Supabase Auth, or `null` once signed out. */
export function publishSupabaseUser(user: User): SupabaseAuthSession;
export function publishSupabaseUser(user: User | null): SupabaseAuthSession | null;
export function publishSupabaseUser(user: User | null) {
  epoch += 1;
  checking = false;
  eventUserId = null;
  const current = useSupabaseSessionStore.getState().session;
  // The same user keeps the same object, so screens do not read again.
  const session = !user
    ? null
    : current?.userId === user.id && current.email === (user.email ?? null)
      ? current
      : createSupabaseAuthSession(user);
  useSupabaseSessionStore.setState({ hydrated: true, session });
  return session;
}

/** Only an answer from Supabase Auth ends a session; an outage or a busy lock does not. */
function isSignedOutError(error: { status?: number }) {
  return error.status !== undefined && error.status >= 400 && error.status < 500 && error.status !== 429;
}

export const isSupabaseSessionChecking = () => checking;

async function verifySupabaseUser() {
  const client = getBrowserSupabaseClient();
  if (!client) {
    publishSupabaseUser(null);
    return;
  }

  const run = ++epoch;
  checking = true;
  eventUserId = null;
  // Without a session, screens wait for this answer instead of an older one.
  if (!useSupabaseSessionStore.getState().session) {
    useSupabaseSessionStore.setState({ hydrated: false });
  }
  let user: User | null = null;
  let unanswered = false;
  try {
    const { data, error } = await client.auth.getUser();
    user = error ? null : data.user;
    unanswered = error !== null && !isSignedOutError(error);
  } catch {
    unanswered = true;
  }
  if (run !== epoch) return;
  // A user already verified on this page stays; an unverified one counts as signed out.
  if (unanswered && useSupabaseSessionStore.getState().session) {
    checking = false;
    return;
  }
  // The browser changed users while this check was running.
  if (user && eventUserId && eventUserId !== user.id) {
    void verifySupabaseUser();
    return;
  }
  publishSupabaseUser(user);
}

function handleAuthChange(event: AuthChangeEvent, next: Session | null) {
  if (event === "INITIAL_SESSION") return;
  if (event === "SIGNED_OUT") {
    publishSupabaseUser(null);
    return;
  }
  if (!next) return;

  const current = useSupabaseSessionStore.getState().session;
  const sameUser = current?.userId === next.user.id;
  if (sameUser && event !== "USER_UPDATED") return;
  // Another user signed in on this browser: drop the previous user's screens now.
  if (current && !sameUser) {
    epoch += 1;
    checking = false;
    useSupabaseSessionStore.setState({ hydrated: false, session: null });
  }
  if (checking) {
    eventUserId = next.user.id;
    return;
  }
  // Auth calls inside this callback would wait on the lock that it holds.
  const scheduled = epoch;
  setTimeout(() => {
    if (scheduled === epoch) void verifySupabaseUser();
  }, 0);
}

/**
 * Verify the cookie user once per page. Later changes arrive as auth events.
 * `recheck` also verifies a known user in the background, because a sign-out done
 * by the server (password change) sends no event to other tabs.
 */
export function hydrateSupabaseSession({ recheck = false }: { recheck?: boolean } = {}) {
  if (!listening) {
    const client = getBrowserSupabaseClient();
    if (client) {
      listening = true;
      client.auth.onAuthStateChange(handleAuthChange);
    }
  }
  if (checking || (!recheck && useSupabaseSessionStore.getState().session)) return;
  void verifySupabaseUser();
}
