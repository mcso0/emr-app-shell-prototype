import type { CSSProperties } from "react";
import type { Metadata } from "next";

import { EmrStatusBadge } from "@/components/emr/status-badge";
import {
  EmrTableCellText,
  EmrTableHeaderCell,
} from "@/components/emr/table-primitives";
import { Button } from "@/components/clinical/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

import styles from "../../site.module.css";
import { DocHeader, DocSection } from "../doc-parts";
import { DocsToc, type DocsTocItem } from "../docs-nav";
import {
  DensityPreview,
  TokenColorValue,
  TokenContrast,
  TokenValue,
} from "./token-readouts";
import { MotionPreview } from "./motion-preview";

export const metadata: Metadata = {
  title: "디자인 시스템 기초",
  description:
    "CLAiR EMR 디자인 시스템의 색, 글자, 간격과 밀도, 모양과 깊이, 모션, 글쓰기 규칙입니다.",
};

const surfaceTokens = [
  { token: "--emr-surface-app", usage: "앱 바탕" },
  { token: "--emr-surface-workspace", usage: "표와 폼 작업 영역" },
  { token: "--emr-surface-panel", usage: "패널, 우측 패널, 다이얼로그" },
  { token: "--emr-surface-sidepanel", usage: "모듈 사이드 패널" },
  { token: "--emr-surface-muted", usage: "표 헤더와 조용한 중첩 영역" },
  { token: "--emr-surface-disabled", usage: "비활성 입력창" },
];

const textTokens = [
  { token: "--emr-text-primary", usage: "본문" },
  { token: "--emr-text-secondary", usage: "보조 본문" },
  { token: "--emr-text-tertiary", usage: "메타데이터와 개수" },
  { token: "--emr-text-placeholder", usage: "입력창 안내 문구에만 씁니다" },
  { token: "--emr-text-link", usage: "링크" },
  { token: "--emr-text-danger", usage: "오류 문구" },
];

const statusSets = [
  { tone: "정보", key: "info", labels: ["진행중", "조제중"], usage: "진행중, 조제중, 안내 알림" },
  { tone: "성공", key: "success", labels: ["완료"], usage: "완료, 성공 알림" },
  { tone: "경고", key: "warning", labels: ["재요청"], usage: "재요청, 경고 알림" },
  { tone: "위험", key: "danger", labels: ["취소"], usage: "취소, 오류 알림, 위험 버튼" },
  { tone: "보류", key: "hold", labels: ["일시중지"], usage: "일시중지" },
  { tone: "중립", key: "neutral", labels: ["요청", "대기중"], usage: "요청, 대기중" },
];

const stateTokens = [
  { token: "--emr-state-hover", usage: "마우스를 올렸을 때" },
  { token: "--emr-state-selected", usage: "선택된 상태" },
  { token: "--emr-state-active", usage: "누르는 중" },
  { token: "--state-pressed", usage: "눌린 토글의 바탕(검정 12%). 테두리는 그대로 둡니다." },
];

const typeRoles = [
  { className: "emr-text-micro", sizeToken: "--emr-type-size-micro", usage: "아주 작은 메타데이터" },
  { className: "emr-text-metadata", sizeToken: "--emr-type-size-metadata", usage: "배지, 개수, 상태" },
  { className: "emr-text-dense", sizeToken: "--emr-type-size-dense", usage: "밀도 높은 목록과 대기열 카드" },
  { className: "emr-text-body", sizeToken: "--emr-type-size-body", usage: "본문, 버튼, 입력창" },
  { className: "emr-text-compact-title", sizeToken: "--emr-type-size-compact-title", usage: "작은 제목" },
  { className: "emr-text-panel-title", sizeToken: "--emr-type-size-panel-title", usage: "패널 제목" },
  { className: "emr-text-dialog-title", sizeToken: "--emr-type-size-dialog-title", usage: "다이얼로그 제목" },
];

const controlSizes = [
  { size: "xs", token: "--clair-control-height-xs", usage: "밀도 높은 표 안" },
  { size: "sm", token: "--clair-control-height-sm", usage: "밀도 높은 표 안, 진료 화면 제목 옆 동작" },
  { size: "default", token: "--clair-control-height-md", usage: "기본 버튼과 입력창" },
  { size: "lg", token: "--clair-control-height-lg", usage: null },
  { size: "xl", token: "--clair-control-height-xl", usage: null },
] as const;

