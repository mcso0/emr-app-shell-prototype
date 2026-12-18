import type { FulfillmentWorkItem } from "@/features/fulfillment/server-fulfillment-work-item-core";
import type { LabResultRow } from "@/types/emr-domain";
import { createPhase2Fixture } from "./components/lab-result-phase2.stories.fixture";
import { evaluateLabProfileValue, type LabProfileRule } from "./result-profile-contract";
import { parsePersistedLabResult } from "./persisted-result-contract";
import { parseLabProfileConfiguration } from "./server-result-profile-core";

export type LabWorkspaceScenario = "ready" | "readonly" | "queue-error" | "queue-denied" | "empty" | "entries-error" | "row-save-error" | "overall-save-error" | "numeric-no-interval" | "assigned-request" | "external-request" | "rerequest" | "order-set" | "order-set-request" | "order-set-change";
const workItemId = "97000000-0000-4000-8000-000000000001";
const pendingWorkItemId = "97000000-0000-4000-8000-000000000002";
const orderSetOrderId = "97000000-0000-4000-8004-0000000000a0";
const numeric: LabProfileRule = { testMasterKey: "synthetic-numeric", code: "SYN-N", resultValueKind: "numeric", unit: "synthetic-unit", decimalScale: 1, supported: true, numericMin: 0, numericMax: 100, referenceInterval: { low: 1, high: 5, lowInclusive: true, highInclusive: true }, displayRange: { low: 0, high: 20 }, codes: [], referenceStatus: "synthetic_functional_fixture", provenance: {}, allowedQualifiers: ["exact", "less_than", "greater_than"] };
const coded: LabProfileRule = { ...numeric, testMasterKey: "synthetic-coded", code: "SYN-C", resultValueKind: "coded", unit: null, decimalScale: null, numericMin: null, numericMax: null, referenceInterval: null, displayRange: null, codes: [{ code: "synthetic-clear", label: "합성 선택 A", judgment: "normal" }, { code: "synthetic-flag", label: "합성 선택 B", judgment: "abnormal" }], allowedQualifiers: undefined };
const text: LabProfileRule = { ...coded, testMasterKey: "synthetic-text", code: "SYN-T", resultValueKind: "text", codes: [] };

