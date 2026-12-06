import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect } from "storybook/test";

import { EmrPageLoadingBoundary, EmrPageLoadingProvider, EmrPageLoadingSurface } from "@/components/emr/page-loading-boundary";

import { ChartPageLoading } from "./chart-page-loading";

const meta = {
  title: "Features/Chart/ChartPageLoading",
  component: ChartPageLoading,
  parameters: { layout: "fullscreen" },
} satisfies Meta<typeof ChartPageLoading>;

export default meta;
type Story = StoryObj<typeof meta>;

/** The frame as the page loading boundary shows it while chart reads are pending. */
export const InPageLoadingBoundary: Story = {
  render: () => (
    <div className="h-[900px] bg-[var(--emr-surface-workspace)]">
      <EmrPageLoadingProvider loading>
        <EmrPageLoadingSurface skeleton={<ChartPageLoading />}>
          <p>차트 본문</p>
        </EmrPageLoadingSurface>
      </EmrPageLoadingProvider>
    </div>
  ),
  play: async ({ canvas }) => {
    const frame = canvas.getByTestId("page-loading-skeleton");
    await expect(frame).toHaveAccessibleName("화면을 불러오는 중입니다");
    await expect(canvas.getByTestId("chart-page-loading").querySelectorAll('[data-slot="skeleton"]').length).toBeGreaterThan(50);
    await expect(canvas.queryByTestId("page-loading-state")).toBeNull();
  },
};

/** Without a registered frame the boundary keeps the centered spinner. */
export const SpinnerFallback: Story = {
  render: () => (
    <div className="h-[400px] bg-[var(--emr-surface-workspace)]">
      <EmrPageLoadingBoundary loading><p>본문</p></EmrPageLoadingBoundary>
    </div>
  ),
  play: async ({ canvas }) => {
    await expect(canvas.getByTestId("page-loading-state")).toBeVisible();
  },
};
