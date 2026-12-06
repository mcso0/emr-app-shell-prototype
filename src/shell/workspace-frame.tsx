"use client";

import { useAuthClient } from "@/features/auth/auth-client";
import { useSharedReadActorScope } from "@/features/auth/shared-read-actor-scope";
import { EmrPageLoadingProvider, EmrPageLoadingSurface } from "@/components/emr/page-loading-boundary";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { startTransition, useEffect, useState, type CSSProperties } from "react";
import { CloseIcon } from "@/components/icons";
import {
  GuardianProfileDrawer,
  PatientProfileDrawer,
} from "@/features/reception/profile-drawer";
import {
  ReceptionDrawer,
  ReceptionRightPanel,
} from "@/features/reception/module";
import type {
  ModuleDefinition,
  WorkspaceSlotAvailabilityProviderProps,
} from "@/types/emr";
import { Button } from "@/components/clinical/button";
import { useLayoutStore } from "@/stores/layout-store";
import { cn } from "@/lib/utils";
import { SHELL_LAYOUT } from "@/shell/layout-contract";
import { WorkspaceDocumentLayout } from "@/shell/workspace-document-layout";

type WorkspaceFrameProps = {
  moduleDefinition: ModuleDefinition;
  onNavigateWorkspaceSurface?: (href: string, moduleId: string) => void;
  workspaceId: string;
};

function DefaultSlotAvailabilityProvider({
  children,
}: WorkspaceSlotAvailabilityProviderProps) {
  return children({});
}

/** Measurement aid: `?skeletonHold=<ms>` keeps the loading frame up. Loopback hosts only; no effect when deployed. */
function useLoopbackLoadingHold(scope: string) {
  const [held, setHeld] = useState<string | null>(null);
  useEffect(() => {
    if (!["127.0.0.1", "localhost"].includes(window.location.hostname)) return;
    const ms = Number(new URLSearchParams(window.location.search).get("skeletonHold") ?? window.localStorage.getItem("clair.debug.skeletonHold"));
    if (!Number.isFinite(ms) || ms <= 0) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- measurement aid, removed before merge
    setHeld(scope);
    const timer = window.setTimeout(() => setHeld(null), ms);
    return () => window.clearTimeout(timer);
  }, [scope]);
  return held === scope;
}

/**
 * Paint the loading frame first, then mount the module content.
 * Mounting a large module in the same commit would block the first paint.
 */
function useContentMountAfterPaint(scope: string, enabled: boolean) {
  const [mountedScope, setMountedScope] = useState<string | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let timer = 0;
    const frame = window.requestAnimationFrame(() => {
      timer = window.setTimeout(() => startTransition(() => setMountedScope(scope)), 0);
    });
    return () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(timer);
    };
  }, [enabled, scope]);
  return !enabled || mountedScope === scope;
}

