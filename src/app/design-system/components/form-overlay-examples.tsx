"use client";

import { useId, useState } from "react";
import { REGEXP_ONLY_DIGITS } from "input-otp";

import { EmrConfirmDialogContent } from "@/components/emr/confirm-dialog-content";
import { EmrCopyLinkButton } from "@/components/emr/copy-link-button";
import { EmrDatePickerDayButton } from "@/components/emr/date-picker-day-button";
import { EmrDialogShell, type EmrDialogShellVariant } from "@/components/emr/dialog-shell";
import { EmrPopoverOption, EmrPopoverOptionGroup, EmrPopoverShell } from "@/components/emr/popover-shell";
import {
  EmrRegistrationFieldRow,
  EmrRegistrationSection,
  EmrRegistrationSummaryItem,
  emrRegistrationControlClassName,
} from "@/components/emr/registration-dialog";
import { CdsMedicalPawPrintIcon } from "@/components/cds-icons/medical-and-domain";
import {
  Autocomplete,
  AutocompleteContent,
  AutocompleteInput,
  AutocompleteItem,
  AutocompleteList,
} from "@/components/ui/autocomplete";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/clinical/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/clinical/card";
import { Combobox, ComboboxContent, ComboboxInput, ComboboxItem, ComboboxList } from "@/components/ui/combobox";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from "@/components/ui/command";
import { Dialog, DialogClose, DialogTrigger } from "@/components/ui/dialog";
import { Field, FieldContent, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/clinical/input";
import { InputOTP, InputOTPGroup, InputOTPSeparator, InputOTPSlot } from "@/components/ui/input-otp";
import { Label } from "@/components/ui/label";
import { Popover, PopoverTrigger } from "@/components/ui/popover";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/clinical/separator";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Switch } from "@/components/clinical/switch";
import { Textarea } from "@/components/clinical/textarea";

// Examples for the form, layout and overlay components of the gallery.
// Every name and record is synthetic.

const columnClassName = "flex w-full flex-col gap-3";

const breeds = ["말티즈", "푸들", "포메라니안", "코리안 숏헤어"];

export function AutocompleteExample() {
  const id = useId();
  const [breed, setBreed] = useState("말티즈");
  const [extraBreed, setExtraBreed] = useState("");

  return (
    <div className={columnClassName}>
      <Field>
        <FieldLabel htmlFor={id}>품종</FieldLabel>
        <Autocomplete value={breed} onValueChange={setBreed} openOnFocus>
          <AutocompleteInput id={id} placeholder="품종 입력" />
          <AutocompleteContent>
            <AutocompleteList render={<div aria-label="품종 추천" aria-labelledby="" />}>
              {breeds.map((item) => (
                <AutocompleteItem key={item} value={item}>
                  {item}
                </AutocompleteItem>
              ))}
            </AutocompleteList>
          </AutocompleteContent>
        </Autocomplete>
      </Field>
      <Autocomplete value={extraBreed} onValueChange={setExtraBreed} openOnFocus>
        <AutocompleteInput aria-label="추가 품종" placeholder="추천에서 고르거나 직접 입력" />
        <AutocompleteContent>
          <AutocompleteList render={<div aria-label="추가 품종 추천" aria-labelledby="" />}>
            {breeds.map((item) => (
              <AutocompleteItem key={item} value={item}>
                {item}
              </AutocompleteItem>
            ))}
          </AutocompleteList>
        </AutocompleteContent>
      </Autocomplete>
    </div>
  );
}

const patientOptions = [
  { value: "kong", label: "콩이 · 한가연" },
  { value: "coco", label: "코코 · 이지은" },
  { value: "haru", label: "하루 · 정민재" },
  { value: "mocha", label: "모카 · 최하린", disabled: true },
];

export function ComboboxExample() {
  const id = useId();
  const [patient, setPatient] = useState<string | null>(null);

  return (
    <Field>
      <FieldLabel htmlFor={id}>환자 검색</FieldLabel>
      <Combobox value={patient} onValueChange={setPatient}>
        <ComboboxInput id={id} placeholder="환자 또는 보호자 이름" />
        <ComboboxContent>
          <ComboboxList aria-label="환자 검색 결과">
            {patientOptions.map((option) => (
              <ComboboxItem key={option.value} value={option.value} label={option.label} disabled={option.disabled}>
                {option.label}
              </ComboboxItem>
            ))}
          </ComboboxList>
        </ComboboxContent>
      </Combobox>
    </Field>
  );
}

export function CommandExample() {
  const [query, setQuery] = useState("");
  // The list scrolls its highlighted item into view when it mounts, which would move the whole
  // gallery page. Starting with no highlighted item avoids that; hover or the arrow keys set one.
  const [selected, setSelected] = useState("none");

  return (
    <div className="w-full">
      <Command
        label="화면 검색"
        value={selected}
        onValueChange={setSelected}
        className="h-auto border border-border"
      >
        <CommandInput aria-label="화면 검색" placeholder="화면 검색" value={query} onValueChange={setQuery} />
        <CommandList>
          <CommandEmpty>조건에 맞는 화면이 없습니다.</CommandEmpty>
          <CommandGroup heading="화면">
            <CommandItem value="reception" keywords={["접수"]}>
              접수
              <CommandShortcut>↵</CommandShortcut>
            </CommandItem>
            <CommandItem value="chart" keywords={["진료", "차트"]}>
              진료
            </CommandItem>
            <CommandItem value="dispensing" keywords={["조제"]}>
              조제
            </CommandItem>
          </CommandGroup>
          <CommandSeparator />
          <CommandGroup heading="준비 중">
            <CommandItem value="inpatient" keywords={["입원"]} disabled>
              입원
            </CommandItem>
          </CommandGroup>
        </CommandList>
      </Command>
    </div>
  );
}

export function FieldExample() {
  const id = useId();

  return (
    <div className={columnClassName}>
      <Field>
        <FieldLabel htmlFor={`${id}-phone`}>병원 전화번호</FieldLabel>
        <Input id={`${id}-phone`} defaultValue="02-000-0101" aria-describedby={`${id}-phone-help`} />
        <FieldDescription id={`${id}-phone-help`}>보호자 안내 문자에 표시됩니다.</FieldDescription>
      </Field>
      <Field data-invalid>
        <FieldLabel htmlFor={`${id}-memo`}>취소 사유</FieldLabel>
        <Textarea id={`${id}-memo`} aria-invalid aria-describedby={`${id}-memo-error`} rows={2} className="max-h-20" />
        <FieldError id={`${id}-memo-error`}>취소 사유를 입력해 주세요.</FieldError>
      </Field>
      <Field orientation="horizontal">
        <Switch id={`${id}-notice`} defaultChecked />
        <FieldContent>
          <FieldLabel htmlFor={`${id}-notice`}>예약 알림 받기</FieldLabel>
          <FieldDescription>예약 하루 전에 알립니다.</FieldDescription>
        </FieldContent>
      </Field>
    </div>
  );
}

export function InputOtpExample() {
  const id = useId();
  const [code, setCode] = useState("1234");

  return (
    <Field className="gap-1.5">
      <FieldLabel htmlFor={id}>인증 코드</FieldLabel>
      <InputOTP
        id={id}
        maxLength={8}
        pattern={REGEXP_ONLY_DIGITS}
        value={code}
        onChange={setCode}
        containerClassName="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]"
        aria-label="인증 코드"
      >
        <InputOTPGroup className="grid grid-cols-4">
          {[0, 1, 2, 3].map((index) => (
            <InputOTPSlot key={index} index={index} />
          ))}
        </InputOTPGroup>
        <InputOTPSeparator />
        <InputOTPGroup className="grid grid-cols-4">
          {[4, 5, 6, 7].map((index) => (
            <InputOTPSlot key={index} index={index} />
          ))}
        </InputOTPGroup>
      </InputOTP>
    </Field>
  );
}

export function LabelExample() {
  const id = useId();

  return (
    <div className={columnClassName}>
      <div className="group grid gap-2">
        <Label htmlFor={`${id}-weight`}>체중</Label>
        <Input id={`${id}-weight`} className="peer" defaultValue="4.1kg" />
      </div>
      <div className="group grid gap-2" data-disabled="true">
        <Label htmlFor={`${id}-chart`}>차트 번호</Label>
        <Input id={`${id}-chart`} className="peer" disabled defaultValue="A-1024" />
      </div>
    </div>
  );
}

const scrollRows = [
  ["09:00", "콩이", "재진"],
  ["09:20", "코코", "피부 진료"],
  ["09:40", "하루", "예방 접종"],
  ["10:00", "모카", "흉부 방사선"],
  ["10:20", "보리", "건강 검진"],
  ["10:40", "두부", "스케일링"],
  ["11:00", "호두", "재진"],
  ["11:20", "밤이", "혈액 검사"],
  ["11:40", "나비", "예방 접종"],
  ["12:00", "초코", "상담"],
];

export function ScrollAreaExample() {
  return (
    <ScrollArea
      aria-label="오전 예약"
      className="h-40 w-full rounded-[var(--emr-radius-panel)] border border-[var(--emr-border-default)] bg-[var(--emr-surface-panel)]"
    >
      <ul className="flex flex-col py-1">
        {scrollRows.map(([time, patient, purpose]) => (
          <li key={time} className="flex h-8 items-center gap-3 px-3 text-sm">
            <span className="tabular-nums text-muted-foreground">{time}</span>
            <span className="font-medium">{patient}</span>
            <span className="ml-auto text-muted-foreground">{purpose}</span>
          </li>
        ))}
      </ul>
    </ScrollArea>
  );
}

export function SeparatorExample() {
  return (
    <div className={columnClassName}>
      <div className="rounded-[var(--emr-radius-panel)] border border-[var(--emr-border-default)] bg-[var(--emr-surface-panel)] p-3 text-sm">
        <div className="font-medium">기본 정보</div>
        <Separator className="my-3" />
        <div className="text-muted-foreground">연락처와 주소</div>
      </div>
      <div className="flex h-12 items-center gap-3 rounded-[var(--emr-radius-panel)] border border-[var(--emr-border-default)] bg-[var(--emr-surface-panel)] px-3 py-2.5 text-sm">
        <span className="font-medium">콩이</span>
        <Separator orientation="vertical" />
        <span className="text-muted-foreground">말티즈</span>
        <Separator orientation="vertical" />
        <span className="text-muted-foreground">4세</span>
      </div>
    </div>
  );
}

export function CardExample() {
  return (
    <div className={columnClassName}>
      <Card>
        <CardHeader>
          <CardTitle>오늘 예약</CardTitle>
          <CardDescription>오전 진료 기준입니다.</CardDescription>
          <CardAction>
            <Badge variant="secondary">12건</Badge>
          </CardAction>
        </CardHeader>
        <CardContent>
          <div className="grid gap-2 text-sm">
            <div className="flex items-center justify-between gap-4">
              <span className="text-muted-foreground">대기</span>
              <span className="font-medium">3건</span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="text-muted-foreground">진료 중</span>
              <span className="font-medium">2건</span>
            </div>
          </div>
        </CardContent>
        <CardFooter>
          <div className="flex w-full items-center justify-between gap-3">
            <span className="text-sm text-muted-foreground">10:20 기준</span>
            <Button type="button" size="sm" variant="outline">
              예약 보기
            </Button>
          </div>
        </CardFooter>
      </Card>
      <Card>
        <CardContent>
          <div className="text-[15px] font-semibold leading-5">미수납 2건</div>
          <p className="mt-1 text-sm leading-5 text-muted-foreground">수납 화면에서 확인합니다.</p>
        </CardContent>
      </Card>
    </div>
  );
}

export function SheetExample() {
  const id = useId();

  return (
    <Sheet>
      <SheetTrigger render={<Button type="button" variant="outline" />}>근무 편집 열기</SheetTrigger>
      <SheetContent side="right">
        <SheetHeader>
          <SheetTitle>근무 편집</SheetTitle>
          <SheetDescription>12월 3일 목요일 오전 근무입니다.</SheetDescription>
        </SheetHeader>
        <div className="px-4">
          <Field>
            <FieldLabel htmlFor={id}>담당자</FieldLabel>
            <Input id={id} defaultValue="최유나" />
          </Field>
        </div>
        <SheetFooter>
          <SheetClose render={<Button type="button" variant="outline" />}>취소</SheetClose>
          <SheetClose render={<Button type="button" />}>저장</SheetClose>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}

export function ConfirmDialogExample() {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button type="button" variant="outline" onClick={() => setOpen(true)}>
        변경사항 되돌리기
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <EmrConfirmDialogContent
          title="저장하지 않은 변경사항을 되돌리시겠습니까?"
          description="현재 편집한 내용은 사라지고 마지막으로 저장된 값으로 돌아갑니다."
          cancelLabel="계속 편집"
          confirmLabel="변경사항 되돌리기"
          onCancel={() => setOpen(false)}
          onConfirm={() => setOpen(false)}
        />
      </Dialog>
    </>
  );
}

const dialogShellVariants: Array<{
  variant: EmrDialogShellVariant;
  label: string;
  title: string;
  description: string;
}> = [
  {
    variant: "confirm",
    label: "확인",
    title: "예약을 취소하시겠습니까?",
    description: "취소한 예약은 예약 목록에서 빠집니다.",
  },
  {
    variant: "form",
    label: "입력",
    title: "체중 기록",
    description: "오늘 잰 체중을 기록합니다.",
  },
  {
    variant: "wide-form",
    label: "넓은 입력",
    title: "보호자 안내 메모",
    description: "보호자에게 전달할 내용을 적습니다.",
  },
];

export function DialogShellExample() {
  const id = useId();

  return (
    <div className="flex flex-wrap items-center justify-center gap-2">
      {dialogShellVariants.map((entry) => (
        <Dialog key={entry.variant}>
          <DialogTrigger render={<Button type="button" variant="outline" />}>{entry.label}</DialogTrigger>
          <EmrDialogShell
            variant={entry.variant}
            title={entry.title}
            description={entry.description}
            primaryAction={
              <DialogClose render={<Button type="button" />}>{entry.variant === "confirm" ? "예약 취소" : "저장"}</DialogClose>
            }
            secondaryAction={<DialogClose render={<Button type="button" variant="outline" />}>닫기</DialogClose>}
          >
            {entry.variant === "form" ? (
              <Field>
                <FieldLabel htmlFor={`${id}-weight`}>체중</FieldLabel>
                <Input id={`${id}-weight`} defaultValue="4.1kg" />
              </Field>
            ) : null}
            {entry.variant === "wide-form" ? (
              <Field>
                <FieldLabel htmlFor={`${id}-memo`}>메모</FieldLabel>
                <Textarea id={`${id}-memo`} rows={4} defaultValue="알약 복용이 어려워 가루약으로 조제합니다." />
              </Field>
            ) : null}
          </EmrDialogShell>
        </Dialog>
      ))}
    </div>
  );
}

const memoOptions = [
  { value: "visit", title: "방문목적", description: "피부 가려움 재진", meta: "오늘" },
  { value: "guardian", title: "보호자메모", description: "알약 복용이 어려움", meta: "11월 28일" },
  { value: "patient", title: "환자메모", description: "낯선 사람을 경계함", meta: "11월 12일" },
  { value: "billing", title: "수납메모", description: "수납 담당자만 볼 수 있습니다.", disabled: true },
];

export function PopoverShellExample() {
  const [open, setOpen] = useState(false);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger render={<Button type="button" variant="outline" />}>메모 열기</PopoverTrigger>
      <EmrPopoverShell
        align="start"
        width="lg"
        title="메모"
        meta="코코"
        description="방문, 보호자, 환자, 수납 메모를 확인합니다."
        onClose={() => setOpen(false)}
      >
        <EmrPopoverOptionGroup selectionMode="none" closeOnSelect={false}>
          {memoOptions.map((option) => (
            <EmrPopoverOption
              key={option.value}
              value={option.value}
              title={option.title}
              description={option.description}
              meta={option.meta}
              disabled={option.disabled}
            />
          ))}
        </EmrPopoverOptionGroup>
      </EmrPopoverShell>
    </Popover>
  );
}

