"use client";

import { CdsActionsPlusIcon } from "@/components/cds-icons/actions-and-controls";
import { EmrEmptyState } from "@/components/emr/empty-state";
import { EmrInlineAlert } from "@/components/emr/inline-alert";
import { EmrStatusBadge } from "@/components/emr/status-badge";
import { Button } from "@/components/clinical/button";

// Card previews shared by the home page and the component gallery. Each one shows several
// variants or states of one shared component at once. Every name and record is synthetic.

const rowClassName = "flex flex-wrap items-center justify-center gap-2";

export function ButtonPreview() {
  return (
    <div className="flex flex-col items-center gap-3">
      <div className={rowClassName}>
        <Button>저장</Button>
        <Button variant="outline">취소</Button>
        <Button variant="secondary">보조</Button>
      </div>
      <div className={rowClassName}>
        <Button variant="ghost">닫기</Button>
        <Button variant="destructive">삭제</Button>
        <Button disabled>저장</Button>
      </div>
      <div className={rowClassName}>
        <Button variant="outline">
          <CdsActionsPlusIcon aria-hidden="true" />
          접수 추가
        </Button>
        <Button size="sm" variant="outline">
          다시 시도
        </Button>
      </div>
    </div>
  );
}

const statusLabels = ["요청", "대기중", "진행중", "조제중", "일시중지", "재요청", "완료", "취소"];

export function StatusBadgePreview() {
  return (
    <div className={rowClassName}>
      {statusLabels.map((label) => (
        <EmrStatusBadge key={label} label={label} />
      ))}
    </div>
  );
}

export function InlineAlertPreview() {
  return (
    <div className="flex w-full flex-col gap-2">
      <EmrInlineAlert severity="info" title="검사 결과는 내일 오전에 들어옵니다." />
      <EmrInlineAlert
        severity="warning"
        title="일부를 불러오지 못했습니다."
        action={
          <Button size="sm" variant="outline">
            다시 시도
          </Button>
        }
      />
      <EmrInlineAlert severity="error" title="메모를 저장하지 못했습니다." />
    </div>
  );
}

export function EmptyStatePreview() {
  return (
    <EmrEmptyState
      kind="no-search-results"
      surface="content"
      size="md"
      title="검색 결과가 없습니다"
      description="검색어를 바꾸면 다시 찾을 수 있습니다."
      primaryAction={
        <Button size="sm" variant="outline">
          검색어 지우기
        </Button>
      }
    />
  );
}