/** Coherent local queue and canonical result reads layered on the phase2 transport. */
export function createLabWorkspaceFixture(scenario: LabWorkspaceScenario) {
  const workspaceId = `storybook-lab-${crypto.randomUUID()}`;
  let queueHealthy = scenario !== "queue-error", entriesHealthy = scenario !== "entries-error";
  let failSave = scenario === "row-save-error";
  const writes: Array<Record<string, unknown>> = [];
  const lifecycle: Array<Record<string, unknown>> = [];
  const copied: string[] = [];
  let queueReads = 0, entryReads = 0, acknowledgements = 0;
  let held = false;
  const saveDelays = new Map<"rows" | "overall", Promise<void>>();
  function delaySave(kind: "rows" | "overall") {
    let release!: () => void;
    saveDelays.set(kind, new Promise(resolve => { release = resolve; }));
    return () => { saveDelays.delete(kind); release(); };
  }
  const hasTask = ["assigned-request", "external-request", "rerequest", "order-set-request"].includes(scenario);
  const instance = createPhase2Fixture(scenario === "readonly" ? "readonly" : scenario === "overall-save-error" ? "save-error" : "ready", { workspaceId, handleAdditionalRequest: async (url, method, body) => {
    const queuePath = `/api/workspaces/${workspaceId}/fulfillment/work-items`;
    const entriesPath = `/api/workspaces/${workspaceId}/lab-imaging/result-entries`;
    if (url.pathname === entriesPath && method === "POST") await saveDelays.get("rows");
    if (url.pathname.endsWith("/lab-imaging/result-phase2") && method === "PUT") await saveDelays.get("overall");
    if (url.pathname === queuePath && method === "GET") {
      queueReads++;
      if (url.searchParams.get("queueType") !== "lab") return Response.json({ ok: true, workItems: [], summary: { totalCount: 0 } });
      if (scenario === "queue-denied") return Response.json({ ok: false, denialReason: "permission_missing" }, { status: 403 });
      if (!queueHealthy) return Response.json({ ok: false }, { status: 503 });
      const patientId = url.searchParams.get("patientId");
      const date = url.searchParams.get("date");
      const items = scenario === "empty" || (date && date !== "2026-10-11") ? [] : workItems.filter(item => !patientId || item.patientId === patientId);
      return Response.json({ ok: true, workItems: structuredClone(items), summary: { totalCount: items.length } });
    }
    if (url.pathname.startsWith(`/api/workspaces/${workspaceId}/customer/`) || url.pathname.startsWith(`/api/workspaces/${workspaceId}/patient-vitals/`) || url.pathname === `/api/workspaces/${workspaceId}/vital-settings`) return Response.json({ ok: false, error: "permission_missing" }, { status: 403 });
    if (url.pathname === `/api/workspaces/${workspaceId}/fulfillment/instruction-review`) {
      if (method === "POST") { acknowledgements++; return Response.json({ ok: true }); }
      // The third order of the set was edited on the chart after the work started. The
      // second was edited earlier and this user already confirmed it.
      if (scenario === "order-set-change") return Response.json({ ok: true, reviews: (url.searchParams.get("taskIds") ?? "").split(",").map(taskId => {
        const edit = taskId === changedTaskId ? { sibling: setSiblings[1], version: "2", instruction: "검체: 혈청 → 전혈\n사유: 합성 검체 변경", createdAt: "2026-10-11T01:00:00Z" }
          : taskId === acknowledgedTaskId ? { sibling: setSiblings[0], version: "3", instruction: "검체: 혈장 → 혈청\n사유: 합성 확인한 변경", createdAt: "2026-10-11T00:30:00Z" } : null;
        return { taskId, requiresAcknowledgement: taskId === changedTaskId && acknowledgements === 0, previous: null, snapshots: [],
          current: edit ? { chartId: "97000000-0000-4000-8006-000000000001", scope: "clinical_lab", versions: { clinical_lab: 2 }, versionKey: edit.version.repeat(64),
            entries: [{ scope: "clinical_lab", kind: "clinical_edit", orderId: edit.sibling.orderId, revision: 2, instruction: edit.instruction,
              deleted: false, actorName: "합성 수의사", createdAt: edit.createdAt }] } : null };
      }) });
      return Response.json({ ok: true, reviews: [{ taskId: baseItem.taskId, requiresAcknowledgement: scenario === "rerequest" && acknowledgements === 0,
        current: { chartId: "97000000-0000-4000-8006-000000000001", scope: "clinical_lab", versions: { overall: 1 }, versionKey: "1".repeat(64),
          entries: [{ scope: "overall", revision: 1, instruction: "합성 검사 변경 지시", deleted: false, actorName: "합성 수의사", createdAt: "2026-10-11T00:00:00Z" }] }, previous: null, snapshots: [] }] });
    }
    if (held && ["POST", "PUT"].includes(method) && [entriesPath, `/api/workspaces/${workspaceId}/lab-imaging/result-phase2`].includes(url.pathname)) return Response.json({ ok: false, error: "order_work_on_hold" }, { status: 409 });
    if (url.pathname === `/api/workspaces/${workspaceId}/staff` && method === "GET") return Response.json({ ok: true, staff: [{ id: "user-tech", displayName: "합성 검사 담당" }] });
    const commandItem = workItems.find(item => url.pathname === `${queuePath}/${item.id}`);
    if (commandItem && method === "PATCH") {
      if (!body || body.expectedRevision !== commandItem.rowRevision || typeof body.commandId !== "string") throw new Error("Synthetic lifecycle revision mismatch");
      const action = String(body.action); const item = commandItem; lifecycle.push(structuredClone(body));
      const statuses: Record<string, FulfillmentWorkItem["status"]> = { start: "in_progress", resume: "in_progress", pause: "paused", complete: "completed", return: "returned", claim: "in_progress", assign: "requested", handoff: item.status, unassign: "requested" };
      if (!(action in statuses)) throw new Error("Unsupported synthetic lifecycle command");
      item.status = statuses[action]; item.rowRevision++;
      if (["claim", "start"].includes(action)) item.assignedToUserId = "user-tech";
      if (action === "unassign" || action === "return") item.assignedToUserId = null;
      if (action === "assign" || action === "handoff") item.assignedToUserId = String(body.assignedToUserId ?? "");
      return Response.json({ ok: true, workItems: structuredClone(workItems) });
    }
    const assigneeItem = workItems.find(item => url.pathname === `${queuePath}/${item.id}/assignees`);
    if (assigneeItem && method === "GET") return Response.json({ ok: true, workspaceId, workItemId: assigneeItem.id, assignees: [] });
    if (url.pathname === entriesPath && method === "GET") {
      entryReads++;
      const pendingItem = workItems.find(item => item.id === pendingWorkItemId)!;
      if (url.searchParams.get("workItemId") === pendingItem.id && url.searchParams.get("orderId") === pendingItem.orderId) return Response.json({ ok: true, savedResult: null });
      const sibling = setSiblings.find(item => item.workItemId === url.searchParams.get("workItemId") && item.orderId === url.searchParams.get("orderId"));
      if (sibling) return Response.json(siblingPayload(sibling));
      if (url.searchParams.get("workItemId") !== workItemId || url.searchParams.get("orderId") !== instance.result.orderId) throw new Error("Synthetic result selector mismatch");
      if (!entriesHealthy) return Response.json({ ok: false }, { status: 503 });
      return Response.json(payload());
    }
    const savedSibling = url.pathname === entriesPath && method === "POST" ? setSiblings.find(item => item.resultId === body?.resultId) : undefined;
    if (savedSibling) {
      if (!body || body.workItemId !== savedSibling.workItemId || body.orderId !== savedSibling.orderId || body.expectedEntryWriteRevision !== savedSibling.entryWriteRevision || !Array.isArray(body.rows)) throw new Error("Synthetic set row command identity/revision mismatch");
      writes.push(structuredClone(body));
      savedSibling.rows = savedSibling.rows.map(row => {
        const update = (body.rows as Array<Record<string, unknown>>).find(candidate => candidate.rowId === row.id);
        if (!update || !(update.value === null || typeof update.value === "string")) throw new Error("Synthetic set result row mismatch");
        return evaluated({ ...row, value: update.value === null ? undefined : update.value });
      });
      return Response.json({ ok: true, entryWriteRevision: ++savedSibling.entryWriteRevision });
    }
    const siblingPhase2 = url.pathname.endsWith("/lab-imaging/result-phase2") && method === "GET" ? setSiblings.find(item => item.resultId === url.searchParams.get("resultId")) : undefined;
    if (siblingPhase2) return Response.json({ ok: true, data: { resultId: siblingPhase2.resultId, orderId: siblingPhase2.orderId, overallFinding: "", overallRevision: 0, canEdit: true, events: [], attachments: [] } });
    if (url.pathname === entriesPath && method === "POST") {
      if (!body || body.resultId !== instance.result.id || body.workItemId !== workItemId || body.orderId !== instance.result.orderId || body.encounterId !== instance.result.encounterId || body.expectedEntryWriteRevision !== instance.result.entryWriteRevision || typeof body.requestId !== "string" || !Array.isArray(body.rows)) throw new Error("Synthetic row command identity/revision mismatch");
      writes.push(structuredClone(body));
      if (failSave) { failSave = false; return Response.json({ ok: false }, { status: 503 }); }
      instance.result.rows = instance.result.rows.map(row => {
        const update = (body.rows as Array<Record<string, unknown>>).find(candidate => candidate.rowId === row.id);
        if (!update || !(update.value === null || typeof update.value === "string")) throw new Error("Synthetic result row mismatch");
        const next = { ...row, value: update.value === null ? undefined : update.value, note: typeof update.note === "string" ? update.note : undefined, qualifier: update.qualifier as LabResultRow["qualifier"], deviceFlag: typeof update.deviceFlag === "string" ? update.deviceFlag : undefined, resultPresence: update.resultState as LabResultRow["resultPresence"] };
        return evaluated(next);
      });
      instance.result.entryWriteRevision = (instance.result.entryWriteRevision ?? 0) + 1;
      return Response.json({ ok: true, entryWriteRevision: instance.result.entryWriteRevision });
    }
    if (url.pathname === `/api/workspaces/${workspaceId}/lab-imaging/result-profiles` && method === "GET") {
      const item = workItems.find(item => item.orderId === url.searchParams.get("orderId"));
      if (!item) throw new Error("Synthetic profile selector mismatch");
      const configuration = { workspaceId, catalogItemId: null, canConfigure: false, canSelect: false, canRetest: false, order: { id: item.orderId, updatedAt: "2026-10-11T00:00:00Z", confirmationStatus: "confirmed", species: "cat", requiresProfile: false, selectedProfileVersionId: null, selectedDeviceId: null }, profiles: [], devices: [], bindings: [] };
      if (!parseLabProfileConfiguration(configuration, workspaceId, item.orderId)) throw new Error("Invalid synthetic readonly retest configuration");
      return Response.json({ ok: true, configuration });
    }
    return undefined;
  } });
  instance.result.resultName = "합성 기능 확인 프로필";
  instance.result.entryWriteRevision = 3;
  const initialRows: LabResultRow[] = [
    { ...instance.result.rows[0], analyteName: "합성 수치", resultValueKind: "numeric", interpretationRule: scenario === "numeric-no-interval" ? { ...numeric, referenceInterval: null } : numeric, value: "2", unit: "synthetic-unit", decimalScale: 1, referenceRange: scenario === "numeric-no-interval" ? undefined : "1 - 5", resultPresence: "value", qualifier: "exact" },
    { id: "97000000-0000-4000-8001-000000000002", analyteName: "합성 선택", resultValueKind: "coded", interpretationRule: coded, value: "synthetic-clear", resultPresence: "value", qualifier: "exact", judgment: "normal" },
    { id: "97000000-0000-4000-8001-000000000003", analyteName: "합성 관찰", resultValueKind: "text", interpretationRule: text, value: "합성 관찰 내용", resultPresence: "value", qualifier: "exact", judgment: "not_judged" },
  ];
  instance.result.rows = initialRows.map(row => evaluated(scenario === "rerequest" ? { ...row, value: undefined, note: undefined } : row));
  if (scenario === "rerequest") { instance.state.overallFinding = ""; instance.state.attachments = []; }
  const baseItem: FulfillmentWorkItem = { id: workItemId, workspaceId, orderId: instance.result.orderId!, encounterId: instance.result.encounterId, patientId: instance.result.patientId, patientName: "합성 환자 A", guardianName: "합성 보호자 A", queueType: "lab", orderType: "lab", clinicalOrderType: scenario === "external-request" ? "external_lab" : "clinical_lab", destinationModule: scenario === "external-request" ? "external_lab" : "lab", priority: "normal", status: hasTask ? "requested" : "in_progress", canManage: true, ...(hasTask || scenario === "order-set-change" ? { taskId: "97000000-0000-4000-8007-000000000001", taskAttemptNo: scenario === "rerequest" ? 2 : 1 } : {}), assignedToUserId: "user-tech", requestedByUserId: "synthetic-vet", requesterName: "합성 수의사", requestCycle: 1, rowRevision: 2, createdAt: "2026-10-11T00:00:00Z", updatedAt: "2026-10-11T00:00:00Z", sourceSnapshot: { billingReflectionEnabled: false, orderDisplayName: instance.result.resultName, instruction: "합성 직원 전달 사항", detail: { breed: "합성 품종", age: "합성 나이" } } };
  // One order set sends three orders to the lab; the queue and the sheet show them as one.
  const setSiblings = scenario.startsWith("order-set") ? [1, 2].map(index => ({
    workItemId: `97000000-0000-4000-8000-00000000001${index}`, orderId: `97000000-0000-4000-8004-00000000001${index}`, taskId: `97000000-0000-4000-8007-00000000001${index}`,
    resultId: `97000000-0000-4000-8008-00000000001${index}`, name: `합성 세트 검사 ${index + 1}`, entryWriteRevision: 1,
    rows: [evaluated({ id: `97000000-0000-4000-8001-00000000001${index}`, analyteName: `합성 세트 수치 ${index + 1}`, resultValueKind: "numeric", interpretationRule: numeric, value: index === 1 ? "3" : "9", unit: "synthetic-unit", decimalScale: 1, referenceRange: "1 - 5", resultPresence: "value", qualifier: "exact", judgment: "normal" })],
  })) : [];
  const changedTaskId = setSiblings[1]?.taskId;
  const acknowledgedTaskId = setSiblings[0]?.taskId;
  const singleOrder = { orderSetName: null, orderSetOrderId: null, orderSortOrder: null, sourceSnapshot: baseItem.sourceSnapshot };
  if (setSiblings.length) Object.assign(baseItem, { orderSetName: "합성 세트 오더", orderSetOrderId, orderSortOrder: 1,
    sourceSnapshot: { ...baseItem.sourceSnapshot, rowType: "set_child", parentOrderId: orderSetOrderId } });
  const workItems: FulfillmentWorkItem[] = [baseItem, ...setSiblings.map((sibling, index) => ({ ...baseItem, id: sibling.workItemId, orderId: sibling.orderId, orderSortOrder: index + 2,
    ...(scenario === "order-set-change" ? { taskId: sibling.taskId } : {}),
    sourceSnapshot: { ...baseItem.sourceSnapshot, orderDisplayName: sibling.name, instruction: undefined } })), { ...baseItem, id: pendingWorkItemId, orderId: "97000000-0000-4000-8004-000000000002", patientId: "97000000-0000-4000-8002-000000000002", patientName: "합성 환자 B", guardianName: "합성 보호자 B", status: "requested", assignedToUserId: null, ...singleOrder }];
  function evaluated(row: LabResultRow): LabResultRow {
    const evaluation = evaluateLabProfileValue(row.interpretationRule!, { value: row.value ?? null, qualifier: row.qualifier, deviceFlag: row.deviceFlag, resultState: row.resultPresence });
    if (!evaluation.valid) throw new Error("Invalid synthetic interpreted row");
    return { ...row, judgment: evaluation.judgment, resultState: evaluation.state };
  }
  function siblingPayload(sibling: typeof setSiblings[number]) {
    return { ok: true, workspaceId, workItemId: sibling.workItemId, ...(hasTask ? { taskId: baseItem.taskId, taskAttemptNo: baseItem.taskAttemptNo } : scenario === "order-set-change" ? { taskId: sibling.taskId, taskAttemptNo: 1 } : {}), orderId: sibling.orderId, encounterId: instance.result.encounterId, resultId: sibling.resultId, entryWriteRevision: sibling.entryWriteRevision,
      resultDefinitionSnapshot: { schemaVersion: 2, resultProfile: { profileKey: "synthetic-functional", revision: 1, clinicalUseAllowed: false, integrationStatus: "not_integrated", device: { name: "합성 수동 입력" } } },
      rows: sibling.rows.map(row => ({ ...row, value: row.value ?? null, unit: row.interpretationRule!.unit, decimalScale: row.interpretationRule!.decimalScale, deviceFlag: row.deviceFlag ?? null })) };
  }
  function payload() {
    const value = { ok: true, workspaceId, workItemId, ...(hasTask || scenario === "order-set-change" ? { taskId: baseItem.taskId, taskAttemptNo: baseItem.taskAttemptNo } : {}), orderId: instance.result.orderId, encounterId: instance.result.encounterId, resultId: instance.result.id, entryWriteRevision: instance.result.entryWriteRevision, resultDefinitionSnapshot: { schemaVersion: 2, resultProfile: { profileKey: "synthetic-functional", revision: 1, clinicalUseAllowed: false, integrationStatus: "not_integrated", device: { name: "합성 수동 입력" } } }, rows: instance.result.rows.map(row => ({ ...row, value: row.value ?? null, unit: row.interpretationRule!.unit, decimalScale: row.interpretationRule!.decimalScale, deviceFlag: row.deviceFlag ?? null })) };
    if (!parsePersistedLabResult(value, { workspaceId, workItemId, orderId: instance.result.orderId!, encounterId: instance.result.encounterId }, instance.result)) throw new Error("Invalid synthetic canonical readback");
    return value;
  }
  return { ...instance, workItems, writes, lifecycle, copied, delaySave, get acknowledgements() { return acknowledgements; },
    setHeld: (value: boolean) => { held = value; baseItem.pauseReason = value ? "order_edit" : null; baseItem.status = value ? "paused" : "in_progress"; baseItem.rowRevision++; instance.state.canEdit = !value; window.dispatchEvent(new Event("focus")); }, get queueReads() { return queueReads; }, get entryReads() { return entryReads; }, selectedLabResultId: `live-lab-${workItemId}`, recoverQueue: () => { queueHealthy = true; }, recoverEntries: () => { entriesHealthy = true; } };
}