const calendarWeekdays = ["일", "월", "화", "수", "목", "금", "토"];

// Two weeks around the start of December 2026. The first two days belong to November.
const calendarDays = [
  { date: "2026-11-29", inMonth: false },
  { date: "2026-11-30", inMonth: false },
  { date: "2026-12-01", inMonth: true, disabled: true },
  { date: "2026-12-02", inMonth: true, today: true },
  { date: "2026-12-03", inMonth: true },
  { date: "2026-12-04", inMonth: true },
  { date: "2026-12-05", inMonth: true },
  { date: "2026-12-06", inMonth: true },
  { date: "2026-12-07", inMonth: true },
  { date: "2026-12-08", inMonth: true },
  { date: "2026-12-09", inMonth: true },
  { date: "2026-12-10", inMonth: true },
  { date: "2026-12-11", inMonth: true },
  { date: "2026-12-12", inMonth: true },
];

export function DatePickerDayExample() {
  const [selected, setSelected] = useState("2026-12-09");

  return (
    <div className="grid grid-cols-7 justify-items-center gap-1 text-center">
      {calendarWeekdays.map((weekday) => (
        <span key={weekday} className="h-7 emr-text-micro font-medium leading-7 text-muted-foreground">
          {weekday}
        </span>
      ))}
      {calendarDays.map((cell) => (
        <EmrDatePickerDayButton
          key={cell.date}
          date={cell.date}
          day={Number(cell.date.slice(-2))}
          disabled={cell.disabled}
          inMonth={cell.inMonth}
          selected={cell.date === selected}
          size="md"
          today={cell.today}
          onClick={() => setSelected(cell.date)}
        />
      ))}
    </div>
  );
}

