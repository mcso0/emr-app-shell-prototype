"use client";

import { EmrMeasuredLoading } from "@/components/emr/measured-loading";

import { useMemo, useState } from "react";
import { CheckIcon, CloseIcon } from "@/components/icons";
import { CdsFilesBoxIcon } from "@/components/cds-icons/files-and-layout";
import { CdsNavigationExternalLinkIcon } from "@/components/cds-icons/navigation";
import { EmrIconButton } from "@/components/emr/icon-button";
import { Button } from "@/components/clinical/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { SegmentedControl, type SegmentedControlItem } from "@/components/clinical/segmented-control";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import {
  resolveNotificationUnreadCount,
  type GlobalNotification,
} from "@/features/notifications/mock-notifications";

type NotificationFilter = "all" | "unread" | "requires_action" | "archived";

type GlobalNotificationDrawerProps = {
  /** Server count of unread important notifications; also the bell badge and the 중요 tab. */
  badgeCount: number;
  globalUnreadCount?: number;
  globalArchivedCount?: number;
  errorMessage?: string | null;
  fallbackDetailNotificationId: string | null;
  loading?: boolean;
  notifications: GlobalNotification[];
  open: boolean;
  onArchiveNotification: (notificationId: string) => void | Promise<unknown>;
  onCloseFallbackDetail: () => void;
  onMarkAllRead: () => void | Promise<unknown>;
  onMarkNotificationRead: (notificationId: string) => void | Promise<unknown>;
  onOpenChange: (open: boolean) => void;
  onOpenNotificationSource: (notification: GlobalNotification) => void | Promise<unknown>;
  onRestoreNotification: (notificationId: string) => void | Promise<unknown>;
  onRetry?: () => void;
};

const filterLabels: Record<NotificationFilter, string> = {
  all: "전체",
  unread: "안 읽음",
  requires_action: "중요",
  archived: "보관",
};

function getFilteredNotifications(notifications: GlobalNotification[], filter: NotificationFilter) {
  if (filter === "archived") {
    return notifications.filter((notification) => notification.archived);
  }

  if (filter === "unread") {
    return notifications.filter((notification) => !notification.archived && notification.unread);
  }

  // 중요 = unread notifications that count toward the bell badge, so the tab, the
  // bell and the screen-reader summary always show one number (#6, 12/16).
  if (filter === "requires_action") {
    return notifications.filter(
      (notification) => !notification.archived && notification.unread && notification.badge_count
    );
  }

  return notifications.filter((notification) => !notification.archived);
}

type FilterCounts = Record<Exclude<NotificationFilter, "all">, number>;

function getFilterItems(counts: FilterCounts): Array<SegmentedControlItem<NotificationFilter>> {
  // 전체 has no count: the list is a bounded snapshot, so a loaded-row total would
  // disagree with the server totals shown on the other tabs.
  return (["all", "unread", "requires_action", "archived"] as NotificationFilter[]).map((filter) => ({
    value: filter,
    label: `${filterLabels[filter]} `,
    ...(filter === "all" ? {} : { count: counts[filter] }),
  }));
}

