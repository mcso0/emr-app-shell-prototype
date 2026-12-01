"use client";

import { ClinicalWorkspaceDemo } from "../clinical-workspace-demo";
import { Gallery, type GalleryCategory, type GalleryItem } from "../gallery";
import { SaveRecoveryPreview } from "../pattern-previews";
import {
  FeedbackChoiceExamples,
  PatientContextBarExample,
  QueueCardExamples,
  TablePatternsExample,
} from "./pattern-examples";

const patternCategories: GalleryCategory[] = [
  { value: "all", label: "전체" },
  { value: "screen", label: "화면" },
  { value: "list", label: "목록과 표" },
  { value: "feedback", label: "피드백" },
];

// The card lays each pattern out at `previewWidth` and scales it to the card. The dialog shows it at full size.
const patternItems: GalleryItem[] = [
  {
    id: "workspace",
    name: "조제 화면",
    category: "screen",
    summary:
      "대기열, 환자 정보 바, 지시 표를 조합한 조제 작업 화면입니다. 정상, 읽는 중, 빈 상태, 오류, 권한 없음을 바꿔 볼 수 있습니다.",
    preview: (
      <div className="w-full">
        <ClinicalWorkspaceDemo />
      </div>
    ),
    previewWidth: 1040,
    detail: (
      <div className="w-full min-w-[960px]">
        <ClinicalWorkspaceDemo />
      </div>
    ),
  },
  {
    id: "patient-context-bar",
    name: "환자 정보 바",
    category: "screen",
    summary: "진료 작업 가까이에 환자, 보호자, 바이탈, 메모를 한 줄로 보여 줍니다.",
    preview: (
      <div className="w-full">
        <PatientContextBarExample />
      </div>
    ),
    previewWidth: 760,
    detail: (
      <div className="w-full min-w-[960px]">
        <PatientContextBarExample />
      </div>
    ),
    docsHref: "/design-system/docs/patterns#patient-context-bar",
  },
  {
    id: "queue-card",
    name: "대기열 카드",
    category: "list",
    summary: "환자, 배지, 상태, 메뉴의 자리를 정해 둔 업무 대기열 카드입니다.",
    preview: (
      <div className="w-full">
        <QueueCardExamples />
      </div>
    ),
    previewWidth: 640,
    detail: <QueueCardExamples />,
    docsHref: "/design-system/docs/patterns#queue-card",
  },
  {
    id: "table-patterns",
    name: "표와 대기열 조합",
    category: "list",
    summary: "표와 대기열에서 반복되는 조합 여덟 가지입니다. 기존 부품을 조합해서 만듭니다.",
    preview: (
      <div className="w-full">
        <TablePatternsExample />
      </div>
    ),
    previewWidth: 760,
    detail: (
      <div className="w-full min-w-[760px]">
        <TablePatternsExample />
      </div>
    ),
    docsHref: "/design-system/docs/patterns#table-patterns",
  },
  {
    id: "save-recovery",
    name: "저장 실패 복구",
    category: "feedback",
    summary: "저장이 실패해도 입력한 내용을 지키고, 같은 폼에서 다시 시도하게 합니다.",
    preview: (
      <div className="w-full">
        <SaveRecoveryPreview framed={false} />
      </div>
    ),
    previewWidth: 420,
    points: ["이 예시는 첫 저장이 일부러 실패하고, 다시 시도하면 성공합니다."],
    docsHref: "/design-system/docs/patterns#save-recovery",
  },
  {
    id: "feedback-choice",
    name: "빈 상태와 알림",
    category: "feedback",
    summary: "빈 상태, 정보 박스, 인라인 알림은 쓰는 때가 다릅니다. 모양과 문구도 서로 다릅니다.",
    preview: (
      <div className="w-full">
        <FeedbackChoiceExamples />
      </div>
    ),
    previewWidth: 720,
    detail: (
      <div className="w-full">
        <FeedbackChoiceExamples />
      </div>
    ),
    docsHref: "/design-system/docs/patterns#feedback-choice",
  },
];

export function PatternGallery() {
  return <Gallery wide label="패턴 분류" categories={patternCategories} items={patternItems} />;
}
