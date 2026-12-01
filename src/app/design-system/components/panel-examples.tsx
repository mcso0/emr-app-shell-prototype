"use client";

import { useId, useState } from "react";

import { CdsActionsListFilterIcon, CdsActionsSearchIcon } from "@/components/cds-icons/actions-and-controls";
import { CdsGnbPillGnbIcon } from "@/components/cds-icons/gnb";
import { CdsNavigationChevronsRightIcon } from "@/components/cds-icons/navigation";
import { EmrContentAsideHeader, EmrContentAsidePanel } from "@/components/emr/content-aside-panel";
import { EmrContentHistoryGroup, EmrContentHistoryItem } from "@/components/emr/content-history-list";
import {
  EmrHistoryFilterPopover,
  EmrHistorySearch,
  EmrHistorySortButton,
  useHistorySearch,
} from "@/components/emr/history-controls";
import {
  EmrInstructionHeaderStack,
  EmrInstructionHistoryToggle,
  EmrInstructionOutputMenu,
  EmrInstructionTitleBar,
} from "@/components/emr/instruction-header-stack";
import { EmrMainContentHeader } from "@/components/emr/main-content-header";
import { EmrMeasuredLoading } from "@/components/emr/measured-loading";
import {
  EmrModuleListSidePanel,
  EmrModuleListSidePanelBadge,
  type EmrModuleListSidePanelItem,
} from "@/components/emr/module-list-side-panel";
import { EmrMotionIcon } from "@/components/emr/motion-icon";
import { EmrOrderGroupSection } from "@/components/emr/order-group-section";
import { EmrOrderQueueSidePanel } from "@/components/emr/order-queue-side-panel";
import { EmrPageHeader } from "@/components/emr/page-header";
import { EmrPageLoadingBoundary } from "@/components/emr/page-loading-boundary";
import { PatientQueueContent, PatientQueueToggle, type PatientQueueDisplayRow } from "@/components/emr/patient-queue";
import {
  EmrProfileIdentity,
  EmrProfilePanel,
  EmrProfilePanelBody,
  EmrProfilePanelState,
  EmrProfileTabPanel,
} from "@/components/emr/profile-panel";
import { EmrRightPanel, EmrRightPanelBody, EmrRightPanelFooter } from "@/components/emr/right-panel";
import { EmrRightPanelHeader } from "@/components/emr/right-panel-header";
import { EmrRightPanelHeaderIconButton } from "@/components/emr/right-panel-header-icon-button";
import { EmrStatusBadge } from "@/components/emr/status-badge";
import { EmrListHeaderIconButton, EmrSubpanel, EmrSubpanelBody } from "@/components/emr/subpanel";
import { EmrWorkEntryAction } from "@/components/emr/work-entry-action";
import { EmrWorkEntryPage, EmrWorkEntrySection, EmrWorkEntrySummary } from "@/components/emr/work-entry-page";
import { WorkspaceEntryLoadingScreen } from "@/components/emr/workspace-entry-loading-screen";
import { CalendarIcon, ClipboardListIcon, CloseIcon, SettingsIcon, UsersIcon } from "@/components/icons";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  compareHistoryDates,
  emptyHistoryDateRange,
  matchesHistoryDate,
  matchesHistoryQuery,
  type HistorySortDirection,
} from "@/lib/history-controls";
import type { OrderQueueItem, OrderQueueStatusDefinition } from "@/types/emr";

import queueLoadingMotionIcon from "../../../../icons/motionIcon/iconly-icon-export-1782392467.json";
import refreshMotionIcon from "../../../../icons/motionIcon/iconly-icon-export-1782380161.json";
import searchNotFoundMotionIcon from "../../../../icons/motionIcon/search-not-found.json";

// Examples for the header, panel and loading components of the gallery.
// Every name and record is synthetic.

const frameClassName =
  "overflow-hidden rounded-[var(--emr-radius-panel)] border border-[var(--emr-border-default)] bg-[var(--emr-surface-panel)]";

