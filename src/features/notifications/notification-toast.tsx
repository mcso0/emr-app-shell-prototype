"use client";

import { Button } from "@/components/clinical/button";
import { EmrIconButton } from "@/components/emr/icon-button";
import {
  CircleCheckIcon,
  CloseIcon,
  InfoIcon,
  WarningIcon,
} from "@/components/icons";
import { CdsNavigationExternalLinkIcon } from "@/components/cds-icons/navigation";
import { cn } from "@/lib/utils";
import type { GlobalNotification } from "@/features/notifications/mock-notifications";
import {
  canArchiveNotificationFromToast,
  resolveNotificationToastVariant,
  type NotificationToastVariant,
} from "@/features/notifications/notification-toast-rules";

export {
  isViewingNotificationSource,
  createNotificationToastStackState,
  dismissNotificationToast,
  enqueueNotificationToast,
  NOTIFICATION_TOAST_MAX_VISIBLE,
  resolveNotificationToastVariant,
  type NotificationToastStackResult,
  type NotificationToastStackState,
  type NotificationToastVariant,
} from "@/features/notifications/notification-toast-rules";

const statusIconClasses: Record<NotificationToastVariant, string> = {
  urgent: "text-[var(--emr-status-danger-text)]",
  high: "text-[var(--emr-status-warning-text)]",
  warning: "text-[var(--emr-status-warning-text)]",
  info: "text-[var(--emr-status-info-text)]",
  success: "text-[var(--emr-status-success-text)]",
};

function NotificationToastStatusIcon({ variant }: { variant: NotificationToastVariant }) {
  const className = cn("size-4", statusIconClasses[variant]);

  if (variant === "urgent" || variant === "high" || variant === "warning") {
    return <WarningIcon className={className} aria-hidden="true" />;
  }

  if (variant === "success") {
    return <CircleCheckIcon className={className} aria-hidden="true" />;
  }

  return <InfoIcon className={className} aria-hidden="true" />;
}

/**
 * Bottom-left notification toast (#5, 12/16). One line of context, the title, the
 * order name, and at most one action. The source action is hidden while the user
 * is already on that document, and dismissing uses the close icon in the corner.
 */
export function NotificationToastCard({
  archivePending = false,
  notification,
  sourceActive = false,
  onArchive,
  onDismiss,
  onOpenSource,
}: {
  archivePending?: boolean;
  notification: GlobalNotification;
  /** The user is already viewing the notification's source document. */
  sourceActive?: boolean;
  onArchive?: (notification: GlobalNotification) => void;
  onDismiss?: (notificationId: string) => void;
  onOpenSource?: (notification: GlobalNotification) => void;
}) {
  const variant = resolveNotificationToastVariant(notification);
  const showSourceAction = Boolean(notification.source.route) && !sourceActive;
  const showArchiveAction = canArchiveNotificationFromToast(notification);

  return (
    <article
      role="status"
      data-testid={`global-notification-toast-${notification.id}`}
      data-toast-variant={variant}
      data-source-active={sourceActive ? "true" : "false"}
      className="relative grid w-full grid-cols-[16px_minmax(0,1fr)] gap-x-2.5 rounded-[var(--emr-radius-panel)] border border-[var(--emr-border-default)] bg-[var(--emr-surface-panel)] py-3 pl-3 pr-9 text-[var(--emr-text-primary)] shadow-[var(--clair-shadow-md)]"
    >
      <span className="flex h-5 items-center">
        <NotificationToastStatusIcon variant={variant} />
      </span>
      <div className="min-w-0 space-y-1">
        <p className="flex min-w-0 items-center gap-1 text-[11px] leading-4 text-[var(--emr-text-tertiary)]">
          <span className="truncate font-medium text-[var(--emr-text-secondary)]">{notification.workTypeLabel}</span>
          <span aria-hidden="true">·</span>
          <time className="shrink-0">{notification.issuedAtLabel}</time>
        </p>
        <h3 className="min-w-0 text-[13px] font-semibold leading-5">{notification.title}</h3>
        {notification.preview ? (
          <p className="truncate text-[12px] leading-5 text-[var(--emr-text-secondary)]">
            {notification.preview}
          </p>
        ) : null}
        {showSourceAction || showArchiveAction ? (
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            {showSourceAction ? (
              <Button
                type="button"
                size="xs"
                variant="outline"
                onClick={() => onOpenSource?.(notification)}
              >
                <CdsNavigationExternalLinkIcon data-icon="inline-start" />
                {notification.sourceActionLabel}
              </Button>
            ) : null}
            {showArchiveAction ? (
              <Button
                pending={archivePending}
                type="button"
                size="xs"
                variant="ghost"
                disabled={archivePending}
                onClick={() => onArchive?.(notification)}
              >
                {archivePending ? "처리 중" : "이 알림 다시 보지 않기"}
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>
      <EmrIconButton
        type="button"
        aria-label="닫기"
        title="닫기"
        className="absolute right-2 top-2"
        onClick={() => onDismiss?.(notification.id)}
      >
        <CloseIcon aria-hidden="true" />
      </EmrIconButton>
    </article>
  );
}
