import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import type { ReactNode } from "react";
import { expect } from "storybook/test";

import { EmrPageLoadingProvider, EmrPageLoadingSurface } from "@/components/emr/page-loading-boundary";
import {
  BillingPageLoading,
  CustomerPageLoading,
  HomePageLoading,
  LabPageLoading,
  ReceptionPageLoading,
} from "@/modules/page-loading";

import { DocumentPageLoadingFrame, FormPageLoadingFrame, PageLoadingRoot, PreworkPageLoadingFrame } from "./page-loading-frames";

const meta = {
  title: "Design System/EMR/PageLoadingFrames",
  parameters: { layout: "fullscreen" },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

function InBoundary({ children }: { children: ReactNode }) {
  return (
    <div className="h-[900px] bg-[var(--emr-surface-workspace)]">
      <EmrPageLoadingProvider loading>
        <EmrPageLoadingSurface skeleton={children}><p>본문</p></EmrPageLoadingSurface>
      </EmrPageLoadingProvider>
    </div>
  );
}

const framePlay: Story["play"] = async ({ canvas }) => {
  await expect(canvas.getByTestId("page-loading-skeleton")).toHaveAccessibleName("화면을 불러오는 중입니다");
  await expect(canvas.getByTestId("page-loading-skeleton").querySelectorAll('[data-slot="skeleton"]').length).toBeGreaterThan(20);
  await expect(canvas.queryByTestId("page-loading-state")).toBeNull();
};

/** Lab, imaging, dispensing and billing: context bar, history column, document, right panel. */
export const WorkDocument: Story = {
  render: () => <InBoundary><PageLoadingRoot testId="document-page-loading"><DocumentPageLoadingFrame history rightPanel /></PageLoadingRoot></InBoundary>,
  play: framePlay,
};

/** Module bindings follow the layout store for side columns. */
export const LabModule: Story = { render: () => <InBoundary><LabPageLoading /></InBoundary>, play: framePlay };
export const BillingModule: Story = { render: () => <InBoundary><BillingPageLoading /></InBoundary>, play: framePlay };

/** Customer and hospital admin tables. */
export const TableWorkspace: Story = { render: () => <InBoundary><CustomerPageLoading /></InBoundary>, play: framePlay };

/** Hospital admin settings sections. */
export const SettingsForm: Story = {
  render: () => <InBoundary><PageLoadingRoot testId="form-page-loading"><FormPageLoadingFrame /></PageLoadingRoot></InBoundary>,
  play: async ({ canvas }) => { await expect(canvas.getByTestId("form-page-loading")).toBeVisible(); },
};

export const Home: Story = { render: () => <InBoundary><HomePageLoading /></InBoundary>, play: framePlay };
export const Reception: Story = { render: () => <InBoundary><ReceptionPageLoading /></InBoundary>, play: framePlay };

/** Order modules before the work is claimed or started (lab, imaging, dispensing, billing). */
export const Prework: Story = {
  render: () => <InBoundary><PageLoadingRoot testId="prework-page-loading"><PreworkPageLoadingFrame /></PageLoadingRoot></InBoundary>,
  play: framePlay,
};
