/* Local design prototype for "패널 크게 보기". Not for commit. */
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal, flushSync } from "react-dom";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { PathnameContext, SearchParamsContext } from "next/dist/shared/lib/hooks-client-context.shared-runtime";
import { getModule } from "@/modules/registry";
import { WorkspaceDocumentLayout } from "@/shell/workspace-document-layout";
import { Toaster } from "@/components/ui/sonner";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/clinical/button";
import { SegmentedControl } from "@/components/clinical/segmented-control";
import { Toggle } from "@/components/clinical/toggle";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/clinical/input";
import { Separator } from "@/components/clinical/separator";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { AnimalPatientAvatar } from "@/components/emr/animal-patient-avatar";
import { EmrDocumentAssigneeChip } from "@/components/emr/instruction-header-stack";
import { EmrStatusBadge } from "@/components/emr/status-badge";
import { EmrEmptyState } from "@/components/emr/empty-state";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { formatCompactKoreanOperatingDateLabel } from "@/lib/emr-domain/demo-date";
import { toast } from "sonner";
import { EmrInlineAlert } from "@/components/emr/inline-alert";
import { EmrIconButton } from "@/components/emr/icon-button";
import { EmrPopoverShell } from "@/components/emr/popover-shell";
import { Popover, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandInput, CommandItem, CommandList, CommandShortcut } from "@/components/ui/command";
import { CdsAlertsLoaderIcon } from "@/components/cds-icons/alerts-and-status";
import { orderNavigationHighlightStyle } from "@/lib/clinical/order-navigation-highlight";
import { CdsActionsCheckIcon, CdsActionsCopyIcon, CdsActionsPlusIcon, CdsActionsSearchIcon, CdsActionsXIcon } from "@/components/cds-icons/actions-and-controls";
import { CdsFilesMoreHorizontalIcon } from "@/components/cds-icons/files-and-layout";
import { CdsNavigationChevronLeftIcon, CdsNavigationChevronRightIcon, CdsNavigationMinimize2Icon, CdsNavigationSidebarIcon } from "@/components/cds-icons/navigation";
import { ChartSlotAvailabilityProvider } from "../module";
import { createChartWorkspaceFixture } from "../chart-workspace.stories.fixture";
import { ChartPanelIconButton, ChartWorkspacePanel } from "../components/chart-figma-workspace";
import { ChartAssessmentTable, type ChartAssessmentDiagnosis } from "../components/chart-assessment-table";
import { ChartDiagnosisHistoryItem } from "../components/chart-diagnosis-history-item";
import { ChartSoapLiveBlockEditor } from "../components/chart-soap-live-block-editor";
import { createLegacySoapTemplateBlocks } from "../components/chart-soap-block-schema";
import {
  ClassificationExplorerChoiceList,
  ClassificationExplorerColumn,
  ClassificationExplorerHeading,
  ClassificationExplorerList,
  ClassificationExplorerOption,
  ClassificationExplorerSearchHeader,
} from "../components/classification-explorer-ui";
import type { Diagnosis, Encounter, SoapNote } from "@/types/emr-domain";

type PanelKey = "soap" | "assessment" | "history" | "order";
type StoryPanel = PanelKey | "order-amount" | "order-quick-add" | "order-catalog" | "none" | "soap-empty" | "soap-partial" | "order-empty" | "order-empty-amount" | "order-many" | "order-set" | "soap-wide" | "soap-ref-menu" | "soap-ref-closed" | "soap-narrow" | "soap-narrow-ref" | "soap-read-error" | "order-add-rest" | "order-add-search" | "order-add-added" | "order-add-empty" | "order-add-sheet" | "order-add-base-search" | "order-add-base-empty";
/** 예외 경우 시안용 데이터 묶음. */
type Variant = "default" | "first-visit" | "partial" | "no-orders" | "many-orders" | "sets";
const variantOf = (panel: StoryPanel): Variant => panel === "soap-empty" ? "first-visit" : panel === "soap-partial" ? "partial" : panel === "order-empty" || panel === "order-empty-amount" || panel === "order-add-empty" || panel === "order-add-base-empty" ? "no-orders" : panel === "order-many" ? "many-orders" : panel === "order-set" ? "sets" : "default";
const panelTitle: Record<PanelKey, string> = { soap: "Subject/Object", assessment: "Assessment", history: "History", order: "Plan/Order" };

/* ---------- 합성 데이터 (실제 환자 아님) ---------- */
const today = "2026-12-28T05:00:00Z";
const vet = "송민재";
const priorVisits: Array<{ at: string; vet: string; visit: string; purpose: string; diagnoses: string[]; s: string; o: string; a: string; p: string }> = [
  { at: "2026-12-25T02:10:00Z", vet: "이수지", visit: "재진", purpose: "구토, 식욕 부진", diagnoses: ["급성 위장염"], s: "전날 저녁부터 구토 2회. 사료를 절반만 먹음. 이물 섭취 가능성은 없다고 함.", o: "BW 12.1 kg, BT 38.9°C, HR 118, RR 26. 복부 촉진 시 경미한 불편감. 탈수 5% 미만.", a: "급성 위장염 의심. 췌장염 감별 필요.", p: "마로피턴트 SC, 위장 보호제 3일 처방. 증상 지속 시 췌장 평가 패널 권장." },
  { at: "2026-12-19T06:30:00Z", vet: "송민재", visit: "재진", purpose: "귀 재검", diagnoses: ["우측 외이염", "말라세지아 감염"], s: "귀 털기와 긁는 행동이 줄었음. 귀 세정은 이틀에 한 번 시행.", o: "우측 외이도 발적 감소, 삼출물 소량. 도말 검사에서 말라세지아 소수 확인.", a: "우측 외이염 호전 중.", p: "점이제 7일 추가. 2주 뒤 재검." },
  { at: "2026-12-07T01:20:00Z", vet: "송민재", visit: "재진", purpose: "피부 가려움", diagnoses: ["알레르기성 피부염"], s: "발을 핥고 겨드랑이를 긁음. 최근 간식을 바꿈.", o: "액와부와 지간 홍반. 2차 감염 소견 없음.", a: "알레르기성 피부염 재발.", p: "오클라시티닙 14일. 식이 제한 교육." },
  { at: "2026-11-30T03:00:00Z", vet: "이수지", visit: "재진", purpose: "정기 건강검진", diagnoses: ["치주염", "경도 비만"], s: "특이 증상 없음. 활동량 평소와 같음.", o: "BCS 6/9. 치석 중등도, 치은 발적. 혈액 검사 정상 범위.", a: "치주염 2기. 경도 비만.", p: "스케일링 예약 권장. 체중 관리 식이 안내." },
  { at: "2026-09-26T05:40:00Z", vet: "송민재", visit: "재진", purpose: "피부 가려움", diagnoses: ["알레르기성 피부염"], s: "산책 후 배 쪽을 긁음.", o: "복부 홍반과 구진.", a: "알레르기성 피부염.", p: "약욕과 항히스타민 7일." },
  { at: "2026-08-10T02:00:00Z", vet: "이수지", visit: "재진", purpose: "발 절뚝거림", diagnoses: ["좌측 앞발 패드 표재성 자극"], s: "산책 후 왼쪽 앞발을 들고 걸음.", o: "좌측 앞발 패드 표재성 찰과상. 이물 없음.", a: "패드 표재성 자극.", p: "소독 후 보호 연고. 3일 산책 제한." },
  { at: "2026-07-07T04:15:00Z", vet: "송민재", visit: "초진", purpose: "귀 냄새", diagnoses: ["우측 외이염"], s: "귀에서 냄새가 나고 머리를 자주 흔듦.", o: "우측 외이도 발적과 갈색 삼출물.", a: "우측 외이염.", p: "귀 세정과 점이제 10일." },
];
const todayDiagnoses: Diagnosis[] = [
  { id: "syn-dx-1", encounterId: "", diagnosisText: "급성 췌장염", diagnosisType: "suspected", systemId: "sys-gi", systemLabel: "소화기계", isPrimary: true, sortOrder: 0, createdByUserId: "synthetic-chart-vet", createdAt: today },
  { id: "syn-dx-2", encounterId: "", diagnosisText: "급성 위장염", diagnosisType: "suspected", systemId: "sys-gi", systemLabel: "소화기계", sortOrder: 1, createdByUserId: "synthetic-chart-vet", createdAt: today },
  { id: "syn-dx-3", encounterId: "", diagnosisText: "치주염", diagnosisType: "confirmed", systemId: "sys-dental", systemLabel: "구강/치과", sortOrder: 2, createdByUserId: "synthetic-chart-vet", createdAt: today },
];
const catalogSystems = [["소화기계", 42], ["피부/외피계", 37], ["구강/치과", 18], ["근골격계", 29], ["비뇨기계", 21], ["심혈관계", 16], ["호흡기계", 14], ["내분비계", 12], ["안과", 23], ["신경계", 11]] as const;
const catalogGroups = [["췌장 질환", 6], ["위 질환", 9], ["소장·대장 질환", 12], ["간·담도 질환", 8], ["식도 질환", 4], ["항문 질환", 3]] as const;
const catalogDiagnoses = ["급성 췌장염", "만성 췌장염", "외분비 췌장 기능 부전", "췌장 농양", "췌장 가성 낭종", "췌장 선암종"];
const orderSeed: Array<{ type: "lab" | "imaging" | "treatment"; name: string; price: number; status: string }> = [
  { type: "lab", name: "CBC (전혈구 검사)", price: 22000, status: "completed" },
  { type: "lab", name: "혈청 화학 15종", price: 66000, status: "completed" },
  { type: "lab", name: "전해질 검사", price: 16500, status: "completed" },
  { type: "lab", name: "아밀라아제 검사", price: 13300, status: "completed" },
  { type: "lab", name: "리파아제 검사", price: 13300, status: "completed" },
  { type: "lab", name: "cPL 검사", price: 44000, status: "in_progress" },
  { type: "imaging", name: "복부 초음파", price: 77000, status: "requested" },
  { type: "imaging", name: "복부 방사선 2컷", price: 44000, status: "requested" },
  { type: "treatment", name: "정맥 카테터 장착", price: 16500, status: "completed" },
  { type: "treatment", name: "수액 처치 (H/S 250 mL)", price: 33000, status: "in_progress" },
];
const drugSeed: Array<{ name: string; billing: string; dose: number; frequency: "sid" | "bid"; days: number; price: number }> = [
  { name: "파모티딘", billing: "파모티딘 정", dose: 6, frequency: "bid", days: 3, price: 1100 },
  { name: "메트로니다졸", billing: "메트로니다졸 정", dose: 120, frequency: "bid", days: 3, price: 1200 },
  { name: "우루소데옥시콜산", billing: "우루사 정", dose: 120, frequency: "bid", days: 7, price: 900 },
  { name: "프로바이오틱스", billing: "유산균 산제", dose: 1, frequency: "sid", days: 7, price: 800 },
];

