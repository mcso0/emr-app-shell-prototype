"use client";

import { createContext, useContext, useId, useRef } from "react";
import { CdsNavigationChevronDownIcon } from "@/components/cds-icons/navigation";
import { Button } from "@/components/clinical/button";
import { EmrSidePanelStateIcon } from "@/components/emr/side-panel-state-icon";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import {
  getChartOrderWorkPresentation,
  type ChartOrderConfirmationState,
  type ChartOrderPresentationRow,
} from "../chart-order-table-presentation";

const labels = { ready: "미확정", invalid: "미입력", confirmed: "확정" };
const tones = {
  ready: "bg-[var(--clair-color-atomic-gray-50)] text-[var(--clair-color-atomic-gray-600)] shadow-[inset_0_0_0_var(--clair-border-width-default)_var(--clair-color-atomic-gray-100)]",
  invalid: "bg-[var(--clair-color-atomic-orange-50)] text-[var(--clair-color-atomic-orange-600)] shadow-[inset_0_0_0_var(--clair-border-width-default)_var(--clair-color-atomic-orange-100)]",
  confirmed: "bg-[var(--clair-color-atomic-green-50)] text-[var(--clair-color-atomic-green-600)] shadow-[inset_0_0_0_var(--clair-border-width-default)_var(--clair-color-atomic-green-100)]",
};

export function ChartOrderConfirmationBadge({ state, onOpenDetail, disabled = false, issueDescription }: {
  state: ChartOrderConfirmationState;
  onOpenDetail: () => void;
  disabled?: boolean;
  issueDescription?: string;
}) {
  const className = cn("inline-flex h-[22px] items-center justify-center whitespace-nowrap rounded-[var(--clair-radius-atomic-6)] px-2 py-[3px] emr-text-status font-medium", tones[state]);
  return state === "invalid" ? (
    <button type="button" className={cn(className, "focus-visible:outline-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50")}
      data-row-interactive="true" disabled={disabled} onClick={onOpenDetail}
      title={issueDescription ? `${issueDescription} 상세에서 확인해 주세요.` : undefined}>
      {labels[state]}
    </button>
  ) : <span className={className}>{labels[state]}</span>;
}

export type ChartOrderWorkStatusMenuItem = {
  key: string;
  label: string;
  disabled?: boolean;
  /** Starts a new group: a separator is drawn above the item. */
  separatorBefore?: boolean;
  variant?: "default" | "destructive";
  /** `trigger` is the status button, so a dialog opened from the item can return focus to it. */
  onSelect: (trigger: HTMLElement) => void;
};

export type ChartOrderWorkStatusMenu = {
  orderName: string;
  items: ChartOrderWorkStatusMenuItem[];
};

/**
 * Lets the order table supply the shortcut menu of each order without rebuilding its columns.
 * The function returns `undefined` for an order that has no shortcut.
 */
export const ChartOrderWorkStatusMenuContext = createContext<((orderId: string) => ChartOrderWorkStatusMenu | undefined) | null>(null);

/**
 * The work status of a confirmed order. With a shortcut menu (the `menu` prop or the context)
 * the status is a ghost menu button; without one it is plain text.
 */
export function ChartOrderWorkStatus({ row, menu: menuProp }: {
  row: ChartOrderPresentationRow;
  menu?: ChartOrderWorkStatusMenu;
}) {
  const tooltipId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const getMenu = useContext(ChartOrderWorkStatusMenuContext);
  const state = getChartOrderWorkPresentation(row);
  if (state.unconfirmed) {
    return <Tooltip>
      <TooltipTrigger render={<span tabIndex={0} className="inline-flex items-center text-[var(--clair-color-atomic-neutral-400)]" aria-label="확정 후 업무 상태가 표시됩니다" aria-describedby={tooltipId} data-emr-order-work-status="unconfirmed" />}>
        <span aria-hidden="true" className="ml-0.5">-</span>
      </TooltipTrigger>
      <TooltipContent id={tooltipId} role="tooltip">확정 후 업무 상태가 표시됩니다</TooltipContent>
    </Tooltip>;
  }
  if (state.label === "-" && state.icon === null) {
    return <span className="inline-flex items-center text-[var(--clair-color-atomic-neutral-400)]" data-emr-order-work-status="empty">-</span>;
  }
  const menu = menuProp ?? getMenu?.(row.order.id);
  if (menu && menu.items.length > 0) {
    return <DropdownMenu>
      <DropdownMenuTrigger
        render={<Button ref={triggerRef} type="button" variant="ghost" size="xs"
          className="-mx-1 px-1 emr-text-status font-normal text-[var(--clair-color-atomic-neutral-900)] data-popup-open:bg-state-hover"
          aria-label={`${menu.orderName} 업무 상태 ${state.label}, 바로가기 메뉴`}
          data-emr-order-work-status="confirmed" data-instruction-order-id={row.order.id} data-row-interactive="true" />}
        onClick={event => event.stopPropagation()}
        onKeyDown={event => event.stopPropagation()}
      >
        {state.icon ? <EmrSidePanelStateIcon state={state.icon} aria-hidden="true" /> : null}
        {state.label}
        <CdsNavigationChevronDownIcon data-icon="inline-end" aria-hidden="true" className="text-[var(--emr-text-tertiary)]" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-40">
        {menu.items.map((item, index) => <div key={item.key}>
          {item.separatorBefore && index > 0 ? <DropdownMenuSeparator /> : null}
          <DropdownMenuItem className="h-8 cursor-pointer justify-start px-2.5 py-1.5" disabled={item.disabled} variant={item.variant}
            onClick={event => {
              event.stopPropagation();
              if (triggerRef.current) item.onSelect(triggerRef.current);
            }}>
            <span className="w-full truncate emr-text-dense font-medium">{item.label}</span>
          </DropdownMenuItem>
        </div>)}
      </DropdownMenuContent>
    </DropdownMenu>;
  }
  return <span className="inline-flex items-center gap-1 whitespace-nowrap emr-text-status text-[var(--clair-color-atomic-neutral-900)]" data-emr-order-work-status="confirmed">
    {state.icon ? <EmrSidePanelStateIcon state={state.icon} aria-hidden="true" /> : null}
    {state.label}
  </span>;
}
