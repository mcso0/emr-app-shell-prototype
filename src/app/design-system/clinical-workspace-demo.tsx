"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";

import { EmrEmptyState } from "@/components/emr/empty-state";
import { EmrInlineAlert } from "@/components/emr/inline-alert";
import { EmrMainContentHeader } from "@/components/emr/main-content-header";
import { EmrPatientContextBar } from "@/components/emr/patient-context-bar";
import { EmrSidePanelCollapsibleGroup } from "@/components/emr/side-panel-collapsible-group";
import { EmrStatusBadge } from "@/components/emr/status-badge";
import {
  EmrQueueEmptyState,
  EmrQueueLoadingState,
  EmrSubpanel,
  EmrSubpanelBody,
  EmrSubpanelTitle,
} from "@/components/emr/subpanel";
import {
  EmrTableCellText,
  EmrTableHeaderCell,
} from "@/components/emr/table-primitives";
import { EmrTaskQueueCard } from "@/components/emr/task-queue-card";
import { Button } from "@/components/clinical/button";
import { SegmentedControl } from "@/components/clinical/segmented-control";
import {
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

type TaskStatus = "대기중" | "조제중" | "일시중지" | "완료";
type ViewState = "ready" | "loading" | "empty" | "error" | "no-permission";

type DemoTask = {
  id: string;
  status: TaskStatus;
  reRequestReason?: string;
  patient: { name: string; breed: string; sex: string; age: string };
  guardian: { name: string; relation: string; phone: string };
  vitals: Array<{ label: string; value: string; tone?: "warning" }>;
  receptionType: string;
  requester: string;
  requestedAt: string;
  assignee?: string;
  summary: string;
  orders: Array<{ id: string; name: string; usage: string; quantity: string }>;
};

// Synthetic demo records. None of these describe a real patient, guardian, or staff member.
const initialTasks: DemoTask[] = [
  {
    id: "task-kongi",
    status: "대기중",
    patient: { name: "콩이", breed: "말티즈", sex: "중성화 수컷", age: "7세" },
    guardian: { name: "한가연", relation: "주 보호자", phone: "010-****-0101" },
    vitals: [
      { label: "체중", value: "3.4kg" },
      { label: "체온", value: "38.6℃" },
      { label: "심박", value: "112회/분" },
    ],
    receptionType: "예약",
    requester: "윤태오",
    requestedAt: "10:20",
    summary: "경구약 3종 · 5일분",
    orders: [
      { id: "kongi-1", name: "경구 항생제", usage: "1일 2회 · 식후", quantity: "5일분" },
      { id: "kongi-2", name: "위장 보호제", usage: "1일 2회 · 식전", quantity: "5일분" },
      { id: "kongi-3", name: "복약 지도", usage: "보호자 설명", quantity: "1회" },
    ],
  },
  {
    id: "task-coco",
    status: "대기중",
    reRequestReason: "연고 용량을 확인한 뒤 다시 조제해 주세요.",
    patient: { name: "코코", breed: "코리안 숏헤어", sex: "중성화 암컷", age: "4세" },
    guardian: { name: "이지은", relation: "주 보호자", phone: "010-****-0202" },
    vitals: [
      { label: "체중", value: "4.1kg" },
      { label: "체온", value: "39.4℃", tone: "warning" },
    ],
    receptionType: "외래",
    requester: "오지훈",
    requestedAt: "10:05",
    summary: "피부 연고 · 용량 확인",
    orders: [
      { id: "coco-1", name: "피부 연고", usage: "1일 2회 · 환부 도포", quantity: "1개" },
      { id: "coco-2", name: "넥카라", usage: "착용 안내", quantity: "1개" },
    ],
  },
  {
    id: "task-haru",
    status: "조제중",
    patient: { name: "하루", breed: "푸들", sex: "수컷", age: "2세" },
    guardian: { name: "정민재", relation: "주 보호자", phone: "010-****-0303" },
    vitals: [
      { label: "체중", value: "5.2kg" },
      { label: "체온", value: "38.4℃" },
    ],
    receptionType: "외래",
    requester: "윤태오",
    requestedAt: "09:40",
    assignee: "최유나",
    summary: "처방 사료 소포장 · 2주분",
    orders: [
      { id: "haru-1", name: "처방 사료 소포장", usage: "1일 2회 급여", quantity: "2주분" },
      { id: "haru-2", name: "유산균", usage: "1일 1회", quantity: "2주분" },
    ],
  },
  {
    id: "task-mocha",
    status: "완료",
    patient: { name: "모카", breed: "시바견", sex: "중성화 수컷", age: "9세" },
    guardian: { name: "최하린", relation: "주 보호자", phone: "010-****-0404" },
    vitals: [
      { label: "체중", value: "9.8kg" },
      { label: "체온", value: "38.5℃" },
    ],
    receptionType: "예약",
    requester: "오지훈",
    requestedAt: "09:10",
    assignee: "최유나",
    summary: "관절 보조제 · 1개월분",
    orders: [
      { id: "mocha-1", name: "관절 보조제", usage: "1일 1회", quantity: "1개월분" },
    ],
  },
];

const queueGroups: TaskStatus[] = ["대기중", "조제중", "일시중지", "완료"];

const viewStateItems: Array<{ value: ViewState; label: string }> = [
  { value: "ready", label: "정상" },
  { value: "loading", label: "불러오는 중" },
  { value: "empty", label: "빈 상태" },
  { value: "error", label: "오류" },
  { value: "no-permission", label: "권한 없음" },
];

const centeredStateClassName = "flex h-full items-center justify-center";

function getLineStatus(task: DemoTask) {
  if (task.status !== "대기중") return task.status;
  return task.reRequestReason ? "재요청" : "요청";
}

export function ClinicalWorkspaceDemo() {
  const [tasks, setTasks] = useState(initialTasks);
  const [selectedId, setSelectedId] = useState(initialTasks[0].id);
  const [viewState, setViewState] = useState<ViewState>("ready");
  const [retrying, setRetrying] = useState(false);
  const [collapsedGroups, setCollapsedGroups] = useState<TaskStatus[]>([]);

  useEffect(() => {
    if (!retrying) return;

    const timer = window.setTimeout(() => {
      setViewState("ready");
      setRetrying(false);
    }, 900);

    return () => window.clearTimeout(timer);
  }, [retrying]);

  const selectedTask = tasks.find((task) => task.id === selectedId) ?? tasks[0];
  const loading = viewState === "loading";

  function changeStatus(status: TaskStatus, message: string) {
    setTasks((current) =>
      current.map((task) =>
        task.id === selectedTask.id
          ? { ...task, status, assignee: task.assignee ?? "최유나" }
          : task
      )
    );
    toast.success(message);
  }

  function retry() {
    setViewState("loading");
    setRetrying(true);
  }

  function toggleGroup(status: TaskStatus) {
    setCollapsedGroups((current) =>
      current.includes(status)
        ? current.filter((item) => item !== status)
        : [...current, status]
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex justify-center overflow-x-auto overscroll-none">
        <SegmentedControl
          aria-label="예시 화면의 상태"
          size="md"
          value={viewState}
          items={viewStateItems}
          onValueChange={(next) => {
            setRetrying(false);
            setViewState(next);
          }}
        />
      </div>

      <div
        role="group"
        aria-label="조제 업무 화면 예시"
        className="overflow-x-auto overscroll-none rounded-[var(--clair-radius-2xl)] border border-[var(--emr-border-default)] shadow-[var(--clair-shadow-lg)]"
      >
        <div className="flex h-[540px] min-w-[960px] bg-[var(--emr-surface-app)]">
          <EmrSubpanel className="border-r border-[var(--emr-border-default)]">
            <EmrSubpanelTitle title="조제" />
            {viewState === "ready" ? (
              <EmrSubpanelBody density="queue">
                <div className="flex flex-col gap-2 pb-3">
                  {queueGroups.map((status) => {
                    const groupTasks = tasks.filter((task) => task.status === status);
                    if (groupTasks.length === 0) return null;

                    return (
                      <EmrSidePanelCollapsibleGroup
                        key={status}
                        label={status}
                        count={groupTasks.length}
                        collapsed={collapsedGroups.includes(status)}
                        onToggle={() => toggleGroup(status)}
                      >
                        {groupTasks.map((task) => (
                          <EmrTaskQueueCard
                            key={task.id}
                            selected={task.id === selectedTask.id}
                            onSelect={() => setSelectedId(task.id)}
                            item={{
                              actionAriaLabel: `${task.patient.name} 업무 메뉴`,
                              actionItems: [
                                {
                                  key: "open",
                                  label: "조제 지시 보기",
                                  onSelect: () => setSelectedId(task.id),
                                },
                              ],
                              assigneeName: task.assignee,
                              eventActorName: task.requester,
                              eventKind: task.reRequestReason ? "reRequest" : "request",
                              eventTime: task.requestedAt,
                              guardianName: task.guardian.name,
                              patientName: task.patient.name,
                              receptionType: task.receptionType,
                              secondLineBadgeLabel: "조제",
                              secondLineText: task.summary,
                            }}
                          />
                        ))}
                      </EmrSidePanelCollapsibleGroup>
                    );
                  })}
                </div>
              </EmrSubpanelBody>
            ) : (
              <div className="flex min-h-0 flex-1 flex-col">
                {loading ? <EmrQueueLoadingState placement="panel-center" /> : null}
                {viewState === "empty" ? (
                  <EmrQueueEmptyState
                    title="조제 대기 업무가 없습니다"
                    description="새 조제 요청이 오면 여기에 표시됩니다."
                  />
                ) : null}
                {viewState === "error" ? (
                  <EmrQueueEmptyState
                    kind="read-error"
                    title="업무 목록을 불러오지 못했습니다"
                    description="잠시 후 다시 시도해 주세요."
                    primaryAction={
                      <Button size="sm" variant="outline" onClick={retry}>
                        다시 시도
                      </Button>
                    }
                  />
                ) : null}
                {viewState === "no-permission" ? (
                  <EmrQueueEmptyState
                    kind="no-permission"
                    title="업무 대기열을 볼 권한이 없습니다"
                    description="병원 관리자에게 권한을 요청해 주세요."
                  />
                ) : null}
              </div>
            )}
          </EmrSubpanel>

          <div className="flex min-w-0 flex-1 flex-col bg-[var(--emr-surface-workspace)]">
            {viewState === "ready" || loading ? (
              <EmrMainContentHeader heightMode="fixed">
                <EmrPatientContextBar
                  patientItems={[
                    { label: "환자", value: selectedTask.patient.name, loading },
                    { label: "품종", value: selectedTask.patient.breed, loading },
                    { label: "성별", value: selectedTask.patient.sex, loading },
                    { label: "나이", value: selectedTask.patient.age, loading },
                  ]}
                  guardianItems={[
                    { label: "보호자", value: selectedTask.guardian.name, loading },
                    { label: "관계", value: selectedTask.guardian.relation, loading },
                    { label: "연락처", value: selectedTask.guardian.phone, loading },
                  ]}
                  vitalItems={selectedTask.vitals.map((vital) => ({ ...vital, loading }))}
                />
              </EmrMainContentHeader>
            ) : null}

            <div className="min-h-0 flex-1 overflow-y-auto overscroll-none p-4">
              {viewState === "ready" ? (
                <div className="flex flex-col gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-2">
                      <h3 className="emr-text-panel-title font-semibold text-foreground">
                        조제 지시
                      </h3>
                      <EmrStatusBadge label={selectedTask.status} />
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      {selectedTask.status === "대기중" ? (
                        <Button
                          size="sm"
                          onClick={() => changeStatus("조제중", "조제를 시작했습니다.")}
                        >
                          조제 시작
                        </Button>
                      ) : null}
                      {selectedTask.status === "조제중" ? (
                        <>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => changeStatus("일시중지", "조제를 일시중지했습니다.")}
                          >
                            일시중지
                          </Button>
                          <Button
                            size="sm"
                            onClick={() => changeStatus("완료", "조제를 완료했습니다.")}
                          >
                            조제 완료
                          </Button>
                        </>
                      ) : null}
                      {selectedTask.status === "일시중지" ? (
                        <Button
                          size="sm"
                          onClick={() => changeStatus("조제중", "조제를 다시 진행합니다.")}
                        >
                          다시 진행
                        </Button>
                      ) : null}
                    </div>
                  </div>

                  {selectedTask.reRequestReason && selectedTask.status === "대기중" ? (
                    <EmrInlineAlert severity="warning" title="재요청된 지시입니다.">
                      {selectedTask.reRequestReason}
                    </EmrInlineAlert>
                  ) : null}

                  <div className="overflow-hidden rounded-[var(--emr-radius-panel)] border border-[var(--emr-border-default)] bg-[var(--emr-surface-panel)]">
                    <Table density="standard" layout="fill" minWidth={520}>
                      <TableHeader>
                        <TableRow>
                          <EmrTableHeaderCell>지시 항목</EmrTableHeaderCell>
                          <EmrTableHeaderCell>용법</EmrTableHeaderCell>
                          <EmrTableHeaderCell>수량</EmrTableHeaderCell>
                          <EmrTableHeaderCell>상태</EmrTableHeaderCell>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {selectedTask.orders.map((order) => (
                          <TableRow key={order.id}>
                            <TableCell>
                              <EmrTableCellText>{order.name}</EmrTableCellText>
                            </TableCell>
                            <TableCell>
                              <EmrTableCellText>{order.usage}</EmrTableCellText>
                            </TableCell>
                            <TableCell>
                              <EmrTableCellText>{order.quantity}</EmrTableCellText>
                            </TableCell>
                            <TableCell>
                              <EmrStatusBadge label={getLineStatus(selectedTask)} />
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </div>
              ) : null}

              {loading ? (
                <div className={centeredStateClassName}>
                  <EmrEmptyState
                    kind="upstream-pending"
                    surface="content"
                    title="조제 지시를 불러오는 중입니다"
                  />
                </div>
              ) : null}

              {viewState === "empty" ? (
                <div className={centeredStateClassName}>
                  <EmrEmptyState
                    kind="no-data"
                    surface="content"
                    title="선택한 업무가 없습니다"
                    description="대기 업무가 생기면 왼쪽 목록에서 선택해 주세요."
                  />
                </div>
              ) : null}

              {viewState === "error" ? (
                <EmrInlineAlert
                  severity="error"
                  title="조제 지시를 불러오지 못했습니다."
                  action={
                    <Button size="sm" variant="outline" onClick={retry}>
                      다시 시도
                    </Button>
                  }
                >
                  네트워크 연결을 확인한 뒤 다시 시도해 주세요.
                </EmrInlineAlert>
              ) : null}

              {viewState === "no-permission" ? (
                <div className={centeredStateClassName}>
                  <EmrEmptyState
                    kind="no-permission"
                    surface="content"
                    title="조제 지시를 볼 권한이 없습니다"
                    description="병원 관리자에게 권한을 요청해 주세요."
                  />
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