function historyBadge(label: string) {
  return (
    <Badge variant="outline" className="h-5 shrink-0 rounded-md px-1.5 emr-text-micro">
      {label}
    </Badge>
  );
}

const labHistory = [
  {
    date: "2026.12.02",
    items: [
      { id: "cbc", title: "CBC 검사", time: "10:30", status: "완료", assignee: "담당 윤태오" },
      { id: "chem", title: "혈청화학 10종", time: "11:10", status: "진행 중", assignee: "담당 최유나" },
    ],
  },
  {
    date: "2026.11.18",
    items: [{ id: "xray", title: "흉부 방사선", time: "15:20", status: "완료", assignee: "담당 오지훈" }],
  },
];

export function ContentHistoryListExample() {
  const [selected, setSelected] = useState("cbc");
  const [collapsed, setCollapsed] = useState<string[]>([]);

  return (
    <div className="flex w-full flex-col gap-3">
      {labHistory.map((group) => (
        <EmrContentHistoryGroup
          key={group.date}
          label={group.date}
          count={group.items.length}
          collapsed={collapsed.includes(group.date)}
          onToggle={() =>
            setCollapsed((current) =>
              current.includes(group.date) ? current.filter((date) => date !== group.date) : [...current, group.date]
            )
          }
        >
          {group.items.map((item) => (
            <EmrContentHistoryItem
              key={item.id}
              title={item.title}
              subtitle={item.time}
              badge={historyBadge(item.status)}
              meta={<span className="truncate">{item.assignee}</span>}
              selected={selected === item.id}
              onSelect={() => setSelected(item.id)}
            />
          ))}
        </EmrContentHistoryGroup>
      ))}
    </div>
  );
}

export function ContentAsidePanelExample() {
  const [open, setOpen] = useState(true);

  return (
    <div className="flex h-[360px] w-full items-center justify-center">
      {open ? (
        <div className={`h-full w-full ${frameClassName}`}>
          <EmrContentAsidePanel>
            <EmrContentAsideHeader label="검사 이력" count={3} onCollapse={() => setOpen(false)} />
            <div className="min-h-0 flex-1 overflow-hidden px-3 pb-3">
              <ContentHistoryListExample />
            </div>
          </EmrContentAsidePanel>
        </div>
      ) : (
        <Button type="button" variant="outline" onClick={() => setOpen(true)}>
          이력 다시 열기
        </Button>
      )}
    </div>
  );
}

const visitRecords = [
  { id: "visit-1", date: "2026-12-02T01:30:00Z", label: "코코 · 피부 가려움 재진" },
  { id: "visit-2", date: "2026-11-18T05:10:00Z", label: "코코 · 예방 접종" },
  { id: "visit-3", date: "2026-10-27T02:00:00Z", label: "코코 · 건강 검진" },
];

