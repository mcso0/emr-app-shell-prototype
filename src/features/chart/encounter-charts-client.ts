"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { useChartStore } from "@/features/chart/store";
import type { ChartRevisionsResult, EncounterChartsInput, EncounterChartsResult } from "@/features/chart/server-encounter-charts-core";
import type { SoapNote } from "@/types/emr-domain";

export async function encounterChartsRequest(workspaceId: string, method: "GET" | "POST" | "PUT" | "PATCH", input: EncounterChartsInput,
  actorHeaders?: Record<string, string>): Promise<EncounterChartsResult> {
  const path = `/api/workspaces/${encodeURIComponent(workspaceId)}/chart/encounter-charts`;
  try {
    const response = await fetch(method === "GET" ? `${path}?encounterId=${encodeURIComponent(input.encounterId ?? "")}` : path, {
      method, cache: "no-store", headers: { "Content-Type": "application/json", ...actorHeaders },
      ...(method !== "GET" ? { body: JSON.stringify(input) } : {}),
    });
    const result = await response.json() as EncounterChartsResult;
    return response.ok ? result : { ok: false, status: response.status as 409, ...(!result.ok ? result : {}) };
  } catch { return { ok: false, status: 500, error: "network_error" }; }
}
export async function reopenEncounterChartRequest(workspaceId: string, input: Required<Pick<EncounterChartsInput, "encounterId" | "chartId" | "expectedUpdatedAt" | "reason">>,
  actorHeaders?: Record<string, string>): Promise<EncounterChartsResult> {
  try {
    const response = await fetch(`/api/workspaces/${encodeURIComponent(workspaceId)}/chart/encounter-charts/reopen`, {
      method: "POST", cache: "no-store", headers: { "Content-Type": "application/json", ...actorHeaders }, body: JSON.stringify(input),
    });
    const result = await response.json() as EncounterChartsResult;
    return response.ok ? result : { ok: false, status: response.status as 409, ...(!result.ok ? result : {}) };
  } catch { return { ok: false, status: 500, error: "network_error" }; }
}
export async function loadChartRevisionsRequest(workspaceId: string, input: { encounterId: string; chartId: string },
  actorHeaders?: Record<string, string>, signal?: AbortSignal): Promise<ChartRevisionsResult> {
  const query = new URLSearchParams({ encounterId: input.encounterId, chartId: input.chartId });
  try {
    const response = await fetch(`/api/workspaces/${encodeURIComponent(workspaceId)}/chart/encounter-charts/revisions?${query}`, {
      cache: "no-store", headers: { ...actorHeaders }, signal,
    });
    const result = await response.json() as ChartRevisionsResult;
    if (!response.ok) return { ok: false, status: response.status as 409, ...(!result.ok ? result : {}) };
    // Refuse a body of another shape instead of rendering from it.
    return result.ok && Array.isArray(result.revisions) && typeof result.reopenAccess === "object" && result.reopenAccess
      ? result : { ok: false, status: 500, error: "invalid_response" };
  } catch { return { ok: false, status: 500, error: "network_error" }; }
}
export const completedChartReadOnlyMessage = "완료된 차트는 수정할 수 없습니다. 차트를 진행중으로 되돌린 뒤 다시 시도해 주세요.";
export function chartLifecycleError(reason?: string) {
  if (reason === "soap_note_conflict") return "다른 곳에서 차트가 변경되었습니다. 최신 내용을 확인한 뒤 다시 시도해 주세요.";
  if (reason === "chart_reopen_not_allowed") return "이 차트를 되돌릴 권한이 없습니다.";
  if (reason === "reopen_reason_required") return "되돌리는 사유를 입력해 주세요.";
  if (reason === "signed_chart_read_only") return completedChartReadOnlyMessage;
  if (reason === "stale_status") return "진행 중인 접수에서만 차트를 추가·수정할 수 있습니다.";
  if (reason === "permission_missing") return "차트 권한을 확인해 주세요.";
  return "차트를 처리하지 못했습니다. 연결을 확인한 뒤 다시 시도해 주세요.";
}

