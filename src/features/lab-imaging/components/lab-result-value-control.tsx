"use client";

import { useId, useState, type ChangeEvent } from "react";
import { Button } from "@/components/clinical/button";
import { Input } from "@/components/clinical/input";
import { Textarea } from "@/components/clinical/textarea";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import type { LabResultRow } from "@/types/emr-domain";
import { evaluateLabProfileValue, getLabResultWarning, type LabResultQualifier } from "../result-profile-contract";

const qualifierSigns: Record<LabResultQualifier, string> = { exact: "=", less_than: "<", greater_than: ">" };
// The label says what each sign means for a result, since "=" alone reads as decoration.
const qualifierLabels: Record<LabResultQualifier, string> = { exact: "같음", less_than: "미만", greater_than: "초과" };

export function LabResultValueControl({ row, disabled = false, onValueChange, onMetadataChange }: {
  row: LabResultRow;
  disabled?: boolean;
  onValueChange: (rowId: string, value: string) => void;
  onMetadataChange: (rowId: string, patch: Partial<LabResultRow>) => void;
}) {
  const rule = row.interpretationRule;
  const noResult = row.resultPresence === "instrument_no_result";
  const label = `${row.analyteName} 결과값`;
  const warningId = useId();
  const [directInput, setDirectInput] = useState(false);
  const evaluation = rule ? evaluateLabProfileValue(rule, {
    value: row.value ?? null, qualifier: row.qualifier, deviceFlag: row.deviceFlag, resultState: row.resultPresence,
  }) : null;
  const warning = evaluation?.valid ? getLabResultWarning(evaluation.state) : null;
  const kind = rule?.resultValueKind ?? row.resultValueKind;
  const code = rule?.codes.find(code => code.code === row.value?.trim());
  const custom = !noResult && (directInput || Boolean(row.value?.trim() && !code));
  const allowed = rule?.allowedQualifiers ?? ["exact"];
  const qualifier = row.qualifier ?? "exact";
  // Existing frozen qualified values remain visible until explicitly changed.
  const qualifiers = allowed.includes(qualifier) ? allowed : [...allowed, qualifier];
  const inputProps = {
    "aria-label": label,
    "aria-describedby": warning ? warningId : undefined,
    "aria-invalid": Boolean(warning),
    "data-testid": `lab-result-input-${row.id}`,
    disabled: disabled || noResult,
    maxLength: 4096,
    placeholder: noResult ? "측정 불가" : "검사 결과값 입력",
    value: row.value ?? "",
    onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => onValueChange(row.id, event.target.value),
  };
  return <div className="flex w-full min-w-0 flex-col gap-1">
    <div className="flex min-w-0 items-start gap-1">
      {/* The sign reads as a ghost icon button: the sign alone, no chevron. Only a test that
          allows another sign can be changed, so only that one has a hover state and a menu. */}
      {kind === "numeric" ? qualifiers.length > 1 ? <DropdownMenu>
        <DropdownMenuTrigger render={<Button type="button" variant="ghost" size="icon-sm" className="size-7 text-xs font-medium"
          aria-label={`${row.analyteName} 부등호`} disabled={disabled || noResult || !row.value?.trim()} />}>
          {qualifierSigns[qualifier]}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-auto min-w-0">
          {qualifiers.map(q => <DropdownMenuItem key={q} className="h-7 cursor-pointer gap-2 px-2 text-xs"
            disabled={q !== "exact" && !allowed.includes(q)} onClick={() => onMetadataChange(row.id, { qualifier: q })}>
            <span className="w-3 text-center font-medium">{qualifierSigns[q]}</span>{qualifierLabels[q]}
          </DropdownMenuItem>)}
        </DropdownMenuContent>
      </DropdownMenu> : <span aria-label={`${row.analyteName} 부등호`} className="flex size-7 shrink-0 items-center justify-center text-xs font-medium">=</span> : null}
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        {kind === "coded" && rule ? <>
          <select aria-label={custom ? `${row.analyteName} 입력 방식` : label}
            className="h-7 min-w-0 w-full rounded-md border border-input bg-card px-2 text-xs"
            disabled={disabled || noResult}
            value={custom ? "direct" : code ? `code:${code.code}` : ""}
            onChange={event => {
              const value = event.target.value;
              setDirectInput(value === "direct");
              if (value !== "direct") onValueChange(row.id, value.startsWith("code:") ? value.slice(5) : "");
            }}>
            <option value="">{noResult ? "측정 불가" : "선택 안 함"}</option>
            {rule.codes.map(code => <option key={code.code} value={`code:${code.code}`}>{code.label}</option>)}
            <option value="direct">직접 입력</option>
          </select>
          {custom ? <Input {...inputProps} className="h-7 min-w-0 bg-card" /> : null}
        </> : kind === "text" ? <Textarea {...inputProps} rows={2} className="min-h-7 min-w-0 resize-y bg-card py-1" />
          : <Input {...inputProps} inputMode={kind === "numeric" || row.resultInputType === "number" ? "decimal" : undefined}
            className="h-7 min-w-0 bg-card !text-[12px] !leading-4 !tracking-[0.3px]" />}
      </div>
    </div>
    {warning ? <p id={warningId} role="status" className="emr-text-metadata min-w-0 whitespace-normal break-words text-[var(--emr-status-warning-text)]">{warning}</p> : null}
  </div>;
}