export function CopyLinkExample() {
  return (
    <EmrCopyLinkButton
      ariaLabel="조제 화면 링크 복사"
      moduleId="dispensing"
      workspaceId="demo"
      date="2026-12-02"
      params={{}}
    />
  );
}

export function RegistrationPartsExample() {
  const id = useId();

  return (
    <div className="flex w-full flex-col gap-3">
      <EmrRegistrationSection separated={false} title="보호자 정보">
        <EmrRegistrationFieldRow controlId={`${id}-guardian`} label="보호자명" required>
          <Input id={`${id}-guardian`} className={emrRegistrationControlClassName} defaultValue="한가연" />
        </EmrRegistrationFieldRow>
        <EmrRegistrationFieldRow
          controlId={`${id}-phone`}
          label="전화번호"
          required
          error="전화번호를 입력해 주세요."
          errorId={`${id}-phone-error`}
        >
          <Input
            id={`${id}-phone`}
            aria-invalid
            aria-describedby={`${id}-phone-error`}
            className={emrRegistrationControlClassName}
            placeholder="010-0000-0000"
          />
        </EmrRegistrationFieldRow>
      </EmrRegistrationSection>
      <EmrRegistrationSection title="등록 확인">
        <EmrRegistrationSummaryItem title="콩이" icon={<CdsMedicalPawPrintIcon />} details={["강아지", "말티즈"]} />
        <EmrRegistrationSummaryItem
          title="한가연"
          icon={<CdsMedicalPawPrintIcon />}
          badgeLabel="기존"
          badgeTone="neutral"
          details={["주 보호자"]}
        />
      </EmrRegistrationSection>
    </div>
  );
}