const manyOrderSeed: Array<{ type: "lab" | "imaging" | "treatment"; name: string; price: number; status: string }> = [
  { type: "lab", name: "혈액 가스 분석", price: 27500, status: "completed" },
  { type: "lab", name: "CRP 검사", price: 33000, status: "completed" },
  { type: "lab", name: "혈액 도말 검사", price: 11000, status: "completed" },
  { type: "lab", name: "요 검사 (스틱·비중)", price: 16500, status: "requested" },
  { type: "lab", name: "요 침사 검사", price: 13200, status: "requested" },
  { type: "lab", name: "분변 검사 (직접 도말)", price: 11000, status: "requested" },
  { type: "lab", name: "분변 PCR 패널", price: 88000, status: "requested" },
  { type: "lab", name: "혈액 응고 검사 (PT·aPTT)", price: 44000, status: "in_progress" },
  { type: "lab", name: "갑상선 호르몬 (T4)", price: 38500, status: "requested" },
  { type: "lab", name: "SDMA 검사", price: 38500, status: "requested" },
  { type: "lab", name: "혈당 검사", price: 5500, status: "completed" },
  { type: "lab", name: "젖산 검사", price: 11000, status: "completed" },
  { type: "imaging", name: "흉부 방사선 3컷", price: 66000, status: "requested" },
  { type: "imaging", name: "심장 초음파", price: 132000, status: "requested" },
  { type: "imaging", name: "복부 CT (조영)", price: 550000, status: "requested" },
  { type: "treatment", name: "산소 처치 (1시간)", price: 22000, status: "requested" },
  { type: "treatment", name: "혈압 측정", price: 11000, status: "completed" },
  { type: "treatment", name: "심전도 측정", price: 22000, status: "requested" },
  { type: "treatment", name: "진통제 CRI 준비", price: 27500, status: "requested" },
  { type: "treatment", name: "비강 영양관 장착", price: 55000, status: "requested" },
  { type: "treatment", name: "입원 모니터링 (12시간)", price: 66000, status: "requested" },
  { type: "treatment", name: "복부 온찜질", price: 5500, status: "requested" },
  { type: "treatment", name: "귀 세정", price: 11000, status: "requested" },
  { type: "treatment", name: "발톱 정리", price: 5500, status: "requested" },
];
const manyDrugSeed: typeof drugSeed = [
  { name: "부프레노르핀", billing: "부프레노르핀 주사", dose: 0.24, frequency: "bid", days: 2, price: 6600 },
  { name: "온단세트론", billing: "온단세트론 주사", dose: 6, frequency: "bid", days: 2, price: 4400 },
  { name: "수크랄페이트", billing: "수크랄페이트 현탁액", dose: 500, frequency: "bid", days: 5, price: 700 },
  { name: "판크레아틴", billing: "췌장 효소제 산제", dose: 1, frequency: "bid", days: 7, price: 1500 },
  { name: "오메프라졸", billing: "오메프라졸 캡슐", dose: 12, frequency: "sid", days: 7, price: 1300 },
  { name: "실리마린", billing: "실리마린 정", dose: 140, frequency: "bid", days: 14, price: 600 },
  { name: "메토클로프라미드", billing: "메토클로프라미드 정", dose: 5, frequency: "bid", days: 3, price: 500 },
  { name: "가바펜틴", billing: "가바펜틴 캡슐", dose: 100, frequency: "bid", days: 5, price: 800 },
  { name: "아목시실린·클라불란산", billing: "아목시클라브 정", dose: 250, frequency: "bid", days: 7, price: 1400 },
  { name: "비타민 B12", billing: "코발라민 주사", dose: 0.5, frequency: "sid", days: 1, price: 8800 },
];

/** 세트 오더 시안용: 세트 이름과 그 안에 묶일 오더 이름. */
const setSeed: Array<{ name: string; children: string[] }> = [
  { name: "췌장염 기본 검사 세트", children: ["CBC (전혈구 검사)", "혈청 화학 15종", "전해질 검사", "cPL 검사", "복부 초음파"] },
  { name: "췌장염 조제 세트", children: ["파모티딘", "메트로니다졸", "우루소데옥시콜산"] },
  { name: "입원 수액 처치 세트", children: ["정맥 카테터 장착", "수액 처치 (H/S 250 mL)", "입원 모니터링 (12시간)"] },
];

/** 오더 검색 시안용 합성 카탈로그. */
const catalogSeed: Array<{ group: "consultation" | "medication" | "treatment" | "lab" | "imaging"; type: "consultation" | "clinical_lab" | "imaging" | "dispensing" | "treatment"; name: string; price: number }> = [
  { group: "imaging", type: "imaging", name: "복부 초음파 (정밀)", price: 99000 },
  { group: "imaging", type: "imaging", name: "심장 초음파", price: 132000 },
  { group: "imaging", type: "imaging", name: "흉부 초음파 (FAST)", price: 55000 },
  { group: "imaging", type: "imaging", name: "방광 초음파", price: 44000 },
  { group: "treatment", type: "treatment", name: "초음파 유도 방광 천자", price: 33000 },
  { group: "treatment", type: "treatment", name: "초음파 유도 세침 흡인 (FNA)", price: 66000 },
  { group: "imaging", type: "imaging", name: "흉부 방사선 3컷", price: 66000 },
  { group: "imaging", type: "imaging", name: "복부 CT (조영)", price: 550000 },
  { group: "lab", type: "clinical_lab", name: "CRP 검사", price: 33000 },
  { group: "lab", type: "clinical_lab", name: "혈액 가스 분석", price: 27500 },
  { group: "lab", type: "clinical_lab", name: "요 검사 (스틱·비중)", price: 16500 },
  { group: "lab", type: "clinical_lab", name: "혈액 응고 검사 (PT·aPTT)", price: 44000 },
  { group: "treatment", type: "treatment", name: "산소 처치 (1시간)", price: 22000 },
  { group: "treatment", type: "treatment", name: "혈압 측정", price: 11000 },
  { group: "treatment", type: "treatment", name: "피하 수액 (H/S 100 mL)", price: 16500 },
  { group: "consultation", type: "consultation", name: "재진 진찰료", price: 11000 },
  { group: "consultation", type: "consultation", name: "야간 진찰료", price: 33000 },
];

function installProtoFixture(variant: Variant = "default") {
  const fixture = createChartWorkspaceFixture("confirmed-edit");
  const patient = fixture.current.patient as unknown as Record<string, unknown>;
  Object.assign(patient, { name: "콩이", species: "dog", sex: "female", breed: "Bichon frise", birthDate: "2019-10-02" });
  Object.assign(fixture.chart, { subjective: "어제 저녁부터 구토 3회, 오늘 아침 사료를 거부함. 이틀 전 삼겹살을 먹었다고 함.", objective: "BW 12.0 kg, BT 39.2°C, HR 123, RR 28. 상복부 촉진 시 통증 반응. 탈수 5%.", assessment: "급성 췌장염 의심. 급성 위장염 감별 필요.", plan: "췌장 평가 패널과 복부 초음파 진행. 수액 처치 후 항구토제, 위장 보호제 처방. 3일 뒤 재진.", authorDisplayName: vet, clinicalAt: today, createdAt: today, updatedAt: today } satisfies Partial<SoapNote>);
  const baseEncounter = fixture.current.encounter;
  Object.assign(baseEncounter, { checkedInAt: today, visitPurpose: "구토, 식욕 부진" });
  if (variant === "first-visit") Object.assign(fixture.chart, { subjective: "", objective: "", assessment: "", plan: "" } satisfies Partial<SoapNote>);
  for (const [index, visit] of (variant === "first-visit" ? [] : priorVisits).entries()) {
    const encounter: Encounter = { ...baseEncounter, id: `98000000-0000-4000-8001-0000000001${String(index).padStart(2, "0")}`, encounterNo: `SYN-P${index}`, status: "completed", checkedInAt: visit.at, completedAt: visit.at, createdAt: visit.at, updatedAt: visit.at, visitPurpose: visit.purpose };
    const chart: SoapNote = { ...fixture.chart, id: `98000000-0000-4000-8002-0000000001${String(index).padStart(2, "0")}`, encounterId: encounter.id, authorDisplayName: visit.vet, subjective: visit.s, objective: visit.o, assessment: visit.a, plan: visit.p, status: "signed", signedAt: visit.at, clinicalAt: visit.at, createdAt: visit.at, updatedAt: visit.at };
    fixture.history.push({ encounter, chart, veterinarianName: visit.vet, diagnoses: visit.diagnoses.map(diagnosisText => ({ diagnosisText })) });
  }
  const template = fixture.rows[0];
  Object.assign(template, { appliedSnapshot: { ...template.appliedSnapshot, displayName: "마로피턴트 (세레니아)", billingName: "마로피턴트 주사" }, requestedByDisplayName: vet });
  for (const [index, seed] of [...drugSeed, ...(variant === "many-orders" ? manyDrugSeed : [])].entries()) {
    const count = seed.days * (seed.frequency === "bid" ? 2 : 1);
    const detailInputs = { ...template.detailInputs, dose: seed.dose, frequency: seed.frequency, durationDays: seed.days, totalQuantity: count };
    fixture.rows.push({ ...template, orderId: `98000000-0000-4000-8004-0000000003${String(index).padStart(2, "0")}`, detailInputs, quantity: count, unitPriceSnapshot: seed.price, lineTotalSnapshot: seed.price * count, appliedSnapshot: { ...template.appliedSnapshot, displayName: seed.name, billingName: seed.billing, detailInputs }, calculationOutputs: { ...template.calculationOutputs, totalOccurrences: count, actualDispenseQuantity: count, calculatedDispenseQuantity: count, theoreticalTotalQuantity: count, plannedPracticalTotalQuantity: count, totalRequiredDispenseQuantity: count } } as typeof template);
  }
  for (const [index, seed] of [...orderSeed, ...(variant === "many-orders" ? manyOrderSeed : variant === "sets" ? manyOrderSeed.filter(row => row.name === "입원 모니터링 (12시간)") : [])].entries()) {
    fixture.rows.push({ ...template, orderId: `98000000-0000-4000-8004-0000000002${String(index).padStart(2, "0")}`, orderType: seed.type === "lab" ? "lab" : seed.type === "imaging" ? "imaging" : "treatment", clinicalOrderType: seed.type === "lab" ? "clinical_lab" : seed.type, destinationModule: seed.type === "lab" ? "lab" : seed.type === "imaging" ? "imaging" : "treatment", detailInputs: {}, calculationInputs: {}, calculationOutputs: {}, dispensingLineage: null, quantity: 1, quantitySource: "fixed_one", unitPriceSnapshot: seed.price, lineTotalSnapshot: seed.price, appliedSnapshot: { displayName: seed.name, billingName: seed.name, standardOrderName: seed.name }, appliedPriceSnapshot: {}, orderConfirmationStatus: "confirmed", status: seed.status, billingCandidateStatus: "candidate_created" } as typeof template);
  }
  if (variant === "no-orders") fixture.rows.length = 0;
  if (variant === "sets") {
    const nameOf = (row: typeof template) => String((row.appliedSnapshot as { displayName?: string }).displayName ?? "");
    const next: Array<typeof template> = [];
    for (const [setIndex, set] of setSeed.entries()) {
      const setId = `98000000-0000-4000-8004-0000000009${String(setIndex).padStart(2, "0")}`;
      const source = { sourceSetId: `synthetic-set-${setIndex}`, sourceSetRevisionId: `synthetic-set-revision-${setIndex}`, sourceSetRevisionNo: 1, sourceSetVersion: "synthetic-v1" };
      next.push({ ...template, ...source, orderId: setId, rowType: "set", orderType: "set", clinicalOrderType: "other", destinationModule: null, executionMode: "aggregate", billingEligible: false, billingReflectionEnabled: false, detailInputs: {}, calculationInputs: {}, calculationOutputs: {}, dispensingLineage: null, quantity: 1, quantitySource: "fixed_one", unitPriceSnapshot: 0, lineTotalSnapshot: 0, parentOrderId: null, sourceSetRevisionItemId: null, workspaceCatalogItemId: null, appliedSnapshot: { displayName: set.name, billingName: set.name, amountBasis: "included_order_sum", billingReflectionEnabled: false, items: [], rowType: "set" }, appliedPriceSnapshot: {}, orderConfirmationStatus: "confirmed", status: "requested" } as unknown as typeof template);
      for (const [childIndex, childName] of set.children.entries()) {
        const child = fixture.rows.find(row => nameOf(row) === childName);
        if (!child) continue;
        next.push({ ...child, ...source, rowType: "set_child", parentOrderId: setId, sourceSetRevisionItemId: `synthetic-set-item-${setIndex}-${childIndex}`, appliedSnapshot: { ...child.appliedSnapshot, rowType: "set_child", selected: true, billingReflectionEnabled: true, priceKrw: child.unitPriceSnapshot } } as unknown as typeof template);
      }
    }
    const grouped = new Set(setSeed.flatMap(set => set.children));
    const rest = fixture.rows.filter(row => !grouped.has(nameOf(row)));
    fixture.rows.length = 0;
    fixture.rows.push(...next, ...rest);
  }
  for (const [index, seed] of catalogSeed.entries()) {
    const id = `synthetic-catalog-${index}`;
    fixture.catalogRows.push({
      rowType: "individual", sourcePresetId: id, sourcePresetVersion: "synthetic-v1", displayName: seed.name, billingName: seed.name,
      categoryGroup: seed.group, targetSpecies: ["cat", "dog"], clinicalOrderType: seed.type, destinationModule: seed.type === "clinical_lab" ? "lab" : seed.type === "consultation" ? "consultation" : seed.type, executionMode: "routed",
      detailSchemaVersion: 2, billingEligible: true, workspaceCatalogItemId: id, workspaceCatalogRevision: 1,
      appliedSnapshot: { sourcePresetId: id, sourcePresetVersion: "synthetic-v1", appliedDisplayName: seed.name, appliedBillingName: seed.name, appliedPriceKrw: seed.price, appliedSalesUnit: "per_order", appliedTaxIncluded: true, appliedAmountBasis: "fixed_order_price", billingReflectionEnabled: true, clinicalOrderType: seed.type, defaultDetailInputsSource: "generic", defaultDetailInputs: {} },
    } as (typeof fixture.catalogRows)[number]);
  }
  const restore = fixture.install();
  const inner = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : String(input), window.location.origin);
    const method = init?.method ?? (input instanceof Request ? input.method : "GET");
    if (method === "GET" && url.pathname.endsWith("/chart/diagnoses")) {
      const rows = (variant === "first-visit" ? [] : todayDiagnoses).map(row => ({ ...row, encounterId: baseEncounter.id }));
      return Response.json({ ok: true, status: 200, diagnoses: rows, assessments: rows, version: "synthetic-diagnoses-v1" });
    }
    return inner(input, init);
  }) as typeof fetch;
  return { fixture, restore: async () => { globalThis.fetch = inner; await restore(); } };
}

