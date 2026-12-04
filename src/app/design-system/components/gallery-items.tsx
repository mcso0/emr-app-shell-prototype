"use client";

import { useId, useState } from "react";
import { toast } from "sonner";

import {
  CdsActionsDownloadIcon,
  CdsActionsFilterIcon,
  CdsActionsPlusIcon,
  CdsActionsRefreshCwIcon,
  CdsActionsSearchIcon,
  CdsActionsSettingsIcon,
} from "@/components/cds-icons/actions-and-controls";
import { AnimalPatientAvatar } from "@/components/emr/animal-patient-avatar";
import { EmrFilterToggle } from "@/components/emr/filter-toggle";
import { EmrIconButton } from "@/components/emr/icon-button";
import { EmrInlineAlert } from "@/components/emr/inline-alert";
import { EmrInstructionFilterTabs } from "@/components/emr/instruction-filter-tabs";
import { EmrRequiredIndicator } from "@/components/emr/required-indicator";
import { EmrRowActionMenu } from "@/components/emr/row-action-menu";
import {
  EmrSidePanelCard,
  EmrSidePanelCardAction,
  EmrSidePanelIdentityLine,
  EmrSidePanelMetaBadge,
  EmrSidePanelStatusBadge,
  EmrSidePanelTypeBadge,
} from "@/components/emr/side-panel-card";
import { EmrTableCellText, EmrTableHeaderCell } from "@/components/emr/table-primitives";
import { EmrTaskQueueCard, type EmrTaskQueueCardItem } from "@/components/emr/task-queue-card";
import { ChevronDownIcon } from "@/components/icons";
import { Avatar, AvatarFallback, AvatarGroup, AvatarGroupCount } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/clinical/button";
import { ButtonGroup, ButtonGroupSeparator } from "@/components/clinical/button-group";
import { Checkbox } from "@/components/clinical/checkbox";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/clinical/input";
import { LineTabs } from "@/components/ui/line-tabs";
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover";
import { RadioGroup, RadioGroupItem } from "@/components/clinical/radio-group";
import { SegmentedControl } from "@/components/clinical/segmented-control";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/clinical/skeleton";
import { Switch } from "@/components/clinical/switch";
import { Table, TableBody, TableCell, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsList, TabsPanel, TabsTab } from "@/components/clinical/tabs";
import { Textarea } from "@/components/clinical/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/clinical/toggle-group";
import { IllustrationIcon, illustrationIconNames } from "@/components/clinical/illustration-icon";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

import { ButtonPreview, EmptyStatePreview, InlineAlertPreview, StatusBadgePreview } from "../component-previews";
import { DensityPreview } from "../docs/foundations/token-readouts";
import { Gallery, type GalleryCategory, type GalleryItem } from "../gallery";
import {
  AutocompleteExample,
  CardExample,
  ComboboxExample,
  CommandExample,
  ConfirmDialogExample,
  CopyLinkExample,
  DatePickerDayExample,
  DialogShellExample,
  FieldExample,
  InputOtpExample,
  LabelExample,
  PopoverShellExample,
  RegistrationPartsExample,
  ScrollAreaExample,
  SeparatorExample,
  SheetExample,
} from "./form-overlay-examples";
import {
  ContentAsidePanelExample,
  ContentHistoryListExample,
  HistoryControlsExample,
  InstructionHeaderStackExample,
  MainContentHeaderExample,
  MeasuredLoadingExample,
  ModuleListSidePanelExample,
  MotionIconExample,
  OrderGroupSectionExample,
  OrderQueueSidePanelExample,
  PageHeaderExample,
  PageLoadingBoundaryExample,
  PatientQueueExample,
  ProfilePanelExample,
  RightPanelExample,
  RightPanelHeaderExample,
  RightPanelHeaderIconButtonExample,
  WorkEntryActionExample,
  WorkEntryPageExample,
  WorkspaceEntryLoadingScreenExample,
} from "./panel-examples";
import {
  DataTableExample,
  SidePanelCollapsibleGroupExample,
  SidePanelMiniCalendarExample,
  SidePanelStateIconExample,
  SubpanelExample,
  TableCheckboxExample,
  TableFilterBuilderExample,
  TableFilterTriggerExample,
  TablePrimitivesExample,
  TableWorkspaceHeaderExample,
} from "./table-examples";

// Every name and record in these examples is synthetic.

const rowClassName = "flex flex-wrap items-center justify-center gap-2";
const columnClassName = "flex w-full flex-col gap-3";
const stripClassName =
  "flex items-center justify-between gap-3 rounded-[var(--emr-radius-panel)] border border-[var(--emr-border-default)] bg-[var(--emr-surface-panel)] py-2 pr-2 pl-3";
const sidePanelClassName =
  "flex w-[264px] max-w-full flex-col gap-1 rounded-lg bg-[var(--emr-surface-sidepanel)] p-3";

function ButtonDetail() {
  return (
    <div className="flex flex-col items-center gap-5">
      <ButtonPreview />
      <div className="flex flex-wrap items-end justify-center gap-2">
        <Button size="xs" variant="outline">
          저장
        </Button>
        <Button size="sm" variant="outline">
          저장
        </Button>
        <Button variant="outline">저장</Button>
        <Button size="lg" variant="outline">
          저장
        </Button>
        <Button size="xl" variant="outline">
          저장
        </Button>
      </div>
    </div>
  );
}

function IconButtonExample() {
  return (
    <div className="flex w-full flex-col gap-2">
      <div className={stripClassName}>
        <span className="emr-text-body font-medium text-foreground">조제 대기</span>
        <div className="flex items-center gap-1">
          <EmrIconButton aria-label="환자 검색">
            <CdsActionsSearchIcon aria-hidden="true" />
          </EmrIconButton>
          <EmrIconButton aria-label="목록 필터">
            <CdsActionsFilterIcon aria-hidden="true" />
          </EmrIconButton>
          <EmrIconButton aria-label="접수 추가">
            <CdsActionsPlusIcon aria-hidden="true" />
          </EmrIconButton>
        </div>
      </div>
      <div className={stripClassName}>
        <span className="emr-text-body font-medium text-foreground">검사 결과</span>
        <div className="flex items-center gap-1">
          <EmrIconButton aria-label="결과 새로 고침" iconSize="md">
            <CdsActionsRefreshCwIcon aria-hidden="true" />
          </EmrIconButton>
          <EmrIconButton aria-label="결과 내려받기" iconSize="md">
            <CdsActionsDownloadIcon aria-hidden="true" />
          </EmrIconButton>
          <EmrIconButton aria-label="표시 설정" iconSize="md" disabled>
            <CdsActionsSettingsIcon aria-hidden="true" />
          </EmrIconButton>
        </div>
      </div>
    </div>
  );
}

const buttonGroups: Array<{ label: string; action: string; size: "xs" | "sm" | "default"; disabled?: boolean }> = [
  { label: "조제", action: "조제 시작", size: "default" },
  { label: "처치", action: "처치 시작", size: "default", disabled: true },
  { label: "검사", action: "검사 완료", size: "sm" },
  { label: "수납", action: "수납 완료", size: "xs" },
];

function ButtonGroupExample() {
  return (
    <div className="flex flex-wrap items-center justify-center gap-3">
      {buttonGroups.map((group) => (
        <ButtonGroup key={group.label} aria-label={`${group.label} 상태 동작`}>
          <Button type="button" size={group.size} disabled={group.disabled}>
            {group.action}
          </Button>
          <ButtonGroupSeparator />
          <Button
            type="button"
            size={group.size === "xs" ? "icon-xs" : group.size === "sm" ? "icon-sm" : "icon"}
            disabled={group.disabled}
            aria-label={`${group.label} 상태 동작 더 보기`}
          >
            <ChevronDownIcon aria-hidden="true" />
          </Button>
        </ButtonGroup>
      ))}
    </div>
  );
}

function DropdownMenuExample() {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button type="button" variant="outline" />}>
        작업 메뉴
        <ChevronDownIcon aria-hidden="true" data-icon="inline-end" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-48">
        <DropdownMenuGroup>
          <DropdownMenuLabel>콩이</DropdownMenuLabel>
          <DropdownMenuItem>상세 보기</DropdownMenuItem>
          <DropdownMenuItem disabled>차트 보기</DropdownMenuItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive">접수 취소</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

