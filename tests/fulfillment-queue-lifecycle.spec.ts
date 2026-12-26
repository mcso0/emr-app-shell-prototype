import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { test } from "@playwright/test";
import ts from "typescript";

// Execute the real hook callbacks and effects with controlled network completion.
const source = readFileSync("src/features/lab-imaging/module.tsx", "utf8");
const ast = ts.createSourceFile("module.tsx", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const names = new Set(["fulfillmentQueueCache", "fulfillmentQueueRequests", "fulfillmentQueueListeners", "emptyFulfillmentQueueSnapshot", "getFulfillmentQueueCacheKey", "setCachedFulfillmentQueue", "getSavedWorkItem", "useFulfillmentQueue", "updateOrderSetStatus"]);
const extracted = ast.statements.filter(node => ts.isFunctionDeclaration(node) ? names.has(node.name?.text ?? "") : ts.isVariableStatement(node) && node.declarationList.declarations.some(declaration => names.has(declaration.name.getText(ast)))).map(node => node.getText(ast)).join("\n");
const script = ts.transpileModule(extracted + "\nexports.useQueue = useFulfillmentQueue; exports.updateSet = updateOrderSetStatus; exports.cache = fulfillmentQueueCache; exports.pending = fulfillmentQueueRequests; exports.listeners = fulfillmentQueueListeners; exports;", { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
type Snapshot = { workItems: { id: string; [key: string]: unknown }[]; status?: string };
function harness() {
  let workspace = "synthetic-a";
  let visible = true;
  let effects: (() => (() => void) | void)[] = [];
  let state: { snapshot: Snapshot; status: string };
  const toasts: string[] = [];
  const writes: { body: Record<string, unknown>; finish: (status: number, body: unknown) => void }[] = [];
  const reads: { url: string; signal: AbortSignal; finish: (status: number, body: unknown) => void }[] = [];
  const bindings = {
    exports: {}, AbortController, crypto, markLocalWorkChange: () => {},
    toast: { error: (message: string) => toasts.push(message), warning: (message: string) => toasts.push(message) },
    window: { addEventListener: () => {}, removeEventListener: () => {}, setInterval: () => 0, clearInterval: () => {} },
    useWorkspaceIdFromPath: () => workspace,
    useModuleSidePanel: () => ({ visible }),
    useRef: (current: unknown) => ({ current }),
    useState: (init: () => typeof state) => { state = init(); const owner = { value: state }; return [owner.value, (next: typeof state | ((old: typeof state) => typeof state)) => { owner.value = typeof next === "function" ? next(owner.value) : next; state = owner.value; }]; },
    useCallback: (callback: unknown) => callback,
    useEffect: (effect: () => (() => void) | void) => effects.push(effect),
    fetch: (url: string, options: { signal: AbortSignal; method?: string; body?: string }) => new Promise(resolve => options.method === "PATCH"
      ? writes.push({ body: JSON.parse(options.body!), finish: (status, body) => resolve({ status, ok: status === 200, json: async () => body }) })
      : reads.push({ url, signal: options.signal, finish: (status, body) => resolve({ status, ok: status === 200, json: async () => body }) })),
  };
  const api = runInNewContext(script, bindings);
  return {
    reads, writes, toasts, api, get state() { return state; },
    mount: (options: { workspace?: string; visible?: boolean; date?: string; queue?: string; workItemId?: string; enabled?: boolean } = {}) => {
      workspace = options.workspace ?? "synthetic-a"; visible = options.visible ?? true; effects = [];
      const hook = api.useQueue(options.queue ?? "lab", options.date ?? "2026-10-11", options);
      const cleanups = effects.map(effect => effect());
      return { ...hook, dispose: () => cleanups.forEach(cleanup => cleanup?.()) };
    },
    /** Mounts another consumer whose state already holds the cached queue. */
    mountLoaded: () => {
      const snapshot = api.cache.values().next().value as Snapshot;
      const original = bindings.useState;
      const context = bindings as { useState: unknown };
      context.useState = (init: () => typeof state) => original(() => ({ ...init(), snapshot, status: "ready" }));
      effects = [];
      const hook = api.useQueue("lab", "2026-10-11", {});
      context.useState = original;
      const cleanups = effects.map(effect => effect());
      return { ...hook, dispose: () => cleanups.forEach(cleanup => cleanup?.()) };
    },
    settle: async () => { await new Promise(resolve => setTimeout(resolve, 0)); },
  };
}

test("same workspace/date/type consumers share a read until the last consumer leaves", async () => {
  const h = harness(); const a = h.mount(); const b = h.mount();
  assert.equal(h.reads.length, 1);
  a.dispose(); assert.equal(h.reads[0].signal.aborted, false);
  b.dispose(); assert.equal(h.reads[0].signal.aborted, true);
  h.reads[0].finish(200, { ok: true, workItems: [{ id: "stale" }] }); await h.settle();
  assert.equal(h.api.cache.size, 0); assert.equal(h.api.pending.size, 0); assert.equal(h.api.listeners.size, 0);
});

test("workspace, date, queue and selected item never share reads; hidden panels do not fetch", () => {
  const h = harness();
  const owners = [h.mount(), h.mount({ workspace: "synthetic-b" }), h.mount({ date: "2026-10-10" }), h.mount({ queue: "imaging" }), h.mount({ workItemId: "selected-item" }), h.mount({ visible: false }), h.mount({ enabled: false })];
  assert.equal(h.reads.length, 5);
  assert.ok(h.reads[4].url.includes("workItemId=selected-item"));
  owners.forEach(owner => owner.dispose()); assert.ok(h.reads.every(read => read.signal.aborted));
});

test("refresh supersedes a pre-mutation read and ignores its late result", async () => {
  const h = harness(); const owner = h.mount(); const refresh = owner.refresh();
  assert.equal(h.reads.length, 2); assert.equal(h.reads[0].signal.aborted, true);
  h.reads[1].finish(200, { ok: true, workItems: [{ id: "updated" }] }); await refresh;
  h.reads[0].finish(200, { ok: true, workItems: [{ id: "stale" }] }); await h.settle();
  assert.equal(h.state.snapshot.workItems[0].id, "updated"); owner.dispose();
});

test("permission denial drops previously cached rows, and final cleanup evicts completed data", async () => {
  const h = harness(); const owner = h.mount();
  h.reads[0].finish(200, { ok: true, workItems: [{ id: "previous" }] }); await h.settle();
  assert.equal(h.api.cache.size, 1);
  const refresh = owner.refresh(); h.reads[1].finish(403, {}); await refresh;
  assert.equal(h.state.status, "permission_denied"); assert.equal(h.state.snapshot.workItems.length, 0);
  owner.dispose(); assert.equal(h.api.cache.size, 0);
});

const waiting = { id: "exam", queueType: "lab", status: "requested", rowRevision: 1, assignedToUserId: null, canManage: true, patientName: "합성 환자" };
const claimed = { id: "exam", queueType: "lab", status: "in_progress", rowRevision: 2, assignedToUserId: "me", assignedToDisplayName: "합성 담당자", canManage: true };
/** A queue that has loaded one waiting order, as the screen sees it on its next render. */
async function loadedQueue(workItems: unknown[] = [waiting]) {
  const h = harness(); const first = h.mount();
  h.reads[0].finish(200, { ok: true, workItems }); await h.settle();
  // The stubbed state does not re-render, so give the hook the loaded rows as a render would.
  const owner = h.mountLoaded();
  return { h, owner, dispose: () => { first.dispose(); owner.dispose(); } };
}

test("a saved status change shows before the queue read that follows it answers", async () => {
  const { h, owner, dispose } = await loadedQueue();
  const before = h.reads.length;
  let settled: boolean | undefined;
  void owner.updateStatus("exam", ["claim"]).then((value: boolean) => { settled = value; });
  assert.equal(h.writes[0].body.queueType, "lab");
  h.writes[0].finish(200, { ok: true, workItems: [claimed] }); await h.settle();
  assert.equal(settled, true);
  assert.equal(h.reads.length, before + 1, "the queue is still read once behind the saved row");
  const row = h.api.cache.values().next().value.workItems[0];
  assert.equal(row.status, "in_progress"); assert.equal(row.rowRevision, 2);
  assert.equal(row.assignedToDisplayName, "합성 담당자"); assert.equal(row.patientName, "합성 환자");
  h.reads.at(-1)!.finish(200, { ok: true, workItems: [{ ...claimed, status: "paused", rowRevision: 3 }] }); await h.settle();
  assert.equal(h.api.cache.values().next().value.workItems[0].status, "paused", "the read has the last word");
  dispose();
});

for (const [name, status, reply] of [
  ["a refused change", 409, { ok: false, denialReason: "invalid_transition" }],
  ["a reply without the new assignee's name", 200, { ok: true, workItems: [{ ...claimed, assignedToDisplayName: undefined }] }],
  ["a reply without the management right", 200, { ok: true, workItems: [{ ...claimed, canManage: undefined }] }],
] as const) test(`${name} waits for the queue read and never shows a guessed row`, async () => {
  const { h, owner, dispose } = await loadedQueue();
  let settled: boolean | undefined;
  void owner.updateStatus("exam", ["claim"]).then((value: boolean) => { settled = value; });
  h.writes[0].finish(status, reply); await h.settle();
  assert.equal(settled, undefined);
  assert.equal(h.api.cache.values().next().value.workItems[0].status, "requested");
  h.reads.at(-1)!.finish(200, { ok: true, workItems: [waiting] }); await h.settle();
  assert.equal(settled, status === 200);
  dispose();
});

test("a saved row never replaces a newer one the queue already read", async () => {
  const { h, owner, dispose } = await loadedQueue([{ ...claimed, status: "completed", rowRevision: 5 }]);
  void owner.applySaved([{ id: "exam", status: "in_progress", rowRevision: 2 }]); await h.settle();
  assert.equal(h.api.cache.values().next().value.workItems[0].status, "completed");
  dispose();
});

test("a queue read from before the change cannot overwrite the saved row", async () => {
  const { h, owner, dispose } = await loadedQueue();
  void owner.refresh(); const older = h.reads.at(-1)!;
  void owner.updateStatus("exam", ["claim"]);
  h.writes[0].finish(200, { ok: true, workItems: [claimed] }); await h.settle();
  assert.equal(older.signal.aborted, true);
  older.finish(200, { ok: true, workItems: [waiting] }); await h.settle();
  assert.equal(h.api.cache.values().next().value.workItems[0].status, "in_progress");
  dispose();
});

test("a change that finishes after the screen left its date starts no read for it", async () => {
  const { h, owner, dispose } = await loadedQueue();
  void owner.updateStatus("exam", ["claim"]);
  dispose();
  const before = h.reads.length, state = h.state;
  h.writes[0].finish(200, { ok: true, workItems: [claimed] }); await h.settle();
  assert.equal(h.reads.length, before); assert.equal(h.state, state);
});

for (const failed of [false, true]) test(`an order set shows its saved orders together${failed ? " and reads the one that failed" : ""}`, async () => {
  const second = { ...waiting, id: "exam-2" };
  const { h, owner, dispose } = await loadedQueue([waiting, second]);
  const before = h.reads.length;
  let settled = false;
  void h.api.updateSet(owner, [waiting, second], ["claim"]).then(() => { settled = true; });
  const statuses = () => h.api.cache.values().next().value.workItems.map((item: { status: string }) => item.status);
  h.writes[0].finish(200, { ok: true, workItems: [claimed] }); await h.settle();
  assert.deepEqual([...statuses()], ["requested", "requested"], "nothing shows until the last order answers");
  h.writes[1].finish(failed ? 409 : 200, failed ? { ok: false, denialReason: "invalid_transition" } : { ok: true, workItems: [{ ...claimed, id: "exam-2" }] });
  await h.settle();
  assert.deepEqual([...statuses()], ["in_progress", failed ? "requested" : "in_progress"]);
  assert.equal(h.reads.length, before + 1, "the set reads the queue once");
  assert.equal(settled, !failed);
  h.reads.at(-1)!.finish(200, { ok: true, workItems: [claimed, { ...second, status: failed ? "cancelled" : "in_progress", rowRevision: 2 }] }); await h.settle();
  assert.equal(settled, true); assert.equal(h.toasts.length, failed ? 1 : 0);
  dispose();
});
