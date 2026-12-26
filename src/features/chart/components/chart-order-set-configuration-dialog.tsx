"use client";

import { useId, useState } from "react";
import { Button } from "@/components/clinical/button";
import { Input } from "@/components/clinical/input";
import { EmrDialogShell } from "@/components/emr/dialog-shell";
import { EmrInlineAlert } from "@/components/emr/inline-alert";
import { EmrTableCheckbox } from "@/components/emr/table-checkbox";
import { ChevronDownIcon } from "@/components/icons";
import { Dialog } from "@/components/ui/dialog";
import type {
  ChartOrderSetPreview,
  ChartOrderSetPreviewItem,
  ChartOrderSetSelectionIntent,
} from "@/features/hospital-admin/server-order-catalog-core";
import { cn } from "@/lib/utils";
import { getChartOrderSetPreviewItemName } from "../chart-order-duplicates";
import { ChartOrderDuplicateDialog, type ChartOrderExistingEntry } from "./chart-order-duplicate-dialog";

/** From this many items a set shows two columns, and starts closed next to other sets. */
const LONG_SET_ITEM_COUNT = 9;

/** One set picked for the chart, with its composition as the server previews it. */
export type ChartOrderSetConfigurationEntry = {
  /** Unique in the dialog, also when the same set is picked twice. */
  key: string;
  displayName: string;
  /** The price depends on a value the user types, so the preview waits for it. */
  isRangePrice: boolean;
  rangeBasis?: string | null;
  rangeInput: string;
  preview: ChartOrderSetPreview | null;
  /** English product name by catalog item id. */
  englishNames?: Record<string, string>;
  loading: boolean;
  error?: string;
};

export type ChartOrderSetConfigurationSelection = {
  key: string;
  intent: ChartOrderSetSelectionIntent;
  /** Catalog ids of the checked items. */
  selectedCatalogItemIds: string[];
};

type ItemState = { selected: boolean; quantity: string };
type SetState = { preview: ChartOrderSetPreview; items: Record<string, ItemState> };

function getSpeciesExcludedLabel(item: ChartOrderSetPreviewItem) {
  if (item.speciesCompatible !== false) return undefined;
  const species = item.appliedSnapshot?.targetSpecies;
  const list = Array.isArray(species) ? species : [];
  const label =
    list.length === 1 && list[0] === "cat"
      ? "고양이 전용 제품"
      : list.length === 1 && list[0] === "dog"
        ? "개 전용 제품"
        : "환자 종에 맞지 않는 제품";
  return `${label} · 이 환자에게는 제외됩니다`;
}

function createSetState(preview: ChartOrderSetPreview): SetState {
  return {
    preview,
    items: Object.fromEntries(
      preview.items.map((item) => [item.revisionItemId, { selected: item.selected, quantity: String(item.quantity) }]),
    ),
  };
}

const isValidQuantity = (value: string) => Number.isFinite(Number(value)) && Number(value) > 0;
const hasRangeValue = (value: string) => value.trim() !== "" && Number.isFinite(Number(value));

/**
 * Every set picked in one go, on one screen: check the items of each set, then add all sets at once.
 * Nothing reaches the chart before the primary action, so an earlier set can still be changed.
 */
