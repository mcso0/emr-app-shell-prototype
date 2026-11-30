import type { Metadata } from "next";

import { ComponentGallery } from "./gallery-items";

export const metadata: Metadata = {
  title: "디자인 시스템 컴포넌트",
  description: "CLAiR EMR 디자인 시스템의 공용 컴포넌트를 직접 눌러 볼 수 있는 갤러리입니다.",
};

export default function DesignSystemComponentsPage() {
  return (
    <main>
      <h1 className="sr-only">컴포넌트</h1>
      <ComponentGallery />
    </main>
  );
}