export function HistoryControlsExample() {
  const search = useHistorySearch();
  const [direction, setDirection] = useState<HistorySortDirection>("newest");
  const [dates, setDates] = useState(emptyHistoryDateRange);
  const [draftDates, setDraftDates] = useState(emptyHistoryDateRange);
  const [filterOpen, setFilterOpen] = useState(false);

  const rows = visitRecords
    .filter(
      (record) => matchesHistoryDate(record.date, dates) && matchesHistoryQuery(search.searchQuery, [record.label])
    )
    .sort((a, b) => compareHistoryDates(a.date, b.date, direction));

  return (
    <div className={`h-[240px] w-full ${frameClassName}`}>
      <EmrContentAsidePanel>
        <EmrContentAsideHeader
          label="진료 이력"
          count={rows.length}
          onCollapse={() => undefined}
          search={
            search.open ? (
              <EmrHistorySearch
                search={search}
                label="진료 이력 검색"
                onClose={() => {
                  search.clear();
                  search.setOpen(false);
                }}
              />
            ) : null
          }
          actions={
            <>
              <EmrHistorySortButton direction={direction} onChange={setDirection} dateLabel="진료일" />
              <EmrHistoryFilterPopover
                open={filterOpen}
                trigger={
                  <EmrListHeaderIconButton ariaLabel="필터" aria-pressed={Boolean(dates.start)}>
                    <CdsActionsListFilterIcon />
                  </EmrListHeaderIconButton>
                }
                tooltip="필터"
                title="진료 이력 필터"
                dateLabel="진료일"
                dates={draftDates}
                onDatesChange={setDraftDates}
                onOpen={() => {
                  setDraftDates(dates);
                  setFilterOpen(true);
                }}
                onCancel={() => setFilterOpen(false)}
                onReset={() => setDraftDates(emptyHistoryDateRange)}
                onApply={() => {
                  setDates(draftDates);
                  setFilterOpen(false);
                }}
              />
              {!search.open ? (
                <EmrListHeaderIconButton ariaLabel="검색" onClick={() => search.setOpen(true)}>
                  <CdsActionsSearchIcon />
                </EmrListHeaderIconButton>
              ) : null}
            </>
          }
        />
        <ul className="flex flex-col gap-1 px-4 pb-3 text-sm">
          {rows.map((row) => (
            <li key={row.id} className="flex h-8 items-center justify-between gap-3">
              <span className="truncate">{row.label}</span>
              <span className="shrink-0 tabular-nums text-muted-foreground">{row.date.slice(0, 10)}</span>
            </li>
          ))}
        </ul>
      </EmrContentAsidePanel>
    </div>
  );
}

export function InstructionHeaderStackExample() {
  const historyId = useId();
  const [historyOpen, setHistoryOpen] = useState(false);

  return (
    <div className={`w-full ${frameClassName}`}>
      <EmrInstructionHeaderStack
        chartAligned
        resultDivider
        titleBar={
          <EmrInstructionTitleBar
            title="조제 지시"
            badge={<EmrStatusBadge label="조제중" />}
            actions={
              <>
                <EmrInstructionHistoryToggle
                  ariaLabelPrefix="조제 이력"
                  controls={historyId}
                  expanded={historyOpen}
                  onClick={() => setHistoryOpen((value) => !value)}
                  tooltipLabel="조제 이력 보기"
                />
                <EmrInstructionOutputMenu />
              </>
            }
          />
        }
        orderInfo={
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2 text-sm text-[var(--emr-text-secondary)]">
            <span>요청 윤태오</span>
            <span>환자 콩이</span>
            <span className="tabular-nums">2026-12-02 10:20</span>
          </div>
        }
        filters={<div className="py-2 text-sm text-muted-foreground">경구약 3종 · 5일분</div>}
      />
      <div id={historyId} hidden={!historyOpen} className="px-4 py-3 text-sm text-muted-foreground">
        11월 28일에 같은 처방을 조제했습니다.
      </div>
    </div>
  );
}

export function MainContentHeaderExample() {
  return (
    <div className="w-full overflow-hidden rounded-[var(--emr-radius-panel)] border border-[var(--emr-border-default)] bg-[var(--emr-surface-workspace)]">
      <EmrMainContentHeader
        heightMode="fixed"
        className="justify-center border-b border-[var(--emr-border-default)] px-4"
      >
        <div className="flex items-center justify-between gap-3">
          <span className="emr-text-body font-medium">병원 기본 정보</span>
          <Button type="button" size="sm" variant="outline">
            변경사항 되돌리기
          </Button>
        </div>
      </EmrMainContentHeader>
      <div className="flex h-24 flex-col gap-2 p-4" aria-hidden="true">
        <span className="h-3 w-2/3 rounded-full bg-[var(--emr-border-default)]" />
        <span className="h-3 w-1/2 rounded-full bg-[var(--emr-border-default)]" />
      </div>
    </div>
  );
}