const spacingTokens = [
  "--clair-spacing-4",
  "--clair-spacing-8",
  "--clair-spacing-12",
  "--clair-spacing-16",
  "--clair-spacing-24",
  "--clair-spacing-32",
];

const radiusTokens = [
  { token: "--emr-radius-control", usage: "버튼, 입력창 같은 컨트롤" },
  { token: "--emr-radius-panel", usage: "패널과 반복 카드" },
  { token: "--clair-radius-full", usage: "상태, 세그먼트 필터, 짧은 칩" },
];

const elevationLevels = [
  { level: "E0 평면", shadow: "none", usage: "패널, 표 래퍼, 정보 박스, 빈 상태" },
  { level: "E1 동작", shadow: "var(--clair-shadow-sm)", usage: "버튼, 드롭다운 트리거, 열거나 이동하는 카드" },
  { level: "E2 떠 있음", shadow: "var(--clair-shadow-md)", usage: "메뉴, 팝오버, 자동완성" },
  { level: "E3 오버레이", shadow: "var(--clair-shadow-xl)", usage: "드로어, 시트, 다이얼로그" },
];

const writingRules = [
  {
    situation: "시스템 사실, 상태, 제한, 오류",
    rule: "합니다체로 씁니다",
    example: "저장된 진료 기록이 없습니다.",
  },
  {
    situation: "사용자가 해야 할 행동",
    rule: "해 주세요로 씁니다",
    example: "환자를 먼저 선택해 주세요.",
  },
  {
    situation: "확인 질문",
    rule: "하시겠습니까로 묻습니다",
    example: "처방을 취소하시겠습니까?",
  },
  {
    situation: "버튼 이름",
    rule: "짧게 씁니다",
    example: "저장, 취소, 다시 시도, 검색",
  },
  {
    situation: "상태 이름",
    rule: "업무 용어를 그대로 씁니다",
    example: "요청, 대기중, 진행중, 일시중지, 재요청, 완료, 취소",
  },
];

const subsectionTitleClassName = styles.docSubheading;
const bodyClassName = styles.docText;
const blockClassName = styles.docBlock;

const focusTokens = [
  { token: "--focus-ring", usage: "링 색. --ring을 50%로 섞습니다." },
  { token: "--focus-width", usage: "링 굵기" },
  { token: "--focus-offset", usage: "focus-ring의 간격. 0이면 테두리에 붙습니다." },
  { token: "--focus-inset-offset", usage: "focus-ring-inset의 간격" },
  { token: "--focus", usage: "포커스를 받은 입력칸의 테두리 색" },
];

const toc: DocsTocItem[] = [
  { id: "color", label: "색" },
  { id: "color-surface", label: "표면 단계", depth: 3 },
  { id: "color-text", label: "글자색", depth: 3 },
  { id: "color-status", label: "상태 색 세트", depth: 3 },
  { id: "color-state", label: "상호작용 상태", depth: 3 },
  { id: "type", label: "글자" },
  { id: "density", label: "간격과 밀도" },
  { id: "density-control", label: "컨트롤 높이", depth: 3 },
  { id: "density-table", label: "표 밀도", depth: 3 },
  { id: "density-spacing", label: "간격 단계", depth: 3 },
  { id: "shape", label: "모양과 깊이" },
  { id: "shape-radius", label: "모서리", depth: 3 },
  { id: "shape-elevation", label: "깊이 네 단계", depth: 3 },
  { id: "shape-focus", label: "포커스", depth: 3 },
  { id: "motion", label: "모션" },
  { id: "motion-frequency", label: "빈도 기준", depth: 3 },
  { id: "motion-tokens", label: "시간과 이징", depth: 3 },
  { id: "motion-controls", label: "컨트롤", depth: 3 },
  { id: "motion-reduced", label: "모션 줄이기", depth: 3 },
  { id: "writing", label: "글쓰기" },
];

const motionFrequency = [
  { frequency: "하루 100회 이상", examples: "단축키, 표 행 호버와 선택, 메뉴 항목 강조, 탭 내용 전환", rule: "움직임 없음" },
  { frequency: "하루 수십 회", examples: "버튼, 체크박스, 라디오, 세그먼트, 탭 표시, 툴팁", rule: "120~160ms의 짧은 반응" },
  { frequency: "가끔", examples: "다이얼로그, 시트, 접기와 펼치기", rule: "160~180ms로 열고 더 짧게 닫음" },
];