/* ---------- 공통 틀 ---------- */
function useRealPanel(title: string, ready: boolean) {
  const slotRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!ready) return;
    const slot = slotRef.current;
    const section = Array.from(document.querySelectorAll<HTMLElement>('[data-slot="chart-workspace-panel"]')).find(node => node.querySelector("h2")?.textContent?.trim() === title);
    if (!slot || !section) return;
    slot.appendChild(section);
  }, [ready, title]);
  return slotRef;
}

/** 실제 패널을 옮겨 담는 자리. 패널 제목 줄은 모달 제목 줄이 대신하므로 숨긴다. */
function RealPanelSlot({ slotRef, className }: { slotRef: React.RefObject<HTMLDivElement | null>; className?: string }) {
  return <div ref={slotRef} data-proto-slot="real-panel" className={`h-full min-h-0 min-w-0 [&>section>div:first-child]:hidden ${className ?? ""}`} />;
}

function MaximizedDialog({ panel, actions, viewToggle, visit = "재진", children }: { panel: PanelKey; actions?: ReactNode; viewToggle?: ReactNode; visit?: string; children: ReactNode }) {
  return (
    <Dialog open modal>
      <DialogContent
        motion="none"
        showCloseButton={false}
        overlayClassName="bg-transparent"
        data-proto-maximized={panel}
        className="left-0 top-0 flex h-dvh w-screen max-w-none translate-x-0 translate-y-0 flex-col gap-0 rounded-none border-0 bg-[var(--emr-surface-workspace)] p-0 shadow-none sm:max-w-none"
      >
        <header className="flex h-12 min-h-12 shrink-0 items-center justify-between gap-4 px-4 py-2.5">
          <div className="flex min-w-0 items-center gap-2">
            <DialogTitle className="whitespace-nowrap text-base font-semibold leading-6 text-foreground">{panelTitle[panel]}</DialogTitle>
            <Separator orientation="vertical" className="mx-1 h-4 data-vertical:self-center" />
            <AnimalPatientAvatar alt="콩이" size="table" className="!size-6" />
            <span className="whitespace-nowrap emr-text-dense font-semibold text-[var(--emr-text-primary)]">콩이</span>
            <span className="truncate emr-text-dense text-[var(--emr-text-secondary)]">Bichon frise · 중성화·암컷 · 7세 · 12.00 kg</span>
            <Separator orientation="vertical" className="mx-1 h-4 data-vertical:self-center" />
            <span className="whitespace-nowrap emr-text-dense font-medium text-[var(--emr-text-secondary)]">차트 26.12.28</span>
            <Badge variant="outline" size="md" className="rounded-full px-2">{visit}</Badge>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {actions}
            <EmrDocumentAssigneeChip name={vet} />
            <Separator orientation="vertical" className="h-4 data-vertical:self-center" />
            {viewToggle}
            <Tooltip>
              <TooltipTrigger render={<Button type="button" variant="outline" size="sm" className="bg-card" data-proto-minimize="true" />}>
                <CdsNavigationMinimize2Icon data-icon="inline-start" />
                작게 보기
              </TooltipTrigger>
              <TooltipContent side="bottom">원래 화면으로 돌아가기 (Esc)</TooltipContent>
            </Tooltip>
          </div>
        </header>
        <div className="flex min-h-0 flex-1 flex-col gap-2 px-4 pb-4">{children}</div>
      </DialogContent>
    </Dialog>
  );
}

function HeaderIconAction({ label, children }: { label: string; children: ReactNode }) {
  return <ChartPanelIconButton label={label} iconSize="md" onClick={() => undefined}>{children}</ChartPanelIconButton>;
}

function ReadOnlySoap({ note, scope }: { note: Pick<SoapNote, "subjective" | "objective" | "assessment" | "plan">; scope: string }) {
  const [content] = useState(() => createLegacySoapTemplateBlocks(note as SoapNote));
  return (
    <div className="h-full min-h-0 [&_[data-slot=chart-soap-toolbar]]:hidden">
      <ChartSoapLiveBlockEditor disabled scopeKey={scope} initialContent={content} onDocumentChange={() => undefined} onNotice={() => undefined} onReady={() => undefined} />
    </div>
  );
}

const dateLabel = (iso: string) => `${iso.slice(2, 4)}.${iso.slice(5, 7)}.${iso.slice(8, 10)}`;