export function useEncounterCharts({ workspaceId, encounterId, actorKey, actorHeaders, enabled, prepareInitialChart, requestedChartId, requireRequestedChart = false }: {
  workspaceId?: string; encounterId?: string; actorKey: string; actorHeaders?: Record<string, string>;
  enabled: boolean; prepareInitialChart?: boolean; requestedChartId?: string | null;
  requireRequestedChart?: boolean;
}) {
  const scope = `${workspaceId ?? ""}:${actorKey}:${encounterId ?? ""}`;
  const createRequestRef = useRef<{ scope: string; id: string } | null>(null);
  const creatingRef = useRef(false);
  const activeScopeRef = useRef(scope);
  useLayoutEffect(() => { activeScopeRef.current = scope; }, [scope]);
  const setCharts = useChartStore((state) => state.setEncounterCharts);
  const updateChart = useChartStore((state) => state.updateEncounterChart);
  const selectedChartId = useChartStore((state) => state.selectedChartId);
  const storedScope = useChartStore((state) => state.encounterChartsScope);
  const charts = useChartStore((state) => state.encounterCharts);
  const status = useChartStore((state) => state.encounterChartsStatus);
  const [initialChartPreparationState, setInitialChartPreparationState] = useState<{
    scope: string;
    status: "idle" | "saving" | "error";
  }>({ scope, status: "idle" });
  const initialChartPreparationStatus = initialChartPreparationState.scope === scope
    ? initialChartPreparationState.status
    : "idle";
  const preparingInitialChartRequestsRef = useRef(new Map<string, symbol>());
  const requestedChartRef = useRef(requestedChartId);
  useLayoutEffect(() => { requestedChartRef.current = requestedChartId; }, [requestedChartId]);
  const reload = useCallback(async (signal?: AbortSignal) => {
    if (!enabled || !workspaceId || !encounterId) return;
    const result = await encounterChartsRequest(workspaceId, "GET", { encounterId }, actorHeaders);
    if (signal?.aborted || activeScopeRef.current !== scope) return;
    if (requireRequestedChart && result.ok && !result.charts?.some((chart) => chart.id === requestedChartRef.current)) {
      setCharts(scope, [], "error");
      return;
    }
    setCharts(scope, result.ok ? result.charts ?? [] : [], result.ok ? "ready" : "error", requestedChartRef.current ?? undefined);
  }, [actorHeaders, enabled, encounterId, requireRequestedChart, scope, setCharts, workspaceId]);
  useEffect(() => {
    if (!enabled || !encounterId || !workspaceId) return;
    const controller = new AbortController();
    setCharts(scope, [], "loading");
    void reload(controller.signal);
    return () => controller.abort();
  }, [enabled, encounterId, reload, scope, setCharts, workspaceId]);
  const acceptPreparedChart = useCallback((chart: SoapNote) => {
    const current = useChartStore.getState();
    if (current.encounterChartsScope !== scope) return;
    const nextCharts = [...current.encounterCharts.filter((row) => row.id !== chart.id), chart]
      .sort((a, b) => (b.clinicalAt ?? b.createdAt).localeCompare(a.clinicalAt ?? a.createdAt) || b.id.localeCompare(a.id));
    setCharts(scope, nextCharts, "ready", chart.id);
    setInitialChartPreparationState({ scope, status: "idle" });
  }, [scope, setCharts]);
  const ensureInitialChart = useCallback(async () => {
    if (!enabled || !workspaceId || !encounterId || preparingInitialChartRequestsRef.current.has(scope)) return false;
    const requestToken = Symbol(scope);
    preparingInitialChartRequestsRef.current.set(scope, requestToken);
    setInitialChartPreparationState({ scope, status: "saving" });
    try {
      const result = await encounterChartsRequest(workspaceId, "PUT", { encounterId }, actorHeaders);
      if (activeScopeRef.current !== scope || preparingInitialChartRequestsRef.current.get(scope) !== requestToken) return false;
      if (!result.ok || !result.chart) {
        setInitialChartPreparationState({ scope, status: "error" });
        return false;
      }
      acceptPreparedChart(result.chart);
      useChartStore.getState().requestChartHistoryRefresh();
      return true;
    } finally {
      if (preparingInitialChartRequestsRef.current.get(scope) === requestToken) {
        preparingInitialChartRequestsRef.current.delete(scope);
      }
    }
  }, [acceptPreparedChart, actorHeaders, enabled, encounterId, scope, workspaceId]);
  useEffect(() => {
    if (!prepareInitialChart || storedScope !== scope || status !== "ready" || charts.length > 0 || initialChartPreparationStatus !== "idle") return;
    void ensureInitialChart();
  }, [charts.length, ensureInitialChart, initialChartPreparationStatus, prepareInitialChart, scope, status, storedScope]);
  const create = useCallback(async (targetEncounterId = encounterId) => {
    if (!enabled || !workspaceId || !targetEncounterId || creatingRef.current) return false;
    const targetScope = `${workspaceId}:${actorKey}:${targetEncounterId}`;
    creatingRef.current = true;
    useChartStore.setState({ encounterChartCreating: true });
    try {
      if (!await useChartStore.getState().flushEditors()) {
        toast.error("현재 차트를 저장하지 못했습니다. 저장 오류를 해결한 뒤 새 차트를 추가해 주세요."); return false;
      }
      if (activeScopeRef.current !== scope) return false;
      if (createRequestRef.current?.scope !== targetScope) createRequestRef.current = { scope: targetScope, id: crypto.randomUUID() };
      const result = await encounterChartsRequest(workspaceId, "POST", { encounterId: targetEncounterId, creationRequestId: createRequestRef.current!.id }, actorHeaders);
      if (activeScopeRef.current !== scope) return false;
      if (!result.ok || !result.chart) { toast.error(chartLifecycleError(!result.ok ? result.denialReason : undefined)); return false; }
      createRequestRef.current = null;
      if (targetEncounterId === encounterId) updateChart(scope, result.chart);
      useChartStore.setState({
        historyViewEncounterId: "",
        historyViewChartId: result.chart.id,
        selectedChartId: targetEncounterId === encounterId ? result.chart.id : "",
        selectedEncounterId: targetEncounterId,
      });
      const url = new URL(window.location.href);
      url.searchParams.set("encounterId", targetEncounterId);
      url.searchParams.delete("historyEncounterId");
      url.searchParams.set("chartId", result.chart.id);
      window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}`);
      useChartStore.getState().requestChartHistoryRefresh();
      toast.success("새 차트를 열었습니다.");
      return true;
    } finally {
      creatingRef.current = false;
      useChartStore.setState({ encounterChartCreating: false });
    }
  }, [actorHeaders, actorKey, enabled, encounterId, scope, updateChart, workspaceId]);
  useEffect(() => {
    useChartStore.setState({ createEncounterChart: create });
    return () => { if (useChartStore.getState().createEncounterChart === create) useChartStore.setState({ createEncounterChart: undefined }); };
  }, [create]);
  useEffect(() => {
    if (storedScope !== scope || !selectedChartId || useChartStore.getState().selectedChartId !== selectedChartId) return;
    const url = new URL(window.location.href);
    if (url.searchParams.has("historyEncounterId")) return;
    const requestedHistoryChartId = useChartStore.getState().historyViewChartId;
    if (
      requestedHistoryChartId &&
      requestedHistoryChartId !== selectedChartId
    ) {
      return;
    }
    if (url.searchParams.get("chartId") === selectedChartId) return;
    url.searchParams.set("chartId", selectedChartId);
    window.history.replaceState(window.history.state, "", url);
  }, [scope, selectedChartId, storedScope]);
  const requestedChartSelected = !requireRequestedChart || selectedChartId === requestedChartId;
  return { scope, charts: storedScope === scope ? charts : [], selectedChartId: storedScope === scope && requestedChartSelected ? selectedChartId : "",
    status: storedScope === scope ? status : "loading" as const, initialChartPreparationStatus,
    acceptPreparedChart, ensureInitialChart, reload, create };
}