export function WorkspaceFrame({
  moduleDefinition,
  onNavigateWorkspaceSurface,
  workspaceId,
}: WorkspaceFrameProps) {
  const {
    activeDrawer,
    contentAsideOpen,
    contentAsideWidth,
    rightPanelOpen,
    rightPanelWidth,
    setActiveDrawer,
  } = useLayoutStore();
  const { session } = useAuthClient();
  const actorScope = useSharedReadActorScope(session);
  const Header = moduleDefinition.contentHeader;
  const ContentAside = moduleDefinition.contentAside;
  const Content = moduleDefinition.content;
  const LoadingSkeleton = moduleDefinition.loadingSkeleton;
  const loadingHold = useLoopbackLoadingHold(moduleDefinition.id);
  const RightPanel = moduleDefinition.rightPanel;
  const ModuleDrawer = moduleDefinition.drawer;
  const SlotAvailabilityProvider =
    moduleDefinition.slotAvailabilityProvider ?? DefaultSlotAvailabilityProvider;
  const isPatientDrawer = activeDrawer?.type === "patient" || activeDrawer?.type === "reception-patient";
  const isGuardianDrawer = activeDrawer?.type === "guardian" || activeDrawer?.type === "reception-guardian";
  const isReceptionDrawer =
    activeDrawer?.type === "reception-appointment" ||
    activeDrawer?.type === "reception-appointment-check-in-form" ||
    activeDrawer?.type === "reception-encounter" ||
    activeDrawer?.type === "reception-form" ||
    activeDrawer?.type === "reception-reservation-form";
  const isReceptionDrawerInWorkspaceRightPanel =
    isReceptionDrawer &&
    activeDrawer?.rightPanelPresentation?.surface === "workspace-right-panel";
  const routeReceptionDrawerToRightPanel =
    (moduleDefinition.id === "reception" && Boolean(RightPanel)) ||
    isReceptionDrawerInWorkspaceRightPanel;
  const isProfileRightPanel = isPatientDrawer || isGuardianDrawer || activeDrawer?.type === "staff-operational-profile";
  // Retain only the last panel type so closing uses the same motion as opening.
  const [lastDrawerType, setLastDrawerType] = useState(activeDrawer?.type);
  if (activeDrawer && lastDrawerType !== activeDrawer.type) setLastDrawerType(activeDrawer.type);
  const profileMotion = isProfileRightPanel || (!activeDrawer && (
    lastDrawerType === "patient" || lastDrawerType === "reception-patient" ||
    lastDrawerType === "guardian" || lastDrawerType === "reception-guardian" ||
    lastDrawerType === "staff-operational-profile"
  ));
  const reducedMotion = useReducedMotion();
  const instantRightPanel = !profileMotion && (
    moduleDefinition.id === "reception" || isReceptionDrawerInWorkspaceRightPanel
  );
  const CommonProfileDrawer = isPatientDrawer
    ? PatientProfileDrawer
    : isGuardianDrawer
      ? GuardianProfileDrawer
      : undefined;
  const hasCommonProfileRightPanel = Boolean(CommonProfileDrawer && activeDrawer);
  const hasFeatureRightPanel = Boolean(isReceptionDrawerInWorkspaceRightPanel);
  const EffectiveModuleDrawer =
    isReceptionDrawer && !routeReceptionDrawerToRightPanel
      ? ReceptionDrawer
      : ModuleDrawer;
  const shouldRenderWorkspaceDrawer =
    Boolean(activeDrawer && !CommonProfileDrawer && EffectiveModuleDrawer) &&
    !(routeReceptionDrawerToRightPanel && isReceptionDrawer);
  const drawerTitle =
    isPatientDrawer
        ? "환자 정보"
        : isGuardianDrawer
          ? "보호자 정보"
          : activeDrawer?.type === "inpatient-admission"
            ? "입원 상세"
            : activeDrawer?.type === "reception-appointment"
              ? "예약 상세"
              : activeDrawer?.type === "reception-appointment-check-in-form"
                ? "접수 생성"
              : activeDrawer?.type === "reception-encounter"
                ? "접수 상세"
              : activeDrawer?.type === "reception-form"
                ? "접수 생성"
              : activeDrawer?.type === "reception-reservation-form"
                ? "예약 생성"
                : "상세 정보";
  const drawerSubtitle =
    activeDrawer?.subtitle ??
    (activeDrawer?.type === "reception-encounter" ||
    activeDrawer?.type === "reception-form"
      ? undefined
      : activeDrawer?.id);
  const drawerWidth =
    activeDrawer?.type === "hospital-order"
      ? SHELL_LAYOUT.drawer.largeWidth
      : SHELL_LAYOUT.drawer.defaultWidth;
  const shouldShowShellDrawerHeader = activeDrawer?.type !== "hospital-order";
  const drawerMotionKey = activeDrawer
    ? `${activeDrawer.type}-${activeDrawer.id}`
    : undefined;
  const effectiveContentAsideWidth = Math.max(
    contentAsideWidth,
    SHELL_LAYOUT.contentAside.minWidth
  );
  const resolvedRightPanelWidth =
    hasCommonProfileRightPanel || hasFeatureRightPanel
      ? SHELL_LAYOUT.rightPanel.profileWidth
      : (activeDrawer?.rightPanelPresentation?.width ??
        moduleDefinition.rightPanelWidth ??
        rightPanelWidth);
  const effectiveRightPanelWidth = Math.max(
    resolvedRightPanelWidth,
    SHELL_LAYOUT.rightPanel.defaultWidth
  );
  const baseSlotProps = {
    workspaceId,
    moduleId: moduleDefinition.id,
    moduleLabel: moduleDefinition.label,
    onNavigateWorkspaceSurface,
  };

  const pageScope = `${actorScope}:${workspaceId}:${moduleDefinition.id}`;
  const contentMounted = useContentMountAfterPaint(pageScope, Boolean(LoadingSkeleton));

  return (
    <EmrPageLoadingProvider key={pageScope} loading={loadingHold || !contentMounted}><SlotAvailabilityProvider {...baseSlotProps}>
      {(availability) => {
        const hasContentAside =
          Boolean(ContentAside) && (availability.hasContentAside ?? true);
        const hasModuleRightPanel =
          Boolean(RightPanel) && (availability.hasRightPanel ?? true);
        const hasRightPanel =
          hasCommonProfileRightPanel || hasFeatureRightPanel || hasModuleRightPanel;
        const contentAsideVisible = hasContentAside && contentAsideOpen;
        const receptionCalendarDrawer = moduleDefinition.id === "reception" && isReceptionDrawer;
        const rightPanelVisible =
          hasCommonProfileRightPanel ||
          (!receptionCalendarDrawer && (
            hasFeatureRightPanel ||
            (hasModuleRightPanel && !moduleDefinition.documentLayout && rightPanelOpen)
          ));
        const rightPanelGap = rightPanelVisible
            ? hasCommonProfileRightPanel || hasFeatureRightPanel
            ? (activeDrawer?.rightPanelPresentation?.gap ?? SHELL_LAYOUT.shell.gap)
            : (activeDrawer?.rightPanelPresentation?.gap ??
              (moduleDefinition.rightPanelGap ? SHELL_LAYOUT.shell.gap : 0))
          : 0;
        const rightPanelDetached = rightPanelGap > 0;
        const rightPanelMobileFullWidth = Boolean(
          hasCommonProfileRightPanel ||
            hasFeatureRightPanel ||
            activeDrawer?.rightPanelPresentation?.mobileFullWidth,
        );
        const slotProps = {
          ...baseSlotProps,
          hasContentAside,
          hasRightPanel,
        };

        return (
          <main
            className={cn(
              "emr-workspace-frame-responsive relative grid min-h-0 gap-x-[var(--clair-workspace-right-panel-gap)] [grid-template-columns:var(--clair-workspace-frame-columns)] max-md:[grid-template-columns:minmax(0,1fr)]",
              !instantRightPanel && "transition-[grid-template-columns,column-gap]",
              rightPanelDetached
                ? "overflow-visible bg-transparent"
                : "overflow-hidden rounded-[var(--emr-radius-panel)] border border-[var(--emr-border-strong)] bg-[var(--emr-surface-workspace)] shadow-xs"
            )}
            data-content-aside-open={contentAsideVisible ? "true" : "false"}
            data-right-panel-mobile-full={rightPanelMobileFullWidth ? "true" : "false"}
            data-right-panel-open={rightPanelVisible ? "true" : "false"}
            style={{
              ...(profileMotion ? {
                transitionDuration: reducedMotion ? "0ms" : `var(--clair-motion-duration-panel-${rightPanelVisible ? "enter" : "exit"})`,
                transitionTimingFunction: `var(--clair-motion-easing-panel-${rightPanelVisible ? "enter" : "exit"})`,
              } : {}),
              "--clair-workspace-frame-columns": `minmax(0, 1fr) ${
                rightPanelVisible ? `${effectiveRightPanelWidth}px` : "0px"
              }`,
              "--clair-workspace-right-panel-gap": `${rightPanelGap}px`,
              "--clair-profile-content-width": `${effectiveRightPanelWidth - 2}px`,
            } as CSSProperties}
          >
            <section
              data-testid="workspace-main-content"
              className={cn(
                "relative flex min-h-0 min-w-0 flex-col bg-[var(--emr-surface-workspace)]",
                rightPanelDetached &&
                  "overflow-hidden rounded-[var(--emr-radius-panel)] border border-[var(--emr-border-strong)] shadow-xs"
              )}
            >
              <EmrPageLoadingSurface contentClassName="flex flex-col" skeleton={LoadingSkeleton ? <LoadingSkeleton /> : undefined}>
              {!contentMounted ? null : <>
              {Header && !availability.orderPrework ? <Header {...slotProps} /> : null}
              {moduleDefinition.documentLayout ? (
                <WorkspaceDocumentLayout
                  moduleDefinition={moduleDefinition}
                  orderPrework={availability.orderPrework}
                  slotProps={{ ...slotProps, hasRightPanel: hasModuleRightPanel }}
                />
              ) : <div
                className="grid min-h-0 flex-1 transition-[grid-template-columns] duration-200 [grid-template-columns:var(--clair-workspace-content-columns)] max-md:[grid-template-columns:minmax(0,1fr)]"
                style={{
                  "--clair-workspace-content-columns": `${
                    contentAsideVisible
                      ? `${effectiveContentAsideWidth}px`
                      : "0px"
                  } minmax(0, 1fr)`,
                } as CSSProperties}
              >
                <aside
                  className={cn(
                    "min-h-0 min-w-0 overflow-hidden bg-[var(--emr-surface-content-panel)] max-md:hidden",
                    contentAsideVisible && "border-r border-[var(--emr-content-aside-border)]"
                  )}
                >
                  <div
                    className="h-full"
                    style={{
                      minWidth: contentAsideVisible
                        ? SHELL_LAYOUT.contentAside.minWidth
                        : 0,
                      width: contentAsideVisible ? effectiveContentAsideWidth : 0,
                    }}
                  >
                    {ContentAside && contentAsideVisible ? (
                      <ContentAside {...slotProps} />
                    ) : null}
                  </div>
                </aside>
                <div className="min-h-0 min-w-0 overflow-hidden">
                  <Content {...slotProps} />
                </div>
              </div>}
              </>}
              </EmrPageLoadingSurface>
            </section>

            <aside
              data-testid="workspace-right-panel"
              data-profile-motion={profileMotion ? "true" : undefined}
              style={profileMotion ? {
                transitionDuration: reducedMotion ? "0ms" : `var(--clair-motion-duration-panel-${rightPanelVisible ? "enter" : "exit"})`,
                transitionTimingFunction: `var(--clair-motion-easing-panel-${rightPanelVisible ? "enter" : "exit"})`,
              } : undefined}
              className={cn(
                "emr-workspace-rightpanel-responsive min-h-0 min-w-0 overflow-hidden bg-[var(--emr-surface-rightpanel)] max-md:hidden",
                rightPanelMobileFullWidth &&
                  "max-[1100px]:fixed max-[1100px]:inset-0 max-[1100px]:z-50 max-[1100px]:block max-[1100px]:rounded-none max-[1100px]:border-0",
                !instantRightPanel && "transition-opacity duration-150",
                rightPanelVisible &&
                  (rightPanelDetached
                    ? "rounded-[var(--emr-radius-panel)] border border-[var(--emr-border-strong)] shadow-xs"
                    : "border-l border-[var(--emr-border-strong)]"),
                !rightPanelVisible && "pointer-events-none opacity-0"
              )}
            >
              <div
                className={cn("flex h-full w-full flex-col", isProfileRightPanel && "min-w-[var(--clair-profile-content-width)] max-[1100px]:min-w-0")}
                style={{ minWidth: isProfileRightPanel ? undefined : rightPanelVisible ? effectiveRightPanelWidth : 0 }}
              >
                <EmrPageLoadingSurface showIndicator={false}>
                <AnimatePresence initial={false}>
                  {isProfileRightPanel && activeDrawer ? (
                    <motion.div
                      key="profile-panel"
                      className="flex h-full min-h-0 w-full min-w-[var(--clair-profile-content-width)] shrink-0 flex-col max-[1100px]:min-w-0"
                      initial={{ opacity: 1 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: reducedMotion ? 0 : 0.12 }}
                    >
                      {isPatientDrawer ? <PatientProfileDrawer defaultTab={activeDrawer.profileTab} patientId={activeDrawer.id} />
                        : isGuardianDrawer ? <GuardianProfileDrawer guardianId={activeDrawer.id} />
                          : RightPanel ? <RightPanel {...slotProps} /> : null}
                    </motion.div>
                  ) : null}
                </AnimatePresence>
                {!isProfileRightPanel && (hasFeatureRightPanel && !receptionCalendarDrawer ? (
                  <ReceptionRightPanel {...slotProps} />
                ) : RightPanel && rightPanelVisible ? (
                  <RightPanel {...slotProps} />
                ) : null)}
                </EmrPageLoadingSurface>
              </div>
            </aside>

            <AnimatePresence>
              {shouldRenderWorkspaceDrawer ? (
                <motion.aside
                  key={drawerMotionKey}
                  initial={{ x: 480, opacity: 0 }}
                  animate={{ x: 0, opacity: 1 }}
                  exit={{ x: 480, opacity: 0 }}
                  transition={{ duration: 0.18, ease: "easeOut" }}
                  className="absolute bottom-0 right-0 top-0 border-l border-[var(--emr-border-strong)] bg-[var(--emr-surface-rightpanel)] shadow-2xl"
                  data-testid="workspace-drawer"
                  style={{
                    gridColumn: "1 / -1",
                    gridRow: "1 / -1",
                    width: `min(100%, ${drawerWidth}px)`,
                    zIndex: SHELL_LAYOUT.drawer.zIndex,
                  }}
                >
                  <EmrPageLoadingSurface showIndicator={false}>
                  {shouldShowShellDrawerHeader ? (
                    <div className="flex h-12 items-center justify-between border-b px-4">
                      <div>
                        <div className="flex min-w-0 items-baseline gap-2">
                          <span className="text-sm font-semibold">{drawerTitle}</span>
                          {drawerSubtitle ? (
                            <span className="truncate text-[11px] text-muted-foreground">
                              {drawerSubtitle}
                            </span>
                          ) : null}
                        </div>
                      </div>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label="상세 닫기"
                        onClick={() => setActiveDrawer(null)}
                      >
                        <CloseIcon />
                      </Button>
                    </div>
                  ) : null}
                  {EffectiveModuleDrawer ? (
                    <EffectiveModuleDrawer {...slotProps} />
                  ) : null}
                  </EmrPageLoadingSurface>
                </motion.aside>
              ) : null}
            </AnimatePresence>
          </main>
        );
      }}
    </SlotAvailabilityProvider></EmrPageLoadingProvider>
  );
}
