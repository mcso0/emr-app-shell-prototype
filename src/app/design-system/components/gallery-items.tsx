"use client";

import { useId, useState } from "react";
import { toast } from "sonner";

import {
  CdsActionsFilterIcon,
  CdsActionsPlusIcon,
  CdsActionsSearchIcon,
} from "@/components/cds-icons/actions-and-controls";
import { AnimalPatientAvatar } from "@/components/emr/animal-patient-avatar";
import { EmrEmptyState } from "@/components/emr/empty-state";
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
import { EmrStatusBadge } from "@/components/emr/status-badge";
import { EmrTableCellText, EmrTableHeaderCell } from "@/components/emr/table-primitives";
import { EmrTaskQueueCard } from "@/components/emr/task-queue-card";
import { ChevronDownIcon } from "@/components/icons";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  ButtonGroup,
  ButtonGroupDivider,
  ButtonGroupIconButton,
  ButtonGroupPrimaryButton,
} from "@/components/ui/button-group";
import { Checkbox } from "@/components/ui/checkbox";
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
import { Input } from "@/components/ui/input";
import { LineTabs } from "@/components/ui/line-tabs";
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Radio, RadioGroup } from "@/components/ui/radio-group";
import { SegmentedControl } from "@/components/ui/segmented-control";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

import { DensityPreview } from "../docs/foundations/token-readouts";
import { Gallery, type GalleryCategory, type GalleryItem } from "../gallery";

// Every name and record in these examples is synthetic.

const rowClassName = "flex flex-wrap items-center justify-center gap-2";
const stackClassName = "flex w-full max-w-[280px] flex-col gap-3";
const sidePanelClassName = "w-[264px] max-w-full rounded-lg bg-[var(--emr-surface-sidepanel)] p-3";

function ButtonExample() {
  return (
    <div className={rowClassName}>
      <Button>저장</Button>
      <Button variant="outline">취소</Button>
      <Button variant="secondary">보조</Button>
      <Button variant="ghost">닫기</Button>
      <Button variant="destructive">삭제</Button>
    </div>
  );
}

function ButtonDetail() {
  return (
    <div className="flex flex-col items-center gap-5">
      <ButtonExample />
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
    <div className="flex items-center gap-2">
      <EmrIconButton aria-label="환자 검색">
        <CdsActionsSearchIcon aria-hidden="true" />
      </EmrIconButton>
      <EmrIconButton aria-label="목록 필터">
        <CdsActionsFilterIcon aria-hidden="true" />
      </EmrIconButton>
      <EmrIconButton aria-label="접수 추가" iconSize="md">
        <CdsActionsPlusIcon aria-hidden="true" />
      </EmrIconButton>
    </div>
  );
}

function ButtonGroupExample() {
  return (
    <ButtonGroup aria-label="조제 상태 동작">
      <ButtonGroupPrimaryButton type="button">조제 시작</ButtonGroupPrimaryButton>
      <ButtonGroupDivider />
      <ButtonGroupIconButton type="button" aria-label="조제 상태 동작 더 보기">
        <ChevronDownIcon aria-hidden="true" />
      </ButtonGroupIconButton>
    </ButtonGroup>
  );
}

function DropdownMenuExample() {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button type="button" variant="outline" />}>작업 메뉴</DropdownMenuTrigger>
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

function RowActionMenuExample() {
  return (
    <div className="flex items-center gap-3 rounded-[var(--emr-radius-panel)] border border-[var(--emr-border-default)] bg-[var(--emr-surface-panel)] py-2 pr-2 pl-3">
      <span className="emr-text-body text-foreground">콩이 · 한가연</span>
      <EmrRowActionMenu
        ariaLabel="콩이 행 작업"
        items={[
          {
            key: "open",
            label: "상세 보기",
            description: "프로필을 엽니다",
            onSelect: () => toast.success("콩이 프로필을 열었습니다."),
          },
          { key: "chart", label: "차트 보기", description: "진료 화면으로 이동합니다" },
          { key: "cancel", label: "접수 취소", variant: "destructive", disabled: true },
        ]}
      />
    </div>
  );
}

function InputExample() {
  const id = useId();

  return (
    <div className={stackClassName}>
      <Field>
        <FieldLabel htmlFor={id}>환자 이름</FieldLabel>
        <Input id={id} placeholder="예: 콩이" />
      </Field>
    </div>
  );
}