export function PageHeaderExample() {
  return (
    <div className="flex w-full flex-col gap-3">
      <div className={`${frameClassName} p-4`}>
        <EmrPageHeader
          title="병원 구성원"
          icon={<UsersIcon aria-hidden="true" className="size-5 shrink-0 text-muted-foreground" />}
          badge={<Badge variant="secondary">8명</Badge>}
          actions={
            <Button type="button" size="sm">
              구성원 초대
            </Button>
          }
        />
      </div>
      <div className={`${frameClassName} p-4`}>
        <EmrPageHeader title="주문 세트" />
      </div>
    </div>
  );
}

export function MeasuredLoadingExample() {
  const [loading, setLoading] = useState(true);

  const content = (
    <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-3 rounded-[var(--emr-radius-panel)] border border-[var(--emr-border-default)] bg-[var(--emr-surface-panel)] p-4 text-sm">
      <dt className="text-muted-foreground">병원 이름</dt>
      <dd className="font-medium">클레어 동물병원</dd>
      <dt className="text-muted-foreground">대표 전화</dt>
      <dd className="font-medium">02-000-0101</dd>
      <dt className="text-muted-foreground">진료 시간</dt>
      <dd className="font-medium">09:00 – 19:00</dd>
    </dl>
  );

  return (
    <div className="flex w-full flex-col items-start gap-3">
      <Button type="button" size="sm" variant="outline" onClick={() => setLoading((value) => !value)}>
        {loading ? "내용 보기" : "다시 불러오기"}
      </Button>
      <div className="w-full">
        {loading ? <EmrMeasuredLoading label="병원 정보를 불러오는 중입니다.">{content}</EmrMeasuredLoading> : content}
      </div>
    </div>
  );
}

export function PageLoadingBoundaryExample() {
  const [loading, setLoading] = useState(true);

  return (
    <div className="flex w-full flex-col items-start gap-3">
      <Button type="button" size="sm" variant="outline" onClick={() => setLoading((value) => !value)}>
        {loading ? "내용 보기" : "다시 불러오기"}
      </Button>
      <div className={`h-44 w-full ${frameClassName}`}>
        <EmrPageLoadingBoundary loading={loading}>
          <div className="flex h-full flex-col gap-2 p-4 text-sm">
            <span className="font-medium">조제 지시</span>
            <span className="text-muted-foreground">경구약 3종 · 5일분</span>
          </div>
        </EmrPageLoadingBoundary>
      </div>
    </div>
  );
}

export function MotionIconExample() {
  const [playSignal, setPlaySignal] = useState(0);

  return (
    <div className="flex items-center justify-center gap-5">
      <EmrMotionIcon animationData={queueLoadingMotionIcon} />
      <EmrMotionIcon animationData={searchNotFoundMotionIcon} />
      <Button
        type="button"
        size="icon"
        variant="outline"
        aria-label="새로 고침 아이콘 다시 재생"
        onClick={() => setPlaySignal((value) => value + 1)}
      >
        <EmrMotionIcon
          animationData={refreshMotionIcon}
          autoplay={false}
          loop={false}
          className="size-4"
          playSignal={playSignal}
        />
      </Button>
    </div>
  );
}