const motionTokens = [
  { token: "--clair-motion-duration-fast", usage: "호버, 누름, 색 변화, 라디오 점" },
  { token: "--clair-motion-duration-panel-enter", usage: "다이얼로그, 팝오버, 접힌 영역 열기, 체크 그리기, 선택 표시 이동" },
  { token: "--clair-motion-duration-panel-exit", usage: "위 요소가 닫힐 때" },
  { token: "--clair-motion-duration-drawer-enter", usage: "시트와 드로어 열기" },
  { token: "--clair-motion-duration-drawer-exit", usage: "시트와 드로어 닫기" },
  { token: "--clair-motion-easing-standard", usage: "모든 전환의 기본 커브. 닫을 때도 같은 커브에 시간만 줄입니다" },
];
const tableFrameClassName =
  "overflow-hidden rounded-[var(--emr-radius-panel)] border border-[var(--emr-border-default)] bg-[var(--emr-surface-panel)]";

function TokenName({ token }: { token: string }) {
  return (
    <code className="emr-text-metadata font-mono text-foreground">
      {token.replace(/^--/, "")}
    </code>
  );
}

function Swatch({ style }: { style: CSSProperties }) {
  return (
    <span
      aria-hidden="true"
      className="inline-block size-6 shrink-0 rounded-[var(--clair-radius-sm)] border border-[var(--emr-border-default)]"
      style={style}
    />
  );
}