function TextareaExample() {
  const id = useId();

  return (
    <div className={stackClassName}>
      <Field>
        <FieldLabel htmlFor={id}>상담 메모</FieldLabel>
        <Textarea id={id} placeholder="보호자 상담 내용을 입력해 주세요." className="max-h-28" />
      </Field>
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
    </div>
  );
}

function SwitchExample() {
  const id = useId();

  return (
    <Field orientation="horizontal">
      <Switch id={id} defaultChecked size="md" />
      <FieldLabel htmlFor={id}>예약 알림 발송</FieldLabel>
    </Field>
  );
}

const radioOptions = [
  { value: "waiting", label: "대기중" },
  { value: "preparing", label: "조제중" },
  { value: "done", label: "완료" },
];

function RadioGroupExample() {
  const id = useId();

  return (
    <RadioGroup defaultValue="waiting" aria-label="조제 상태">
      {radioOptions.map((option) => (
        <Field key={option.value} orientation="horizontal">
          <Radio value={option.value} id={`${id}-${option.value}`} />
          <FieldLabel htmlFor={`${id}-${option.value}`}>{option.label}</FieldLabel>
        </Field>
      ))}
    </RadioGroup>
  );
}

function SelectExample() {
  return (
    <Select defaultValue="대기중">
      <SelectTrigger aria-label="조제 상태" className="w-40">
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
  );
}

type QueueFilter = "all" | "waiting" | "done";

const queueFilters: Array<{ value: QueueFilter; label: string }> = [
  { value: "all", label: "전체" },
  { value: "waiting", label: "대기중" },
  { value: "done", label: "완료" },
];

function SegmentedControlExample() {
  const [pill, setPill] = useState<QueueFilter>("all");
  const [tabs, setTabs] = useState<QueueFilter>("waiting");

  return (
    <div className="flex flex-col items-center gap-4">
      <SegmentedControl
        aria-label="대기열 필터"
        variant="pill"
        size="md"
        value={pill}
        items={queueFilters}
        onValueChange={setPill}
      />
      <SegmentedControl
        aria-label="대기열 보기"
        variant="tabs"
        size="md"
        value={tabs}
        items={queueFilters}
        onValueChange={setTabs}
      />
    </div>
  );
}

const weekdays = ["월", "화", "수", "목", "금", "토", "일"];