const actionRows = [
  { patient: "콩이", guardian: "한가연" },
  { patient: "코코", guardian: "이지은" },
  { patient: "하루", guardian: "정민재" },
];

function RowActionMenuExample() {
  return (
    <ul className="w-full divide-y divide-[var(--emr-border-subtle)] overflow-hidden rounded-[var(--emr-radius-panel)] border border-[var(--emr-border-default)] bg-[var(--emr-surface-panel)]">
      {actionRows.map((row) => (
        <li key={row.patient} className="flex items-center justify-between gap-3 py-1.5 pr-2 pl-3">
          <span className="emr-text-body text-foreground">
            {row.patient} · {row.guardian}
          </span>
          <EmrRowActionMenu
            ariaLabel={`${row.patient} 행 작업`}
            items={[
              {
                key: "open",
                label: "상세 보기",
                description: "프로필을 엽니다",
                onSelect: () => toast.success(`${row.patient} 프로필을 열었습니다.`),
              },
              { key: "chart", label: "차트 보기", description: "진료 화면으로 이동합니다" },
              { key: "cancel", label: "접수 취소", variant: "destructive", disabled: true },
            ]}
          />
        </li>
      ))}
    </ul>
  );
}

function InputExample() {
  const id = useId();

  return (
    <div className={columnClassName}>
      <Field>
        <FieldLabel htmlFor={id}>환자 이름</FieldLabel>
        <Input id={id} placeholder="예: 콩이" />
      </Field>
      <Input aria-label="체중" aria-invalid defaultValue="3.4.2kg" />
      <Input aria-label="차트 번호" disabled defaultValue="A-1024" />
    </div>
  );
}

function TextareaExample() {
  const id = useId();

  return (
    <div className={columnClassName}>
      <Field>
        <FieldLabel htmlFor={id}>상담 메모</FieldLabel>
        <Textarea
          id={id}
          defaultValue={"알약 복용이 어렵다고 합니다.\n가루약으로 바꿔 조제합니다."}
          className="max-h-28"
        />
      </Field>
      <Textarea aria-label="환자 메모" placeholder="환자 메모를 입력해 주세요." className="max-h-28" />
    </div>
  );
}

function CheckboxExample() {
  const id = useId();

  return (
    <div className="flex flex-col gap-3">
      <Field orientation="horizontal">
        <Checkbox id={`${id}-revisit`} defaultChecked />
        <FieldLabel htmlFor={`${id}-revisit`}>재진 환자</FieldLabel>
      </Field>
      <Field orientation="horizontal">
        <Checkbox id={`${id}-guardian`} />
        <FieldLabel htmlFor={`${id}-guardian`}>보호자 동행</FieldLabel>
      </Field>
      <Field orientation="horizontal">
        <Checkbox id={`${id}-orders`} indeterminate />
        <FieldLabel htmlFor={`${id}-orders`}>오더 전체 선택</FieldLabel>
      </Field>
      <Field orientation="horizontal">
        <Checkbox id={`${id}-consent`} defaultChecked disabled />
        <FieldLabel htmlFor={`${id}-consent`}>문자 수신 동의</FieldLabel>
      </Field>
    </div>
  );
}

function SwitchExample() {
  const id = useId();

  return (
    <div className="flex flex-col gap-3">
      <Field orientation="horizontal">
        <Switch id={`${id}-booking`} defaultChecked />
        <FieldLabel htmlFor={`${id}-booking`}>예약 알림 발송</FieldLabel>
      </Field>
      <Field orientation="horizontal">
        <Switch id={`${id}-message`} />
        <FieldLabel htmlFor={`${id}-message`}>문자 알림 발송</FieldLabel>
      </Field>
      <Field orientation="horizontal">
        <Switch id={`${id}-holiday`} defaultChecked disabled />
        <FieldLabel htmlFor={`${id}-holiday`}>휴진일 안내</FieldLabel>
      </Field>
    </div>
  );
}

const radioOptions = [
  { value: "waiting", label: "대기중" },
  { value: "preparing", label: "조제중" },
  { value: "done", label: "완료" },
  { value: "canceled", label: "취소", disabled: true },
];

function RadioGroupExample() {
  return (
    <RadioGroup defaultValue="waiting" aria-label="조제 상태">
      {radioOptions.map((option) => (
        <RadioGroupItem key={option.value} value={option.value} disabled={option.disabled}>
          {option.label}
        </RadioGroupItem>
      ))}
    </RadioGroup>
  );
}

function SelectExample() {
  return (
    <div className={columnClassName}>
      <Select defaultValue="대기중">
        <SelectTrigger aria-label="조제 상태" className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent align="start">
          <SelectGroup>
            <SelectLabel>조제 상태</SelectLabel>
            <SelectItem value="대기중">대기중</SelectItem>
            <SelectItem value="조제중">조제중</SelectItem>
            <SelectItem value="완료">완료</SelectItem>
          </SelectGroup>
        </SelectContent>
      </Select>
      <Select>
        <SelectTrigger aria-label="담당자" className="w-full">
          <SelectValue placeholder="담당자 선택" />
        </SelectTrigger>
        <SelectContent align="start">
          <SelectGroup>
            <SelectLabel>담당자</SelectLabel>
            <SelectItem value="최유나">최유나</SelectItem>
            <SelectItem value="오지훈">오지훈</SelectItem>
            <SelectItem value="윤태오">윤태오</SelectItem>
          </SelectGroup>
        </SelectContent>
      </Select>
      <Select defaultValue="외래" disabled>
        <SelectTrigger aria-label="접수 구분" className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent align="start">
          <SelectItem value="외래">외래</SelectItem>
        </SelectContent>
      </Select>
    </div>
  );
}

type QueueFilter = "all" | "waiting" | "done";

const queueFilters: Array<{ value: QueueFilter; label: string }> = [
  { value: "all", label: "전체" },
  { value: "waiting", label: "대기중" },
  { value: "done", label: "완료" },
];

const countedQueueFilters = [
  { value: "all" as const, label: "전체", count: 8 },
  { value: "waiting" as const, label: "대기중", count: 3 },
  { value: "done" as const, label: "완료", disabled: true },
];

function SegmentedControlExample() {
  const [filter, setFilter] = useState<QueueFilter>("all");
  const [counted, setCounted] = useState<QueueFilter>("all");

  return (
    <div className="flex flex-col items-center gap-4">
      <SegmentedControl
        aria-label="대기열 필터"
        size="md"
        value={filter}
        items={queueFilters}
        onValueChange={setFilter}
      />
      <SegmentedControl
        aria-label="대기열 개수 필터"
        size="sm"
        value={counted}
        items={countedQueueFilters}
        onValueChange={setCounted}
      />
      {/* xs: side panel list headers, where the tabs share one row with icon buttons. */}
      <SegmentedControl
        aria-label="대기열 목록 머리 필터"
        size="xs"
        value={counted}
        items={countedQueueFilters}
        onValueChange={setCounted}
      />
    </div>
  );
}

const weekdays = ["월", "화", "수", "목", "금", "토", "일"];
const dayParts = ["오전", "오후", "야간"];