export function ChartOrderSetConfigurationDialog({
  applying,
  entries,
  findMemberDuplicates,
  onApply,
  onOpenChange,
  onPreview,
  onRangeInputChange,
  onReturnFocus,
  open,
}: {
  applying: boolean;
  entries: ChartOrderSetConfigurationEntry[];
  /** Orders already in the chart, or in another picked set, that the checked items repeat. */
  findMemberDuplicates?: (selections: ChartOrderSetConfigurationSelection[]) => ChartOrderExistingEntry[];
  onApply: (selections: ChartOrderSetConfigurationSelection[]) => void;
  onOpenChange: (open: boolean) => void;
  onPreview: (key: string, rangeInput?: number) => void;
  onRangeInputChange: (key: string, value: string) => void;
  onReturnFocus?: () => HTMLElement | false;
  open: boolean;
}) {
  const [states, setStates] = useState<Record<string, SetState>>({});
  const [toggled, setToggled] = useState<Record<string, boolean>>({});
  const [duplicates, setDuplicates] = useState<{
    entries: ChartOrderExistingEntry[];
    selections: ChartOrderSetConfigurationSelection[];
  } | null>(null);
  const headingId = useId();

  // The checkboxes always show the preview they belong to: a new preview resets that set only.
  const stateOf = (entry: ChartOrderSetConfigurationEntry) => {
    if (!entry.preview) return undefined;
    const state = states[entry.key];
    return state?.preview === entry.preview ? state : createSetState(entry.preview);
  };
  const updateItem = (entry: ChartOrderSetConfigurationEntry, revisionItemId: string, change: Partial<ItemState>) =>
    setStates((current) => {
      if (!entry.preview) return current;
      const saved = current[entry.key];
      const state = saved?.preview === entry.preview ? saved : createSetState(entry.preview);
      return {
        ...current,
        [entry.key]: {
          ...state,
          items: { ...state.items, [revisionItemId]: { ...state.items[revisionItemId], ...change } },
        },
      };
    });

  const multiple = entries.length > 1;
  const sets = entries.map((entry) => {
    const state = stateOf(entry);
    const items = (entry.preview?.items ?? []).map((item) => ({
      item,
      ...(state?.items[item.revisionItemId] ?? { selected: item.selected, quantity: String(item.quantity) }),
      name: getChartOrderSetPreviewItemName(item),
      excludedLabel: getSpeciesExcludedLabel(item),
    }));
    const selectable = items.filter((item) => !item.excludedLabel);
    return { entry, items, selectable, selectedCount: selectable.filter((item) => item.selected).length };
  });
  type SetView = (typeof sets)[number];

  const chosen = sets.filter((set) => set.entry.preview && set.selectedCount > 0);
  const waiting = sets.some(
    ({ entry }) =>
      entry.loading || (entry.isRangePrice && (entry.preview ? !hasRangeValue(entry.rangeInput) : !entry.error)),
  );
  const hasInvalidQuantity = chosen.some(({ items }) => items.some((item) => !isValidQuantity(item.quantity)));
  const allLoaded = sets.every(({ entry }) => entry.preview);
  const hasOptionalItems = sets.some(({ items }) => items.some(({ item }) => !item.defaultSelected));
  const disabled = applying || waiting || chosen.length === 0 || hasInvalidQuantity;

  const submit = () => {
    const selections = chosen.map(({ entry, items }) => ({
      key: entry.key,
      intent: {
        items: items.map(({ item, quantity, selected }) => ({
          revisionItemId: item.revisionItemId,
          selected,
          quantity: Number(quantity),
        })),
        ...(entry.isRangePrice ? { rangeInput: Number(entry.rangeInput) } : {}),
      } satisfies ChartOrderSetSelectionIntent,
      selectedCatalogItemIds: items.filter((item) => item.selected).map(({ item }) => item.workspaceCatalogItemId),
    }));
    const found = findMemberDuplicates?.(selections) ?? [];
    if (found.length) setDuplicates({ entries: found, selections });
    else onApply(selections);
  };

  const renderItem = ({ entry }: SetView, view: SetView["items"][number], twoColumns: boolean) => {
    const { item, excludedLabel, name, quantity, selected } = view;
    const quantityEditable = item.quantitySource !== "fixed_one" && !excludedLabel;
    const secondaryName = entry.englishNames?.[item.workspaceCatalogItemId];
    return (
      <li
        key={item.revisionItemId}
        className={cn(
          "relative flex items-center gap-3 px-4 transition-colors",
          !excludedLabel && "hover:bg-[var(--emr-state-hover)]",
          // Short, light lines separate items; the group title bars separate groups.
          !twoColumns &&
            "before:absolute before:left-11 before:right-4 before:top-0 before:h-px before:bg-[var(--emr-border-default)] first:before:hidden",
        )}
      >
        <label
          className={cn(
            "flex min-w-0 flex-1 items-center gap-3",
            twoColumns ? "py-1.5" : "py-2.5",
            excludedLabel ? "cursor-not-allowed" : "cursor-pointer",
          )}
        >
          <EmrTableCheckbox
            aria-label={`${name} 구성 선택`}
            checked={selected}
            disabled={applying || entry.loading || Boolean(excludedLabel)}
            onCheckedChange={(checked) => updateItem(entry, item.revisionItemId, { selected: Boolean(checked) })}
          />
          <span className="min-w-0 flex-1 break-words">
            <span className="block text-sm font-medium leading-5 text-[var(--emr-text-primary)]">{name}</span>
            {secondaryName ? (
              <span className="block text-xs leading-4 text-[var(--emr-text-tertiary)]">{secondaryName}</span>
            ) : null}
            {excludedLabel ? (
              <span className="block text-xs leading-4 text-[var(--emr-text-tertiary)]">{excludedLabel}</span>
            ) : null}
          </span>
        </label>
        {quantityEditable ? (
          <Input
            aria-label={`${name} 구성 수량`}
            aria-invalid={!isValidQuantity(quantity) || undefined}
            className="w-20 shrink-0"
            disabled={applying || entry.loading}
            inputMode="decimal"
            min="0.001"
            step="0.001"
            value={quantity}
            onChange={(event) => updateItem(entry, item.revisionItemId, { quantity: event.target.value })}
          />
        ) : null}
      </li>
    );
  };

  const renderGroup = (set: SetView, items: SetView["items"], label?: string) => {
    if (!items.length) return null;
    const twoColumns = set.items.length >= LONG_SET_ITEM_COUNT;
    return (
      <div className="border-t border-[var(--emr-border-default)]">
        {label ? (
          <h4 className="border-b border-[var(--emr-border-default)] bg-[var(--emr-surface-muted)] px-4 py-1.5 text-xs font-semibold leading-4 text-[var(--emr-text-secondary)]">
            {label}
          </h4>
        ) : null}
        <ul
          aria-label={`${set.entry.displayName} ${label ?? "항목"}`}
          className={cn(twoColumns && "grid grid-flow-col grid-cols-2 py-1.5")}
          style={twoColumns ? { gridTemplateRows: `repeat(${Math.ceil(items.length / 2)}, auto)` } : undefined}
        >
          {items.map((item) => renderItem(set, item, twoColumns))}
        </ul>
      </div>
    );
  };

  const renderSet = (set: SetView, index: number) => {
    const { entry, items, selectable, selectedCount } = set;
    const expanded =
      !multiple || (toggled[entry.key] ?? items.length < LONG_SET_ITEM_COUNT);
    const optional = items.filter(({ item }) => !item.defaultSelected);
    const contentId = `${headingId}-content-${index}`;
    const previewButton = (label: string) => (
      <Button
        disabled={entry.isRangePrice && !hasRangeValue(entry.rangeInput)}
        onClick={() => onPreview(entry.key, entry.isRangePrice ? Number(entry.rangeInput) : undefined)}
        size="sm"
        variant="outline"
      >
        {label}
      </Button>
    );
    return (
      <section
        key={entry.key}
        aria-labelledby={`${headingId}-${index}`}
        className="overflow-hidden rounded-[var(--emr-radius-control)] border border-[var(--emr-border-default)]"
        data-testid="chart-order-set-configuration"
      >
        <div className={cn("flex min-h-11 items-center gap-3 py-2 pl-4", multiple ? "pr-2" : "pr-4")}>
          <h3
            id={`${headingId}-${index}`}
            className="min-w-0 flex-1 break-keep text-sm font-semibold leading-5 text-[var(--emr-text-primary)] [overflow-wrap:anywhere]"
          >
            {entry.displayName}
          </h3>
          {entry.preview ? (
            <span className="shrink-0 text-xs leading-4 tabular-nums text-[var(--emr-text-tertiary)]">
              {selectedCount}/{selectable.length} 선택됨
            </span>
          ) : null}
          {multiple && (entry.preview || entry.isRangePrice) ? (
            <Button
              aria-controls={contentId}
              aria-expanded={expanded}
              aria-label={`${entry.displayName} 항목 ${expanded ? "접기" : "펼치기"}`}
              className="aria-expanded:not-hover:bg-transparent"
              onClick={() => setToggled((current) => ({ ...current, [entry.key]: !expanded }))}
              size="icon-sm"
              variant="ghost"
            >
              <ChevronDownIcon className={cn("size-4 transition-transform", expanded && "rotate-180")} />
            </Button>
          ) : null}
        </div>
        <div id={contentId} hidden={!expanded}>
          {entry.isRangePrice ? (
            <label className="grid gap-1 border-t border-[var(--emr-border-default)] px-4 py-3 emr-text-metadata">
              <span className="font-medium">가격 범위 입력</span>
              <Input
                aria-label={`${entry.displayName} 가격 범위 입력`}
                disabled={applying}
                inputMode="decimal"
                min="0"
                step="0.001"
                value={entry.rangeInput}
                onChange={(event) => onRangeInputChange(entry.key, event.target.value)}
                placeholder={entry.rangeBasis === "patient_weight_kg" ? "환자 체중(kg)" : "범위 값"}
              />
              <span className="text-[var(--emr-text-tertiary)]">
                {entry.rangeBasis === "patient_weight_kg"
                  ? "환자 체중(kg)을 입력해 주세요."
                  : "적용할 수치 범위를 입력해 주세요."}
              </span>
            </label>
          ) : null}
          {optional.length ? (
            <>
              {renderGroup(set, items.filter(({ item }) => item.defaultSelected), "기본 항목")}
              {renderGroup(set, optional, "추가 항목")}
            </>
          ) : (
            renderGroup(set, items)
          )}
        </div>
        {entry.error ? (
          <div className="border-t border-[var(--emr-border-default)] p-3">
            <EmrInlineAlert
              severity="error"
              title={entry.preview ? "세트를 추가할 수 없습니다" : "세트 구성을 불러오지 못했습니다"}
              action={entry.preview ? undefined : previewButton("다시 불러오기")}
            >
              {entry.error}
              {!entry.preview && multiple ? " 불러오지 못한 세트는 제외하고 추가합니다." : null}
            </EmrInlineAlert>
          </div>
        ) : !entry.preview ? (
          <div className="flex min-h-11 items-center justify-between gap-3 border-t border-[var(--emr-border-default)] px-4 py-2 emr-text-metadata text-[var(--emr-text-tertiary)]">
            <span>
              {entry.isRangePrice && !entry.loading
                ? "값을 입력한 뒤 구성을 불러와 주세요."
                : "세트 구성을 불러오는 중입니다."}
            </span>
            {entry.isRangePrice && !entry.loading ? previewButton("구성 불러오기") : null}
          </div>
        ) : null}
      </section>
    );
  };

  const duplicateCount = duplicates?.entries.length ?? 0;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <EmrDialogShell
        variant="form"
        finalFocus={onReturnFocus}
        closeAriaLabel="세트 구성 선택 닫기"
        title={
          <>
            세트 구성 선택{" "}
            {multiple ? (
              <span className="ml-1 text-sm font-medium text-[var(--emr-text-tertiary)]">세트 {entries.length}개</span>
            ) : null}
          </>
        }
        description={
          hasOptionalItems
            ? "기본 항목은 체크되어 있고, 추가 항목은 필요하면 체크해 넣을 수 있습니다."
            : "차트에 추가할 항목을 선택해 주세요."
        }
        footerMeta={
          allLoaded && chosen.length === 0 ? (
            <span data-testid="chart-order-set-empty-selection">항목을 1개 이상 선택해 주세요.</span>
          ) : undefined
        }
        secondaryAction={
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            취소
          </Button>
        }
        primaryAction={
          <Button disabled={disabled} pending={applying} onClick={submit}>
            {multiple && chosen.length ? `세트 ${chosen.length}개 추가` : "세트 추가"}
          </Button>
        }
      >
        <div className="grid gap-3">{sets.map(renderSet)}</div>
        {/* Mounted only while asking, so the closed nested dialog never touches this dialog's focus return. */}
        {duplicates ? (
          <ChartOrderDuplicateDialog
            open
            title="이미 추가된 오더가 세트에 있습니다"
            description={`체크한 항목과 겹치는 오더가 ${duplicateCount}건 있습니다. 같이 내리려면 ‘한 번 더 추가’, 빼려면 ‘취소’ 후 체크를 해제해 주세요.`}
            entries={duplicates.entries}
            onAddAgain={() => {
              const { selections } = duplicates;
              setDuplicates(null);
              onApply(selections);
            }}
            onCancel={() => setDuplicates(null)}
          />
        ) : null}
      </EmrDialogShell>
    </Dialog>
  );
}