function ToggleGroupExample() {
  return (
    <ToggleGroup
      aria-label="운영 요일"
      multiple
      size="xs"
      variant="primary"
      defaultValue={["월", "화", "수", "목", "금"]}
    >
      {weekdays.map((day) => (
        <ToggleGroupItem key={day} value={day} aria-label={`${day}요일`}>
          {day}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}

function FilterToggleExample() {
  const [includeCompleted, setIncludeCompleted] = useState(false);

  return (
    <EmrFilterToggle pressed={includeCompleted} onPressedChange={setIncludeCompleted}>
      완료 포함
    </EmrFilterToggle>
  );
}

function RequiredIndicatorExample() {
  const id = useId();

  return (
    <div className={stackClassName}>
      <Field>
        <FieldLabel htmlFor={id}>
          <span>
            보호자명
            <EmrRequiredIndicator className="ml-0.5" />
          </span>
        </FieldLabel>
        <Input id={id} name="guardianName" required />
      </Field>
    </div>
  );
}

function TabsExample() {
  return (
    <Tabs defaultValue="summary" className="w-full max-w-[280px]">
      <TabsList aria-label="환자 정보">
        <TabsTrigger value="summary">요약</TabsTrigger>
        <TabsTrigger value="orders">오더</TabsTrigger>
        <TabsTrigger value="history">이력</TabsTrigger>
      </TabsList>
      <TabsContent value="summary">콩이 · 말티즈 · 3세</TabsContent>
      <TabsContent value="orders">항생제 세트 A · 조제중</TabsContent>
      <TabsContent value="history">최근 방문 기록이 2건 있습니다.</TabsContent>
    </Tabs>
  );
}

function LineTabsExample() {
  const [filter, setFilter] = useState("all");

  return (
    <LineTabs
      aria-label="조제 목록 필터"
      size="default"
      value={filter}
      onValueChange={setFilter}
      items={[
        { value: "all", label: "전체", count: 8 },
        { value: "waiting", label: "대기중", count: 3 },
        { value: "done", label: "완료", disabled: true },
      ]}
    />
  );
}

type OrderGroup = "all" | "oral" | "other";

function InstructionFilterTabsExample() {
  const [group, setGroup] = useState<OrderGroup>("all");

  return (
    <div className="w-full max-w-[280px]">
      <EmrInstructionFilterTabs
        aria-label="오더 그룹 필터"
        value={group}
        onValueChange={setGroup}
        items={[
          { value: "all", label: "전체", count: 2 },
          { value: "oral", label: "경구제", count: 2 },
          { value: "other", label: "기타", disabled: true },
        ]}
      />
    </div>
  );
}

const statusLabels = ["요청", "대기중", "진행중", "조제중", "일시중지", "재요청", "완료", "취소"];

function StatusBadgeExample() {
  return (
    <div className={rowClassName}>
      {statusLabels.map((label) => (
        <EmrStatusBadge key={label} label={label} />
      ))}
    </div>
  );
}

function BadgeExample() {
  return (
    <div className={rowClassName}>
      <Badge variant="secondary">재진</Badge>
      <Badge variant="outline">수동 입력</Badge>
      <Badge variant="secondary" size="md">
        예방접종
      </Badge>
      <Badge variant="secondary" size="count">
        3
      </Badge>
    </div>
  );
}

function InlineAlertExample() {
  return (
    <div className="w-full">
      <EmrInlineAlert
        severity="warning"
        title="검사 결과 일부를 불러오지 못했습니다."
        action={
          <Button size="sm" variant="outline">
            다시 시도
          </Button>
        }
      />
    </div>
  );
}

function InlineAlertDetail() {
  return (
    <div className="flex w-full flex-col gap-3">
      <EmrInlineAlert severity="info" title="외부 검사 결과는 다음 날 오전에 들어옵니다." />
      <EmrInlineAlert severity="success" title="메모를 저장했습니다." />
      <InlineAlertExample />
      <EmrInlineAlert severity="error" title="메모를 저장하지 못했습니다.">
        입력한 내용은 그대로입니다.
      </EmrInlineAlert>
    </div>
  );
}

function EmptyStateExample() {
  return (
    <EmrEmptyState
      kind="no-search-results"
      surface="content"
      size="sm"
      title="검색 결과가 없습니다"
      reserveActionSpace={false}
    />
  );
}

function SkeletonExample() {
  return (
    <div
      className="flex w-full max-w-[280px] items-center gap-3 rounded-md border border-border bg-card p-3"
      aria-busy="true"
      aria-label="환자 목록을 불러오는 중입니다"
    >
      <Skeleton className="size-8 rounded-full" />
      <div className="grid flex-1 gap-2">
        <Skeleton className="h-3 w-1/4" />
        <Skeleton className="h-3 w-3/4" />
      </div>
    </div>
  );
}

function TooltipExample() {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button type="button" variant="outline" size="icon-sm" aria-label="환자 검색">
            <CdsActionsSearchIcon aria-hidden="true" />
          </Button>
        }
      />
      <TooltipContent side="bottom">환자 검색</TooltipContent>
    </Tooltip>
  );
}

function ToastExample() {
  return (
    <Button variant="outline" onClick={() => toast.success("조제를 완료했습니다.")}>
      완료 알림 보기
    </Button>
  );
}

const orderRows = [
  { id: "order-1", name: "경구 항생제", usage: "1일 2회" },
  { id: "order-2", name: "위장 보호제", usage: "1일 2회" },
  { id: "order-3", name: "복약 지도", usage: "보호자 설명" },
];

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

function QueueCardExample() {
  const [selected, setSelected] = useState(false);

  return (
    <div className={sidePanelClassName}>
      <EmrTaskQueueCard
        selected={selected}
        onSelect={() => setSelected(true)}
        item={{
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
        }}
      />
    </div>
  );
}

function SidePanelCardExample() {
  const [selected, setSelected] = useState(false);

  return (
    <div className={sidePanelClassName}>
      <EmrSidePanelCard selected={selected} selectionVariant="modulePanel" onSelect={() => setSelected(true)}>
        <div className="grid gap-2">
          <EmrSidePanelIdentityLine
            patientName="콩이"
            guardianName="한가연"
            typeBadge={<EmrSidePanelTypeBadge label="접수" />}
            action={
              <EmrSidePanelCardAction
                ariaLabel="콩이 항목 더보기"
                items={[{ key: "detail", label: "상세 보기" }]}
              />
            }
          />
          <div className="flex min-w-0 items-center gap-1.5">
            <EmrSidePanelStatusBadge>10:30 요청</EmrSidePanelStatusBadge>
            <EmrSidePanelMetaBadge label="담당" value="최유나" />
          </div>
        </div>
      </EmrSidePanelCard>
    </div>
  );
}

function AvatarExample() {
  return (
    <div className="flex items-center gap-3">
      <Avatar size="sm" role="img" aria-label="담당 최유나">
        <AvatarFallback>최</AvatarFallback>
      </Avatar>
      <Avatar role="img" aria-label="담당 오지훈">
        <AvatarFallback>오</AvatarFallback>
      </Avatar>
      <Avatar size="lg" roundness="roundrect" role="img" aria-label="담당 윤태오">
        <AvatarFallback>윤</AvatarFallback>
      </Avatar>
    </div>
  );
}

function PatientAvatarExample() {
  return (
    <div className="flex items-end gap-4">
      <AnimalPatientAvatar alt="콩이 프로필" size="table" />
      <AnimalPatientAvatar alt="코코 프로필" size="sm" />
      <AnimalPatientAvatar alt="하루 프로필" size="md" state="loading" />
      <AnimalPatientAvatar alt="모카 프로필" size="lg" src="/avatars/patient-avatar-choco.png" />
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
      <PopoverTrigger render={<Button type="button" variant="outline" />}>필터 열기</PopoverTrigger>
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
  { value: "feedback", label: "상태와 알림" },
  { value: "data", label: "표와 목록" },
  { value: "overlay", label: "오버레이" },
];

const componentItems: GalleryItem[] = [
  {
    id: "button",
    name: "버튼",
    category: "action",
    summary: "저장, 취소, 삭제처럼 사용자가 직접 실행하는 명령에 쓰는 버튼입니다.",
    preview: <ButtonExample />,
    detail: <ButtonDetail />,
    points: [
      "주 동작은 기본 모양, 보조 동작은 테두리나 보조 모양을 씁니다.",
      "화면 이동에는 버튼 대신 링크를 씁니다.",
      "아이콘만 있는 버튼에는 접근성 이름을 넣습니다.",
    ],
    source: "src/components/ui/button.tsx",
    docsHref: "/design-system/docs/foundations#density-control",
  },
  {
    id: "icon-button",
    name: "아이콘 버튼",
    category: "action",
    summary: "글자 없이 아이콘만 보여 주는 24px 버튼입니다.",
    preview: <IconButtonExample />,
    points: ["아이콘만으로는 뜻을 읽을 수 없으므로 접근성 이름을 넣습니다."],
    source: "src/components/emr/icon-button.tsx",
  },
  {
    id: "button-group",
    name: "버튼 그룹",
    category: "action",
    summary: "주 동작과 그에 딸린 메뉴 버튼을 한 덩어리로 묶은 버튼입니다.",
    preview: <ButtonGroupExample />,
    source: "src/components/ui/button-group.tsx",
  },
  {
    id: "dropdown-menu",
    name: "드롭다운 메뉴",
    category: "action",
    summary: "버튼을 누르면 펼쳐지는 동작 목록입니다.",
    preview: <DropdownMenuExample />,
    source: "src/components/ui/dropdown-menu.tsx",
  },
  {
    id: "row-action-menu",
    name: "행 동작 메뉴",
    category: "action",
    summary: "표나 목록의 한 행에 딸린 동작을 모은 더보기 메뉴입니다.",
    preview: <RowActionMenuExample />,
    points: [
      "행 동작을 짧은 메뉴로 묶고 위험한 동작을 분리할 때 씁니다.",
      "행의 주요 업무를 더보기 메뉴 안에 숨기지 않습니다.",
    ],
    source: "src/components/emr/row-action-menu.tsx",
    docsHref: "/design-system/docs/patterns#table-patterns",
  },
  {
    id: "input",
    name: "입력창",
    category: "input",
    summary: "한 줄 글자를 입력하는 컨트롤입니다.",
    preview: <InputExample />,
    source: "src/components/ui/input.tsx",
  },
  {
    id: "textarea",
    name: "여러 줄 입력창",
    category: "input",
    summary: "여러 줄 글자를 입력하는 컨트롤입니다. 내용에 맞춰 높이가 늘어납니다.",
    preview: <TextareaExample />,
    source: "src/components/ui/textarea.tsx",
  },
  {
    id: "checkbox",
    name: "체크박스",
    category: "input",
    summary: "여러 항목을 각각 켜고 끄는 선택 컨트롤입니다.",
    preview: <CheckboxExample />,
    source: "src/components/ui/checkbox.tsx",
  },
  {
    id: "switch",
    name: "스위치",
    category: "input",
    summary: "설정 하나를 바로 켜고 끄는 컨트롤입니다.",
    preview: <SwitchExample />,
    source: "src/components/ui/switch.tsx",
  },
  {
    id: "radio-group",
    name: "라디오 그룹",
    category: "input",
    summary: "여러 값 가운데 하나만 고르는 컨트롤입니다.",
    preview: <RadioGroupExample />,
    source: "src/components/ui/radio-group.tsx",
  },
  {
    id: "select",
    name: "셀렉트",
    category: "input",
    summary: "펼침 목록에서 값 하나를 고르는 컨트롤입니다.",
    preview: <SelectExample />,
    source: "src/components/ui/select.tsx",
  },
  {
    id: "segmented-control",
    name: "세그먼티드 컨트롤",
    category: "input",
    summary: "작은 필터나 화면 모드를 고르는 컨트롤입니다.",
    preview: <SegmentedControlExample />,
    source: "src/components/ui/segmented-control.tsx",
  },
  {
    id: "toggle-group",
    name: "토글 그룹",
    category: "input",
    summary: "여러 토글을 한 줄로 묶은 컨트롤입니다.",
    preview: <ToggleGroupExample />,
    points: ["반드시 하나를 골라야 하면 세그먼티드 컨트롤을 씁니다."],
    source: "src/components/ui/toggle-group.tsx",
  },
  {
    id: "filter-toggle",
    name: "필터 토글",
    category: "input",
    summary: "조건 하나를 켜고 끄는 필터 버튼입니다.",
    preview: <FilterToggleExample />,
    source: "src/components/emr/filter-toggle.tsx",
  },
  {
    id: "required-indicator",
    name: "필수 표시",
    category: "input",
    summary: "필수 입력임을 알리는 별표입니다.",
    preview: <RequiredIndicatorExample />,
    points: ["별표는 화면 낭독기가 읽지 않습니다. 입력창에도 필수 속성을 함께 넣습니다."],
    source: "src/components/emr/required-indicator.tsx",
  },
  {
    id: "tabs",
    name: "탭",
    category: "navigation",
    summary: "같은 자리에서 내용을 바꿔 보는 탭입니다.",
    preview: <TabsExample />,
    source: "src/components/ui/tabs.tsx",
  },
  {
    id: "line-tabs",
    name: "라인 탭",
    category: "navigation",
    summary: "목록을 나누는 밑줄 모양 필터입니다. 항목마다 개수를 보여 줄 수 있습니다.",
    preview: <LineTabsExample />,
    source: "src/components/ui/line-tabs.tsx",
  },
  {
    id: "instruction-filter-tabs",
    name: "오더 그룹 필터",
    category: "navigation",
    summary: "오더 목록을 그룹으로 나누어 보는 필터입니다.",
    preview: <InstructionFilterTabsExample />,
    source: "src/components/emr/instruction-filter-tabs.tsx",
  },
  {
    id: "status-badge",
    name: "상태 배지",
    category: "feedback",
    summary: "업무 상태를 고정된 의미 색과 아이콘으로 보여 주는 배지입니다.",
    preview: <StatusBadgeExample />,
    points: [
      "아이콘과 글자를 함께 써서 색을 구분하지 못해도 상태를 알 수 있게 합니다.",
      "새 상태 색을 만들지 않습니다.",
    ],
    source: "src/components/emr/status-badge.tsx",
    docsHref: "/design-system/docs/patterns#status-badge",
  },
  {
    id: "badge",
    name: "배지",
    category: "feedback",
    summary: "짧은 이름표나 개수를 보여 주는 일반 배지입니다.",
    preview: <BadgeExample />,
    points: ["업무 상태에는 쓰지 않습니다. 상태 배지를 씁니다."],
    source: "src/components/ui/badge.tsx",
  },
  {
    id: "inline-alert",
    name: "인라인 알림",
    category: "feedback",
    summary: "작업 화면 안에 계속 남아 있는 알림입니다.",
    preview: <InlineAlertExample />,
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
    name: "빈 상태",
    category: "feedback",
    summary: "보여 줄 항목이 없는 이유를 알려 주는 자리입니다.",
    preview: <EmptyStateExample />,
    points: [
      "화면이나 섹션은 정상인데 아직 보여 줄 항목이 없을 때 씁니다.",
      "읽기 실패, 권한 차단, 기능 저하를 빈 상태처럼 보이게 하지 않습니다.",
    ],
    source: "src/components/emr/empty-state.tsx",
    docsHref: "/design-system/docs/patterns#feedback-choice",
  },
  {
    id: "skeleton",
    name: "스켈레톤",
    category: "feedback",
    summary: "읽는 중인 내용의 자리를 미리 잡아 두는 뼈대입니다.",
    preview: <SkeletonExample />,
    source: "src/components/ui/skeleton.tsx",
  },
  {
    id: "tooltip",
    name: "툴팁",
    category: "feedback",
    summary: "마우스를 올리거나 초점을 두면 나타나는 짧은 설명입니다.",
    preview: <TooltipExample />,
    points: ["툴팁이 있어도 아이콘만 있는 버튼에는 접근성 이름을 따로 넣습니다."],
    source: "src/components/ui/tooltip.tsx",
  },
  {
    id: "toast",
    name: "토스트",
    category: "feedback",
    summary: "방금 한 동작의 결과를 화면 구석에 잠깐 알려 주는 알림입니다.",
    preview: <ToastExample />,
    source: "src/components/ui/sonner.tsx",
  },
  {
    id: "table",
    name: "표",
    category: "data",
    summary: "행과 열로 정보를 정렬해 보여 주는 표입니다.",
    preview: <TableExample />,
    source: "src/components/ui/table.tsx",
    docsHref: "/design-system/docs/patterns#table-patterns",
  },
  {
    id: "table-density",
    name: "표 밀도 선택",
    category: "data",
    summary: "표의 행 높이를 사용자가 고르는 컨트롤입니다.",
    preview: (
      <div className="w-full">
        <DensityPreview minWidth={0} />
      </div>
    ),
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
    name: "대기열 카드",
    category: "data",
    summary: "환자, 배지, 상태, 메뉴의 자리를 정해 둔 업무 대기열 카드입니다.",
    preview: <QueueCardExample />,
    points: ["오더와 업무 대기열의 행에 씁니다.", "담당자가 없으면 미지정으로 표시합니다."],
    source: "src/components/emr/task-queue-card.tsx",
    docsHref: "/design-system/docs/patterns#queue-card",
  },
  {
    id: "side-panel-card",
    name: "사이드 패널 카드",
    category: "data",
    summary: "사이드 패널 목록에서 항목 하나를 고르는 카드입니다.",
    preview: <SidePanelCardExample />,
    points: ["일반적인 선택 카드에 씁니다. 업무 대기열의 행에는 대기열 카드를 씁니다."],
    source: "src/components/emr/side-panel-card.tsx",
  },
  {
    id: "avatar",
    name: "아바타",
    category: "data",
    summary: "사람을 작은 원이나 둥근 사각형으로 나타내는 표시입니다.",
    preview: <AvatarExample />,
    source: "src/components/ui/avatar.tsx",
  },
  {
    id: "patient-avatar",
    name: "환자 아바타",
    category: "data",
    summary: "환자 사진 자리입니다. 사진이 없을 때와 읽는 중일 때의 모양도 정해져 있습니다.",
    preview: <PatientAvatarExample />,
    source: "src/components/emr/animal-patient-avatar.tsx",
  },
  {
    id: "dialog",
    name: "다이얼로그",
    category: "overlay",
    summary: "화면 위에 떠서 확인이나 입력을 받는 창입니다.",
    preview: <DialogExample />,
    source: "src/components/ui/dialog.tsx",
  },
  {
    id: "popover",
    name: "팝오버",
    category: "overlay",
    summary: "버튼 옆에 떠서 짧은 내용이나 설정을 보여 주는 창입니다.",
    preview: <PopoverExample />,
    source: "src/components/ui/popover.tsx",
  },
];

export function ComponentGallery() {
  return <Gallery label="컴포넌트 분류" categories={componentCategories} items={componentItems} />;
}