export function ModuleListSidePanelExample() {
  const [active, setActive] = useState("members");
  const [openSections, setOpenSections] = useState<ReadonlySet<string>>(new Set(["schedule"]));

  const items: EmrModuleListSidePanelItem[] = [
    { id: "hospital-group", type: "groupLabel", label: "병원 관리" },
    {
      id: "members",
      type: "button",
      label: "구성원",
      count: 8,
      active: active === "members",
      icon: <UsersIcon aria-hidden="true" />,
      onClick: () => setActive("members"),
    },
    {
      id: "order-sets",
      type: "button",
      label: "주문 세트",
      count: <EmrModuleListSidePanelBadge variant="outline">신규</EmrModuleListSidePanelBadge>,
      active: active === "order-sets",
      icon: <ClipboardListIcon aria-hidden="true" />,
      onClick: () => setActive("order-sets"),
    },
    {
      id: "schedule",
      type: "section",
      label: "근무 일정",
      icon: <CalendarIcon aria-hidden="true" />,
      children: [
        { id: "week", type: "leaf", label: "주간 일정", active: active === "week", onClick: () => setActive("week") },
        { id: "leave", type: "leaf", label: "휴무 신청", active: active === "leave", onClick: () => setActive("leave") },
      ],
    },
    { id: "settings", type: "button", label: "병원 설정", disabled: true, icon: <SettingsIcon aria-hidden="true" /> },
  ];

  return (
    <div className={`h-[304px] w-[288px] ${frameClassName}`}>
      <EmrModuleListSidePanel
        title="병원 관리"
        items={items}
        openSectionIds={openSections}
        onToggleSection={(sectionId) =>
          setOpenSections((current) => {
            const next = new Set(current);
            if (next.has(sectionId)) next.delete(sectionId);
            else next.add(sectionId);
            return next;
          })
        }
      />
    </div>
  );
}

export function OrderGroupSectionExample() {
  const [collapsed, setCollapsed] = useState<string[]>(["imaging"]);

  function toggle(id: string) {
    setCollapsed((current) => (current.includes(id) ? current.filter((entry) => entry !== id) : [...current, id]));
  }

  return (
    <div className="flex w-full flex-col gap-3">
      <EmrOrderGroupSection
        title="혈액 검사"
        label="검사"
        count={2}
        meta={<span className="text-xs text-muted-foreground">담당 최유나</span>}
        collapsed={collapsed.includes("lab")}
        onToggle={() => toggle("lab")}
      >
        <ul className="flex flex-col text-sm">
          <li className="flex h-9 items-center justify-between gap-3">
            <span>CBC 검사</span>
            <EmrStatusBadge label="완료" />
          </li>
          <li className="flex h-9 items-center justify-between gap-3">
            <span>혈청화학 10종</span>
            <EmrStatusBadge label="진행중" />
          </li>
        </ul>
      </EmrOrderGroupSection>
      <EmrOrderGroupSection
        title="영상 검사"
        label="영상"
        count={1}
        collapsed={collapsed.includes("imaging")}
        onToggle={() => toggle("imaging")}
      >
        <ul className="flex flex-col text-sm">
          <li className="flex h-9 items-center justify-between gap-3">
            <span>흉부 방사선</span>
            <EmrStatusBadge label="대기중" />
          </li>
        </ul>
      </EmrOrderGroupSection>
    </div>
  );
}

const queueStatuses: OrderQueueStatusDefinition[] = [
  { id: "requested", label: "요청", colorToken: "--emr-status-info-text", sortOrder: 1 },
  { id: "in_progress", label: "진행", colorToken: "--emr-status-warning-text", sortOrder: 2 },
  { id: "completed", label: "완료", colorToken: "--emr-status-success-text", sortOrder: 3 },
];

const queueItems: OrderQueueItem[] = [
  {
    id: "order-1",
    assigneeName: "최유나",
    guardianName: "이지은",
    instructionId: "instruction-1",
    orderName: "피부 연고 · 용량 확인",
    orderType: "조제",
    orderTypeCategory: "dispensing",
    patientName: "코코",
    receptionType: "외래",
    requesterName: "오지훈",
    statusId: "in_progress",
    time: "10:05",
    waitMinutes: 18,
  },
  {
    id: "order-2",
    guardianName: "한가연",
    instructionId: "instruction-2",
    orderName: "경구약 3종 · 5일분",
    orderType: "조제",
    orderTypeCategory: "dispensing",
    patientName: "콩이",
    receptionType: "예약",
    requesterName: "윤태오",
    statusId: "requested",
    time: "10:20",
    waitMinutes: 8,
  },
  {
    id: "order-3",
    assigneeName: "최유나",
    guardianName: "정민재",
    instructionId: "instruction-3",
    orderName: "수액 처치",
    orderType: "처치",
    orderTypeCategory: "treatment",
    patientName: "하루",
    receptionType: "외래",
    requesterName: "윤태오",
    statusId: "completed",
    time: "09:40",
    waitMinutes: 2,
  },
];