function ToggleGroupExample() {
  return (
    <div className="flex flex-col items-center gap-4">
      {/* filled: an on/off set where several are pressed at once, as on the 운영시간 관리 screen. */}
      <ToggleGroup
        aria-label="운영 요일"
        variant="filled"
        multiple
        size="sm"
        defaultValue={["월", "화", "수", "목", "금"]}
      >
        {weekdays.map((day) => (
          <ToggleGroupItem key={day} value={day} aria-label={`${day}요일`}>
            {day}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <ToggleGroup aria-label="진료 시간대" multiple defaultValue={["오전", "오후"]}>
        {dayParts.map((part) => (
          <ToggleGroupItem key={part} value={part}>
            {part}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </div>
  );
}

function IllustrationIconExample() {
  return (
    <ul className="grid grid-cols-5 gap-2" aria-label="일러스트 아이콘">
      {illustrationIconNames.map((name) => (
        <li key={name} title={name} className="flex size-8 items-center justify-center rounded-(--radius-chip) bg-state-hover">
          <IllustrationIcon name={name} aria-label={name} />
        </li>
      ))}
    </ul>
  );
}

function FilterToggleExample() {
  const [includeCompleted, setIncludeCompleted] = useState(false);
  const [mineOnly, setMineOnly] = useState(true);
  const [reRequested, setReRequested] = useState(true);

  return (
    <div className="flex flex-col items-center gap-3">
      <div className={rowClassName}>
        <EmrFilterToggle pressed={includeCompleted} onPressedChange={setIncludeCompleted}>
          완료 포함
        </EmrFilterToggle>
        <EmrFilterToggle pressed={mineOnly} onPressedChange={setMineOnly}>
          내 담당만
        </EmrFilterToggle>
      </div>
      <div className={rowClassName}>
        <EmrFilterToggle size="sm" pressed={reRequested} onPressedChange={setReRequested}>
          재요청만
        </EmrFilterToggle>
        <EmrFilterToggle size="sm" pressed={false} disabled>
          취소 포함
        </EmrFilterToggle>
      </div>
    </div>
  );
}

function RequiredIndicatorExample() {
  const id = useId();

  return (
    <div className={columnClassName}>
      <Field>
        <FieldLabel htmlFor={`${id}-name`}>
          <span>
            보호자명
            <EmrRequiredIndicator className="ml-0.5" />
          </span>
        </FieldLabel>
        <Input id={`${id}-name`} name="guardianName" required defaultValue="한가연" />
      </Field>
      <Field>
        <FieldLabel htmlFor={`${id}-phone`}>
          <span>
            연락처
            <EmrRequiredIndicator className="ml-0.5" />
          </span>
        </FieldLabel>
        <Input id={`${id}-phone`} name="guardianPhone" type="tel" required placeholder="예: 010-0000-0000" />
      </Field>
    </div>
  );
}

function TabsExample() {
  return (
    <div className="flex w-full flex-col gap-5">
      <Tabs defaultValue="summary">
        <TabsList aria-label="환자 정보">
          <TabsTab value="summary">요약</TabsTab>
          <TabsTab value="orders">오더</TabsTab>
          <TabsTab value="history">이력</TabsTab>
        </TabsList>
        <TabsPanel value="summary">콩이 · 말티즈 · 3세</TabsPanel>
        <TabsPanel value="orders">항생제 세트 A · 조제중</TabsPanel>
        <TabsPanel value="history">최근 방문 기록이 2건 있습니다.</TabsPanel>
      </Tabs>
      <Tabs defaultValue="oral">
        <TabsList aria-label="처방 구분">
          <TabsTab value="oral">경구제</TabsTab>
          <TabsTab value="topical">외용제</TabsTab>
          <TabsTab value="injection" disabled>
            주사제
          </TabsTab>
        </TabsList>
        <TabsPanel value="oral">경구 항생제 · 1일 2회</TabsPanel>
        <TabsPanel value="topical">피부 연고 · 1일 1회</TabsPanel>
        <TabsPanel value="injection">주사제 처방이 없습니다.</TabsPanel>
      </Tabs>
    </div>
  );
}

function LineTabsExample() {
  const [filter, setFilter] = useState("all");
  const [group, setGroup] = useState("oral");

  return (
    <div className="flex flex-col items-center gap-4">
      <LineTabs
        aria-label="조제 목록 필터"
        value={filter}
        onValueChange={setFilter}
        items={[
          { value: "all", label: "전체", count: 8 },
          { value: "waiting", label: "대기중", count: 3 },
          { value: "done", label: "완료", disabled: true },
        ]}
      />
      <LineTabs
        aria-label="처방 구분 필터"
        value={group}
        onValueChange={setGroup}
        items={[
          { value: "oral", label: "경구제" },
          { value: "topical", label: "외용제" },
          { value: "injection", label: "주사제" },
        ]}
      />
    </div>
  );
}

type OrderGroup = "all" | "oral" | "other";

const orderRows: Array<{ id: string; name: string; usage: string; group: Exclude<OrderGroup, "all"> }> = [
  { id: "order-1", name: "경구 항생제", usage: "1일 2회", group: "oral" },
  { id: "order-2", name: "위장 보호제", usage: "1일 2회", group: "oral" },
  { id: "order-3", name: "복약 지도", usage: "보호자 설명", group: "other" },
];

function InstructionFilterTabsExample() {
  const [group, setGroup] = useState<OrderGroup>("all");

  return (
    <div className="flex w-full flex-col gap-1">
      <EmrInstructionFilterTabs
        aria-label="오더 그룹 필터"
        value={group}
        onValueChange={setGroup}
        items={[
          { value: "all", label: "전체", count: 3 },
          { value: "oral", label: "경구제", count: 2 },
          { value: "other", label: "기타", count: 1 },
        ]}
      />
      <Table density="compact" layout="fill">
        <TableBody>
          {orderRows
            .filter((row) => group === "all" || row.group === group)
            .map((row) => (
              <TableRow key={row.id}>
                <TableCell>
                  <EmrTableCellText>{row.name}</EmrTableCellText>
                </TableCell>
                <TableCell>
                  <EmrTableCellText>{row.usage}</EmrTableCellText>
                </TableCell>
              </TableRow>
            ))}
        </TableBody>
      </Table>
    </div>
  );
}

function BadgeExample() {
  return (
    <div className="flex flex-col items-center gap-3">
      <div className={rowClassName}>
        <Badge>초진</Badge>
        <Badge variant="secondary">재진</Badge>
        <Badge variant="outline">수동 입력</Badge>
      </div>
      <div className={rowClassName}>
        <Badge variant="secondary" size="md">
          예방접종
        </Badge>
        <Badge variant="destructive" size="md">
          알레르기
        </Badge>
      </div>
      <div className={rowClassName}>
        <Badge size="count">3</Badge>
        <Badge variant="secondary" size="count">
          5
        </Badge>
        <Badge variant="destructive" size="count">
          2
        </Badge>
      </div>
    </div>
  );
}

function InlineAlertDetail() {
  return (
    <div className="flex w-full flex-col gap-3">
      <EmrInlineAlert severity="info" title="외부 검사 결과는 다음 날 오전에 들어옵니다." />
      <EmrInlineAlert severity="success" title="메모를 저장했습니다." />
      <EmrInlineAlert
        severity="warning"
        title="검사 결과 일부를 불러오지 못했습니다."
        action={
          <Button size="sm" variant="outline">
            다시 시도
          </Button>
        }
      />
      <EmrInlineAlert severity="error" title="메모를 저장하지 못했습니다.">
        입력한 내용은 그대로입니다.
      </EmrInlineAlert>
    </div>
  );
}

const skeletonRows = ["w-1/3", "w-1/4", "w-2/5"];

function SkeletonExample() {
  return (
    <ul
      className="w-full divide-y divide-border overflow-hidden rounded-md border border-border bg-card"
      aria-busy="true"
      aria-label="환자 목록을 불러오는 중입니다"
    >
      {skeletonRows.map((width) => (
        <li key={width} className="flex items-center gap-3 p-3">
          <Skeleton className="size-8 rounded-full" />
          <div className="grid flex-1 gap-2">
            <Skeleton className={cn("h-3", width)} />
            <Skeleton className="h-3 w-3/4" />
          </div>
        </li>
      ))}
    </ul>
  );
}

const tooltipActions = [
  { label: "환자 검색", icon: CdsActionsSearchIcon },
  { label: "목록 필터", icon: CdsActionsFilterIcon },
  { label: "새로 고침", icon: CdsActionsRefreshCwIcon },
];

function TooltipExample() {
  return (
    <div className="flex items-center gap-2">
      {tooltipActions.map(({ label, icon: Icon }) => (
        <Tooltip key={label}>
          <TooltipTrigger
            render={
              <Button type="button" variant="outline" size="icon" aria-label={label}>
                <Icon aria-hidden="true" />
              </Button>
            }
          />
          <TooltipContent side="bottom">{label}</TooltipContent>
        </Tooltip>
      ))}
    </div>
  );
}

function ToastExample() {
  return (
    <div className="flex flex-col items-stretch gap-2">
      <Button variant="outline" onClick={() => toast.success("조제를 완료했습니다.")}>
        완료 알림 보기
      </Button>
      <Button variant="outline" onClick={() => toast.error("조제를 완료하지 못했습니다.")}>
        실패 알림 보기
      </Button>
    </div>
  );
}

function TableExample() {
  return (
    <div className="w-full overflow-hidden rounded-[var(--emr-radius-panel)] border border-[var(--emr-border-default)]">
      <Table density="compact" layout="fill">
        <TableHeader>
          <TableRow>
            <EmrTableHeaderCell>지시 항목</EmrTableHeaderCell>
            <EmrTableHeaderCell>용법</EmrTableHeaderCell>
          </TableRow>
        </TableHeader>
        <TableBody>
          {orderRows.map((row) => (
            <TableRow key={row.id}>
              <TableCell>
                <EmrTableCellText>{row.name}</EmrTableCellText>
              </TableCell>
              <TableCell>
                <EmrTableCellText>{row.usage}</EmrTableCellText>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

const queueCardItems: Array<EmrTaskQueueCardItem & { id: string }> = [
  {
    id: "queue-re-request",
    actionAriaLabel: "코코 업무 메뉴",
    assigneeName: "최유나",
    eventActorName: "오지훈",
    eventKind: "reRequest",
    eventTime: "10:05",
    guardianName: "이지은",
    patientName: "코코",
    receptionType: "외래",
    secondLineBadgeLabel: "조제",
    secondLineText: "피부 연고 · 용량 확인",
  },
  {
    id: "queue-request",
    actionAriaLabel: "콩이 업무 메뉴",
    eventActorName: "윤태오",
    eventKind: "request",
    eventTime: "10:20",
    guardianName: "한가연",
    patientName: "콩이",
    receptionType: "예약",
    secondLineBadgeLabel: "조제",
    secondLineText: "경구약 3종 · 5일분",
  },
];

function QueueCardExample() {
  const [selectedId, setSelectedId] = useState(queueCardItems[0].id);

  return (
    <div className={sidePanelClassName}>
      {queueCardItems.map(({ id, ...item }) => (
        <EmrTaskQueueCard key={id} selected={selectedId === id} onSelect={() => setSelectedId(id)} item={item} />
      ))}
    </div>
  );
}

const sidePanelCards = [
  { id: "side-kong", patient: "콩이", guardian: "한가연", type: "접수", status: "10:30 요청", assignee: "최유나" },
  { id: "side-moka", patient: "모카", guardian: "최하린", type: "예약", status: "11:00 예약", assignee: "오지훈" },
];

function SidePanelCardExample() {
  const [selectedId, setSelectedId] = useState(sidePanelCards[0].id);

  return (
    <div className={sidePanelClassName}>
      {sidePanelCards.map((card) => (
        <EmrSidePanelCard
          key={card.id}
          selected={selectedId === card.id}
          selectionVariant="modulePanel"
          onSelect={() => setSelectedId(card.id)}
        >
          <div className="grid gap-2">
            <EmrSidePanelIdentityLine
              patientName={card.patient}
              guardianName={card.guardian}
              typeBadge={<EmrSidePanelTypeBadge label={card.type} />}
              action={
                <EmrSidePanelCardAction
                  ariaLabel={`${card.patient} 항목 더보기`}
                  items={[{ key: "detail", label: "상세 보기" }]}
                />
              }
            />
            <div className="flex min-w-0 items-center gap-1.5">
              <EmrSidePanelStatusBadge>{card.status}</EmrSidePanelStatusBadge>
              <EmrSidePanelMetaBadge label="담당" value={card.assignee} />
            </div>
          </div>
        </EmrSidePanelCard>
      ))}
    </div>
  );
}

const staff = [
  { name: "최유나", initial: "최" },
  { name: "오지훈", initial: "오" },
  { name: "윤태오", initial: "윤" },
];
const avatarSizes = ["sm", "default", "lg"] as const;

function AvatarExample() {
  return (
    <div className="flex flex-col items-center gap-4">
      {(["round", "roundrect"] as const).map((roundness) => (
        <div key={roundness} className="flex items-center gap-3">
          {staff.map((person, index) => (
            <Avatar
              key={person.name}
              size={avatarSizes[index]}
              roundness={roundness}
              role="img"
              aria-label={`담당 ${person.name}`}
            >
              <AvatarFallback>{person.initial}</AvatarFallback>
            </Avatar>
          ))}
        </div>
      ))}
      <AvatarGroup role="group" aria-label="오늘 근무 직원">
        {staff.map((person) => (
          <Avatar key={person.name} role="img" aria-label={person.name}>
            <AvatarFallback>{person.initial}</AvatarFallback>
          </Avatar>
        ))}
        <AvatarGroupCount aria-label="그 밖의 직원 2명">+2</AvatarGroupCount>
      </AvatarGroup>
    </div>
  );
}

const patientPhoto = "/avatars/patient-avatar-choco.png";

function PatientAvatarExample() {
  return (
    <div className="flex flex-col items-center gap-4">
      <div className="flex items-end gap-3">
        <AnimalPatientAvatar alt="모카 프로필" size="lg" src={patientPhoto} />
        <AnimalPatientAvatar alt="모카 프로필" size="md" src={patientPhoto} />
        <AnimalPatientAvatar alt="모카 프로필" size="sm" src={patientPhoto} />
        <AnimalPatientAvatar alt="모카 프로필" size="table" src={patientPhoto} />
      </div>
      <div className="flex items-center gap-3">
        <AnimalPatientAvatar alt="콩이 프로필" size="md" />
        <AnimalPatientAvatar alt="하루 프로필" size="md" state="loading" />
        <AnimalPatientAvatar alt="코코 프로필" size="md" state="error" />
      </div>
    </div>
  );
}

function DialogExample() {
  return (
    <Dialog>
      <DialogTrigger render={<Button type="button" variant="outline" />}>처방 취소</DialogTrigger>
      <DialogContent showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>처방을 취소하시겠습니까?</DialogTitle>
          <DialogDescription>취소한 처방은 조제 대기열에서 빠집니다.</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose render={<Button type="button" variant="outline" />}>닫기</DialogClose>
          <DialogClose render={<Button type="button" variant="destructive" />}>처방 취소</DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function PopoverExample() {
  return (
    <Popover>
      <PopoverTrigger render={<Button type="button" variant="outline" />}>
        <CdsActionsFilterIcon aria-hidden="true" />
        필터 열기
      </PopoverTrigger>
      <PopoverContent align="start" sideOffset={6} className="w-60">
        <PopoverHeader>
          <PopoverTitle>접수 필터</PopoverTitle>
          <PopoverDescription>현재 적용된 조건입니다.</PopoverDescription>
        </PopoverHeader>
        <div className="flex items-center justify-between gap-3">
          <span>상태</span>
          <span className="text-muted-foreground">대기중</span>
        </div>
      </PopoverContent>
    </Popover>
  );
}

const componentCategories: GalleryCategory[] = [
  { value: "all", label: "전체" },
  { value: "action", label: "동작" },
  { value: "input", label: "입력" },
  { value: "navigation", label: "탐색" },
  { value: "layout", label: "화면 구성" },
  { value: "feedback", label: "상태와 알림" },
  { value: "data", label: "표와 목록" },
  { value: "overlay", label: "오버레이" },
];

const componentItems: GalleryItem[] = [
  {
    id: "button",
    name: "Button",
    localName: "버튼",
    category: "action",
    summary: "저장, 취소, 삭제처럼 사용자가 직접 실행하는 명령에 쓰는 버튼입니다.",
    preview: <ButtonPreview />,
    detail: <ButtonDetail />,
    points: [
      "주 동작은 기본 모양, 보조 동작은 테두리나 보조 모양을 씁니다.",
      "화면 이동에는 버튼 대신 링크를 씁니다.",
      "아이콘만 있는 버튼에는 접근성 이름을 넣습니다.",
    ],
    source: "src/components/clinical/button.tsx",
    docsHref: "/design-system/docs/foundations#density-control",
  },
  {
    id: "icon-button",
    name: "Icon Button",
    localName: "아이콘 버튼",
    category: "action",
    summary: "글자 없이 아이콘만 보여 주는 24px 버튼입니다.",
    preview: <IconButtonExample />,
    previewWidth: 184,
    points: ["아이콘만으로는 뜻을 읽을 수 없으므로 접근성 이름을 넣습니다."],
    source: "src/components/emr/icon-button.tsx",
  },
  {
    id: "button-group",
    name: "Button Group",
    localName: "버튼 그룹",
    category: "action",
    summary: "주 동작과 그에 딸린 메뉴 버튼을 한 덩어리로 묶은 버튼입니다.",
    preview: <ButtonGroupExample />,
    previewWidth: 248,
    source: "src/components/clinical/button-group.tsx",
  },
  {
    id: "dropdown-menu",
    name: "Dropdown Menu",
    localName: "드롭다운 메뉴",
    category: "action",
    summary: "버튼을 누르면 펼쳐지는 동작 목록입니다.",
    preview: <DropdownMenuExample />,
    previewWidth: 132,
    source: "src/components/ui/dropdown-menu.tsx",
  },
  {
    id: "row-action-menu",
    name: "Row Action Menu",
    localName: "행 동작 메뉴",
    category: "action",
    summary: "표나 목록의 한 행에 딸린 동작을 모은 더보기 메뉴입니다.",
    preview: <RowActionMenuExample />,
    previewWidth: 208,
    points: [
      "행 동작을 짧은 메뉴로 묶고 위험한 동작을 분리할 때 씁니다.",
      "행의 주요 업무를 더보기 메뉴 안에 숨기지 않습니다.",
    ],
    source: "src/components/emr/row-action-menu.tsx",
    docsHref: "/design-system/docs/patterns#table-patterns",
  },
  {
    id: "copy-link-button",
    name: "Copy Link Button",
    localName: "링크 복사 버튼",
    category: "action",
    summary: "지금 보는 업무 화면의 주소를 복사하는 버튼입니다.",
    preview: <CopyLinkExample />,
    previewWidth: 132,
    source: "src/components/emr/copy-link-button.tsx",
  },
  {
    id: "work-entry-action",
    name: "Work Entry Action",
    localName: "업무 시작 버튼",
    category: "action",
    summary: "업무를 맡거나 시작하기 전에 확인 창을 거치는 버튼입니다.",
    preview: <WorkEntryActionExample />,
    previewWidth: 264,
    source: "src/components/emr/work-entry-action.tsx",
  },
  {
    id: "right-panel-header-icon-button",
    name: "Panel Header Icon Button",
    localName: "패널 헤더 아이콘 버튼",
    category: "action",
    summary: "오른쪽 패널 헤더에서 접기와 닫기에 쓰는 아이콘 버튼입니다.",
    preview: <RightPanelHeaderIconButtonExample />,
    previewWidth: 132,
    points: ["아이콘만 있으므로 접근성 이름을 넣습니다."],
    source: "src/components/emr/right-panel-header-icon-button.tsx",
  },
  {
    id: "input",
    name: "Input",
    localName: "입력창",
    category: "input",
    summary: "한 줄 글자를 입력하는 컨트롤입니다.",
    preview: <InputExample />,
    previewWidth: 208,
    source: "src/components/clinical/input.tsx",
  },
  {
    id: "textarea",
    name: "Textarea",
    localName: "여러 줄 입력창",
    category: "input",
    summary: "여러 줄 글자를 입력하는 컨트롤입니다. 내용에 맞춰 높이가 늘어납니다.",
    preview: <TextareaExample />,
    previewWidth: 236,
    source: "src/components/clinical/textarea.tsx",
  },
  {
    id: "checkbox",
    name: "Checkbox",
    localName: "체크박스",
    category: "input",
    summary: "여러 항목을 각각 켜고 끄는 선택 컨트롤입니다.",
    preview: <CheckboxExample />,
    previewWidth: 152,
    source: "src/components/clinical/checkbox.tsx",
  },
  {
    id: "switch",
    name: "Switch",
    localName: "스위치",
    category: "input",
    summary: "설정 하나를 바로 켜고 끄는 컨트롤입니다.",
    preview: <SwitchExample />,
    previewWidth: 168,
    source: "src/components/clinical/switch.tsx",
  },
  {
    id: "radio-group",
    name: "Radio Group",
    localName: "라디오 그룹",
    category: "input",
    summary: "여러 값 가운데 하나만 고르는 컨트롤입니다.",
    preview: <RadioGroupExample />,
    previewWidth: 152,
    source: "src/components/clinical/radio-group.tsx",
  },
  {
    id: "select",
    name: "Select",
    localName: "셀렉트",
    category: "input",
    summary: "펼침 목록에서 값 하나를 고르는 컨트롤입니다.",
    preview: <SelectExample />,
    previewWidth: 192,
    source: "src/components/ui/select.tsx",
  },
  {
    id: "segmented-control",
    name: "Segmented Control",
    localName: "세그먼티드 컨트롤",
    category: "input",
    summary: "작은 필터나 화면 모드를 고르는 컨트롤입니다.",
    points: ["크기는 md 28px, sm 24px, xs 24px(조각 20px, 좌우 6px)입니다. xs는 아이콘 버튼과 한 줄에 놓는 사이드 패널 목록 머리에 씁니다."],
    preview: <SegmentedControlExample />,
    previewWidth: 208,
    source: "src/components/clinical/segmented-control.tsx",
  },
  {
    id: "toggle-group",
    name: "Toggle Group",
    localName: "토글 그룹",
    category: "input",
    summary: "여러 토글을 한 줄로 묶은 컨트롤입니다.",
    preview: <ToggleGroupExample />,
    previewWidth: 248,
    points: [
      "반드시 하나를 골라야 하면 세그먼티드 컨트롤을 씁니다.",
      "기본 모습에서 눌린 항목은 테두리를 그대로 두고 바탕 12%(state-pressed)와 진한 글자로 표시합니다.",
      "filled 모습은 회색 바탕 위에 조각을 떼어 놓고 눌린 조각을 잉크로 채웁니다. 운영 요일처럼 켜고 끄는 묶음에 씁니다.",
    ],
    source: "src/components/clinical/toggle-group.tsx",
  },
  {
    id: "filter-toggle",
    name: "Filter Toggle",
    localName: "필터 토글",
    category: "input",
    summary: "조건 하나를 켜고 끄는 필터 버튼입니다.",
    preview: <FilterToggleExample />,
    source: "src/components/emr/filter-toggle.tsx",
  },
  {
    id: "required-indicator",
    name: "Required Indicator",
    localName: "필수 표시",
    category: "input",
    summary: "필수 입력임을 알리는 별표입니다.",
    preview: <RequiredIndicatorExample />,
    previewWidth: 208,
    points: ["별표는 화면 낭독기가 읽지 않습니다. 입력창에도 필수 속성을 함께 넣습니다."],
    source: "src/components/emr/required-indicator.tsx",
  },
  {
    id: "field",
    name: "Field",
    localName: "필드",
    category: "input",
    summary: "라벨, 입력, 도움말, 오류 문구를 한 묶음으로 배치합니다.",
    preview: <FieldExample />,
    previewWidth: 248,
    source: "src/components/ui/field.tsx",
  },
  {
    id: "label",
    name: "Label",
    localName: "라벨",
    category: "input",
    summary: "입력 하나의 이름을 보여 주는 라벨입니다.",
    preview: <LabelExample />,
    previewWidth: 208,
    source: "src/components/ui/label.tsx",
  },
  {
    id: "input-otp",
    name: "Input OTP",
    localName: "인증 코드 입력",
    category: "input",
    summary: "이메일로 받은 인증 코드를 한 칸씩 입력합니다.",
    preview: <InputOtpExample />,
    previewWidth: 264,
    source: "src/components/ui/input-otp.tsx",
  },
  {
    id: "autocomplete",
    name: "Autocomplete",
    localName: "자동 완성 입력",
    category: "input",
    summary: "추천에서 고르거나 직접 입력할 수 있는 입력입니다.",
    preview: <AutocompleteExample />,
    previewWidth: 208,
    points: ["목록에 없는 값도 입력할 수 있습니다."],
    source: "src/components/ui/autocomplete.tsx",
  },
  {
    id: "combobox",
    name: "Combobox",
    localName: "검색 선택",
    category: "input",
    summary: "검색해서 목록에 있는 항목 하나를 고르는 입력입니다.",
    preview: <ComboboxExample />,
    previewWidth: 208,
    points: ["목록에 있는 값만 고를 수 있습니다."],
    source: "src/components/ui/combobox.tsx",
  },
  {
    id: "command",
    name: "Command",
    localName: "명령 목록",
    category: "input",
    summary: "검색어로 목록을 좁혀서 항목을 고르는 목록입니다.",
    preview: <CommandExample />,
    previewWidth: 240,
    source: "src/components/ui/command.tsx",
  },
  {
    id: "date-picker-day-button",
    name: "Date Picker Day Button",
    localName: "날짜 버튼",
    category: "input",
    summary: "날짜 선택 달력의 하루를 나타내는 버튼입니다.",
    preview: <DatePickerDayExample />,
    previewWidth: 264,
    source: "src/components/emr/date-picker-day-button.tsx",
  },
  {
    id: "side-panel-mini-calendar",
    name: "Mini Calendar",
    localName: "간이 달력",
    category: "input",
    summary: "사이드 패널에서 날짜를 바꾸는 작은 달력입니다.",
    preview: <SidePanelMiniCalendarExample />,
    previewWidth: 288,
    source: "src/components/emr/side-panel-mini-calendar.tsx",
  },
  {
    id: "registration-dialog",
    name: "Registration Form",
    localName: "등록 폼 구성",
    category: "input",
    summary: "보호자와 환자 등록 창의 구역, 입력 줄, 확인 항목입니다.",
    preview: <RegistrationPartsExample />,
    previewWidth: 408,
    source: "src/components/emr/registration-dialog.tsx",
  },
  {
    id: "tabs",
    name: "Tabs",
    localName: "탭",
    category: "navigation",
    summary: "같은 자리에서 내용을 바꿔 보는 탭입니다.",
    preview: <TabsExample />,
    source: "src/components/clinical/tabs.tsx",
  },
  {
    id: "line-tabs",
    name: "Line Tabs",
    localName: "라인 탭",
    category: "navigation",
    summary: "목록을 나누는 밑줄 모양 필터입니다. 항목마다 개수를 보여 줄 수 있습니다.",
    preview: <LineTabsExample />,
    previewWidth: 200,
    source: "src/components/ui/line-tabs.tsx",
  },
  {
    id: "instruction-filter-tabs",
    name: "Instruction Filter Tabs",
    localName: "오더 그룹 필터",
    category: "navigation",
    summary: "오더 목록을 그룹으로 나누어 보는 필터입니다.",
    preview: <InstructionFilterTabsExample />,
    previewWidth: 240,
    source: "src/components/emr/instruction-filter-tabs.tsx",
  },
  {
    id: "module-list-side-panel",
    name: "Module List Panel",
    localName: "메뉴 목록 패널",
    category: "navigation",
    summary: "메뉴 안의 화면을 고르는 왼쪽 목록 패널입니다.",
    preview: <ModuleListSidePanelExample />,
    previewWidth: 288,
    source: "src/components/emr/module-list-side-panel.tsx",
  },
  {
    id: "page-header",
    name: "Page Header",
    localName: "페이지 헤더",
    category: "layout",
    summary: "화면 제목, 배지, 주요 동작을 한 줄에 놓는 헤더입니다.",
    preview: <PageHeaderExample />,
    previewWidth: 360,
    source: "src/components/emr/page-header.tsx",
  },
  {
    id: "main-content-header",
    name: "Main Content Header",
    localName: "본문 헤더",
    category: "layout",
    summary: "본문 위에 높이가 고정된 헤더 영역입니다.",
    preview: <MainContentHeaderExample />,
    previewWidth: 340,
    source: "src/components/emr/main-content-header.tsx",
  },
  {
    id: "instruction-header-stack",
    name: "Instruction Header",
    localName: "지시서 헤더",
    category: "layout",
    summary: "지시서 위쪽의 제목 줄, 요청 정보, 필터를 쌓아 배치합니다.",
    preview: <InstructionHeaderStackExample />,
    previewWidth: 400,
    source: "src/components/emr/instruction-header-stack.tsx",
  },
  {
    id: "table-workspace-header",
    name: "Table Workspace Header",
    localName: "표 화면 헤더",
    category: "layout",
    summary: "표 화면의 제목, 개수, 검색, 표 설정, 주요 동작을 놓는 헤더입니다.",
    preview: <TableWorkspaceHeaderExample />,
    previewWidth: 560,
    source: "src/components/emr/table-workspace-header.tsx",
  },
  {
    id: "card",
    name: "Card",
    localName: "카드",
    category: "layout",
    summary: "한 가지 내용을 묶어서 보여 주는 카드입니다.",
    preview: <CardExample />,
    previewWidth: 300,
    source: "src/components/clinical/card.tsx",
  },
  {
    id: "separator",
    name: "Separator",
    localName: "구분선",
    category: "layout",
    summary: "한 면 안에서 내용을 나누는 선입니다.",
    preview: <SeparatorExample />,
    previewWidth: 240,
    source: "src/components/clinical/separator.tsx",
  },
  {
    id: "scroll-area",
    name: "Scroll Area",
    localName: "스크롤 영역",
    category: "layout",
    summary: "높이가 정해진 영역 안에서 내용을 스크롤합니다.",
    points: [
      "세로 막대는 내용 위에 겹쳐 그리고, 마우스를 올리거나 스크롤하거나 포커스가 안에 있을 때만 보입니다. 나타나도 내용 폭이 그대로입니다.",
      "가로 막대는 늘 보입니다. 넓은 표에서 옆으로 열이 더 있다는 표시입니다.",
      "손잡이는 6px, 바깥 끝에서 4px 안쪽입니다. 평소 #d4d4d4, 마우스를 올리거나 스크롤하는 동안 #9f9fa9입니다.",
    ],
    preview: <ScrollAreaExample />,
    previewWidth: 240,
    source: "src/components/ui/scroll-area.tsx",
  },
  {
    id: "subpanel",
    name: "Subpanel",
    localName: "사이드 패널",
    category: "layout",
    summary: "제목, 날짜 이동, 목록 헤더, 목록으로 구성한 왼쪽 패널입니다.",
    preview: <SubpanelExample />,
    previewWidth: 288,
    source: "src/components/emr/subpanel.tsx",
  },
  {
    id: "right-panel",
    name: "Right Panel",
    localName: "오른쪽 패널",
    category: "layout",
    summary: "헤더, 본문, 하단 동작으로 구성한 오른쪽 패널입니다.",
    preview: <RightPanelExample />,
    previewWidth: 320,
    source: "src/components/emr/right-panel.tsx",
  },
  {
    id: "right-panel-header",
    name: "Right Panel Header",
    localName: "오른쪽 패널 헤더",
    category: "layout",
    summary: "오른쪽 패널의 제목 줄입니다.",
    preview: <RightPanelHeaderExample />,
    previewWidth: 300,
    source: "src/components/emr/right-panel-header.tsx",
  },
  {
    id: "content-aside-panel",
    name: "Content Aside Panel",
    localName: "이력 패널",
    category: "layout",
    summary: "본문 옆에 이력을 보여 주는 패널과 그 헤더입니다.",
    preview: <ContentAsidePanelExample />,
    previewWidth: 320,
    source: "src/components/emr/content-aside-panel.tsx",
  },
  {
    id: "profile-panel",
    name: "Profile Panel",
    localName: "프로필 패널",
    category: "layout",
    summary: "환자, 보호자, 구성원 프로필을 보여 주는 패널입니다.",
    preview: <ProfilePanelExample interactive={false} />,
    previewWidth: 380,
    detail: <ProfilePanelExample />,
    source: "src/components/emr/profile-panel.tsx",
  },
  {
    id: "work-entry-page",
    name: "Work Entry Page",
    localName: "업무 시작 전 화면",
    category: "layout",
    summary: "업무를 맡기 전에 요청 내용을 확인하는 화면입니다.",
    preview: <WorkEntryPageExample />,
    previewWidth: 520,
    source: "src/components/emr/work-entry-page.tsx",
  },
  {
    id: "status-badge",
    name: "Status Badge",
    localName: "상태 배지",
    category: "feedback",
    summary: "업무 상태를 고정된 의미 색과 아이콘으로 보여 주는 배지입니다.",
    preview: <StatusBadgePreview />,
    previewWidth: 208,
    points: [
      "아이콘과 글자를 함께 써서 색을 구분하지 못해도 상태를 알 수 있게 합니다.",
      "새 상태 색을 만들지 않습니다.",
    ],
    source: "src/components/emr/status-badge.tsx",
    docsHref: "/design-system/docs/patterns#status-badge",
  },
  {
    id: "badge",
    name: "Badge",
    localName: "배지",
    category: "feedback",
    summary: "짧은 이름표나 개수를 보여 주는 일반 배지입니다.",
    preview: <BadgeExample />,
    previewWidth: 192,
    points: ["업무 상태에는 쓰지 않습니다. 상태 배지를 씁니다."],
    source: "src/components/ui/badge.tsx",
  },
  {
    id: "inline-alert",
    name: "Inline Alert",
    localName: "인라인 알림",
    category: "feedback",
    summary: "작업 화면 안에 계속 남아 있는 알림입니다.",
    preview: <InlineAlertPreview />,
    previewWidth: 292,
    detail: <InlineAlertDetail />,
    points: [
      "실패, 기능 저하, 권한 차단처럼 복구 경로와 함께 계속 남아야 하는 피드백에 씁니다.",
      "단순 안내나 빈 목록 설명에는 쓰지 않습니다.",
    ],
    source: "src/components/emr/inline-alert.tsx",
    docsHref: "/design-system/docs/patterns#feedback-choice",
  },
  {
    id: "empty-state",
    name: "Empty State",
    localName: "빈 상태",
    category: "feedback",
    summary: "보여 줄 항목이 없는 이유를 알려 주는 자리입니다.",
    preview: <EmptyStatePreview />,
    previewWidth: 248,
    points: [
      "화면이나 섹션은 정상인데 아직 보여 줄 항목이 없을 때 씁니다.",
      "읽기 실패, 권한 차단, 기능 저하를 빈 상태처럼 보이게 하지 않습니다.",
    ],
    source: "src/components/emr/empty-state.tsx",
    docsHref: "/design-system/docs/patterns#feedback-choice",
  },
  {
    id: "skeleton",
    name: "Skeleton",
    localName: "스켈레톤",
    category: "feedback",
    summary: "읽는 중인 내용의 자리를 미리 잡아 두는 뼈대입니다.",
    preview: <SkeletonExample />,
    previewWidth: 232,
    source: "src/components/clinical/skeleton.tsx",
  },
  {
    id: "tooltip",
    name: "Tooltip",
    localName: "툴팁",
    category: "feedback",
    summary: "마우스를 올리거나 초점을 두면 나타나는 짧은 설명입니다.",
    preview: <TooltipExample />,
    previewWidth: 132,
    points: ["툴팁이 있어도 아이콘만 있는 버튼에는 접근성 이름을 따로 넣습니다."],
    source: "src/components/ui/tooltip.tsx",
  },
  {
    id: "toast",
    name: "Toast",
    localName: "토스트",
    category: "feedback",
    summary: "방금 한 동작의 결과를 화면 구석에 잠깐 알려 주는 알림입니다.",
    preview: <ToastExample />,
    previewWidth: 152,
    source: "src/components/ui/sonner.tsx",
  },
  {
    id: "side-panel-state-icon",
    name: "State Icon",
    localName: "업무 상태 아이콘",
    category: "feedback",
    summary: "대기열에서 업무 상태를 나타내는 아이콘입니다.",
    points: [
      "상태마다 모양이 달라서 색을 구분하지 못해도 상태를 압니다. 옆에는 늘 상태 이름을 둡니다.",
      "요청은 오른쪽 화살표, 대기중은 점선 고리입니다. 업무 상태 배지와 대기열 묶음 제목이 같은 아이콘을 씁니다.",
    ],
    preview: <SidePanelStateIconExample />,
    previewWidth: 200,
    source: "src/components/clinical/state-icon.tsx",
  },
  {
    id: "illustration-icon",
    name: "Illustration Icon",
    localName: "일러스트 아이콘",
    category: "feedback",
    summary: "환자 정보에만 쓰는 두 가지 톤의 16px 아이콘입니다.",
    points: [
      "환자, 보호자, 바이탈, 메모처럼 환자에 대한 정보에만 씁니다. 버튼, 메뉴, 상태에는 쓰지 않습니다.",
      "환자 정보는 어느 화면이든 같은 자리에 나오고 자주 확인하므로, 선 아이콘과 다르게 생긴 아이콘으로 바로 찾게 합니다.",
      "색은 --brand를 따릅니다. 옅은 색은 --brand를 흰색과 26%로 섞은 색입니다.",
    ],
    preview: <IllustrationIconExample />,
    previewWidth: 320,
    source: "src/components/clinical/illustration-icon.tsx",
  },
  {
    id: "motion-icon",
    name: "Motion Icon",
    localName: "모션 아이콘",
    category: "feedback",
    summary: "불러오는 중이나 결과 없음을 움직임으로 알리는 아이콘입니다.",
    preview: <MotionIconExample />,
    previewWidth: 200,
    points: ["움직임 줄이기를 켠 사용자에게는 멈춘 그림을 보여 줍니다."],
    source: "src/components/emr/motion-icon.tsx",
  },
  {
    id: "measured-loading",
    name: "Measured Skeleton",
    localName: "모양 맞춤 로딩",
    category: "feedback",
    summary: "불러올 내용의 모양에 맞춰 자리 표시를 보여 줍니다.",
    preview: <MeasuredLoadingExample />,
    previewWidth: 300,
    source: "src/components/emr/measured-loading.tsx",
  },
  {
    id: "page-loading-boundary",
    name: "Page Loading Boundary",
    localName: "화면 로딩",
    category: "feedback",
    summary: "필요한 정보를 다 읽을 때까지 화면 내용을 가립니다.",
    preview: <PageLoadingBoundaryExample />,
    previewWidth: 300,
    points: ["가리는 동안에도 작성 중인 내용은 지워지지 않습니다."],
    source: "src/components/emr/page-loading-boundary.tsx",
  },
  {
    id: "workspace-entry-loading-screen",
    name: "Workspace Entry Screen",
    localName: "진입 화면",
    category: "feedback",
    summary: "로그인한 뒤 진료 공간을 준비하는 동안 보여 주는 화면입니다.",
    preview: <WorkspaceEntryLoadingScreenExample />,
    previewWidth: 320,
    points: ["서비스에서는 화면 전체를 덮습니다. 이 예시는 틀 안에 넣었습니다."],
    source: "src/components/emr/workspace-entry-loading-screen.tsx",
  },
  {
    id: "table",
    name: "Table",
    localName: "표",
    category: "data",
    summary: "행과 열로 정보를 정렬해 보여 주는 표입니다.",
    preview: <TableExample />,
    previewWidth: 256,
    source: "src/components/ui/table.tsx",
    docsHref: "/design-system/docs/patterns#table-patterns",
  },
  {
    id: "table-density",
    name: "Table Density Selector",
    localName: "표 밀도 선택",
    category: "data",
    summary: "표의 행 높이를 사용자가 고르는 컨트롤입니다.",
    preview: (
      <div className="w-full">
        <DensityPreview minWidth={0} />
      </div>
    ),
    previewWidth: 292,
    detail: (
      <div className="w-full">
        <DensityPreview />
      </div>
    ),
    points: ["밀도는 화면 표시만 바꾸고 내용은 바꾸지 않습니다."],
    source: "src/components/emr/table-density-selector.tsx",
    docsHref: "/design-system/docs/foundations#density-table",
  },
  {
    id: "queue-card",
    name: "Task Queue Card",
    localName: "대기열 카드",
    category: "data",
    summary: "환자, 배지, 상태, 메뉴의 자리를 정해 둔 업무 대기열 카드입니다.",
    preview: <QueueCardExample />,
    previewWidth: 264,
    points: ["오더와 업무 대기열의 행에 씁니다.", "담당자가 없으면 미지정으로 표시합니다."],
    source: "src/components/emr/task-queue-card.tsx",
    docsHref: "/design-system/docs/patterns#queue-card",
  },
  {
    id: "side-panel-card",
    name: "Side Panel Card",
    localName: "사이드 패널 카드",
    category: "data",
    summary: "사이드 패널 목록에서 항목 하나를 고르는 카드입니다.",
    preview: <SidePanelCardExample />,
    previewWidth: 264,
    points: ["일반적인 선택 카드에 씁니다. 업무 대기열의 행에는 대기열 카드를 씁니다."],
    source: "src/components/emr/side-panel-card.tsx",
  },
  {
    id: "avatar",
    name: "Avatar",
    localName: "아바타",
    category: "data",
    summary: "사람을 작은 원이나 둥근 사각형으로 나타내는 표시입니다.",
    preview: <AvatarExample />,
    previewWidth: 168,
    source: "src/components/ui/avatar.tsx",
  },
  {
    id: "patient-avatar",
    name: "Patient Avatar",
    localName: "환자 아바타",
    category: "data",
    summary: "환자 사진 자리입니다. 사진이 없을 때와 읽는 중일 때의 모양도 정해져 있습니다.",
    preview: <PatientAvatarExample />,
    previewWidth: 248,
    source: "src/components/emr/animal-patient-avatar.tsx",
  },
  {
    id: "emr-data-table",
    name: "Data Table",
    localName: "데이터 표",
    category: "data",
    summary: "정렬, 선택, 행 상태를 갖춘 업무용 표입니다.",
    preview: <DataTableExample compact />,
    previewWidth: 580,
    detail: <DataTableExample />,
    source: "src/components/emr/emr-data-table.tsx",
  },
  {
    id: "table-primitives",
    name: "Table Primitives",
    localName: "표 기본 요소",
    category: "data",
    summary: "정렬 머리 칸, 칸 글자, 표 안의 빈 상태 영역입니다.",
    preview: <TablePrimitivesExample />,
    previewWidth: 400,
    source: "src/components/emr/table-primitives.tsx",
  },
  {
    id: "table-checkbox",
    name: "Table Checkbox",
    localName: "표 체크박스",
    category: "data",
    summary: "표의 행을 선택하는 체크박스입니다.",
    preview: <TableCheckboxExample />,
    previewWidth: 260,
    source: "src/components/emr/table-checkbox.tsx",
  },
  {
    id: "table-filter-trigger",
    name: "Table Filter Trigger",
    localName: "표 필터 버튼",
    category: "data",
    summary: "표 필터를 열고, 적용 중인 조건 수를 보여 주는 버튼입니다.",
    preview: <TableFilterTriggerExample />,
    previewWidth: 300,
    source: "src/components/emr/table-filter-trigger.tsx",
  },
  {
    id: "table-filter-builder",
    name: "Table Filter Builder",
    localName: "표 필터",
    category: "data",
    summary: "여러 조건을 조합해서 표의 행을 거르는 필터입니다.",
    preview: <TableFilterBuilderExample />,
    previewWidth: 580,
    points: ["완성한 조건만 적용합니다."],
    source: "src/components/emr/table-filter-builder.tsx",
  },
  {
    id: "order-queue-side-panel",
    name: "Order Queue Panel",
    localName: "오더 대기열 패널",
    category: "data",
    summary: "날짜, 유형, 상태별로 오더를 보여 주는 대기열 패널입니다.",
    preview: <OrderQueueSidePanelExample />,
    previewWidth: 288,
    source: "src/components/emr/order-queue-side-panel.tsx",
  },
  {
    id: "patient-queue",
    name: "Patient Queue",
    localName: "환자별 대기열",
    category: "data",
    summary: "대기열의 업무를 환자별로 묶어서 보여 줍니다.",
    preview: <PatientQueueExample />,
    previewWidth: 288,
    source: "src/components/emr/patient-queue.tsx",
  },
  {
    id: "side-panel-collapsible-group",
    name: "Collapsible Group",
    localName: "접는 목록 그룹",
    category: "data",
    summary: "대기열의 업무를 상태별로 묶고 접을 수 있는 그룹입니다.",
    preview: <SidePanelCollapsibleGroupExample />,
    previewWidth: 288,
    source: "src/components/emr/side-panel-collapsible-group.tsx",
  },
  {
    id: "order-group-section",
    name: "Order Group Section",
    localName: "오더 묶음",
    category: "data",
    summary: "지시서에서 오더를 종류별로 묶고 접을 수 있는 구역입니다.",
    preview: <OrderGroupSectionExample />,
    previewWidth: 360,
    source: "src/components/emr/order-group-section.tsx",
  },
  {
    id: "content-history-list",
    name: "History List",
    localName: "이력 목록",
    category: "data",
    summary: "이력을 날짜별로 묶어서 보여 주는 목록입니다.",
    preview: <ContentHistoryListExample />,
    previewWidth: 300,
    source: "src/components/emr/content-history-list.tsx",
  },
  {
    id: "history-controls",
    name: "History Controls",
    localName: "이력 정렬과 필터",
    category: "data",
    summary: "이력 목록의 정렬, 기간 필터, 검색 컨트롤입니다.",
    preview: <HistoryControlsExample />,
    previewWidth: 320,
    source: "src/components/emr/history-controls.tsx",
  },
  {
    id: "dialog",
    name: "Dialog",
    localName: "다이얼로그",
    category: "overlay",
    summary: "화면 위에 떠서 확인이나 입력을 받는 창입니다.",
    preview: <DialogExample />,
    previewWidth: 132,
    source: "src/components/ui/dialog.tsx",
  },
  {
    id: "popover",
    name: "Popover",
    localName: "팝오버",
    category: "overlay",
    summary: "버튼 옆에 떠서 짧은 내용이나 설정을 보여 주는 창입니다.",
    preview: <PopoverExample />,
    previewWidth: 132,
    source: "src/components/ui/popover.tsx",
  },
  {
    id: "sheet",
    name: "Sheet",
    localName: "시트",
    category: "overlay",
    summary: "화면 가장자리에서 나와 편집을 받는 창입니다.",
    preview: <SheetExample />,
    previewWidth: 152,
    source: "src/components/ui/sheet.tsx",
  },
  {
    id: "dialog-shell",
    name: "Dialog Shell",
    localName: "다이얼로그 틀",
    category: "overlay",
    summary: "제목, 본문, 하단 동작의 자리를 정해 둔 다이얼로그 틀입니다.",
    preview: <DialogShellExample />,
    previewWidth: 224,
    source: "src/components/emr/dialog-shell.tsx",
  },
  {
    id: "confirm-dialog-content",
    name: "Confirm Dialog",
    localName: "확인 다이얼로그",
    category: "overlay",
    summary: "되돌릴 수 없는 동작을 하기 전에 한 번 더 확인합니다.",
    preview: <ConfirmDialogExample />,
    previewWidth: 168,
    source: "src/components/emr/confirm-dialog-content.tsx",
  },
  {
    id: "popover-shell",
    name: "Popover Shell",
    localName: "팝오버 틀",
    category: "overlay",
    summary: "제목, 본문, 선택 항목의 자리를 정해 둔 팝오버 틀입니다.",
    preview: <PopoverShellExample />,
    previewWidth: 132,
    source: "src/components/emr/popover-shell.tsx",
  },
];

export function ComponentGallery() {
  return <Gallery label="컴포넌트 분류" categories={componentCategories} items={componentItems} />;
}
