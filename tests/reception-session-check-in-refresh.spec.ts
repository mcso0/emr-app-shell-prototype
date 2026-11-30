import { expect, test } from "@playwright/test";

import { useReceptionStore } from "../src/features/reception/store";
import type { ReceptionCalendarReadRecord } from "../src/features/reception/reception-calendar-read";
import type { ReceptionQueueReadRecord } from "../src/features/reception/reception-queue-read";
import type { Encounter, WaitingQueueEntry } from "../src/types/emr-domain";

// A check-in made on this screen is stored at once. After that the server row is
// the truth: the veterinarian calls the visit elsewhere, and the next read must
// move the stored row from 진료대기 to 진료중.

const workspaceId = "workspace-session-check-in";

function visit(id: string, status: Encounter["status"], queueStatus: WaitingQueueEntry["status"]) {
  const encounter = {
    id,
    workspaceId,
    patientId: `patient-${id}`,
    status,
    checkedInAt: "2026-11-30T05:00:00+00:00",
    createdAt: "2026-11-30T04:05:00+00:00",
    updatedAt: "2026-11-30T04:05:00+00:00",
  } as Encounter;
  const queueEntry = {
    id: `queue-${id}`,
    workspaceId,
    encounterId: id,
    queueType: "consultation",
    status: queueStatus,
    enteredAt: "2026-11-30T05:00:00+00:00",
  } as WaitingQueueEntry;
  return { encounter, queueEntry };
}

const queueRecord = (record: { encounter: Encounter; queueEntry: WaitingQueueEntry }) =>
  ({ kind: "encounter_queue", ...record }) as ReceptionQueueReadRecord;

function storedRows(encounterId: string) {
  return useReceptionStore.getState().draftCheckIns
    .filter((draft) => draft.encounter.id === encounterId)
    .map((draft) => ({
      source: draft.source,
      encounter: draft.encounter.status,
      queue: draft.queueEntry.status,
    }));
}

function createWalkInOnThisScreen(encounterId: string) {
  useReceptionStore.getState().applyWalkInCheckIn({
    patientId: `patient-${encounterId}`,
    walkIn: visit(encounterId, "waiting", "waiting"),
  });
}

test.beforeEach(() => {
  useReceptionStore.setState({ draftCheckIns: [], persistedCalendarAppointments: [] });
});

test("a walk-in made on this screen follows the server once a queue read returns it", () => {
  createWalkInOnThisScreen("visit-called");
  expect(storedRows("visit-called")).toEqual([{ source: "session", encounter: "waiting", queue: "waiting" }]);

  useReceptionStore.getState().applyPersistedReceptionQueue([
    queueRecord(visit("visit-called", "in_consultation", "in_progress")),
  ]);

  expect(storedRows("visit-called")).toEqual([
    { source: "persisted_queue", encounter: "in_consultation", queue: "in_progress" },
  ]);
});

test("a calendar read replaces the row too, and the queue read after it adds no second row", () => {
  createWalkInOnThisScreen("visit-calendar");
  const called = visit("visit-calendar", "in_consultation", "in_progress");

  useReceptionStore.getState().applyPersistedReceptionCalendar([called satisfies ReceptionCalendarReadRecord]);
  expect(storedRows("visit-calendar")).toEqual([
    { source: "persisted_calendar", encounter: "in_consultation", queue: "in_progress" },
  ]);

  useReceptionStore.getState().applyPersistedReceptionQueue([queueRecord(called)]);
  expect(storedRows("visit-calendar")).toHaveLength(1);
  expect(storedRows("visit-calendar")[0]).toMatchObject({ encounter: "in_consultation", queue: "in_progress" });
});

test("a check-in that no read returns stays as it was stored", () => {
  createWalkInOnThisScreen("visit-local-only");

  useReceptionStore.getState().applyPersistedReceptionCalendar([visit("visit-other", "waiting", "waiting")]);
  useReceptionStore.getState().applyPersistedReceptionQueue([queueRecord(visit("visit-other", "waiting", "waiting"))]);

  expect(storedRows("visit-local-only")).toEqual([{ source: "session", encounter: "waiting", queue: "waiting" }]);
});

test("after the server row took over, a visit the reads stop returning leaves the list", () => {
  createWalkInOnThisScreen("visit-finished");
  const waiting = visit("visit-finished", "waiting", "waiting");
  useReceptionStore.getState().applyPersistedReceptionCalendar([waiting]);
  useReceptionStore.getState().applyPersistedReceptionQueue([queueRecord(waiting)]);
  expect(storedRows("visit-finished")).toHaveLength(1);

  useReceptionStore.getState().applyPersistedReceptionCalendar([]);
  useReceptionStore.getState().applyPersistedReceptionQueue([]);

  expect(storedRows("visit-finished")).toEqual([]);
});

test("a read that returns the visit as finished removes the row made on this screen", () => {
  createWalkInOnThisScreen("visit-done");

  useReceptionStore.getState().applyPersistedReceptionQueue([
    queueRecord(visit("visit-done", "in_consultation", "done")),
  ]);

  expect(storedRows("visit-done")).toEqual([]);
});
