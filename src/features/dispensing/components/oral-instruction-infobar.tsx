"use client";
import { useState } from "react";
import { CloseIcon } from "@/components/icons";
import { Button } from "@/components/clinical/button";
import { EmrInlineAlert } from "@/components/emr/inline-alert";
import type { OralInstruction } from "@/features/chart/chart-oral-instruction-contract";

export function OralInstructionInfobar({ instruction }: { instruction: OralInstruction }) {
  const [hiddenRevision, setHiddenRevision] = useState<number | null>(null);
  if (!instruction.instruction.trim()) return null;
  if (hiddenRevision === instruction.revision) return <Button className="self-start" size="sm" variant="ghost" onClick={() => setHiddenRevision(null)}>경구제 전체 지시사항 보기</Button>;
  return (
    <EmrInlineAlert
      role="complementary"
      aria-label="경구제 전체 지시사항"
      severity="neutral"
      layout="icon-box"
      className="items-start rounded-xl"
      title="경구제 전체 지시사항"
      dismissAction={
        <Button className="size-8 shrink-0 self-start p-0" variant="ghost" aria-label="경구제 전체 지시사항 숨기기" onClick={() => setHiddenRevision(instruction.revision)}>
          <CloseIcon className="size-4" aria-hidden="true" />
        </Button>
      }
    >
      <span className="whitespace-pre-wrap break-words text-[var(--emr-text-secondary)]">{instruction.instruction}</span>
    </EmrInlineAlert>
  );
}