/* ---------- 공통 조각 ---------- */
const edge = "first:!pl-3 last:!pr-3";
/** 참고용 패널: 실제 패널 틀 그대로, 머리줄 동작만 항상 보이게 한다. */
function ReferencePanel(props: React.ComponentProps<typeof ChartWorkspacePanel>) {
  return <ChartWorkspacePanel {...props} className={`[&_[data-slot=chart-panel-actions]]:opacity-100 ${props.className ?? ""}`} />;
}
/** S/O 참고 칸의 패널: 머리줄과 내용을 구분선으로 나눈다. 머리줄은 패널 도구줄과 같은 44px, 세로 가운데. */
const dividedHeader = "[&>div:first-child]:h-11 [&>div:first-child]:min-h-11 [&>div:first-child]:border-b [&>div:first-child]:border-[var(--emr-border-default)] [&>div:first-child]:py-0";
function DividedReferencePanel(props: React.ComponentProps<typeof ChartWorkspacePanel>) {
  return <ReferencePanel {...props} className={`${dividedHeader} ${props.className ?? ""}`} />;
}
/** 참고 칸의 날짜 고르기: 기록이 있는 날짜만 담은 공용 Select. 닫힌 모습은 날짜만 보여 준다. */
function ReferenceDateSelect({ label, value, options, open }: { label: string; value: string; options: Array<{ value: string; detail?: string }>; open?: boolean }) {
  const todayDate = today.slice(0, 10);
  return (
    <Select value={value} onValueChange={() => undefined} open={open}>
      <SelectTrigger size="sm" aria-label={label} className="bg-card">
        <SelectValue>{(current: string) => `${formatCompactKoreanOperatingDateLabel(current)}${current === todayDate ? " · 오늘" : ""}`}</SelectValue>
      </SelectTrigger>
      <SelectContent align="end" alignItemWithTrigger={false} className="w-auto">
        {options.map(option => (
          <SelectItem key={option.value} value={option.value}>
            <span className="tabular-nums">{formatCompactKoreanOperatingDateLabel(option.value)}</span>
            {option.detail ? <span className="text-[var(--emr-text-tertiary)]">{option.detail}</span> : null}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
/** 참고 패널 머리줄 동작: [날짜 드롭다운] | 복사 아이콘 버튼(툴팁) · 더보기(⋯) 메뉴. 버튼은 차트 패널 머리줄의 아이콘 버튼과 같은 모양. */
const panelIconButtonClassName = "size-7 rounded-lg text-[var(--clair-color-atomic-neutral-900)] hover:!text-[var(--clair-color-atomic-neutral-900)] aria-expanded:!text-[var(--clair-color-atomic-neutral-900)] [&_svg]:!size-4";
function ReferenceActions({ select, name, goTo, pasteDisabled, menuOpen }: { select?: ReactNode; name: string; goTo?: string; pasteDisabled?: boolean; menuOpen?: boolean }) {
  return (
    <>
      {select}
      {select ? <Separator orientation="vertical" className="mx-1 h-4 data-vertical:self-center" /> : null}
      {pasteDisabled
        ? <Button type="button" variant="ghost" size="icon-xs" className={panelIconButtonClassName} aria-label="본문에 붙여넣기" disabled><CdsActionsCopyIcon /></Button>
        : <ChartPanelIconButton label="본문에 붙여넣기" iconSize="md" onClick={() => undefined}><CdsActionsCopyIcon /></ChartPanelIconButton>}
      <DropdownMenu open={menuOpen}>
        <DropdownMenuTrigger render={<Button type="button" variant="ghost" size="icon-xs" className={panelIconButtonClassName} aria-label={`${name} 더보기`} />}>
          <CdsFilesMoreHorizontalIcon />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48">
          <DropdownMenuItem className="cursor-pointer" disabled={pasteDisabled}>S/O에 붙여넣기</DropdownMenuItem>
          <DropdownMenuItem className="cursor-pointer" disabled={pasteDisabled}>전체 복사하기</DropdownMenuItem>
          {goTo ? <><DropdownMenuSeparator /><DropdownMenuItem className="cursor-pointer">{goTo}</DropdownMenuItem></> : null}
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );
}
function PanelTextAction({ children, disabled }: { children: ReactNode; disabled?: boolean }) {
  return <Button type="button" variant="outline" size="xs" className="h-7 gap-1 rounded-lg bg-card px-2" disabled={disabled}>{children}</Button>;
}
/** 참고 패널 안의 빈 상태: 공용 EmrEmptyState를 패널 본문 가운데에 둔다. */
function PanelEmpty({ fill, ...props }: { fill?: boolean } & Pick<React.ComponentProps<typeof EmrEmptyState>, "title" | "description" | "primaryAction" | "kind">) {
  return (
    <div className={`flex items-center justify-center px-4 ${fill ? "h-full" : "py-6"}`}>
      <EmrEmptyState surface="widget" size={fill ? "md" : "sm"} icon={fill ? undefined : false} reserveActionSpace={false} className="max-w-[320px] [&_p]:[text-wrap:balance] [&_p]:[word-break:keep-all]" {...props} />
    </div>
  );
}

/* ---------- S/O ---------- */
const vitalRows = [
  ["체중", "12.00 kg", "12.10 kg", "-0.10"],
  ["체온", "39.2 °C", "38.9 °C", "+0.3"],
  ["심박수", "123 bpm", "118 bpm", "+5"],
  ["호흡", "28 rpm", "26 rpm", "+2"],
  ["혈압", "123/111 mmHg", "-", "-"],
];
const labRows: Array<[string, string, string, "H" | "" | "progress"]> = [
  ["WBC", "18.2 K/µL", "6.0 ~ 17.0", "H"],
  ["ALT", "62 U/L", "10 ~ 125", ""],
  ["아밀라아제", "1,520 U/L", "400 ~ 1,500", "H"],
  ["리파아제", "890 U/L", "100 ~ 750", "H"],
  ["cPL", "-", "200 이하", "progress"],
];
const pendingLabRows: Array<[string, string, string, "requested" | "progress"]> = [
  ["CBC (전혈구 검사)", "-", "-", "progress"],
  ["혈청 화학 15종", "-", "-", "progress"],
  ["cPL", "-", "200 이하", "requested"],
];
function SoapMaximized({ ready, state = "full", bodyWidth = "narrow", reference = true, menuOpen }: { ready: boolean; state?: "full" | "first-visit" | "partial" | "read-error"; bodyWidth?: "narrow" | "wide"; reference?: boolean; menuOpen?: boolean }) {
  const slotRef = useRealPanel("Subject/Object", ready);
  // 본문 폭: 좁게는 위 도구줄과 같은 폭(818px)으로 가운데에 두고, 넓게는 패널 전체 폭을 쓴다.
  const [tabRow, setTabRow] = useState<HTMLElement | null>(null);
  useEffect(() => {
    if (!ready) return;
    const slot = slotRef.current;
    if (!slot) return;
    setTabRow(slot.querySelector<HTMLElement>('[data-slot="chart-soap-toolbar"]'));
    for (const node of slot.querySelectorAll<HTMLElement>(".bn-editor")) {
      node.style.maxWidth = bodyWidth === "narrow" ? "818px" : "";
      node.style.marginInline = bodyWidth === "narrow" ? "auto" : "";
      // 크게 보기에서는 편집 도구줄과 본문 첫 줄 사이를 넓힌다(원래 4px).
      node.style.paddingTop = "24px";
    }
  }, [ready, bodyWidth, slotRef]);
  const prior = priorVisits[0];
  const firstVisit = state === "first-visit";
  const partial = state === "partial";
  const readError = state === "read-error";
  // S/O가 기록된 차트만 고를 수 있다: 직전 차트에 S/O가 없으면 그 앞의 차트를 보여 준다.
  const shown = partial ? priorVisits[1] : prior;
  return (
    <MaximizedDialog panel="soap" visit={firstVisit ? "초진" : "재진"}
      viewToggle={
        // 참고 기록 칸 여닫기: 넓은 화면은 열린 채로, 좁은 화면(1440px 미만)은 닫힌 채로 시작한다.
        <Toggle size="sm" pressed={reference} onPressedChange={() => undefined} aria-controls="proto-soap-reference" aria-expanded={reference}>
          <CdsNavigationSidebarIcon className="-scale-x-100" aria-hidden="true" />
          참고 기록
        </Toggle>
      }
      actions={<><HeaderIconAction label="S/O 추가"><CdsActionsPlusIcon /></HeaderIconAction><HeaderIconAction label="SOAP 작업"><CdsFilesMoreHorizontalIcon /></HeaderIconAction></>}>
      {tabRow ? createPortal(
        <div className="flex shrink-0 items-center gap-2 pl-3">
          <span className="emr-text-metadata text-[var(--emr-text-tertiary)]">본문 폭</span>
          <SegmentedControl size="xs" aria-label="본문 폭" value={bodyWidth} onValueChange={() => undefined} items={[{ value: "narrow", label: "좁게" }, { value: "wide", label: "넓게" }]} />
        </div>,
        tabRow,
      ) : null}
      <div className="grid min-h-0 flex-1 gap-2" style={{ gridTemplateColumns: reference ? "minmax(0, 1fr) 400px" : "minmax(0, 1fr)" }}>
        <RealPanelSlot slotRef={slotRef} />
        {/* 세로가 짧은 화면: 지난 차트 S/O는 280px 아래로 줄지 않고, 칸 전체를 세로로 넘겨 본다. */}
        <div id="proto-soap-reference" hidden={!reference} className="grid min-h-0 gap-2 overflow-y-auto [scrollbar-width:none]" style={{ gridTemplateRows: firstVisit ? "repeat(3, minmax(0, 1fr))" : readError ? "minmax(0, 1fr) minmax(0, 1fr) auto" : "minmax(280px, 1fr) auto auto" }}>
          <DividedReferencePanel
            title="지난 차트 S/O"
            actions={firstVisit || readError ? undefined : (
              <ReferenceActions
                name="지난 차트 S/O"
                goTo="해당 차트로 이동하기"
                menuOpen={menuOpen || undefined}
                select={<ReferenceDateSelect label="지난 차트 날짜" value={shown.at.slice(0, 10)} open={partial || undefined} options={priorVisits.filter(visit => !partial || visit !== prior).map(visit => ({ value: visit.at.slice(0, 10), detail: `${visit.visit} · ${visit.diagnoses[0]}` }))} />}
              />
            )}
          >
            {readError ? <PanelEmpty fill kind="read-error" title="지난 차트를 불러오지 못했습니다" description="본문은 계속 작성할 수 있습니다." primaryAction={<Button type="button" variant="outline" size="xs" className="bg-card">다시 불러오기</Button>} />
              : firstVisit ? <PanelEmpty fill kind="no-data" title="지난 차트가 없습니다" description="첫 방문 환자입니다. 다음 방문부터 지난 S/O를 여기서 볼 수 있습니다." />
              : <ReadOnlySoap note={{ subjective: shown.s, objective: shown.o, assessment: shown.a, plan: shown.p }} scope="proto-prior-soap" />}
          </DividedReferencePanel>
          <DividedReferencePanel
            title="검사 결과"
            actions={firstVisit || readError ? undefined : (
              <ReferenceActions
                name="검사 결과"
                goTo="해당 결과지로 이동하기"
                pasteDisabled={partial}
                select={<ReferenceDateSelect label="검사일" value={today.slice(0, 10)} options={[{ value: today.slice(0, 10), detail: "오늘" }, { value: "2026-12-25" }, { value: "2026-11-30" }]} />}
              />
            )}
          >
            {readError ? <PanelEmpty fill kind="read-error" title="검사 결과를 불러오지 못했습니다" description="잠시 후 다시 시도해 주세요." primaryAction={<Button type="button" variant="outline" size="xs" className="bg-card">다시 불러오기</Button>} /> :
            firstVisit ? <PanelEmpty fill kind="no-data" title="검사 결과가 없습니다" description="검사 오더의 결과가 나오면 여기에 표시됩니다." /> :
            <Table aria-label="검사 결과" density="compact" layout="fill">
              <TableHeader>
                <TableRow>
                  <TableHead className={edge}>항목</TableHead>
                  <TableHead className={`${edge} text-right`}>결과</TableHead>
                  <TableHead className={`${edge} text-right`}>참고 범위</TableHead>
                  <TableHead className={`${edge} w-[76px]`}>상태</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {partial ? pendingLabRows.map(([label, value, range, flag]) => (
                  <TableRow key={label}>
                    <TableCell className={`${edge} text-[var(--emr-text-secondary)]`}>{label}</TableCell>
                    <TableCell className={`${edge} text-right tabular-nums text-[var(--emr-text-tertiary)]`}>{value}</TableCell>
                    <TableCell className={`${edge} text-right tabular-nums text-[var(--emr-text-tertiary)]`}>{range}</TableCell>
                    <TableCell className={edge}><EmrStatusBadge label={flag === "progress" ? "진행중" : "대기중"} marker="none" /></TableCell>
                  </TableRow>
                )) : labRows.map(([label, value, range, flag]) => (
                  <TableRow key={label}>
                    <TableCell className={`${edge} text-[var(--emr-text-secondary)]`}>{label}</TableCell>
                    <TableCell className={`${edge} text-right font-medium tabular-nums ${flag === "H" ? "text-[var(--emr-status-danger-text)]" : ""}`}>{value}</TableCell>
                    <TableCell className={`${edge} text-right tabular-nums text-[var(--emr-text-tertiary)]`}>{range}</TableCell>
                    <TableCell className={edge}>{flag === "progress" ? <EmrStatusBadge label="진행중" marker="none" /> : flag === "H" ? <span className="emr-text-metadata font-medium text-[var(--emr-status-danger-text)]">높음</span> : <span className="emr-text-metadata text-[var(--emr-text-tertiary)]">정상</span>}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>}
          </DividedReferencePanel>
          <DividedReferencePanel title="바이탈" actions={firstVisit ? undefined : <ReferenceActions name="바이탈" />}>
            {firstVisit ? <PanelEmpty fill kind="no-data" title="오늘 바이탈 기록이 없습니다" primaryAction={<Button type="button" variant="outline" size="xs" className="bg-card">바이탈 입력</Button>} /> :
            <Table aria-label="바이탈 비교" density="compact" layout="fill">
              <TableHeader>
                <TableRow>
                  <TableHead className={edge}>항목</TableHead>
                  <TableHead className={`${edge} text-right`}>오늘 14:02</TableHead>
                  <TableHead className={`${edge} text-right`}>{partial ? "지난 기록" : "26.12.25"}</TableHead>
                  <TableHead className={`${edge} w-[76px] text-right`}>변화</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {vitalRows.map(([label, now, before, delta]) => (
                  <TableRow key={label}>
                    <TableCell className={`${edge} text-[var(--emr-text-secondary)]`}>{label}</TableCell>
                    <TableCell className={`${edge} text-right font-medium tabular-nums`}>{now}</TableCell>
                    <TableCell className={`${edge} text-right tabular-nums ${partial ? "text-[var(--emr-text-tertiary)]" : "text-[var(--emr-text-secondary)]"}`}>{partial ? "-" : before}</TableCell>
                    <TableCell className={`${edge} text-right tabular-nums text-[var(--emr-text-tertiary)]`}>{partial ? "-" : delta}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>}
          </DividedReferencePanel>
        </div>
      </div>
    </MaximizedDialog>
  );
}

/* ---------- Assessment ---------- */
function AssessmentMaximized({ ready }: { ready: boolean }) {
  const slotRef = useRealPanel("Assessment", ready);
  const [system, setSystem] = useState("소화기계");
  const [group, setGroup] = useState("췌장 질환");
  useEffect(() => {
    if (!ready) return;
    const slot = slotRef.current;
    if (!slot) return;
    // 크게 보기에서는 분류 검색이 옆에 펼쳐져 있으므로, 도구줄의 "분류 검색" 버튼과 구분선은 숨긴다.
    const openButton = Array.from(slot.querySelectorAll<HTMLButtonElement>("button")).find(node => node.textContent?.trim() === "분류 검색");
    if (openButton) { openButton.style.display = "none"; const before = openButton.previousElementSibling as HTMLElement | null; if (before && !before.textContent?.trim()) before.style.display = "none"; if (openButton.parentElement) openButton.parentElement.style.gridTemplateColumns = "auto minmax(0,1fr)"; }
    // 합성 데이터의 담당 수의사 이름 채우기.
    for (const cell of slot.querySelectorAll("td")) if (cell.textContent?.trim() === "미정") cell.textContent = vet;
  }, [ready, slotRef]);
  return (
    <MaximizedDialog panel="assessment">
      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_760px] gap-2">
        <div className="grid min-h-0 grid-rows-[minmax(0,1fr)_minmax(0,1fr)] gap-2">
          <RealPanelSlot slotRef={slotRef} />
          <ReferencePanel
            title="지난 진단"
            actions={<span className="emr-text-metadata text-[var(--emr-text-tertiary)]">진단명을 누르면 오늘 진단에 추가합니다</span>}
            toolbar={
              <div className="relative w-full min-w-0">
                <CdsActionsSearchIcon aria-hidden="true" className="pointer-events-none absolute right-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input aria-label="지난 진단 검색" placeholder="키워드 입력" className="h-7 rounded-lg bg-card px-2 pr-8 emr-control-text-compact" />
              </div>
            }
          >
            <ScrollArea className="h-full bg-[var(--emr-surface-panel)]" viewportClassName="scroll-fade-y scroll-fade-8">
              <div className="px-3 pt-2">
                {priorVisits.map((visit, index) => <ChartDiagnosisHistoryItem key={visit.at} dateLabel={dateLabel(visit.at)} diagnosisNames={visit.diagnoses} encounterId={`proto-prior-${index}`} onSelect={() => undefined} query="" />)}
              </div>
            </ScrollArea>
          </ReferencePanel>
        </div>
        <ReferencePanel title="분류 검색" actions={<span className="emr-text-metadata text-[var(--emr-text-tertiary)]">진단명을 누르면 바로 추가합니다</span>}>
          <div className="grid h-full min-h-0 grid-cols-[186px_186px_minmax(0,1fr)] border-t border-[var(--emr-border-default)] [&>*+*]:border-l [&>*+*]:border-[var(--emr-border-default)]">
            <ClassificationExplorerColumn label="진단 계통" header={<ClassificationExplorerHeading count={catalogSystems.length} label="진단 계통" />} status="ready">
              <ClassificationExplorerChoiceList ariaLabel="진단 계통 목록" value={system} options={[{ value: "all", label: "전체", count: 223 }, ...catalogSystems.map(([label, count]) => ({ value: label, label, count }))]} onValueChange={setSystem} />
            </ClassificationExplorerColumn>
            <ClassificationExplorerColumn label="질환 구분" header={<ClassificationExplorerHeading count={catalogGroups.length} label="질환 구분" />} status="ready">
              <ClassificationExplorerChoiceList ariaLabel="질환 구분 목록" value={group} options={[{ value: "all", label: "전체", count: 42 }, ...catalogGroups.map(([label, count]) => ({ value: label, label, count }))]} onValueChange={setGroup} />
            </ClassificationExplorerColumn>
            <ClassificationExplorerColumn label="진단명" status="ready" header={<ClassificationExplorerSearchHeader count={catalogDiagnoses.length} label="진단명" disabled={false} placeholder="진단명 검색" query="" searchOpen={false} searching={false} onOpenSearch={() => undefined} onQueryChange={() => undefined} onCloseSearch={() => undefined} />}>
              <ClassificationExplorerList ariaLabel="진단명 목록">
                {catalogDiagnoses.map((name, index) => <ClassificationExplorerOption key={name} aria-label={name} title={name} label={name} selected={index === 0} selectedIndicator={index === 0} variant="result" onClick={() => undefined} />)}
              </ClassificationExplorerList>
            </ClassificationExplorerColumn>
          </div>
        </ReferencePanel>
      </div>
    </MaximizedDialog>
  );
}

/* ---------- History ---------- */
const historyOrders = [
  ["조제", "마로피턴트 (세레니아)", "완료", "1일", "SID", "12 mg", "1", "8,800원"],
  ["조제", "파모티딘", "완료", "3일", "BID", "6 mg", "6", "6,600원"],
  ["조제", "메트로니다졸", "완료", "3일", "BID", "120 mg", "6", "7,200원"],
  ["처치", "피하 수액 (H/S 100 mL)", "완료", "-", "-", "-", "1", "16,500원"],
];
function HistoryMaximized({ ready }: { ready: boolean }) {
  const slotRef = useRealPanel("History", ready);
  const selected = priorVisits[0];
  useEffect(() => {
    if (!ready) return;
    const first = slotRef.current?.querySelector<HTMLElement>('[data-testid^="chart-diagnosis-history-item-"]');
    if (first) { first.style.background = "var(--emr-state-selected)"; first.setAttribute("aria-current", "true"); }
  }, [ready, slotRef]);
  const diagnoses: ChartAssessmentDiagnosis[] = [{ id: "proto-h-1", encounterId: "proto", diagnosisText: "급성 위장염", diagnosisType: "suspected", catalogMatched: true, isPrimary: true, systemLabel: "소화기계", createdByUserId: "u", createdAt: selected.at, sortOrder: 0 }];
  return (
    <MaximizedDialog panel="history">
      <div className="grid min-h-0 flex-1 grid-cols-[420px_minmax(0,1fr)] gap-2">
        <RealPanelSlot slotRef={slotRef} />
        <div className="grid min-h-0 grid-rows-[auto_minmax(0,1.15fr)_minmax(0,1fr)] gap-2">
          <div className="flex h-11 min-h-11 items-center justify-between gap-3 rounded-lg border border-[var(--emr-border-default)] bg-[var(--emr-surface-panel)] px-3 shadow-xs">
            <div className="flex min-w-0 items-center gap-2">
              <h2 className="whitespace-nowrap text-sm font-semibold leading-5 text-foreground">차트 <span className="text-muted-foreground">{dateLabel(selected.at)}</span></h2>
              <Badge variant="outline" size="md" className="rounded-full px-2">{selected.visit}</Badge>
              <Badge variant="secondary" size="md">읽기 전용</Badge>
              <Separator orientation="vertical" className="mx-1 h-4 data-vertical:self-center" />
              <span className="truncate emr-text-dense text-[var(--emr-text-secondary)]">방문 목적 <span className="font-medium text-[var(--emr-text-primary)]">{selected.purpose}</span></span>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <EmrDocumentAssigneeChip name={selected.vet} />
              <Button type="button" variant="outline" size="sm" className="bg-card">이 차트 열기</Button>
            </div>
          </div>
          <div className="grid min-h-0 grid-cols-2 gap-2">
            <ReferencePanel title="Subject/Object" actions={<PanelTextAction>오늘 S/O에 넣기</PanelTextAction>}>
              <div className="h-full border-t border-[var(--emr-border-default)]"><ReadOnlySoap note={{ subjective: selected.s, objective: selected.o, assessment: selected.a, plan: selected.p }} scope="proto-history-soap" /></div>
            </ReferencePanel>
            <ReferencePanel title="Assessment" actions={<PanelTextAction>오늘 진단에 추가</PanelTextAction>}>
              <ChartAssessmentTable diagnoses={diagnoses} emptyState={null} loadingState={null} loading={false} writeDisabled getVeterinarianName={() => selected.vet} onClosedChange={() => undefined} onConfirmedChange={() => undefined} onPrimaryChange={() => undefined} onRemove={() => undefined} />
            </ReferencePanel>
          </div>
          <ReferencePanel title="Plan/Order" actions={<PanelTextAction>같은 오더 다시 내리기</PanelTextAction>}>
            <Table aria-label="지난 차트 오더" density="standard" layout="fill">
              <TableHeader>
                <TableRow>
                  {["분류", "Order 명", "업무 상태", "일수", "횟수", "처방 용량", "수량", "합계"].map((label, index) => <TableHead key={label} className={`${edge} ${index >= 3 ? "text-right" : ""} ${index === 0 ? "w-[88px]" : index === 2 ? "w-[140px]" : index >= 3 ? "w-[120px]" : ""}`}>{label}</TableHead>)}
                </TableRow>
              </TableHeader>
              <TableBody>
                {historyOrders.map(row => (
                  <TableRow key={row[1]}>
                    <TableCell className={edge}><Badge variant="outline" size="md">{row[0]}</Badge></TableCell>
                    <TableCell className={`${edge} font-medium`}>{row[1]}</TableCell>
                    <TableCell className={edge}><EmrStatusBadge label={row[2]} /></TableCell>
                    {row.slice(3).map((value, index) => <TableCell key={index} className={`${edge} text-right tabular-nums`}>{value}</TableCell>)}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </ReferencePanel>
        </div>
      </div>
    </MaximizedDialog>
  );
}

/* ---------- Plan/Order ---------- */
const wait = (ms: number) => new Promise<void>(resolve => window.setTimeout(resolve, ms));
function typeInto(input: HTMLInputElement, value: string) {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}
function OrderMaximized({ ready, amountOpen, state = "full", flow, add }: { ready: boolean; amountOpen: boolean; state?: "full" | "no-orders" | "many-orders" | "sets"; flow?: "quick-add" | "catalog"; add?: "rest" | "hint" | "results" | "added" }) {
  const noOrders = state === "no-orders";
  const [emptyHost, setEmptyHost] = useState<HTMLElement | null>(null);
  // 오더 추가 다시 구성(제안): 실제 입력 줄 자리에 새 구성을 놓는다.
  const [addHost, setAddHost] = useState<{ node: HTMLElement; top: number } | null>(null);
  // 시안 전용: 옮긴 뒤에는 클릭이 전달되지 않으므로, 금액 상세는 옮기기 전에 먼저 연다.
  const [moveReady, setMoveReady] = useState(false);
  useEffect(() => {
    if (!ready) return;
    if (flow) {
      // 시안 전용: 옮기기 전에 실제 화면의 동작을 먼저 일으킨다.
      let cancelled = false;
      void (async () => {
        const section = Array.from(document.querySelectorAll<HTMLElement>('[data-slot="chart-workspace-panel"]')).find(node => node.querySelector("h2")?.textContent?.trim() === "Plan/Order");
        if (!section) return;
        // 옮긴 뒤와 같은 크기로 먼저 맞춰 두어야, 열릴 때 계산되는 입력 칸 위치가 크게 보기 기준이 된다.
        section.style.cssText = "position:fixed;left:16px;top:98px;width:1888px;height:966px;z-index:1";
        await wait(500);
        if (flow === "quick-add") {
          const triggers = section.querySelectorAll<HTMLButtonElement>('button[aria-label="Order 추가"]');
          triggers[triggers.length - 1]?.click();
          await wait(700);
          const input = section.querySelector<HTMLInputElement>('input[aria-label="오더 빠른 검색"]');
          if (input) typeInto(input, "초음파");
          await wait(1800);
        } else {
          Array.from(section.querySelectorAll<HTMLButtonElement>("button")).find(node => node.textContent?.trim() === "상세 오더")?.click();
          await wait(1800);
          const dialog = document.querySelector<HTMLElement>('[role="dialog"][data-proto-catalog], [role="dialog"]:not([data-proto-maximized])');
          const search = dialog?.querySelector<HTMLInputElement>('input[type="search"], input[role="searchbox"], input[placeholder]');
          if (search) typeInto(search, "초음파");
          await wait(900);
          const candidates = Array.from(document.querySelectorAll<HTMLElement>('[data-testid^="chart-order-catalog-candidate-"]'));
          candidates[1]?.click();
          await wait(300);
          candidates[2]?.click();
          await wait(700);
        }
        if (!cancelled) setMoveReady(true);
      })();
      return () => { cancelled = true; };
    }
    if (state === "sets") {
      // 시안 전용: 세트 하나는 접힌 모습으로 보여 준다.
      document.querySelector<HTMLButtonElement>('button[aria-label="입원 수액 처치 세트 세트 접기"]')?.click();
      const timer = window.setTimeout(() => setMoveReady(true), 900);
      return () => window.clearTimeout(timer);
    }
    if (!amountOpen) { setMoveReady(true); return; }
    const button = Array.from(document.querySelectorAll<HTMLButtonElement>("button")).find(node => node.textContent?.trim() === "금액 상세" && !node.disabled);
    button?.click();
    const timer = window.setTimeout(() => setMoveReady(true), 700);
    return () => window.clearTimeout(timer);
  }, [ready, amountOpen, flow, state]);
  const slotRef = useRealPanel("Plan/Order", moveReady);
  // 추가 직후 알림은 지금 운영과 같은 토스트(문구도 그대로)로 보여 준다.
  useEffect(() => {
    if (add === "added" && moveReady) toast.info("선택한 Order 1개를 추가했어요 · 저장 중", { id: "proto-order-added", duration: Infinity });
  }, [add, moveReady]);
  useEffect(() => {
    if (!moveReady) return;
    const slot = slotRef.current;
    if (!slot) return;
    const moved = slot.querySelector<HTMLElement>(":scope > section");
    if (moved && flow) moved.style.cssText = "";
    if (noOrders) {
      // 넓은 영역에서는 같은 빈 상태를 전체 작업 영역용 크기(xl)로 보여 준다.
      const real = slot.querySelector<HTMLElement>('[data-testid="chart-order-empty-state"]');
      if (real?.parentElement) { real.style.display = "none"; setEmptyHost(real.parentElement); }
    }
    if (add && !noOrders) {
      const real = slot.querySelector<HTMLElement>('[data-testid="chart-order-quick-add"]');
      const rows = Array.from(slot.querySelectorAll<HTMLElement>('[data-testid^="chart-order-row-"]'));
      const last = rows[rows.length - 1];
      const surface = real?.parentElement;
      if (real && last && surface) {
        real.style.display = "none";
        if (add !== "rest") {
          // 결과가 아래로 열릴 자리를 만든다: 아래 공간이 모자라면 표를 위로 밀어 올린다.
          // 시안 전용: 실제 스크롤 대신, 위로 넘어간 만큼의 윗줄을 감춰 같은 모습을 만든다.
          const need = 470 - (surface.getBoundingClientRect().bottom - last.getBoundingClientRect().bottom);
          if (need > 0) for (const row of rows.slice(0, Math.ceil(need / 40))) row.style.display = "none";
          if (add === "added") for (const [name, value] of Object.entries(orderNavigationHighlightStyle)) last.style.setProperty(name, String(value));
        }
        setAddHost({ node: surface, top: last.getBoundingClientRect().bottom - surface.getBoundingClientRect().top + 8 });
      }
    }
    const buttons = Array.from(slot.querySelectorAll<HTMLButtonElement>("button"));
    // 오더가 없으면 금액 상세는 열 것이 없으므로 비활성으로 보여 준다.
    if (noOrders && !amountOpen) for (const node of buttons) if (node.textContent?.trim() === "금액 상세") { node.disabled = true; node.setAttribute("aria-disabled", "true"); }
    if (!amountOpen) return;
    const aside = slot.querySelector<HTMLElement>("#chart-order-billing-detail-aside");
    // 금액 상세가 옆에 고정되면 아래 줄의 같은 청구 버튼은 숨긴다.
    for (const node of buttons) if (node.textContent?.trim() === "전체 수납 청구" && !aside?.contains(node)) node.style.display = "none";
    for (const node of buttons) if (node.textContent?.trim() === "금액 상세") node.setAttribute("aria-pressed", "true");
    // 분류별 금액 카드: 같은 카드와 줄 모양을 그대로 쓴다.
    const detailSection = Array.from(aside?.querySelectorAll<HTMLElement>("section") ?? []).find(node => node.textContent?.trim().startsWith("오더 상세"));
    if (detailSection && !aside?.querySelector("[data-proto-category-card]")) {
      const section = detailSection.cloneNode(true) as HTMLElement;
      section.setAttribute("data-proto-category-card", "true");
      const content = section.firstElementChild!.firstElementChild as HTMLElement;
      const [heading, ...rowNodes] = Array.from(content.children) as HTMLElement[];
      const headingLeaf = Array.from(heading.querySelectorAll<HTMLElement>("*")).find(node => node.children.length === 0 && node.textContent?.trim()) ?? heading;
      headingLeaf.textContent = "분류별 금액";
      const holder = rowNodes.length === 1 && rowNodes[0].children.length > 1 && !rowNodes[0].querySelector(":scope > span, :scope > strong") ? rowNodes[0] : content;
      const templates = holder === content ? rowNodes : Array.from(holder.children) as HTMLElement[];
      const template = templates[0];
      for (const node of templates) node.remove();
      for (const [label, amount] of [["조제 5건", "36,500 원"], ["임상 6건", "175,100 원"], ["영상 2건", "121,000 원"], ["처치 2건", "49,500 원"]]) {
        const row = template.cloneNode(true) as HTMLElement;
        const leaves = Array.from(row.querySelectorAll<HTMLElement>("*")).filter(node => node.children.length === 0 && node.textContent?.trim());
        if (leaves[0]) leaves[0].textContent = label;
        if (leaves[leaves.length - 1]) leaves[leaves.length - 1].textContent = amount;
        holder.appendChild(row);
      }
      detailSection.after(section);
    }
  }, [moveReady, amountOpen, slotRef, flow, noOrders, add]);
  return (
    <MaximizedDialog panel="order" actions={<><HeaderIconAction label="Order 추가"><CdsActionsPlusIcon /></HeaderIconAction><HeaderIconAction label="Plan/Order 작업"><CdsFilesMoreHorizontalIcon /></HeaderIconAction></>}>
      {emptyHost ? createPortal(
        add ? (
          // 오더가 없을 때는 지금 운영처럼 버튼이 바로 '상세 오더' 창을 연다(입력 줄은 오더가 생긴 뒤부터).
          <EmrEmptyState size="xl" kind="no-data" surface="table" priority="supporting" title="등록된 오더가 없습니다" description="오더를 추가해 주세요." primaryAction={<OrderAddButton />} />
        ) : <EmrEmptyState size="xl" kind="no-data" surface="table" priority="supporting" title="등록된 오더가 없습니다" description="오더를 추가해 주세요." primaryAction={<Button type="button" variant="outline" size="sm">+ Order</Button>} />,
        emptyHost,
      ) : null}
      {addHost ? createPortal(
        add === "rest" ? (
          <div style={{ position: "absolute", left: 40, top: addHost.top, zIndex: 30 }}><OrderAddButton /></div>
        ) : (
          // 열린 입력 줄은 표에 붙은 한 줄(운영에서 오더가 많을 때 잡히는 줄과 같은 52px 띠)로 둔다: 표 폭 전체, 마지막 줄 바로 아래.
          <div data-proto-add-row="true" className="border-b border-[var(--emr-border-default)] bg-[var(--emr-surface-panel)]" style={{ position: "absolute", left: 0, right: 0, top: addHost.top - 8, height: 52, zIndex: 30 }}>
            <div style={{ position: "absolute", left: 40, top: 10, width: 560 }}>
              <OrderAddComposer state={add === "added" ? "added" : add === "hint" ? "hint" : "results"} offset={14} />
            </div>
          </div>
        ),
        addHost.node,
      ) : null}
      <RealPanelSlot slotRef={slotRef} className={`flex-1 ${amountOpen ? "[&>section]:relative [&>section]:pr-[361px]" : ""}`} />
    </MaximizedDialog>
  );
}


/* ---------- 오더 추가 다시 구성 (제안) ---------- */
type AddState = "hint" | "results" | "added" | "no-results" | "loading" | "error" | "denied" | "refresh-error" | "category" | "category-results" | "category-no-results";
type AddResult = { group: string; name: string; billing?: string; price?: string; present?: boolean; set?: number; priceMissing?: boolean };
const addResults: AddResult[] = [
  { group: "처치", name: "초음파 유도 세침 흡인 (FNA)", price: "66,000원" },
  { group: "처치", name: "초음파 유도 방광 천자", priceMissing: true },
  { group: "영상", name: "복부 초음파", price: "66,000원", present: true },
  { group: "영상", name: "복부 초음파 (정밀)", billing: "초음파검사-복부(정밀)", price: "99,000원" },
  { group: "영상", name: "심장 초음파", price: "132,000원" },
  { group: "영상", name: "흉부 초음파 (FAST)", price: "55,000원" },
  { group: "영상", name: "방광 초음파", price: "44,000원" },
  { group: "세트", name: "복부 초음파 · 방사선 세트", set: 3 },
];
const addActive = "복부 초음파 (정밀)";
const addCategories = ["진료", "검사", "영상", "조제", "처치", "입원", "기타", "세트"];
const metaText = "emr-text-metadata text-[var(--emr-text-tertiary)]";
/** 분류를 고른 채 검색어가 없을 때 보여 주는 그 분류의 목록. */
const addCategoryResults: AddResult[] = [
  { group: "영상", name: "복부 방사선 2컷", price: "44,000원", present: true },
  { group: "영상", name: "흉부 방사선 2컷", price: "44,000원" },
  ...addResults.filter(result => result.group === "영상"),
];
/** 입력 칸에 붙는 분류 표시. 분류는 한 번에 하나만 고른다. */
const chipOf = (state: AddState) => state === "category" || state === "category-results" ? "영상" : state === "category-no-results" ? "조제" : undefined;
/** 분류 태그 줄: 공용 Badge를 누를 수 있게 쓴다. 하나만 고르고, 고른 태그를 다시 누르면 풀린다. 오른쪽은 상세 오더 창으로 가는 버튼. */
function OrderAddCategories({ active }: { active?: string }) {
  return (
    <div className="flex items-center justify-between gap-2 px-3 py-2">
      <div role="group" aria-label="오더 분류" className="flex min-w-0 flex-wrap items-center gap-1">
        {addCategories.map(label => (
          <button key={label} type="button" aria-pressed={label === active} className="inline-flex rounded-[var(--radius-chip)]">
            <Badge variant={label === active ? "default" : "outline"} size="sm">{label}</Badge>
          </button>
        ))}
      </div>
      <Button type="button" size="xs" variant="ghost" className="shrink-0"><CdsActionsPlusIcon data-icon="inline-start" aria-hidden="true" />상세 오더</Button>
    </div>
  );
}
function OrderAddRows({ rows, disabled, maxRows }: { rows: AddResult[]; disabled?: boolean; maxRows?: number }) {
  return (
    <CommandList className="max-h-none" style={maxRows ? { maxHeight: maxRows * 36 + 8 } : undefined} aria-label="오더 검색 결과">
      {rows.map(result => (
        <CommandItem key={result.name} value={result.name} disabled={disabled} className="h-9 gap-2">
          <Badge variant="outline" size="sm" className="shrink-0">{result.group}</Badge>
          <span className="truncate">{result.name}</span>
          {result.billing ? <span className="truncate font-normal text-[var(--emr-text-tertiary)]">{result.billing}</span> : null}
          {result.present ? <Badge variant="secondary" size="sm" className="shrink-0">추가됨</Badge> : null}
          <CommandShortcut className="shrink-0 tabular-nums">{result.set ? `구성 ${result.set}개 확인` : result.priceMissing ? "가격 확인 필요" : result.price}</CommandShortcut>
        </CommandItem>
      ))}
    </CommandList>
  );
}
/** 입력 줄 아래에 뜨는 내용. 틀은 공용 Popover(EmrPopoverShell), 목록은 공용 Command를 쓴다. */
function OrderAddPanel({ state, maxRows }: { state: AddState; maxRows?: number }) {
  if (state === "loading") return <div role="status" className={`flex items-center gap-1.5 px-3 py-3 ${metaText}`}><CdsAlertsLoaderIcon className="size-3 animate-spin motion-reduce:animate-none" />오더 목록을 불러오는 중입니다.</div>;
  if (state === "error") return <div className="p-3"><EmrInlineAlert severity="error" title="오더 목록을 불러오지 못했습니다." action={<Button type="button" size="sm" variant="outline">다시 시도</Button>}>잠시 후 다시 시도해 주세요.</EmrInlineAlert></div>;
  if (state === "denied") return <div className="p-3"><EmrInlineAlert severity="warning" title="오더 검색 권한이 없습니다.">워크스페이스 관리자에게 권한을 확인해 주세요.</EmrInlineAlert></div>;
  const chip = chipOf(state);
  if (state === "hint" || state === "added") return (
    <>
      <OrderAddCategories />
      <p className={`px-3 pb-3 ${metaText}`}>{state === "added" ? "이어서 추가할 오더명 또는 청구명을 입력해 주세요." : "오더명 또는 청구명을 입력해 주세요."} 분류를 누르면 그 분류 안에서만 찾습니다.</p>
    </>
  );
  const stale = state === "refresh-error";
  const rows = state === "category" ? addCategoryResults : state === "category-results" ? addResults.filter(result => result.group === chip) : state === "no-results" || state === "category-no-results" ? [] : addResults;
  return (
    <>
      {stale ? <div className="px-3 pt-3"><EmrInlineAlert severity="warning" title="최신 목록을 확인하지 못했습니다." action={<Button type="button" size="xs" variant="outline">다시 시도</Button>}>다시 확인한 뒤 오더를 추가해 주세요.</EmrInlineAlert></div> : null}
      <OrderAddCategories active={chip} />
      <div className="flex items-center gap-1.5 border-t border-[var(--emr-border-default)] px-3 pb-1 pt-2 text-xs"><strong>{state === "category" ? `${chip} 오더` : "검색 결과"}</strong><span className="text-[var(--emr-text-tertiary)]">{rows.length}건</span></div>
      {rows.length ? <OrderAddRows rows={rows} disabled={stale} maxRows={maxRows} />
        : chip ? <div className="flex justify-center px-3 pb-3 pt-1"><EmrEmptyState kind="no-filter-results" surface="widget" icon={false} reserveActionSpace={false} size="sm" title={`${chip} 분류에는 결과가 없습니다`} description={`분류를 빼면 ${addResults.length}건이 있습니다.`} primaryAction={<Button type="button" variant="outline" size="xs" className="bg-card">분류 빼고 보기</Button>} /></div>
        : <div className="flex justify-center px-3 pb-3 pt-1"><EmrEmptyState kind="no-search-results" surface="widget" icon={false} reserveActionSpace={false} size="sm" title="검색 결과가 없습니다" description="다른 이름이나 청구명으로 검색하거나 상세 오더에서 찾아 주세요." /></div>}
    </>
  );
}
function OrderAddHints() {
  return <div className={`flex items-center gap-3 ${metaText}`}><span>↑↓ 이동</span><span>Enter 추가</span><span>Esc 닫기</span></div>;
}
const queryOf = (state: AddState) => state === "results" || state === "refresh-error" || state === "category-results" || state === "category-no-results" ? "초음파" : state === "no-results" ? "초음파 조영" : "";
/** 입력 칸: 공용 Command 입력(돋보기 포함) + 닫기. */
function OrderAddField({ state }: { state: AddState }) {
  const chip = chipOf(state);
  return (
    <div className="flex w-full items-center gap-1 rounded-lg bg-[var(--emr-surface-panel)]">
      {/* 분류 표시는 입력 칸 안, 돋보기 바로 뒤에 붙는다. 구현 때는 공용 Command 입력에 앞자리 칸을 더해 넣는다. */}
      <div className="relative min-w-0 flex-1 [&>[data-slot=command-input-wrapper]]:p-0">
        <CommandInput aria-label="오더 검색" placeholder={chip ? `${chip} 안에서 검색` : "오더명·청구명 검색"} value={queryOf(state)} onValueChange={() => undefined} style={chip ? { paddingLeft: 58 } : undefined} />
        {chip ? (
          <Badge variant="secondary" size="sm" className="gap-0.5 pr-0.5" style={{ position: "absolute", left: 32, top: "50%", transform: "translateY(-50%)" }}>
            {chip}
            <button type="button" aria-label={`${chip} 분류 빼기`} className="inline-flex size-4 items-center justify-center rounded-sm text-[var(--emr-text-tertiary)] hover:bg-[var(--emr-state-hover)]"><CdsActionsXIcon className="size-3" aria-hidden="true" /></button>
          </Badge>
        ) : null}
      </div>
      <EmrIconButton aria-label="오더 검색 닫기" iconSize="md"><CdsActionsXIcon /></EmrIconButton>
    </div>
  );
}
/** 표 안에서 쓰는 모습: 입력 줄 아래로 결과가 열린다. */
function OrderAddComposer({ state, side = "bottom", maxRows, offset = 6 }: { state: AddState; side?: "top" | "bottom"; maxRows?: number; offset?: number }) {
  return (
    <Command shouldFilter={false} value={addActive} className="size-auto overflow-visible rounded-none bg-transparent">
      <Popover open>
        <PopoverTrigger nativeButton={false} role="presentation" tabIndex={-1} render={<div className="relative w-full" />}>
          <OrderAddField state={state} />
        </PopoverTrigger>
        <EmrPopoverShell width="anchor" align="start" side={side} sideOffset={offset} initialFocus={false} finalFocus={false} aria-label="오더 추가" bodyClassName="flex min-h-0 flex-col gap-0 overflow-hidden p-0" footer={<OrderAddHints />}>
          <OrderAddPanel state={state} maxRows={maxRows} />
        </EmrPopoverShell>
      </Popover>
    </Command>
  );
}
/**
 * 기본 차트 화면(크게 보기 아님)의 Plan/Order.
 * 오더가 있을 때: 지금 운영 그대로 입력 줄을 연다. 표가 끝까지 내려가고, 표 아래에 입력 줄만의 한 줄(위 테두리가 있는 띠)이 잡혀 오더 줄을 가리지 않는다.
 *   그 줄 안의 입력 칸만 새 구성으로 바꾸고, 결과 목록은 위로 연다(5줄까지, 넘치면 스크롤).
 * 오더가 없을 때: 지금 운영 그대로 버튼이 바로 '상세 오더' 창을 연다.
 */
function OrderAddBase({ ready, empty }: { ready: boolean; empty?: boolean }) {
  const [at, setAt] = useState<{ left: number; top: number } | null>(null);
  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    void (async () => {
      await wait(600);
      if (empty) {
        const real = document.querySelector<HTMLElement>('[data-testid="chart-order-empty-state"]');
        const button = real?.querySelector<HTMLButtonElement>("button");
        if (!button) return;
        // 버튼 이름만 바꾼 안으로 맞춘다.
        for (const node of Array.from(button.childNodes)) if (node.nodeType === Node.TEXT_NODE && node.textContent?.includes("Order")) node.textContent = node.textContent.replace(/\+?\s*Order/, "오더 추가");
        button.click();
        return;
      }
      const real = document.querySelector<HTMLElement>('[data-testid="chart-order-quick-add"]');
      real?.querySelector<HTMLButtonElement>("button")?.click();
      await wait(1400);
      if (!real || cancelled) return;
      const box = real.getBoundingClientRect();
      real.style.visibility = "hidden";
      // 운영의 입력 전 안내 팝오버는 새 구성의 결과 목록이 대신한다.
      for (const node of document.querySelectorAll<HTMLElement>('[data-slot="popover-content"]')) if (node.parentElement) node.parentElement.style.display = "none";
      setAt({ left: box.left, top: box.top });
    })();
    return () => { cancelled = true; };
  }, [ready, empty]);
  return at ? <div style={{ position: "fixed", left: at.left, top: at.top, width: 560, zIndex: 30 }}><OrderAddComposer state="results" side="top" maxRows={5} /></div> : null;
}
function OrderAddButton({ disabled }: { disabled?: boolean }) {
  return <Button type="button" variant="outline" size="sm" disabled={disabled}><CdsActionsPlusIcon aria-hidden="true" className="size-4" />오더 추가</Button>;
}
/** 상태 모음: 같은 내용을 Popover 없이 나란히 놓아 비교한다. */
const addSheet: Array<{ title: string; note: string; state?: AddState; rest?: "ready" | "saving" | "conflict" | "readonly" }> = [
  { title: "1. 입력 전", note: "입력 줄을 열면 바로 보이는 모습. 분류는 태그(공용 Badge)로, 오른쪽 '+ 상세 오더'는 도구줄의 같은 버튼과 같은 창을 엽니다.", state: "hint" },
  { title: "2. 분류를 고름", note: "입력 칸 앞에 '영상 ×'가 붙고 그 분류의 목록이 나옵니다. 빼기: 입력 칸의 ×, 빈 입력에서 Backspace, 고른 태그 다시 누르기. 다른 태그를 누르면 바뀝니다.", state: "category" },
  { title: "3. 분류 안에서 검색", note: "검색어와 분류가 함께 걸립니다. 태그 줄은 그대로 있어 검색 중에도 분류를 바꾸거나 뺄 수 있습니다.", state: "category-results" },
  { title: "4. 검색 결과 (분류 없이)", note: "분류 · 오더명 · (다를 때만) 청구명 · 가격. 이미 있는 오더는 '추가됨', 세트는 '구성 n개 확인', 가격이 없으면 '가격 확인 필요'.", state: "results" },
  { title: "5. 결과 없음", note: "검색어는 그대로 두고, '+ 상세 오더'로 이어 갑니다.", state: "no-results" },
  { title: "6. 고른 분류에 결과 없음", note: "분류 때문에 안 보이는 결과가 몇 건인지 알려 주고, 한 번에 분류를 뺄 수 있게 합니다.", state: "category-no-results" },
  { title: "7. 목록 불러오는 중", note: "입력은 계속 받을 수 있고, 목록이 준비되면 결과가 나옵니다.", state: "loading" },
  { title: "8. 목록을 불러오지 못함 (오류)", note: "다시 시도만 보여 줍니다. 표의 기존 오더는 그대로입니다.", state: "error" },
  { title: "9. 검색 권한 없음", note: "다시 시도는 없습니다. 권한을 확인하라고 안내합니다.", state: "denied" },
  { title: "10. 최신 목록 확인 실패", note: "이전 결과는 보이지만 고를 수 없게 흐리게 하고, 다시 시도를 먼저 하게 합니다.", state: "refresh-error" },
  { title: "11. 추가할 수 없을 때", note: "저장 중이거나 다른 기기와 충돌했거나 읽기 전용이면 버튼을 끄고 이유를 옆에 적습니다.", rest: "conflict" },
];
function OrderAddSheet() {
  return (
    <div data-proto-maximized="order-add-sheet" className="bg-[var(--emr-surface-workspace)]" style={{ position: "fixed", inset: 0, overflow: "hidden", zIndex: 50 }}>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: "28px 32px", alignItems: "start", padding: 32 }}>
        {addSheet.map(item => (
          <section key={item.title} className="flex flex-col gap-2">
            <h3 className="emr-text-dense font-semibold text-[var(--emr-text-primary)]">{item.title}</h3>
            <p className={metaText} style={{ minHeight: 36 }}>{item.note}</p>
            {item.rest ? (
              <div className="flex flex-col gap-3 rounded-lg border border-[var(--emr-border-default)] bg-[var(--emr-surface-panel)] p-3">
                <div className="flex items-center gap-2"><OrderAddButton disabled /><span className={metaText}>오더를 저장하는 중입니다.</span></div>
                <div className="flex items-center gap-2"><OrderAddButton disabled /><span className={metaText}>다른 기기의 변경과 충돌했습니다. 위 안내에서 다시 불러온 뒤 추가해 주세요.</span></div>
                <div className="flex items-center gap-2"><OrderAddButton disabled /><span className={metaText}>수납이 끝난 차트라 오더를 추가할 수 없습니다.</span></div>
              </div>
            ) : (
              <Command shouldFilter={false} value={addActive} className="size-auto overflow-visible rounded-none bg-transparent" style={{ width: 560 }}>
                <OrderAddField state={item.state!} />
                <div className="mt-1.5 overflow-hidden rounded-lg border border-[var(--emr-border-default)] bg-popover text-sm shadow-[var(--clair-shadow-md)] ring-1 ring-foreground/10">
                  <div className="flex min-h-0 flex-col gap-0 overflow-hidden p-0"><OrderAddPanel state={item.state!} /></div>
                  <div className="flex items-center justify-between gap-2 border-t border-[var(--emr-border-default)] px-3 py-2.5"><OrderAddHints /></div>
                </div>
              </Command>
            )}
          </section>
        ))}
      </div>
    </div>
  );
}

/* ---------- 스토리 ---------- */
let active: ReturnType<typeof installProtoFixture>;
function Example({ panel }: { panel: StoryPanel }) {
  const instance = active.fixture;
  const [mounted, setMounted] = useState(true);
  const [ready, setReady] = useState(false);
  useEffect(() => { instance.setUnmount(() => flushSync(() => setMounted(false))); }, [instance]);
  useEffect(() => {
    const timer = window.setInterval(() => {
      const titles = Array.from(document.querySelectorAll('[data-slot="chart-workspace-panel"] h2'), node => node.textContent?.trim());
      if (["Subject/Object", "Assessment", "History", "Plan/Order"].every(title => titles.includes(title)) && (variantOf(panel) === "no-orders" || document.querySelector('[data-testid^="chart-order-row-"]'))) { window.clearInterval(timer); window.setTimeout(() => setReady(true), 800); }
    }, 200);
    return () => window.clearInterval(timer);
  }, [panel]);
  const props = { workspaceId: instance.workspaceId, moduleId: "treatment", moduleLabel: "진료/차트", onNavigateWorkspaceSurface: () => undefined };
  const [router] = useState(() => ({ bfcacheId: "synthetic-chart", back: fn(), forward: fn(), refresh: fn(), prefetch: fn(), push: fn(), replace: fn() }));
  const [searchParams] = useState(() => new URLSearchParams({ date: "2026-10-11", encounterId: instance.current.encounter.id, chartId: instance.chart.id }));
  return (
    <AppRouterContext.Provider value={router}><PathnameContext.Provider value={`/w/${instance.workspaceId}/treatment`}><SearchParamsContext.Provider value={searchParams}>
      <div className="flex h-[1080px] w-[1920px] max-w-full flex-col" data-proto-ready={ready || undefined} data-proto-maximized={panel === "order-add-base-search" || panel === "order-add-base-empty" ? "base" : undefined}>
        {mounted ? <ChartSlotAvailabilityProvider {...props}>{availability => <WorkspaceDocumentLayout moduleDefinition={getModule("treatment")} slotProps={{ ...props, ...availability }} />}</ChartSlotAvailabilityProvider> : null}
        <Toaster position="top-right" visibleToasts={3} offset={16} mobileOffset={16} />
        {panel === "soap" ? <SoapMaximized ready={ready} /> : null}
        {panel === "soap-wide" ? <SoapMaximized ready={ready} bodyWidth="wide" /> : null}
        {panel === "soap-ref-closed" || panel === "soap-narrow" ? <SoapMaximized ready={ready} reference={false} /> : null}
        {panel === "soap-narrow-ref" ? <SoapMaximized ready={ready} /> : null}
        {panel === "soap-read-error" ? <SoapMaximized ready={ready} state="read-error" /> : null}
        {panel === "soap-ref-menu" ? <SoapMaximized ready={ready} menuOpen /> : null}
        {panel === "soap-empty" ? <SoapMaximized ready={ready} state="first-visit" /> : null}
        {panel === "soap-partial" ? <SoapMaximized ready={ready} state="partial" /> : null}
        {panel === "order-empty" || panel === "order-empty-amount" ? <OrderMaximized ready={ready} amountOpen={panel === "order-empty-amount"} state="no-orders" /> : null}
        {panel === "order-many" ? <OrderMaximized ready={ready} amountOpen={false} state="many-orders" /> : null}
        {panel === "order-set" ? <OrderMaximized ready={ready} amountOpen={false} state="sets" /> : null}
        {panel === "order-quick-add" ? <OrderMaximized ready={ready} amountOpen={false} flow="quick-add" /> : null}
        {panel === "order-add-rest" ? <OrderMaximized ready={ready} amountOpen={false} add="rest" /> : null}
        {panel === "order-add-search" ? <OrderMaximized ready={ready} amountOpen={false} add="results" /> : null}
        {panel === "order-add-added" ? <OrderMaximized ready={ready} amountOpen={false} add="added" /> : null}
        {panel === "order-add-empty" ? <OrderMaximized ready={ready} amountOpen={false} state="no-orders" add="hint" /> : null}
        {panel === "order-add-sheet" ? <OrderAddSheet /> : null}
        {panel === "order-add-base-search" || panel === "order-add-base-empty" ? <OrderAddBase ready={ready} empty={panel === "order-add-base-empty"} /> : null}
        {panel === "order-catalog" ? <OrderMaximized ready={ready} amountOpen={false} flow="catalog" /> : null}
        {panel === "assessment" ? <AssessmentMaximized ready={ready} /> : null}
        {panel === "history" ? <HistoryMaximized ready={ready} /> : null}
        {panel === "order" || panel === "order-amount" ? <OrderMaximized ready={ready} amountOpen={panel === "order-amount"} /> : null}
      </div>
    </SearchParamsContext.Provider></PathnameContext.Provider></AppRouterContext.Provider>
  );
}

const meta = {
  title: "Prototype/Chart Panel Maximize",
  component: Example,
  args: { panel: "soap" as StoryPanel },
  parameters: { layout: "fullscreen", nextjs: { appDirectory: false } },
  beforeEach: ({ args }) => { active = installProtoFixture(variantOf(args.panel as StoryPanel)); return active.restore; },
} satisfies Meta<typeof Example>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Base: Story = { args: { panel: "none" } };
export const Soap: Story = { args: { panel: "soap" } };
export const Assessment: Story = { args: { panel: "assessment" } };
export const History: Story = { args: { panel: "history" } };
export const Order: Story = { args: { panel: "order" } };
export const OrderAmount: Story = { args: { panel: "order-amount" } };
export const SoapWide: Story = { args: { panel: "soap-wide" } };
export const SoapRefClosed: Story = { args: { panel: "soap-ref-closed" } };
export const SoapNarrow: Story = { args: { panel: "soap-narrow" } };
export const SoapNarrowRef: Story = { args: { panel: "soap-narrow-ref" } };
export const SoapReadError: Story = { args: { panel: "soap-read-error" } };
export const SoapRefMenu: Story = { args: { panel: "soap-ref-menu" } };
export const SoapEmpty: Story = { args: { panel: "soap-empty" } };
export const SoapPartial: Story = { args: { panel: "soap-partial" } };
export const OrderEmpty: Story = { args: { panel: "order-empty" } };
export const OrderEmptyAmount: Story = { args: { panel: "order-empty-amount" } };
export const OrderMany: Story = { args: { panel: "order-many" } };
export const OrderSet: Story = { args: { panel: "order-set" } };
export const OrderAddRest: Story = { args: { panel: "order-add-rest" } };
export const OrderAddSearch: Story = { args: { panel: "order-add-search" } };
export const OrderAddAdded: Story = { args: { panel: "order-add-added" } };
export const OrderAddEmpty: Story = { args: { panel: "order-add-empty" } };
export const OrderAddSheet_: Story = { name: "Order Add Sheet", args: { panel: "order-add-sheet" } };
export const OrderAddBaseSearch: Story = { args: { panel: "order-add-base-search" } };
export const OrderAddBaseEmpty: Story = { args: { panel: "order-add-base-empty" } };
export const OrderQuickAdd: Story = { args: { panel: "order-quick-add" } };
export const OrderCatalog: Story = { args: { panel: "order-catalog" } };