export function OrderQueueSidePanelExample() {
  const [selectedId, setSelectedId] = useState("order-1");
  const [date, setDate] = useState("2026-12-02");

  return (
    <div className={`h-[420px] w-[288px] ${frameClassName}`}>
      <EmrOrderQueueSidePanel
        title="조제·처치"
        items={queueItems}
        statuses={queueStatuses}
        selectedItemId={selectedId}
        onSelectItem={setSelectedId}
        selectedDate={date}
        todayDate="2026-12-02"
        dateLabel="26.12.02 (수)"
        onDateChange={setDate}
      />
    </div>
  );
}

const patientQueueRows: PatientQueueDisplayRow[] = [
  {
    id: "lab-1",
    workspaceId: "demo",
    patientId: "patient-coco",
    requestedAt: "2026-12-02T01:05:00Z",
    status: "requested",
    priority: "normal",
    card: {
      patientName: "코코",
      guardianName: "이지은",
      receptionType: "외래",
      eventActorName: "오지훈",
      eventTime: "10:05",
      secondLineBadgeLabel: "검사",
      secondLineText: "혈청화학 10종",
      actionAriaLabel: "코코 혈청화학 업무 메뉴",
    },
  },
  {
    id: "lab-2",
    workspaceId: "demo",
    patientId: "patient-coco",
    requestedAt: "2026-12-02T01:10:00Z",
    status: "requested",
    priority: "normal",
    card: {
      patientName: "코코",
      guardianName: "이지은",
      receptionType: "외래",
      eventActorName: "오지훈",
      eventTime: "10:10",
      secondLineBadgeLabel: "영상",
      secondLineText: "흉부 방사선",
      actionAriaLabel: "코코 흉부 방사선 업무 메뉴",
    },
  },
  {
    id: "lab-3",
    workspaceId: "demo",
    patientId: "patient-haru",
    requestedAt: "2026-12-02T01:20:00Z",
    status: "requested",
    priority: "normal",
    card: {
      patientName: "하루",
      guardianName: "정민재",
      receptionType: "예약",
      eventActorName: "윤태오",
      eventTime: "10:20",
      secondLineBadgeLabel: "검사",
      secondLineText: "CBC 검사",
      actionAriaLabel: "하루 CBC 업무 메뉴",
    },
  },
];

export function PatientQueueExample() {
  const [active, setActive] = useState(true);
  const [selectedId, setSelectedId] = useState<string>();

  return (
    <div className="flex w-[288px] flex-col gap-2">
      <div className="flex items-center justify-end">
        <PatientQueueToggle active={active} disabled={false} onChange={() => setActive((value) => !value)} />
      </div>
      <div className={`h-[340px] ${frameClassName}`}>
        <EmrSubpanel>
          <EmrSubpanelBody density="queue">
            <PatientQueueContent
              active={active}
              allRows={patientQueueRows}
              rows={patientQueueRows}
              selectedId={selectedId}
              groupSort="latest"
              orderSort="request"
              onSelect={setSelectedId}
              onClearConditions={() => undefined}
            >
              <p className="px-3 py-6 text-center text-sm text-muted-foreground">오더별 보기입니다.</p>
            </PatientQueueContent>
          </EmrSubpanelBody>
        </EmrSubpanel>
      </div>
    </div>
  );
}

const profileTabs = [
  { value: "profile", label: "정보" },
  { value: "reservation", label: "예약", disabledReason: "예약 조회 권한이 필요합니다" },
  { value: "activity", label: "활동" },
];

/**
 * The panel moves focus to its close button when it mounts. `interactive={false}` keeps the
 * card copy inert, so opening the gallery page does not move focus or scroll to it.
 */
