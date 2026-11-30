import type { Metadata } from "next";

import { PatternGallery } from "./pattern-gallery";

export const metadata: Metadata = {
  title: "디자인 시스템 패턴",
  description: "CLAiR EMR 디자인 시스템의 업무 패턴을 직접 눌러 볼 수 있는 갤러리입니다.",
};

export default function DesignSystemPatternsPage() {
  return (
    <main>
      <h1 className="sr-only">패턴</h1>
      <PatternGallery />
    </main>
  );
}
