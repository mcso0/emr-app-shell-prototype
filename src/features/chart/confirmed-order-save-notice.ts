// Toast copy after a confirmed-order edit is saved. A clinical change is sent to
// the work queue as an amendment (task not started) or a re-request (started or
// finished), and the current performer is kept, so say both after saving.
export type ConfirmedOrderSaveNoticeInput = {
  clinicalChanged: boolean;
  pendingFinancial: boolean;
  previousTaskStatus?: string | null;
  previousStatusLabel?: string | null;
  assigneeName?: string | null;
  /** "수량 3 → 5 · 9,900원 → 16,500원" when the saved billing changed (#10). */
  billingChange?: string | null;
};

export function getConfirmedOrderSaveNotice(input: ConfirmedOrderSaveNoticeInput): { title: string; description?: string } {
  const billing = input.billingChange?.trim() ? `청구 ${input.billingChange.trim()}` : null;
  const billingNote = input.pendingFinancial
    ? `${billing ? `${billing}. ` : ""}청구 변경은 수납 담당자 확인 뒤 반영됩니다.`
    : billing ? `${billing}.` : undefined;
  if (!input.clinicalChanged) {
    return input.pendingFinancial
      ? { title: "변경안을 저장했습니다.", description: "수납 담당자 확인을 기다립니다." }
      : { title: "오더 수정을 저장했습니다.", ...(billingNote ? { description: billingNote } : {}) };
  }
  const assignee = input.assigneeName?.trim();
  const recipient = assignee ? `담당자 ${assignee}님에게` : "대기열에";
  const started = Boolean(input.previousTaskStatus) && input.previousTaskStatus !== "pending";
  const statusLine = started
    ? `업무 상태가 ${input.previousStatusLabel?.trim() ? `${input.previousStatusLabel.trim()} → ` : ""}재요청으로 바뀌었고, ${recipient} 다시 전달했습니다.`
    : `변경 내용을 ${recipient} 전달했습니다.`;
  return { title: "오더를 수정했습니다.", description: [statusLine, billingNote].filter(Boolean).join(" ") };
}