export function ProfilePanelExample({ interactive = true }: { interactive?: boolean }) {
  const [tab, setTab] = useState("profile");

  return (
    <div inert={!interactive} className="flex w-full justify-center">
      <EmrProfilePanel
        aria-label="환자 프로필"
        className="h-[400px] w-[380px] rounded-[var(--emr-radius-panel)] border border-[var(--emr-border-default)]"
        closeLabel="프로필 닫기"
        onClose={() => undefined}
        onTabChange={setTab}
        tabs={profileTabs}
        tabsLabel="프로필 탭"
        value={tab}
        identity={
          <EmrProfileIdentity
            avatar={
              <Avatar roundness="roundrect" className="size-full">
                <AvatarFallback>코코</AvatarFallback>
              </Avatar>
            }
            name="코코"
            badge={<Badge size="sm">환자</Badge>}
            description="코리안 숏헤어 · 중성화 암컷 · 4세"
            detail="보호자 이지은"
          />
        }
      >
        <EmrProfileTabPanel value={tab}>
          <EmrProfilePanelBody className="p-4">
            {tab === "profile" ? (
              <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-3 text-sm">
                <dt className="text-muted-foreground">체중</dt>
                <dd className="font-medium">4.1kg</dd>
                <dt className="text-muted-foreground">최근 방문</dt>
                <dd className="font-medium">2026-12-02</dd>
                <dt className="text-muted-foreground">환자 메모</dt>
                <dd className="font-medium">낯선 사람을 경계함</dd>
              </dl>
            ) : (
              <EmrProfilePanelState state="empty" label="기록된 활동이 없습니다" />
            )}
          </EmrProfilePanelBody>
        </EmrProfileTabPanel>
      </EmrProfilePanel>
    </div>
  );
}

const receiptRows = ["CBC 검사 결과", "혈청화학 10종 결과", "요검사 결과", "흉부 방사선 영상", "복부 초음파 영상"];

export function RightPanelExample() {
  return (
    <div className={`h-[320px] w-full ${frameClassName}`}>
      <EmrRightPanel
        className="bg-[var(--emr-surface-rightpanel)]"
        header={
          <EmrRightPanelHeader className="border-b border-[var(--emr-border-default)]">
            <h2 className="emr-text-body font-semibold">장비 검사 수신함</h2>
          </EmrRightPanelHeader>
        }
      >
        <EmrRightPanelBody>
          <ScrollArea className="min-h-0 flex-1">
            <ul className="grid gap-2 p-3">
              {receiptRows.map((row) => (
                <li
                  key={row}
                  className="rounded-md border border-[var(--emr-border-default)] bg-card p-3 text-sm"
                >
                  {row}
                </li>
              ))}
            </ul>
          </ScrollArea>
        </EmrRightPanelBody>
        <EmrRightPanelFooter size="compact" className="grid grid-cols-2 gap-2 p-3">
          <Button type="button" size="sm" variant="outline">
            닫기
          </Button>
          <Button type="button" size="sm">
            결과 연결
          </Button>
        </EmrRightPanelFooter>
      </EmrRightPanel>
    </div>
  );
}

export function RightPanelHeaderExample() {
  return (
    <div className="flex w-full flex-col gap-3">
      <div className={frameClassName}>
        <EmrRightPanelHeader>
          <h2 className="min-w-0 truncate text-sm font-semibold">장비 검사 수신함</h2>
        </EmrRightPanelHeader>
      </div>
      <div className={frameClassName}>
        <EmrRightPanelHeader className="justify-between gap-2">
          <h2 className="min-w-0 truncate text-sm font-semibold">보호자 프로필</h2>
          <EmrRightPanelHeaderIconButton aria-label="보호자 프로필 닫기">
            <CloseIcon aria-hidden="true" className="size-4" />
          </EmrRightPanelHeaderIconButton>
        </EmrRightPanelHeader>
      </div>
    </div>
  );
}