function NotificationRow({
  notification,
  onArchive,
  onMarkRead,
  onOpenSource,
  onRestore,
}: {
  notification: GlobalNotification;
  onArchive: (notificationId: string) => void;
  onMarkRead: (notificationId: string) => void;
  onOpenSource: (notification: GlobalNotification) => void;
  onRestore: (notificationId: string) => void;
}) {
  const important = notification.unread && !notification.archived && notification.badge_count;

  return (
    <article
      data-testid={`global-notification-row-${notification.id}`}
      data-notification-state={notification.unread ? "unread" : "read"}
      data-notification-archived={notification.archived ? "true" : "false"}
      className={cn(
        "group/notification relative grid grid-cols-[8px_minmax(0,1fr)] gap-3 border-b border-[var(--emr-border-default)] px-4 py-3 hover:bg-[var(--emr-state-hover)]",
        notification.unread ? "bg-[var(--emr-surface-app)]" : "bg-transparent"
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "mt-1.5 size-2 rounded-full",
          !notification.unread
            ? "bg-transparent"
            : important
              ? "bg-[var(--emr-status-danger-text)]"
              : "bg-[var(--emr-status-info-text)]"
        )}
      />
      <div className="min-w-0 space-y-1">
        <div className="flex min-w-0 items-center justify-between gap-2 text-[11px] leading-4 text-[var(--emr-text-tertiary)]">
          <p className="flex min-w-0 items-center gap-1">
            <span className="shrink-0 font-medium text-[var(--emr-text-secondary)]">
              {notification.workTypeLabel}
            </span>
            {important ? (
              <span className="shrink-0 font-medium text-[var(--emr-status-danger-text)]">중요</span>
            ) : null}
            {notification.archived ? <span className="shrink-0">보관됨</span> : null}
          </p>
          <time className="shrink-0">{notification.issuedAtLabel}</time>
        </div>
        <h3
          className={cn(
            "min-w-0 text-[13px] leading-5",
            notification.unread
              ? "font-semibold text-[var(--emr-text-primary)]"
              : "font-medium text-[var(--emr-text-secondary)]"
          )}
        >
          {notification.title}
        </h3>
        {notification.preview ? (
          <p className="truncate text-[12px] leading-5 text-[var(--emr-text-secondary)]">
            {notification.preview}
          </p>
        ) : null}

        <div className="flex min-w-0 items-center justify-between gap-2 pt-1">
          <Button type="button" size="xs" variant="outline" onClick={() => onOpenSource(notification)}>
            <CdsNavigationExternalLinkIcon data-icon="inline-start" />
            {notification.sourceActionLabel}
          </Button>
          {/* Secondary actions stay out of the way until the row is hovered or focused. */}
          <div className="flex items-center gap-0.5 opacity-0 transition-opacity duration-[var(--motion-fast)] group-hover/notification:opacity-100 group-focus-within/notification:opacity-100 focus-within:opacity-100">
            {notification.unread && !notification.archived ? (
              <EmrIconButton
                type="button"
                aria-label={`${notification.title} 읽음 처리`}
                title="읽음 처리"
                onClick={() => onMarkRead(notification.id)}
              >
                <CheckIcon aria-hidden="true" />
              </EmrIconButton>
            ) : null}
            {notification.archived ? (
              <EmrIconButton
                type="button"
                aria-label={`${notification.title} 보관 해제`}
                title="보관 해제"
                onClick={() => onRestore(notification.id)}
              >
                <CdsFilesBoxIcon aria-hidden="true" />
              </EmrIconButton>
            ) : (
              <EmrIconButton
                type="button"
                aria-label={`${notification.title} 보관`}
                title="보관"
                onClick={() => onArchive(notification.id)}
              >
                <CdsFilesBoxIcon aria-hidden="true" />
              </EmrIconButton>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}

const fallbackReasonLabels: Record<NonNullable<GlobalNotification["source"]["fallback_reason"]>, string> = {
  missing_source: "연결된 업무를 찾을 수 없습니다. 이미 삭제되었거나 옮겨졌을 수 있습니다.",
  closed_encounter: "이미 종료된 접수라 바로 이동할 수 없습니다.",
  permission_unavailable: "지금 권한으로는 이 업무 화면을 열 수 없습니다.",
};

function NotificationFallbackDetail({
  notification,
  onClose,
}: {
  notification: GlobalNotification;
  onClose: () => void;
}) {
  const fallbackReason = notification.source.fallback_reason ?? notification.fallback_reason ?? "missing_source";

  return (
    <section
      data-testid="global-notification-fallback-detail"
      className="border-b border-[var(--emr-border-default)] bg-[var(--emr-surface-raised)] px-4 py-3"
    >
      <div className="flex min-w-0 items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <p className="text-[12px] font-semibold leading-5 text-[var(--emr-text-primary)]">
            원본 업무 화면을 열 수 없습니다
          </p>
          <p className="text-[12px] leading-5 text-[var(--emr-text-secondary)]">
            {fallbackReasonLabels[fallbackReason]}
          </p>
        </div>
        <Button type="button" size="xs" variant="ghost" onClick={onClose}>
          닫기
        </Button>
      </div>
      <div className="mt-2 space-y-1 text-[11px] leading-4 text-[var(--emr-text-tertiary)]">
        <p>{notification.title}</p>
        <p>{notification.detail}</p>
        <p>
          {notification.sourceLabel} · {notification.recipientLabel}
        </p>
      </div>
    </section>
  );
}

export function GlobalNotificationDrawer({
  badgeCount,
  globalUnreadCount,
  globalArchivedCount,
  errorMessage,
  fallbackDetailNotificationId,
  loading = false,
  notifications,
  open,
  onArchiveNotification,
  onCloseFallbackDetail,
  onMarkAllRead,
  onMarkNotificationRead,
  onOpenChange,
  onOpenNotificationSource,
  onRestoreNotification,
  onRetry,
}: GlobalNotificationDrawerProps) {
  const [filter, setFilter] = useState<NotificationFilter>("all");
  const loadedUnreadCount = useMemo(() => resolveNotificationUnreadCount(notifications), [notifications]);
  const unreadCount = globalUnreadCount ?? loadedUnreadCount;
  const archivedCount =
    globalArchivedCount ?? getFilteredNotifications(notifications, "archived").length;
  const filterItems = useMemo(
    () => getFilterItems({ unread: unreadCount, requires_action: badgeCount, archived: archivedCount }),
    [archivedCount, badgeCount, unreadCount]
  );
  const visibleNotifications = useMemo(
    () => getFilteredNotifications(notifications, filter),
    [filter, notifications]
  );
  const fallbackDetailNotification = fallbackDetailNotificationId
    ? notifications.find((notification) => notification.id === fallbackDetailNotificationId)
    : null;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        id="global-notification-drawer"
        side="right"
        showCloseButton={false}
        className="w-[min(100vw,420px)] max-w-[100vw] gap-0 border-[var(--emr-border-strong)] bg-[var(--emr-surface-app)] p-0 sm:max-w-[420px]"
      >
        <SheetHeader className="border-b border-[var(--emr-border-default)] px-4 py-3">
          <div className="flex min-w-0 items-start justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <SheetTitle className="text-[16px] leading-6">알림</SheetTitle>
              <SheetDescription className="sr-only">
                중요 알림 {badgeCount}개 · 안 읽음 {unreadCount}개
              </SheetDescription>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="알림 닫기"
              className="size-7 rounded-[var(--emr-radius-control)]"
              onClick={() => onOpenChange(false)}
            >
              <CloseIcon aria-hidden="true" />
            </Button>
          </div>
        </SheetHeader>

        <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 border-b border-[var(--emr-border-default)] px-4 py-2.5">
          <SegmentedControl size="sm"
            aria-label="알림 필터"
            value={filter}
            items={filterItems}
            className="max-w-full"
            onValueChange={setFilter}
          />
          <Button
            type="button"
            size="xs"
            variant="ghost"
            disabled={unreadCount === 0}
            onClick={onMarkAllRead}
          >
            전체 읽음
          </Button>
        </div>
        {errorMessage ? (
          <div
            data-testid="global-notification-error-state"
            className="flex min-w-0 items-start justify-between gap-3 border-b border-[var(--emr-status-warning-border)] bg-[var(--emr-status-warning-bg)] px-4 py-3 text-[12px] leading-5"
          >
            <p className="min-w-0 text-[var(--emr-status-warning-text)]">{errorMessage}</p>
            {onRetry ? (
              <Button type="button" size="xs" variant="outline" onClick={onRetry}>
                다시 시도
              </Button>
            ) : null}
          </div>
        ) : null}
        {fallbackDetailNotification ? (
          <NotificationFallbackDetail
            notification={fallbackDetailNotification}
            onClose={onCloseFallbackDetail}
          />
        ) : null}

        <ScrollArea className="min-h-0 flex-1">
          <div data-testid="global-notification-drawer-list">
            {loading && notifications.length === 0 ? <NotificationInitialLoading /> : null}
            {visibleNotifications.map((notification) => (
              <NotificationRow
                key={notification.id}
                notification={notification}
                onArchive={onArchiveNotification}
                onMarkRead={onMarkNotificationRead}
                onOpenSource={onOpenNotificationSource}
                onRestore={onRestoreNotification}
              />
            ))}
            {!loading && visibleNotifications.length === 0 ? (
              <p className="px-4 py-8 text-center text-[12px] leading-5 text-[var(--emr-text-tertiary)]">
                표시할 알림이 없습니다.
              </p>
            ) : null}
          </div>
        </ScrollArea>
      </SheetContent>
    </Sheet>
  );
}

export function NotificationInitialLoading() {
  const notification: GlobalNotification = { id: "synthetic-loading", event_key: "order_assigned", dedupe_key: "synthetic", domain: "chart", priority: "normal", toast_policy: "drawer_only", sourceActionLabel: "확인", workTypeLabel: "업무", title: "가상 업무 알림", preview: "가상 알림 내용입니다.", detail: "", sourceLabel: "진료", recipientLabel: "가상 담당자", recipient: { kind: "user", id: "synthetic", label: "가상 담당자" }, source: { kind: "fallback_detail" }, issuedAtLabel: "00:00", created_at: "2026-01-01T00:00:00Z", updated_at: "2026-01-01T00:00:00Z", read_state_key: "clair.notifications.v0.read", archive_state_key: "clair.notifications.v0.archive", unread: true, archived: false, requires_action: false, badge_count: false };
  return <EmrMeasuredLoading label="알림을 불러오는 중입니다." testId="global-notification-loading-state">{[0, 1, 2].map(index => <NotificationRow key={index} notification={{ ...notification, id: `synthetic-loading-${index}` }} onArchive={() => {}} onMarkRead={() => {}} onOpenSource={() => {}} onRestore={() => {}} />)}</EmrMeasuredLoading>;
}
