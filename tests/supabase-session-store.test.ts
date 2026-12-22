import { beforeEach, expect, test, vi } from "vitest";

type Listener = (event: string, session: { user: { id: string } } | null) => void;
type UserAnswer = { data: { user: { id: string; email: string } | null }; error: unknown };
const auth = vi.hoisted(() => ({
  listener: undefined as unknown as Listener,
  subscriptions: 0,
  answers: [] as Array<{ resolve: (answer: UserAnswer) => void; reject: (error: Error) => void }>,
}));
vi.mock("@/lib/supabase/client", () => ({
  getBrowserSupabaseClient: () => ({
    auth: {
      getUser: () => new Promise<UserAnswer>((resolve, reject) => auth.answers.push({ resolve, reject })),
      onAuthStateChange: (listener: Listener) => { auth.subscriptions += 1; auth.listener = listener; },
    },
  }),
}));

const user = (id: string, email = `${id}@example.test`) => ({ id, email });
const found = (id: string, email?: string): UserAnswer => ({ data: { user: user(id, email) }, error: null });
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
let store: typeof import("../src/features/auth/supabase-session-store");
const state = () => store.useSupabaseSessionStore.getState();

beforeEach(async () => {
  auth.answers = [];
  auth.subscriptions = 0;
  vi.resetModules();
  store = await import("../src/features/auth/supabase-session-store");
});
async function signedIn(id: string) {
  store.hydrateSupabaseSession();
  auth.answers[0].resolve(found(id));
  await flush();
}

test("every reader on a page shares one user check", async () => {
  store.hydrateSupabaseSession();
  store.hydrateSupabaseSession();
  expect(auth.answers).toHaveLength(1);
  // Client start-up announces the same cookie user while the check runs.
  auth.listener("SIGNED_IN", { user: user("a") });
  auth.answers[0].resolve(found("a"));
  await flush();
  const { session } = state();
  expect(session?.userId).toBe("a");
  store.hydrateSupabaseSession();
  auth.listener("SIGNED_IN", { user: user("a") });
  auth.listener("TOKEN_REFRESHED", { user: user("a") });
  await flush();
  expect(auth.answers).toHaveLength(1);
  expect(auth.subscriptions).toBe(1);
  expect(state().session).toBe(session);
});

test("another user drops the previous user at once and is verified before use", async () => {
  await signedIn("a");
  auth.listener("SIGNED_IN", { user: user("b") });
  expect(state()).toEqual({ hydrated: false, session: null });
  await flush();
  auth.answers[1].resolve(found("b"));
  await flush();
  expect(state().session?.userId).toBe("b");
});

test("sign-out clears the user and voids a running check", async () => {
  store.hydrateSupabaseSession();
  auth.listener("SIGNED_OUT", null);
  auth.answers[0].resolve(found("a"));
  await flush();
  expect(state()).toEqual({ hydrated: true, session: null });
});

test("a user change during the check is never answered with the old user", async () => {
  store.hydrateSupabaseSession();
  auth.listener("SIGNED_IN", { user: user("b") });
  auth.answers[0].resolve(found("a"));
  await flush();
  expect(state()).toEqual({ hydrated: false, session: null });
  auth.answers[1].resolve(found("b"));
  await flush();
  expect(state().session?.userId).toBe("b");
});

test("a direct sign-in publishes its user without another check", async () => {
  auth.listener = () => {};
  store.hydrateSupabaseSession();
  auth.answers[0].resolve({ data: { user: null }, error: new Error("no session") });
  await flush();
  auth.listener("SIGNED_IN", { user: user("a") });
  store.publishSupabaseUser(user("a") as never);
  await flush();
  expect(auth.answers).toHaveLength(1);
  expect(state().session?.userId).toBe("a");
});

test("a failed check counts as signed out and the next screen checks again", async () => {
  store.hydrateSupabaseSession();
  auth.answers[0].reject(new Error("offline"));
  await flush();
  expect(state()).toEqual({ hydrated: true, session: null });
  store.hydrateSupabaseSession();
  expect(auth.answers).toHaveLength(2);
  // The old answer must not send the new screen to the login page.
  expect(state().hydrated).toBe(false);
  expect(store.isSupabaseSessionChecking()).toBe(true);
});

test("a new workspace entry notices a sign-out that sent no event", async () => {
  await signedIn("a");
  const { session } = state();
  store.hydrateSupabaseSession({ recheck: true });
  expect(state()).toEqual({ hydrated: true, session });
  auth.answers[1].resolve({ data: { user: null }, error: { status: 400 } });
  await flush();
  expect(state()).toEqual({ hydrated: true, session: null });
});

test("an outage during a background check keeps the verified user", async () => {
  await signedIn("a");
  const { session } = state();
  store.hydrateSupabaseSession({ recheck: true });
  auth.answers[1].resolve({ data: { user: null }, error: { status: 503 } });
  await flush();
  store.hydrateSupabaseSession({ recheck: true });
  auth.answers[2].reject(new Error("lock stolen"));
  await flush();
  expect(state().session).toBe(session);
  expect(store.isSupabaseSessionChecking()).toBe(false);
});

test("another user drops the previous user even while that user is checked again", async () => {
  await signedIn("a");
  store.hydrateSupabaseSession({ recheck: true });
  auth.listener("SIGNED_IN", { user: user("b") });
  expect(state()).toEqual({ hydrated: false, session: null });
  await flush();
  auth.answers[1].resolve(found("a"));
  await flush();
  expect(state().session).toBeNull();
  auth.answers[2].resolve(found("b"));
  await flush();
  expect(state().session?.userId).toBe("b");
});

test("an email change is read again while the user stays on screen", async () => {
  await signedIn("a");
  auth.listener("USER_UPDATED", { user: user("a") });
  await flush();
  expect(state().session?.email).toBe("a@example.test");
  auth.answers[1].resolve(found("a", "new@example.test"));
  await flush();
  expect(state().session?.email).toBe("new@example.test");
});