export function RightPanelHeaderIconButtonExample() {
  return (
    <div className="flex items-center justify-center gap-2">
      <EmrRightPanelHeaderIconButton aria-label="패널 접기">
        <CdsNavigationChevronsRightIcon aria-hidden="true" className="size-4" />
      </EmrRightPanelHeaderIconButton>
      <EmrRightPanelHeaderIconButton aria-label="패널 닫기">
        <CloseIcon aria-hidden="true" className="size-4" />
      </EmrRightPanelHeaderIconButton>
      <EmrRightPanelHeaderIconButton aria-label="패널 접기" disabled>
        <CdsNavigationChevronsRightIcon aria-hidden="true" className="size-4" />
      </EmrRightPanelHeaderIconButton>
    </div>
  );
}

/** The splash is a full-screen layer in the product. Here it is kept inside its own frame. */
export function WorkspaceEntryLoadingScreenExample() {
  return (
    <div className={`relative isolate h-56 w-full ${frameClassName}`}>
      <WorkspaceEntryLoadingScreen ready={false} className="absolute min-h-0" />
    </div>
  );
}

export function WorkEntryActionExample() {
  return (
    <div className="flex flex-wrap items-center justify-center gap-2">
      <EmrWorkEntryAction
        mode="start"
        scopeKey="demo:start"
        authorityKey="demo:start"
        assigneeName="최유나"
        description="조제 업무 화면을 엽니다."
        context={
          <>
            <strong>조제 · 경구약 3종</strong>
            <p>현재 담당: 최유나</p>
          </>
        }
        onConfirm={() => Promise.resolve(true)}
      />
      <EmrWorkEntryAction
        mode="claim"
        scopeKey="demo:claim"
        authorityKey="demo:claim"
        description="담당을 지정하면 업무가 바로 시작됩니다."
        context={
          <>
            <strong>검사 · 혈청화학 10종</strong>
            <p>현재 담당: 미지정</p>
          </>
        }
        onConfirm={() => Promise.resolve(true)}
      />
    </div>
  );
}

export function WorkEntryPageExample() {
  return (
    <div className={`h-[380px] w-full ${frameClassName}`}>
      <EmrWorkEntryPage
        header={
          <header className="flex flex-wrap items-center justify-between gap-3 px-8 py-6">
            <div className="flex min-w-0 items-center gap-3">
              <CdsGnbPillGnbIcon aria-hidden="true" className="size-6 shrink-0 text-muted-foreground" />
              <div className="min-w-0">
                <p className="text-lg font-semibold">콩이</p>
                <p className="text-sm text-muted-foreground">말티즈 · 4세 · 보호자 한가연</p>
              </div>
            </div>
            <EmrWorkEntryAction
              mode="claim"
              size="default"
              scopeKey="demo:page"
              authorityKey="demo:page"
              description="담당을 지정하면 업무가 바로 시작됩니다."
              context={
                <>
                  <strong>조제 · 경구약 3종</strong>
                  <p>현재 담당: 미지정</p>
                </>
              }
              onConfirm={() => Promise.resolve(true)}
            />
          </header>
        }
      >
        <EmrWorkEntrySection title="요청 정보">
          <EmrWorkEntrySummary
            items={[
              ["요청 일시", "12. 02. 10:20"],
              ["요청 수의사", "윤태오"],
              ["요청 항목", "경구약 3종"],
              ["담당자", "미지정"],
              ["시작 상태", "미시작"],
            ]}
          />
        </EmrWorkEntrySection>
        <EmrWorkEntrySection title="요청된 조제 오더">
          <div className="rounded-lg border border-border p-4 text-sm">
            <p className="font-medium">경구약 3종 · 5일분</p>
            <p className="mt-2 whitespace-pre-wrap">알약 복용이 어려워 가루약으로 조제합니다.</p>
          </div>
        </EmrWorkEntrySection>
      </EmrWorkEntryPage>
    </div>
  );
}
