"use client";

import { useEffect, useState } from "react";

import { Button } from "@/components/clinical/button";
import { Checkbox } from "@/components/clinical/checkbox";
import { RadioGroup, RadioGroupItem } from "@/components/clinical/radio-group";
import { SegmentedControl } from "@/components/clinical/segmented-control";
import { Tabs, TabsList, TabsTab } from "@/components/clinical/tabs";

const segments = [
  { value: "all", label: "전체" },
  { value: "waiting", label: "대기" },
  { value: "done", label: "완료" },
] as const;

type Segment = (typeof segments)[number]["value"];

const labelClassName = "emr-text-metadata text-[var(--emr-text-tertiary)]";
const cellClassName = "flex flex-col items-start gap-3";

/** The real controls, so the page shows the motion the app ships. */
export function MotionPreview() {
  const [segment, setSegment] = useState<Segment>("all");
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (!pending) return;
    const timer = window.setTimeout(() => setPending(false), 1600);
    return () => window.clearTimeout(timer);
  }, [pending]);

  return (
    <ul className="grid gap-x-8 gap-y-6 sm:grid-cols-2">
      <li className={cellClassName}>
        <span className={labelClassName}>버튼: 누르면 0.97로 줄어듭니다</span>
        <Button variant="outline">저장</Button>
      </li>
      <li className={cellClassName}>
        <span className={labelClassName}>진행 중 버튼: 라벨 오른쪽에 스피너</span>
        <Button pending={pending} onClick={() => setPending(true)}>
          {pending ? "확정 중" : "확정"}
        </Button>
      </li>
      <li className={cellClassName}>
        <span className={labelClassName}>체크박스: 체크 표시가 선으로 그려집니다</span>
        <label className="emr-text-body flex items-center gap-2 text-foreground">
          <Checkbox defaultChecked />
          보호자 동의
        </label>
      </li>
      <li className={cellClassName}>
        <span className={labelClassName}>라디오: 점이 커지며 나타납니다</span>
        <RadioGroup defaultValue="oral" orientation="horizontal" aria-label="투여 경로">
          <RadioGroupItem value="oral">경구</RadioGroupItem>
          <RadioGroupItem value="injection">주사</RadioGroupItem>
        </RadioGroup>
      </li>
      <li className={cellClassName}>
        <span className={labelClassName}>세그먼트: 선택 표시가 미끄러져 이동합니다</span>
        <SegmentedControl
          aria-label="상태 필터"
          items={segments}
          value={segment}
          onValueChange={setSegment}
          size="sm"
        />
      </li>
      <li className={cellClassName}>
        <span className={labelClassName}>라인 탭: 밑줄이 미끄러져 이동합니다</span>
        <Tabs defaultValue="chart">
          <TabsList>
            <TabsTab value="chart">차트</TabsTab>
            <TabsTab value="order">오더</TabsTab>
            <TabsTab value="history">이력</TabsTab>
          </TabsList>
        </Tabs>
      </li>
    </ul>
  );
}