export default function DesignSystemFoundationsPage() {
  return (
    <>
        <DocHeader
          section="규칙"
          title="기초"
          lead="화면을 이루는 가장 작은 약속입니다. 이 페이지의 값은 지금 이 브라우저에서 실제 토큰을 읽어 보여 줍니다. 대비 수치도 그 값으로 계산합니다."
        />

        <DocSection
          id="color"
          title="색"
          lead="주요 명령은 브랜드 파랑이 아니라 거의 검은 잉크로 표시합니다. 파랑은 정보와 링크, 제한된 브랜드 순간에만 씁니다. 의미 색은 화면마다 바꾸지 않습니다."
        >
          <div className={blockClassName}>
            <h3 id="color-surface" className={subsectionTitleClassName}>표면 단계</h3>
            <div className={tableFrameClassName}>
              <Table density="standard" layout="fill" minWidth={560}>
                <TableHeader>
                  <TableRow>
                    <EmrTableHeaderCell>토큰</EmrTableHeaderCell>
                    <EmrTableHeaderCell>값</EmrTableHeaderCell>
                    <EmrTableHeaderCell>쓰는 곳</EmrTableHeaderCell>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {surfaceTokens.map((row) => (
                    <TableRow key={row.token}>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <Swatch style={{ backgroundColor: `var(${row.token})` }} />
                          <TokenName token={row.token} />
                        </div>
                      </TableCell>
                      <TableCell>
                        <TokenColorValue name={row.token} />
                      </TableCell>
                      <TableCell>
                        <EmrTableCellText>{row.usage}</EmrTableCellText>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>

          <div className={blockClassName}>
            <h3 id="color-text" className={subsectionTitleClassName}>글자색</h3>
            <p className={bodyClassName}>
              대비는 앱 바탕 위에서 잰 값입니다. 안내 문구용 색은 대비가 낮아서 실제
              내용에는 쓰지 않습니다.
            </p>
            <div className={tableFrameClassName}>
              <Table density="standard" layout="fill" minWidth={640}>
                <TableHeader>
                  <TableRow>
                    <EmrTableHeaderCell>토큰</EmrTableHeaderCell>
                    <EmrTableHeaderCell>값</EmrTableHeaderCell>
                    <EmrTableHeaderCell>대비</EmrTableHeaderCell>
                    <EmrTableHeaderCell>쓰는 곳</EmrTableHeaderCell>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {textTokens.map((row) => (
                    <TableRow key={row.token}>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <Swatch style={{ backgroundColor: `var(${row.token})` }} />
                          <TokenName token={row.token} />
                        </div>
                      </TableCell>
                      <TableCell>
                        <TokenColorValue name={row.token} />
                      </TableCell>
                      <TableCell>
                        <TokenContrast foreground={row.token} background="--emr-surface-app" />
                      </TableCell>
                      <TableCell>
                        <EmrTableCellText>{row.usage}</EmrTableCellText>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>

          <div className={blockClassName}>
            <h3 id="color-status" className={subsectionTitleClassName}>상태 색 세트</h3>
            <p className={bodyClassName}>
              바탕, 테두리, 글자 세 개를 한 세트로 씁니다. 대비는 글자를 자기 바탕 위에서
              잰 값입니다. 색만으로 구분하지 않도록 배지에는 아이콘과 글자를 함께 넣습니다.
            </p>
            <div className={tableFrameClassName}>
              <Table density="standard" layout="fill" minWidth={720}>
                <TableHeader>
                  <TableRow>
                    <EmrTableHeaderCell>의미</EmrTableHeaderCell>
                    <EmrTableHeaderCell>예시</EmrTableHeaderCell>
                    <EmrTableHeaderCell>바탕 · 테두리 · 글자</EmrTableHeaderCell>
                    <EmrTableHeaderCell>대비</EmrTableHeaderCell>
                    <EmrTableHeaderCell>쓰는 곳</EmrTableHeaderCell>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {statusSets.map((row) => (
                    <TableRow key={row.key}>
                      <TableCell>
                        <EmrTableCellText>{row.tone}</EmrTableCellText>
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-wrap items-center gap-2">
                          {row.labels.map((label) => (
                            <EmrStatusBadge key={label} label={label} />
                          ))}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-1">
                          <Swatch style={{ backgroundColor: `var(--emr-status-${row.key}-bg)` }} />
                          <Swatch style={{ backgroundColor: `var(--emr-status-${row.key}-border)` }} />
                          <Swatch style={{ backgroundColor: `var(--emr-status-${row.key}-text)` }} />
                        </div>
                      </TableCell>
                      <TableCell>
                        <TokenContrast
                          foreground={`--emr-status-${row.key}-text`}
                          background={`--emr-status-${row.key}-bg`}
                        />
                      </TableCell>
                      <TableCell>
                        <EmrTableCellText>{row.usage}</EmrTableCellText>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>

          <div className={blockClassName}>
            <h3 id="color-state" className={subsectionTitleClassName}>상호작용 상태</h3>
            <p className={bodyClassName}>
              불투명한 색을 따로 만들지 않습니다. 바탕 위에 검정 투명 오버레이를 겹칩니다.
            </p>
            <ul className="flex flex-wrap gap-x-8 gap-y-3">
              {stateTokens.map((row) => (
                <li key={row.token} className="flex items-center gap-2">
                  <Swatch style={{ backgroundColor: `var(${row.token})` }} />
                  <TokenName token={row.token} />
                  <TokenValue name={row.token} />
                  <span className="emr-text-body text-[var(--emr-text-secondary)]">{row.usage}</span>
                </li>
              ))}
            </ul>
          </div>
        </DocSection>

        <DocSection
          id="type"
          title="글자"
          lead="글꼴은 Pretendard입니다. 글자는 정렬하고 훑어보기 위해 씁니다. 화면 너비에 따라 크기를 바꾸지 않습니다."
        >
          <div className={tableFrameClassName}>
            <Table density="comfortable" layout="fill" minWidth={720}>
              <TableHeader>
                <TableRow>
                  <EmrTableHeaderCell>역할</EmrTableHeaderCell>
                  <EmrTableHeaderCell>크기</EmrTableHeaderCell>
                  <EmrTableHeaderCell>예시</EmrTableHeaderCell>
                  <EmrTableHeaderCell>쓰는 곳</EmrTableHeaderCell>
                </TableRow>
              </TableHeader>
              <TableBody>
                {typeRoles.map((row) => (
                  <TableRow key={row.className}>
                    <TableCell>
                      <code className="emr-text-metadata font-mono text-foreground">
                        {row.className}
                      </code>
                    </TableCell>
                    <TableCell>
                      <TokenValue name={row.sizeToken} />
                    </TableCell>
                    <TableCell>
                      <span className={`${row.className} text-foreground`}>
                        콩이 · 말티즈 · 중성화 수컷 · 7세
                      </span>
                    </TableCell>
                    <TableCell>
                      <EmrTableCellText>{row.usage}</EmrTableCellText>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </DocSection>

        <DocSection
          id="density"
          title="간격과 밀도"
          lead="기본 격자는 8px이고 세밀한 조정은 4px 단위입니다. 밀도는 화면 표시만 바꾸고 내용은 바꾸지 않습니다."
        >
          <div className={blockClassName}>
            <h3 id="density-control" className={subsectionTitleClassName}>컨트롤 높이</h3>
            <ul className="flex flex-wrap items-start gap-x-8 gap-y-4">
              {controlSizes.map((row) => (
                <li key={row.size} className="flex flex-col items-start gap-2">
                  <span className="flex h-10 items-end">
                    <Button size={row.size} variant="outline">
                      저장
                    </Button>
                  </span>
                  <span className="flex items-center gap-2">
                    <code className="emr-text-metadata font-mono text-foreground">{row.size}</code>
                    <TokenValue name={row.token} />
                  </span>
                  {row.usage ? (
                    <span className="emr-text-metadata text-[var(--emr-text-tertiary)]">
                      {row.usage}
                    </span>
                  ) : null}
                </li>
              ))}
            </ul>
          </div>

          <div className={blockClassName}>
            <h3 id="density-table" className={subsectionTitleClassName}>표 밀도</h3>
            <p className={bodyClassName}>
              운영용 큰 표에서는 사용자가 행 높이를 고를 수 있습니다. 아래에서 직접 바꿔
              보실 수 있습니다.
            </p>
            <DensityPreview />
          </div>

          <div className={blockClassName}>
            <h3 id="density-spacing" className={subsectionTitleClassName}>간격 단계</h3>
            <ul className="flex flex-col gap-2">
              {spacingTokens.map((token) => (
                <li key={token} className="flex items-center gap-3">
                  <span className="w-[140px] shrink-0">
                    <TokenName token={token} />
                  </span>
                  <span className="w-[40px] shrink-0">
                    <TokenValue name={token} />
                  </span>
                  <span
                    aria-hidden="true"
                    className="h-3 rounded-[var(--clair-radius-xs)] bg-[var(--emr-text-tertiary)]"
                    style={{ width: `var(${token})` }}
                  />
                </li>
              ))}
            </ul>
          </div>
        </DocSection>

        <DocSection
          id="shape"
          title="모양과 깊이"
          lead="구조는 주로 테두리로 나눕니다. 그림자는 눌리거나 떠 있는 것에만 씁니다. 선택과 경고 같은 상태는 그림자가 아니라 상태 토큰으로 표시합니다."
        >
          <div className={blockClassName}>
            <h3 id="shape-radius" className={subsectionTitleClassName}>모서리</h3>
            <ul className="flex flex-wrap gap-x-8 gap-y-4">
              {radiusTokens.map((row) => (
                <li key={row.token} className="flex items-center gap-3">
                  <span
                    aria-hidden="true"
                    className="h-10 w-16 shrink-0 border border-[var(--emr-border-strong)] bg-[var(--emr-surface-muted)]"
                    style={{ borderRadius: `var(${row.token})` }}
                  />
                  <span className="flex flex-col">
                    <span className="flex items-center gap-2">
                      <TokenName token={row.token} />
                      <TokenValue name={row.token} />
                    </span>
                    <span className="emr-text-metadata text-[var(--emr-text-tertiary)]">
                      {row.usage}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <div className={blockClassName}>
            <h3 id="shape-elevation" className={subsectionTitleClassName}>깊이 네 단계</h3>
            <ul className="grid gap-6 sm:grid-cols-2">
              {elevationLevels.map((row) => (
                <li key={row.level} className="flex flex-col gap-3">
                  <span
                    aria-hidden="true"
                    className="h-16 rounded-[var(--emr-radius-panel)] border border-[var(--emr-border-default)] bg-[var(--emr-surface-panel)]"
                    style={{ boxShadow: row.shadow }}
                  />
                  <span className="flex flex-col">
                    <span className="emr-text-body font-semibold text-foreground">{row.level}</span>
                    <span className="emr-text-metadata text-[var(--emr-text-tertiary)]">
                      {row.usage}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <div className={blockClassName}>
            <h3 id="shape-focus" className={subsectionTitleClassName}>포커스</h3>
            <p className="emr-text-body text-[var(--emr-text-secondary)]">
              키보드 포커스는 테두리에 붙은 3px 반투명 링입니다. 입력칸은 테두리도 링 색으로 바뀝니다. 공통 부품의
              포커스 유틸리티가 아래 테마 변수를 읽으므로, 호출 자리에서 포커스 클래스를 바꾸지 않습니다. 로그인 화면만
              파란 테두리와 옅은 하늘색 링을 씁니다.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <Button variant="outline" className="focus-ring">
                포커스 예시
              </Button>
            </div>
            <div className={tableFrameClassName}>
              <table className="w-full text-left">
                <tbody>
                  {focusTokens.map((row) => (
                    <tr key={row.token} className="border-t border-[var(--emr-border-default)] first:border-t-0">
                      <th scope="row" className="px-4 py-2 font-normal">
                        <TokenName token={row.token} />
                      </th>
                      <td className="px-4 py-2">
                        <TokenValue name={row.token} />
                      </td>
                      <td className="emr-text-metadata px-4 py-2 text-[var(--emr-text-tertiary)]">{row.usage}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </DocSection>

        <DocSection
          id="motion"
          title="모션"
          lead="자주 쓰는 동작일수록 덜 움직입니다. 움직임은 무엇이 바뀌었는지 알려 줄 때만 쓰고, 시간과 커브는 토큰 한 벌에서 가져옵니다."
        >
          <div className={blockClassName}>
            <h3 id="motion-frequency" className={subsectionTitleClassName}>빈도 기준</h3>
            <div className={tableFrameClassName}>
              <table className="w-full text-left">
                <tbody>
                  {motionFrequency.map((row) => (
                    <tr key={row.frequency} className="border-t border-[var(--emr-border-default)] first:border-t-0">
                      <th scope="row" className="emr-text-body px-4 py-2 font-semibold whitespace-nowrap text-foreground">
                        {row.frequency}
                      </th>
                      <td className="emr-text-body px-4 py-2 text-[var(--emr-text-secondary)]">{row.examples}</td>
                      <td className="emr-text-metadata px-4 py-2 text-[var(--emr-text-tertiary)]">{row.rule}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className={blockClassName}>
            <h3 id="motion-tokens" className={subsectionTitleClassName}>시간과 이징</h3>
            <div className={tableFrameClassName}>
              <table className="w-full text-left">
                <tbody>
                  {motionTokens.map((row) => (
                    <tr key={row.token} className="border-t border-[var(--emr-border-default)] first:border-t-0">
                      <th scope="row" className="px-4 py-2 font-normal">
                        <TokenName token={row.token} />
                      </th>
                      <td className="px-4 py-2">
                        <TokenValue name={row.token} />
                      </td>
                      <td className="emr-text-metadata px-4 py-2 text-[var(--emr-text-tertiary)]">{row.usage}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className={bodyClassName}>
              위치는 transform으로, 나타남과 사라짐은 opacity로만 움직입니다. 크기 0에서 시작하는 등장과 점점
              빨라지는 커브는 쓰지 않습니다.
            </p>
          </div>

          <div className={blockClassName}>
            <h3 id="motion-controls" className={subsectionTitleClassName}>컨트롤</h3>
            <p className={bodyClassName}>
              아래는 실제 부품입니다. 직접 눌러 보실 수 있습니다. 표 셀 안의 버튼은 누름 축소를 쓰지 않고, 체크
              해제는 바로 사라집니다.
            </p>
            <MotionPreview />
          </div>

          <div className={blockClassName}>
            <h3 id="motion-reduced" className={subsectionTitleClassName}>모션 줄이기</h3>
            <p className={bodyClassName}>
              운영체제에서 모션 줄이기를 켜면 이동과 크기 변화는 없애고, 무엇이 나타났는지 알 수 있도록 120ms
              페이드만 남깁니다.
            </p>
          </div>
        </DocSection>

        <DocSection
          id="writing"
          title="글쓰기"
          lead="사용자에게 보이는 제품 문구는 합니다체로 통일합니다. 검사 명령이 규칙에 맞지 않는 문구를 막습니다. 이모지와 장식용 아이콘은 쓰지 않습니다."
        >
          <div className={tableFrameClassName}>
            <Table density="standard" layout="fill" minWidth={640}>
              <TableHeader>
                <TableRow>
                  <EmrTableHeaderCell>상황</EmrTableHeaderCell>
                  <EmrTableHeaderCell>규칙</EmrTableHeaderCell>
                  <EmrTableHeaderCell>예시</EmrTableHeaderCell>
                </TableRow>
              </TableHeader>
              <TableBody>
                {writingRules.map((row) => (
                  <TableRow key={row.situation}>
                    <TableCell>
                      <EmrTableCellText>{row.situation}</EmrTableCellText>
                    </TableCell>
                    <TableCell>
                      <EmrTableCellText>{row.rule}</EmrTableCellText>
                    </TableCell>
                    <TableCell>
                      <EmrTableCellText>{row.example}</EmrTableCellText>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </DocSection>

        <p className={styles.docNote}>이 페이지의 환자 정보는 모두 합성 데이터입니다.</p>

        <DocsToc items={toc} />
    </>
  );
}
