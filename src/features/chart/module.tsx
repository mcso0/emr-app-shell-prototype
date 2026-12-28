"use client";

import { Toggle, ToggleGroup } from "@ui-sdk/react/toggle";

import { usePageReadiness } from "@/components/emr/page-loading-boundary";
import { supportsConfirmedOrderEdit, type ConfirmedOrderContext } from "./confirmed-order-edit-contract";
import { ConfirmedOrderEditDialog } from "@/features/chart/components/confirmed-order-edit-dialog";
import { formatDispenseRequestQuantity, updateDispensingPrescriptionWithUnits, getDispenseRequestCourseQuantity, getDispenseRequestDisplayPrecision } from "@/features/chart/dispense-request-quantity";
import { canonicalDispensingUnit } from "./dispensing-unit-conversion";
import { OverallInstructionsEditor } from "./overall-instructions-editor";
import { useTaskInstructionReview } from "@/features/fulfillment/use-task-instruction-review";
import { TaskInstructionReview } from "@/features/fulfillment/components/task-instruction-review";

import { resolveChartOrderRequester } from "./order-requester";

import { ChartInstructionDialog } from "./components/chart-instruction-dialog";
import { useModuleSidePanel, useModuleSidePanelRouter, useModuleSidePanelSearchParams } from "@/components/emr/module-side-panel-context";

import { getFreshChartOrderCatalog, loadCachedChartOrderCatalog } from "./chart-order-catalog-client";
import { classifyChartOrderSaveFailure } from "@/features/chart/chart-order-save-failure-decision";
import { isChartOrderDraftRowInRootIds, prepareChartOrderDraftRowsForPersistence, remapChartOrderIdSet } from "@/features/chart/chart-order-draft-identity";
import panelFeedbackStyles from "./chart-panel-feedback.module.css";
import historyStyles from "./chart-history.module.css";
import historyLayoutStyles from "@/components/emr/history-aside-layout.module.css";
import { coalescePendingRefresh, subscribeVisibleRefresh } from "@/lib/visible-refresh";
import orderScrollStyles from "./chart-order-scroll.module.css";

import { CdsAlertsLoaderIcon } from "@/components/cds-icons/alerts-and-status";
import { useChartOrderQuickAddLayout } from "./use-chart-order-quick-add-layout";
import { useToolbarOverflow } from "./use-toolbar-overflow";

import { readPersistedOrderDefaults } from "@/features/hospital-admin/persisted-order-defaults";
import { LabResultProfileSelection } from "@/features/lab-imaging/components/result-profile-selection";
import { isChartActualType, type ChartActualRecords } from "./chart-actual-contract";
import { buildChartActualRecords, ChartActualConfirmation, type ChartActualDraft, type ChartActualConfirmationRow } from "./chart-actual-confirmation";
import { ChartActualHistory } from "./chart-actual-history";
import { ChartRoutedExecutionActions } from "./chart-routed-execution-actions";
import { InpatientLocationPicker } from "@/features/inpatient/inpatient-location-picker";
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import {
  getCoreRowModel,
  useReactTable,
  type CellContext,
  type ColumnDef,
  type ColumnOrderState,
  type ColumnPinningState,
  type HeaderContext,
  type RowSelectionState,
  type SortingState,
  type Updater,
} from "@tanstack/react-table";
import { useVirtualizer } from "@tanstack/react-virtual";
import {
  memo,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type Dispatch,
  type KeyboardEvent,
  type PointerEvent,
  type ReactElement,
  type ReactNode,
  type SetStateAction,
} from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { applyConfirmedOrderSavedTaskStatus, getConfirmedOrderSaveNotice } from "./confirmed-order-save-notice";
import {
  CdsActionsCheckCircleIcon,
  CdsActionsCheckIcon,
  CdsActionsRefreshCcwIcon,
  CdsActionsRotateCcwIcon,
  CdsActionsTrash2Icon,
  CdsActionsListFilterIcon,
  CdsActionsPlusIcon,
  CdsActionsSearchIcon,
  CdsActionsXIcon,
} from "@/components/cds-icons/actions-and-controls";
import {
  CdsNavigationChevronDownIcon,
  CdsNavigationChevronUpIcon,
  CdsNavigationSidebarIcon,
} from "@/components/cds-icons/navigation";
import { Toggle as ClinicalToggle } from "@/components/clinical/toggle";
import {
  CdsFilesCalendarIcon,
  CdsFilesMoreHorizontalIcon,
} from "@/components/cds-icons/files-and-layout";
import { CdsContentEdit2Icon } from "@/components/cds-icons/content-and-editor";
import { EmrAssigneeCell, EmrAssigneeIdentity } from "@/components/emr/assignee-picker";
import {
  EmrContentAsideHeader,
  EmrContentAsidePanel,
} from "@/components/emr/content-aside-panel";
import {
  EmrContentHistoryGroup,
  EmrContentHistoryItem,
} from "@/components/emr/content-history-list";
import { EmrConfirmDialogContent } from "@/components/emr/confirm-dialog-content";
import { EmrDataTable } from "@/components/emr/emr-data-table";
import { ChartOrderConfirmationBadge, ChartOrderWorkStatus, ChartOrderWorkStatusMenuContext, type ChartOrderWorkStatusMenu, type ChartOrderWorkStatusMenuItem } from "./components/chart-order-status";
import { getChartWorkScreenQueueType, type ChartInstructionTarget } from "./components/chart-work-screen-navigation";
import { chartOrderConfirmationRank, formatPlanOrderTableUnit, getChartOrderConfirmationState, getChartOrderProjectedLineTotal, getChartOrderWorkPresentation, isChartOrderPresentationConfirmed, sortChartOrderGroups } from "./chart-order-table-presentation";
import { EmrIconButton } from "@/components/emr/icon-button";
import { EmrPopoverShell } from "@/components/emr/popover-shell";
import { EmrDialogShell } from "@/components/emr/dialog-shell";
import { EmrEmptyState } from "@/components/emr/empty-state";
import { EmrHistoryFilterPopover, EmrHistorySearch, EmrHistorySortButton, useHistorySearch } from "@/components/emr/history-controls";
import { Field, FieldGroup, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { compareHistoryDates, emptyHistoryDateRange, matchesHistoryDate, matchesHistoryQuery, type HistoryDateRange, type HistorySortDirection } from "@/lib/history-controls";
import { EmrInlineAlert, type EmrInlineAlertProps } from "@/components/emr/inline-alert";
import { EmrInstructionHistoryToggle } from "@/components/emr/instruction-header-stack";
import { EmrMainContentHeader } from "@/components/emr/main-content-header";
import { EmrListHeaderIconButton } from "@/components/emr/subpanel";
import { EmrOrderQueueSidePanel } from "@/components/emr/order-queue-side-panel";
import { EmrTableCheckbox } from "@/components/emr/table-checkbox";
import { EmrTableDensitySelector } from "@/components/emr/table-density-selector";
import {
  EmrTableCellText,
  EmrTableEmptyValue,
  EmrTableFeedbackSurface,
} from "@/components/emr/table-primitives";
import {
  getTaskQueueEventKindFromStatus,
  type EmrTaskQueueCardItem,
} from "@/components/emr/task-queue-card";
import {
  EmrRowActionMenu,
  type EmrRowActionMenuItem,
} from "@/components/emr/row-action-menu";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/clinical/checkbox";
import { Button } from "@/components/clinical/button";
import { ButtonGroup, ButtonGroupSeparator } from "@/components/clinical/button-group";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { CdsUtilitiesSortIcon } from "@/components/cds-icons/utilities-and-misc";
import { Input } from "@/components/clinical/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/clinical/skeleton";
import { SegmentedControl } from "@/components/clinical/segmented-control";
import { useDocumentWidthPreference } from "@/shell/use-document-width-preference";
import { Switch } from "@/components/clinical/switch";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  BuildingIcon,
  ClockIcon,
  StethoscopeIcon,
  UsersIcon,
} from "@/components/icons";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/clinical/separator";
import { Textarea } from "@/components/clinical/textarea";
import { TableCell, TableRow } from "@/components/ui/table";
import {
  createChartEncounterBundleFromLiveHandoff,
  getChartEncounter,
  getChartHistoryRows,
  getChartInvoiceLineByOrderId,
  getChartOrderGroups,
  getChartQueueItems,
  getChartQueueStatuses,
  getChartQueueStatusId,
  isChartQueueEncounterCompleted,
  getChartStaffName,
  type ChartEncounterBundle,
  type ChartHistoryRow,
  type ChartOrderGroup,
} from "@/features/chart/data";
import { useWorkspaceConsultationRooms } from "@/features/chart/use-workspace-consultation-rooms";
import { ChartDiagnosisHistoryItem } from "@/features/chart/components/chart-diagnosis-history-item";
import { ChartPreconsultationContextPanel, loadChartPreconsultationContext } from "@/features/chart/preconsultation-context-panel";
import {
  readChartLiveEncounterHandoff,
  saveChartLiveEncounterHandoff,
  saveChartPreconsultationHandoff,
} from "@/features/chart/live-encounter-handoff";
import type {
  ChartLiveQueueRecord,
  ChartLiveQueueResponse,
} from "@/features/chart/chart-live-queue";
import { loadCompleteChartPatientHistory } from "@/features/chart/chart-patient-history-client";
import type { ChartPatientHistoryRecord } from "@/features/chart/chart-patient-history";
import { useAuthClient, type AuthSession } from "@/features/auth/auth-client";
import { useCurrentPersonalProfile } from "@/features/auth/use-current-personal-profile";
import { getDemoActorHeaders, getDemoActorUserId } from "@/features/auth/demo-actor";
import {
  ChartCollapsiblePanel,
  ChartCollapsiblePanelGroup,
  ChartPanelCollapseButton,
  type ChartCollapsiblePanelId,
} from "@/features/chart/components/chart-collapsible-panel-group";
import {
  ChartActionBar,
  ChartPanelActionGroup,
  ChartPanelActions,
  ChartPanelMaximizeButton,
  ChartPatientContextBar,
  ChartWorkspacePanel,
  chartWorkspacePanelClassName,
} from "@/features/chart/components/chart-figma-workspace";
import { ChartProfilePreviewCard } from "@/features/chart/components/chart-profile-preview-card";
import {
  ChartAssessmentTable,
  type ChartAssessmentDiagnosis,
} from "@/features/chart/components/chart-assessment-table";
import {
  AssessmentClassificationSearchDialog,
  type AssessmentClassificationCatalogItem,
  type AssessmentClassificationCatalogStatus,
  type AssessmentClassificationSelection,
} from "@/features/chart/components/assessment-classification-search-dialog";
import {
  ClassificationExplorerChoiceList,
  ClassificationExplorerColumn,
  ClassificationExplorerHeading,
  ClassificationExplorerList,
  ClassificationExplorerLoadingState,
  ClassificationExplorerOption,
  ClassificationExplorerReviewHeading,
  ClassificationExplorerSearchHeader,
  ClassificationExplorerSortableRow,
} from "@/features/chart/components/classification-explorer-ui";
import orderCatalogDialogStyles from "@/features/chart/components/chart-order-catalog-dialog.module.css";
import {
  getCachedDiagnosisCatalogPage,
  loadDiagnosisCatalogPage,
  type AssessmentClassificationCatalogPage,
  type DiagnosisCatalogClientQuery,
  type DiagnosisCatalogClientResult,
} from "@/features/chart/diagnosis-catalog-client";
import { ChartVitalDialog } from "@/features/chart/components/chart-vital-dialog";
import {
  ChartOrderBillingDetailAside,
  ChartOrderFinanceFooter,
  type ChartOrderBillingAmountDisplayState,
  type ChartOrderBillingSummaryFreshness,
} from "@/features/chart/components/chart-order-finance-footer";
import type { ChartOrderBillingSummary } from "@/features/chart/chart-order-billing-summary-contract";
import { useChartBillingSummaryRealtime } from "@/features/chart/chart-order-billing-summary-realtime";
import { ChartLineTabGroup } from "@/features/chart/components/chart-line-tab-group";
import { ChartSoapLiveBlockEditor } from "@/features/chart/components/chart-soap-live-block-editor";
import type { ChartSoapRecordInsertionItem, ChartSoapRecordSource } from "@/features/chart/components/chart-soap-toolbar";
import { CHART_SOAP_REFERENCE_COLUMN_WIDTH_PX, ChartSoapReferenceColumn, getChartSoapReferenceGroups, type ChartSoapReferenceChart } from "@/features/chart/components/chart-soap-reference-column";
import {
  ChartPanelMaximize,
  ChartPanelMaximizedHeader,
  chartPanelMaximizedBodyClassName,
  isSameChartPanelMaximizeContext,
  type ChartPanelMaximizeContext,
} from "@/features/chart/components/chart-panel-maximize";
import {
  createLegacySoapTemplateBlocks,
  createSystemSoapTemplateBlocks,
} from "@/features/chart/components/chart-soap-block-schema";
import type {
  ChartSoapBlock,
  ChartSoapPartialBlock,
} from "@/features/chart/components/chart-soap-block-schema";
import {
  SOAP_DEFAULT_SCOPE_KEY,
  areSoapBlockDocumentsEqual,
  buildLegacySoapSystemId,
  buildSystemSoapScopeKey,
  createEmptySoapParagraphBlock,
  createSoapBlockDocumentV2,
  getFreeformSoapDocumentText,
  getSoapDocumentScope,
  hasMeaningfulSoapBlockDocumentContent,
  replaceSoapDocumentScope,
} from "@/features/chart/chart-soap-document";
import { SoapAutosaveCoordinator } from "@/features/chart/chart-soap-autosave-coordinator";
import { reconcileChartOrderConfirmationRows } from "@/features/chart/chart-order-confirmation-readback";
import { createChartOrderDraftSaveExecutor } from "@/features/chart/chart-order-draft-save-executor";
import { getChartOrderDraftStatusText } from "@/features/chart/chart-order-draft-presentation";
import {
  buildChartOrderExistingIndex,
  findChartOrderSetBatchDuplicates,
  getChartCatalogSourceKey,
  getChartDraftRowCatalogSourceKey,
  getChartOrderSetPreviewItemName,
  isChartOrderSetChildIncluded,
  pickChartOrderEditTarget,
  type ChartOrderExistingIndex,
  type ChartOrderExistingIndexEntry,
} from "@/features/chart/chart-order-duplicates";
import { ChartOrderDuplicateDialog } from "./components/chart-order-duplicate-dialog";
import {
  ChartOrderSetConfigurationDialog,
  type ChartOrderSetConfigurationEntry,
  type ChartOrderSetConfigurationSelection,
} from "./components/chart-order-set-configuration-dialog";
import { useChartOrderDraftSession, chartOrderContinuousSaveDelayMs } from "@/features/chart/use-chart-order-draft-session";
import { getChartOrderCanonicalDefaults, getChartOrderClinicalType } from "@/features/chart/chart-order-clinical-contract";
import type { ChartOrderDraftRow, ChartOrderDraftRouteResponse } from "@/features/chart/chart-order-draft-types";
import { chartOrderExpectedEtagHeader } from "@/features/chart/order-version-contract";
import {
  chartLifecycleError,
  completedChartReadOnlyMessage,
  encounterChartsRequest,
  loadChartRevisionsRequest,
  reopenEncounterChartRequest,
  useEncounterCharts,
} from "@/features/chart/encounter-charts-client";
import { ChartRevisionHistoryDialog } from "@/features/chart/chart-revision-history-dialog";
import type { ChartRevision } from "@/features/chart/server-encounter-charts-core";
import { useChartReturnScope } from "@/features/chart/advanced-search/editor-position";
import { ChartSearchEntry } from "@/features/chart/advanced-search/chart-entry";
import { copiedEvent } from "@/features/chart/advanced-search/events";
import { useChartStore } from "@/features/chart/store";
import { useChartPatientGuardianProfileActions } from "@/features/chart/use-chart-patient-guardian-profile-actions";
import { useSelectedOperatingDate } from "@/features/work-queue/use-selected-operating-date";
import { useQueueRealtimeRefresh } from "@/features/work-queue/queue-realtime-refresh";
import { usePatientLatestVitalItems } from "@/features/patient-vitals/use-patient-latest-vitals";
import type { WorkspaceVitalSettingsSnapshot } from "@/features/patient-vitals/workspace-vital-settings";
import {
  getPatientDisplayAge,
  getPatientSexLabel,
  getSpeciesLabel,
} from "@/features/reception/data";
import { getDemoScenarioFromParams } from "@/lib/emr-domain/demo-scenarios";
import { isLegacySalesDemoWorkspace } from "@/lib/emr-domain/demo-workspaces";
import { getAuthRuntimeMode } from "@/lib/supabase/config";
import {
  formatCompactKoreanOperatingDateLabel,
  formatOperatingShortTime,
  formatShortOperatingDate,
  getOperatingDateFromIso,
  isIsoOperatingDate,
} from "@/lib/emr-domain/demo-date";
import { getStatusLabel } from "@/lib/emr-domain/status-labels";
import { cn } from "@/lib/utils";
import {
  WorkspaceDocumentToolbar,
  WorkspaceDocumentWidthToggle,
  useWorkspaceDocumentLayout,
} from "@/shell/workspace-document-layout";
import { useLayoutStore } from "@/stores/layout-store";
import { buildWorkspaceSurfaceRoute } from "@/shell/workspace-surface-route";
import {
  emrTableDensityOptions,
  type EmrTableDensity,
} from "@/components/emr/table-density";
import type {
  OrderQueueItem,
  ShellComponentProps,
  WorkspaceSlotAvailabilityProviderProps,
} from "@/types/emr";
import type {
  ChartOrderCatalogRow,
  ChartOrderSetPreview,
  ChartOrderSetPreviewItem,
  ChartOrderSetSelectionIntent,
} from "@/features/hospital-admin/server-order-catalog";
import type {
  ChartOrderDraftRowInput,
  ChartOrderRuntimeRow,
} from "@/features/chart/server-order-draft-persistence-core";
import {
  CLINICAL_ORDER_FIELD_SCHEMAS,
  getClinicalOrderFieldSchema,
  CLINICAL_ORDER_TYPES,
  isClinicalOrderType,
  validateClinicalOrderDetailInputs,
  isDeferredChartPlan,
  type ClinicalOrderFieldDefinition,
} from "@/features/chart/order-execution-domain";
import type {
  ChartOrderExecutionMutationAction,
  ChartOrderExecutionMutationResult,
} from "@/features/chart/server-order-execution-mutation-core";
import type {
  ChartOrderExecutionReadModel,
  ChartOrderQueueProjection,
  ChartOrderExecutionRevision,
  ChartOrderExecutionTask,
  ChartOrderExecutionTaskEvent,
} from "@/features/chart/server-order-execution-read-model-core";
import type {
  ChartOrderPrebillingOverride,
  ChartOrderPrebillingOverridePatch,
} from "@/features/chart/server-order-prebilling-override-core";
import type {
  OrderIntendedAssigneeState,
} from "@/features/chart/server-order-intended-assignee-core";
import type {
  OrderActualDispenseState,
} from "@/features/chart/server-order-actual-dispense-core";
import type { FulfillmentEligibleAssignee } from "@/features/fulfillment/server-fulfillment-assignee-core";
import { formatOrderFrequency, formatOrderUnit } from "@/lib/clinical/order-display-format";
import { ORDER_NAVIGATION_HIGHLIGHT_MS, orderNavigationHighlightStyle } from "@/lib/clinical/order-navigation-highlight";
import {
  calculatePlanOrderCharge,
  getPlanOrderSelectableUnits,
  resolvePlanOrderAuthority,
  type PlanOrderAuthorityConfig,
} from "@/features/chart/plan-order-authority-domain";
import type {
  ClinicalOrderPriority,
  ClinicalOrderType,
  Diagnosis,
  DiagnosisType,
  EmrOrder,
  EmrOrderStatus,
  EmrOrderType,
  Encounter,
  SoapNote,
  SoapBlockDocument,
  SoapBlockDocumentV2,
  WaitingQueueEntry,
} from "@/types/emr-domain";

type ChartBundle = ChartEncounterBundle;
type OrderFilter = "all" | ClinicalOrderType;
type SoapSaveState =
  "idle" | "saving" | "saved" | "saved_with_warning" | "error" | "conflict";
type ChartSoapNoteRouteResponse =
  | {
      ok: true;
      status: number;
      soapNote: SoapNote | null;
      auditRecorded?: boolean;
    }
  | {
      ok: false;
      status: number;
      denialReason?: string;
      error?: string;
    };
type ConsultationFlowSnapshot = {
  callEvent?: {
    id: string;
    displayText: string;
    deliveryStatus: "queued";
    roomId: string;
    roomName: string;
  };
  chart?: SoapNote;
  encounter: Encounter;
  queueEntry: WaitingQueueEntry;
};
type ConsultationFlowRouteResponse =
  | {
      ok: true;
      status: number;
      flow: ConsultationFlowSnapshot;
    }
  | {
      ok: false;
      status: number;
      denialReason?: string;
      error?: string;
    };
type EncounterCancelRouteResponse =
  | {
      ok: true;
      status: number;
      cancellation: {
        encounter: Encounter;
        queueEntry: WaitingQueueEntry;
      };
      workspaceId?: string;
    }
  | {
      ok: false;
      status: number;
      denialReason?: string;
      error?: string;
      fieldErrors?: Partial<Record<"cancelReason" | "encounterId", string>>;
    };
type ChartDiagnosisRouteResponse =
  | {
      ok: true;
      status: number;
      diagnoses: Diagnosis[];
      version?: string;
      assessments?: Diagnosis[];
      chart?: SoapNote;
    }
  | {
      ok: false;
      status: number;
      denialReason?: string;
      error?: string;
    };
type ChartOrderActionKind = "bill" | "confirm";
type ChartOrderActionSnapshot = {
  appliedSnapshot?: {
    billingName: string;
    destinationModule?: string;
    inHospitalOrderName?: string;
    lineTotalSnapshot: number;
    orderType?: EmrOrderType;
    priceKrw: number | null;
    quantity: number;
    sourcePresetId?: string;
    standardOrderName: string;
    workspaceCatalogItemId?: string;
    sourceMasterRecordId?: string;
    sourceMasterRevision?: number;
    workspaceCatalogRevision?: number;
    categoryGroup?: string;
    billingCategory?: string;
  };
  billingCandidateId?: string | null;
  billingCandidateStatus: string;
  confirmedAt?: string | null;
  confirmedByUserId?: string | null;
  encounterId: string;
  orderConfirmationStatus: string;
  orderId: string;
  status: EmrOrderStatus;
  updatedAt: string;
};
type ChartOrderActionRouteResponse =
  | {
      ok: true;
      status: number;
      billingSummary?: ChartOrderBillingSummary;
      etag?: string;
      rows?: ChartOrderRuntimeRow[];
      billingCandidates?: ChartBillingCandidateSnapshot[];
      confirmationCommandId?: string;
      orderActions: ChartOrderActionSnapshot[];
      queueProjectionIds?: string[];
      tasks?: Array<Record<string, unknown>>;
    }
  | {
      ok: false;
      status: number;
      denialReason?: string;
      error?: string;
    };
type ChartOrderBillingSummaryRouteResponse =
  | {
      ok: true;
      status: 200;
      summary: ChartOrderBillingSummary;
    }
  | {
      ok: false;
      status: number;
      denialReason?: string;
      error?: string;
    };
type ChartOrderPrebillingOverrideRouteResponse =
  | {
      enforcedBy: "chart-order-prebilling-override";
      ok: true;
      override: ChartOrderPrebillingOverride;
      status: 200;
    }
  | {
      ok: false;
      status: number;
      denialReason?: string;
      error?: string;
    };
type ChartOrderIntendedAssigneesRouteResponse =
  | {
      assignees: FulfillmentEligibleAssignee[];
      enforcedBy: "order-intended-assignee";
      ok: true;
      status: 200;
    }
  | {
      ok: false;
      status: number;
      denialReason?: string;
      error?: string;
    };
type ChartOrderIntendedAssigneeSaveRouteResponse =
  | {
      enforcedBy: "order-intended-assignee";
      ok: true;
      state: OrderIntendedAssigneeState;
      status: 200;
    }
  | {
      ok: false;
      status: number;
      denialReason?: string;
      error?: string;
    };
type ChartOrderActualDispenseSaveRouteResponse =
  | {
      enforcedBy: "order-actual-dispense";
      ok: true;
      state: OrderActualDispenseState;
      status: 200;
    }
  | {
      ok: false;
      status: number;
      denialReason?: string;
      error?: string;
    };
type ChartOrderSetPreviewRouteResponse =
  | {
      ok: true;
      status: number;
      preview: ChartOrderSetPreview;
      /** English product name by catalog item id, for display only. */
      itemEnglishNames?: Record<string, string>;
    }
  | {
      ok: false;
      status: number;
      denialReason?: string;
      error?: string;
      message?: string;
    };
type ChartOrderLifecycleSnapshot = {
  cancellationReason?: string | null;
  encounterId: string;
  orderId: string;
  status: EmrOrderStatus;
  updatedAt: string;
  updatedByUserId?: string | null;
};
type ChartOrderLifecycleRouteResponse =
  | {
      ok: true;
      status: number;
      lifecycles: ChartOrderLifecycleSnapshot[];
    }
  | {
      ok: false;
      status: number;
      denialReason?: string;
      error?: string;
    };

type ChartOrderExecutionMutationRouteResponse =
  | {
      ok: true;
      status: 200;
      billingSummary: ChartOrderBillingSummary;
      mutation: ChartOrderExecutionMutationResult;
      enforcedBy: "chart-order-execution-mutation";
    }
  | {
      ok: false;
      status: number;
      denialReason?: string;
      error?: string;
      fieldErrors?: Record<string, string>;
    };
type ChartOrderExecutionReadRouteResponse =
  | {
      canCancelDispensingTreatmentOrders: boolean;
      ok: true;
      status: 200;
      execution: ChartOrderExecutionReadModel;
      enforcedBy: "chart-order-execution-read-model";
    }
  | {
      ok: false;
      status: number;
      denialReason?: string;
      error?: string;
    };
type ChartBillingCandidateSnapshot = {
  billingCandidateId: string;
  orderId: string;
  status?:
    | "candidate_created"
    | "billing_review_required"
    | "invoice_linked"
    | "cancelled";
};
type ChartBillingCandidateRouteResponse =
  | {
      ok: true;
      status: number;
      candidates: ChartBillingCandidateSnapshot[];
    }
  | {
      ok: false;
      status: number;
      denialReason?: string;
      error?: string;
    };

const CHART_TOP_DEFAULT_PERCENT = 50;
const CHART_TOP_MIN_PX = 240;
const CHART_ORDER_MIN_PX = 280;
const CHART_RESIZER_HEIGHT_PX = 8;
const CHART_WORKSPACE_BOTTOM_PADDING_PX = 8;
const CHART_RESIZER_STEP_PERCENT = 5;
const legacySalesDemoDefaultEncounterId = "encounter-coco-260501";

const emptyChartQueueItems: OrderQueueItem[] = [];

const orderTypeMeta: Record<EmrOrderType, { handoff: string; label: string }> =
  {
    dispensing: { label: "조제", handoff: "조제 대기열" },
    imaging: { label: "영상", handoff: "영상 판독" },
    lab: { label: "검사", handoff: "검사 결과" },
    treatment: { label: "처치", handoff: "처치 진행" },
  };

function getChartTaskCardItem(item: OrderQueueItem): EmrTaskQueueCardItem {
  const receptionEventLabel = item.receptionType === "예약" ? "예약" : "접수";

  return {
    actionAriaLabel: `${item.patientName} ${item.orderName} 더보기`,
    actionMenuDensity: "compact",
    actionTestId: `order-queue-item-action-${item.id}`,
    assigneeName: item.assigneeName,
    eventActorName: item.requesterName,
    eventKind: getTaskQueueEventKindFromStatus(item.statusId),
    eventText: `${item.time} ${receptionEventLabel}`,
    eventTime: item.time,
    guardianName: item.guardianName,
    patientName: item.patientName,
    receptionType: item.receptionType,
    secondLineBadgeLabel: "방문목적",
    secondLineText: item.orderType || item.orderName,
    testId: `order-queue-item-${item.id}`,
  };
}

function getChartQueueActionItems({
  item,
  onRequestCall,
  onSelect,
}: {
  item: OrderQueueItem;
  onRequestCall: () => void;
  onSelect: () => void;
}): EmrRowActionMenuItem[] {
  const items: EmrRowActionMenuItem[] = [];

  if (item.statusId === "waiting") {
    items.push({
      key: "call",
      label: "호출하기",
      onSelect: () => {
        onRequestCall();
        onSelect();
      },
      testId: `chart-queue-action-call-${item.id}`,
    });
  }

  items.push(
    {
      key: "open",
      label: "차트 열기",
      onSelect,
      testId: `chart-queue-action-open-${item.id}`,
    },
    {
      key: "assign",
      label: item.assigneeName ? "담당자 보기" : "담당하기",
      onSelect,
      testId: `chart-queue-action-assign-${item.id}`,
    },
    {
      key: "patient",
      label: "환자 정보",
      disabled: true,
      testId: `chart-queue-action-patient-${item.id}`,
    },
    {
      key: "guardian",
      label: "보호자 정보",
      disabled: true,
      testId: `chart-queue-action-guardian-${item.id}`,
    },
  );

  return items;
}

const chartOrderTabs: Array<{ value: OrderFilter; label: string }> = [
  { value: "all", label: "전체오더" },
  { value: "consultation", label: "진료" },
  { value: "clinical_lab", label: "임상" },
  { value: "imaging", label: "영상" },
  { value: "external_lab", label: "원외(검사)" },
  { value: "dispensing", label: "조제" },
  { value: "treatment", label: "처치" },
  { value: "hospitalization", label: "입원" },
  { value: "other", label: "기타" },
];

const getShortDateTime = (dateTime?: string) => {
  if (!dateTime) return "-";

  const operatingDate = getOperatingDateFromIso(dateTime);
  if (!operatingDate) return "-";

  return `${formatShortOperatingDate(operatingDate)} ${formatOperatingShortTime(dateTime)}`;
};

const getShortClockTime = (dateTime?: string) =>
  formatOperatingShortTime(dateTime);

const clampNumber = (value: number, min: number, max: number) =>
  Math.min(Math.max(value, min), max);

const getSoapSectionStatusText = (
  status?: SoapNote["status"],
  statusAt?: string,
) => {
  if (!status) return "자동저장 대기";
  const statusLabel =
    status === "autosaved"
      ? "자동저장됨"
      : status === "draft"
        ? "작성중"
        : getStatusLabel("soap", status);

  return statusAt
    ? `${statusLabel} · ${getShortClockTime(statusAt)}`
    : statusLabel;
};

const getSoapStatusText = (soapNote?: SoapNote) =>
  soapNote
    ? getSoapSectionStatusText(
        soapNote.status,
        soapNote.signedAt ?? soapNote.autosavedAt ?? soapNote.updatedAt,
      )
    : "차트 대기";

const isChartReadyForBilling = (
  encounter: Pick<Encounter, "chartCompletedAt" | "status">,
) =>
  Boolean(encounter.chartCompletedAt) ||
  encounter.status === "ready_for_billing";

const getChartProgressLabel = (chart?: Pick<SoapNote, "status"> | null) =>
  !chart
    ? "대기 중"
    : chart.status === "signed"
      ? "완료"
      : chart.status === "amended"
        ? "수정 완료"
        : "작성 중";

function canCompleteChartFromWorkflow(
  encounter: Pick<Encounter, "chartCompletedAt" | "status">,
  queueEntry?: Pick<WaitingQueueEntry, "status">,
) {
  if (isChartReadyForBilling(encounter) || encounter.status === "completed")
    return false;
  return (
    encounter.status === "in_consultation" ||
    encounter.status === "ordered" ||
    queueEntry?.status === "in_progress" ||
    queueEntry?.status === "called"
  );
}

// Refusals a retry cannot change.
function getReturnToWaitingBlockedMessage(denialReason?: string) {
  if (denialReason === "encounter_has_confirmed_orders") return "확정된 오더가 있어 대기로 변경할 수 없습니다.";
  if (denialReason === "encounter_has_invoices") return "수납 건이 있어 대기로 변경할 수 없습니다.";
  return undefined;
}

const getDiagnosisSystemLabel = (diagnosis: Diagnosis) => {
  const text = diagnosis.diagnosisText;

  if (/(위장|구토|식욕|설사|소화)/.test(text)) return "소화기";
  if (/(피부|가려움|발진|재진)/.test(text)) return "피부";
  if (/(예방|접종|건강검진)/.test(text)) return "예방";
  if (/(탈수|전신|수액)/.test(text)) return "전신";
  if (/(검사|혈액|염증)/.test(text)) return "검사";

  return "기타";
};

const getSoapSystemLabel = (diagnosis: Diagnosis) =>
  "systemLabel" in diagnosis && typeof diagnosis.systemLabel === "string"
    ? diagnosis.systemLabel
    : getDiagnosisSystemLabel(diagnosis);

type DiagnosisCatalogItem = AssessmentClassificationCatalogItem;

type EditableDiagnosis = ChartAssessmentDiagnosis;

const diagnosisTypeLabel: Record<DiagnosisType, string> = {
  confirmed: "확진",
  differential: "감별",
  suspected: "의심",
};

const normalizeDiagnosisQuery = (value: string) =>
  value.trim().toLocaleLowerCase("ko-KR");

const buildDiagnosisSearchText = (item: DiagnosisCatalogItem) =>
  [item.name, item.systemLabel, item.categoryLabel, item.hint, ...item.synonyms]
    .join(" ")
    .toLocaleLowerCase("ko-KR");

const getDiagnosisSearchResults = (
  query: string,
  catalog: DiagnosisCatalogItem[],
  soapNote?: SoapNote,
) => {
  const normalizedQuery = normalizeDiagnosisQuery(query);
  const contextText = [
    soapNote?.subjective,
    soapNote?.objective,
    soapNote?.assessment,
    soapNote?.plan,
    getFreeformSoapDocumentText(soapNote?.blockDocument),
  ]
    .filter(Boolean)
    .join(" ");

  if (normalizedQuery) {
    return catalog
      .filter((item) =>
        buildDiagnosisSearchText(item).includes(normalizedQuery),
      )
      .slice(0, 6);
  }

  if (/(구토|위장|식욕|탈수|복부)/.test(contextText)) {
    return catalog.slice(0, 5);
  }

  return catalog.slice(0, 4);
};

const toEditableDiagnosis = (
  diagnosis: Diagnosis,
  index: number,
  catalog: DiagnosisCatalogItem[] = [],
): EditableDiagnosis => ({
  ...diagnosis,
  catalogMatched:
    Boolean(diagnosis.diagnosisCatalogId) ||
    catalog.some((item) => item.name === diagnosis.diagnosisText),
  isPrimary: diagnosis.isPrimary ?? index === 0,
  systemLabel: diagnosis.systemLabel ?? getDiagnosisSystemLabel(diagnosis),
});

function getLiveHandoffBundle(encounterId: string) {
  const handoff = readChartLiveEncounterHandoff(encounterId);

  return handoff
    ? createChartEncounterBundleFromLiveHandoff({
        encounter: handoff.encounter,
        patient: handoff.patient,
        primaryGuardian: handoff.primaryGuardian,
        veterinarianName: handoff.veterinarianName,
      })
    : null;
}

function getLiveQueueBundle(
  selectedEncounterId: string,
  liveQueueRecords: ChartLiveQueueRecord[],
) {
  const record = liveQueueRecords.find(
    (item) => item.encounter.id === selectedEncounterId,
  );

  return record
    ? createChartEncounterBundleFromLiveHandoff({
        encounter: record.encounter,
        patient: record.patient,
        primaryGuardian: record.primaryGuardian,
        veterinarianName: record.veterinarianName,
      })
    : null;
}

function getSelectedBundle(
  selectedEncounterId: string,
  liveQueueRecords: ChartLiveQueueRecord[] = [],
  options: { allowMockFallback?: boolean } = {},
) {
  const liveBundle =
    getLiveQueueBundle(selectedEncounterId, liveQueueRecords) ??
    getLiveHandoffBundle(selectedEncounterId);

  if (liveBundle) return liveBundle;

  if (options.allowMockFallback === false) return null;

  if (!selectedEncounterId)
    return getChartEncounter(legacySalesDemoDefaultEncounterId);

  return (
    getChartEncounter(selectedEncounterId) ??
    getChartEncounter(legacySalesDemoDefaultEncounterId)
  );
}

function useActiveChartBundle(workspaceId: string) {
  const selectedEncounterId = useChartStore(
    (state) => state.selectedEncounterId,
  );
  const { queueScopeMatches, records } = useScopedChartLiveQueue(workspaceId);
  const allowMockFallback =
    isLegacySalesDemoWorkspace(workspaceId) &&
    getAuthRuntimeMode().authProvider === "mock";

  if (!allowMockFallback && !queueScopeMatches) return null;

  return getSelectedBundle(selectedEncounterId, records, {
    allowMockFallback,
  });
}

function getDisplayedChartBundle({
  activeBundle,
  historyRecords,
  historyViewEncounterId,
}: {
  activeBundle: ChartBundle | null;
  historyRecords: ChartPatientHistoryRecord[];
  historyViewEncounterId: string;
}) {
  if (!activeBundle || !historyViewEncounterId) return activeBundle;

  const record = historyRecords.find(
    (item) => item.encounter.id === historyViewEncounterId,
  );
  if (!record || record.encounter.patientId !== activeBundle.patient.id) {
    return activeBundle;
  }

  return createChartEncounterBundleFromLiveHandoff({
    encounter: record.encounter,
    patient: activeBundle.patient,
    primaryGuardian: record.primaryGuardian,
    veterinarianName: record.veterinarianName,
  });
}

function useDisplayedChartBundle(workspaceId: string) {
  const activeBundle = useActiveChartBundle(workspaceId);
  const chartHistoryRecords = useChartStore(
    (state) => state.chartHistoryRecords,
  );
  const chartHistoryScope = useChartStore((state) => state.chartHistoryScope);
  const historyViewEncounterId = useChartStore(
    (state) => state.historyViewEncounterId,
  );
  const historyRecords =
    activeBundle &&
    chartHistoryScope?.workspaceId === workspaceId &&
    chartHistoryScope.patientId === activeBundle.patient.id
      ? chartHistoryRecords
      : [];

  return getDisplayedChartBundle({
    activeBundle,
    historyRecords,
    historyViewEncounterId,
  });
}

function useChartOperatingDate(workspaceId: string) {
  const panelPresentation = useModuleSidePanel();
  const passivePanel = Boolean(panelPresentation && (!panelPresentation.isCurrentModule || !panelPresentation.visible));
  const searchParams = useModuleSidePanelSearchParams();
  const requestedDate = searchParams.get("date");
  const { selectedDate: requestedSelectedDate, todayDate } =
    useSelectedOperatingDate(workspaceId, requestedDate);
  const storedSelectedDate = useChartStore(
    (state) => state.selectedOperatingDateByWorkspace[workspaceId],
  );
  const selectOperatingDate = useChartStore(
    (state) => state.selectOperatingDate,
  );
  const selectedDate =
    requestedDate === null
      ? (storedSelectedDate ?? todayDate)
      : requestedSelectedDate;

  useEffect(() => {
    if (passivePanel) return;
    if (storedSelectedDate === selectedDate) return;
    selectOperatingDate(workspaceId, selectedDate);
  }, [passivePanel, selectOperatingDate, selectedDate, storedSelectedDate, workspaceId]);

  return {
    selectedDate,
    todayDate,
  };
}

function useScopedChartLiveQueue(workspaceId: string) {
  const liveQueueError = useChartStore((state) => state.liveQueueError);
  const liveQueueRecords = useChartStore((state) => state.liveQueueRecords);
  const liveQueueScope = useChartStore((state) => state.liveQueueScope);
  const liveQueueStatus = useChartStore((state) => state.liveQueueStatus);
  const { selectedDate } = useChartOperatingDate(workspaceId);
  const queueScopeMatches =
    liveQueueScope?.workspaceId === workspaceId &&
    liveQueueScope.date === selectedDate;

  return {
    error: queueScopeMatches ? liveQueueError : undefined,
    queueScopeMatches,
    records: queueScopeMatches ? liveQueueRecords : [],
    selectedDate,
    status: queueScopeMatches ? liveQueueStatus : ("loading" as const),
  };
}

function replaceLiveChartSelection({
  encounterId,
  router,
  workspaceId,
}: {
  encounterId: string;
  router: ReturnType<typeof useRouter>;
  workspaceId: string;
}) {
  const currentSearch =
    typeof window === "undefined" ? "" : window.location.search;
  const currentSearchParams = new URLSearchParams(currentSearch);
  const removeParams = ["historyEncounterId", "patientId", "scenario"];
  if (
    !encounterId ||
    currentSearchParams.get("encounterId") !== encounterId ||
    currentSearchParams.has("historyEncounterId")
  ) {
    removeParams.unshift("chartId");
  }
  const href = buildWorkspaceSurfaceRoute({
    moduleId: "treatment",
    params: { encounterId },
    removeParams,
    search: currentSearch,
    workspaceId,
  });
  const currentHref =
    typeof window === "undefined"
      ? ""
      : `${window.location.pathname}${window.location.search}`;

  // The queue can answer after the user moved to another screen; don't pull them back.
  if (
    typeof window !== "undefined" &&
    window.location.pathname !== href.split("?")[0]
  ) {
    return;
  }
  if (currentHref !== href) router.replace(href, { scroll: false });
}

function chooseRecoverableLiveEncounterId({
  currentEncounterId,
  explicitEncounterId,
  records,
}: {
  currentEncounterId: string;
  explicitEncounterId: string | null;
  records: ChartLiveQueueRecord[];
}) {
  const liveEncounterIds = new Set(
    records.map((record) => record.encounter.id),
  );
  if (explicitEncounterId && liveEncounterIds.has(explicitEncounterId)) {
    return explicitEncounterId;
  }
  if (currentEncounterId && liveEncounterIds.has(currentEncounterId)) {
    return currentEncounterId;
  }

  // Completed encounters stay listed but are never opened automatically.
  return records.find((record) => !isChartQueueEncounterCompleted(record.encounter))?.encounter.id ?? "";
}

function useChartLiveQueueCoordinator(workspaceId: string) {
  const router = useRouter();
  const explicitEncounterId = useExplicitChartEncounterId();
  const demoScenarioEncounterId = useDemoScenarioChartEncounterId();
  const selectedEncounterId = useChartStore(
    (state) => state.selectedEncounterId,
  );
  const liveQueueScope = useChartStore((state) => state.liveQueueScope);
  const liveQueueStatus = useChartStore((state) => state.liveQueueStatus);
  const selectEncounter = useChartStore((state) => state.selectEncounter);
  const setLiveQueueState = useChartStore((state) => state.setLiveQueueState);
  const {
    clearModuleRefreshAction,
    setModuleRefreshAction,
    setSelectedQueueItem,
  } = useLayoutStore();
  const {
    hydrated: authHydrated,
    session: authSession,
    hydrate: hydrateAuthSession,
  } = useAuthClient();
  const actorHeaders = useMemo(
    () => getDemoActorHeader(authSession),
    [authSession],
  );
  const { selectedDate } = useChartOperatingDate(workspaceId);
  const automaticRefreshKeyRef = useRef("");
  const requestSeqRef = useRef(0);
  const selectedEncounterIdRef = useRef(selectedEncounterId);
  const explicitEncounterIdRef = useRef(explicitEncounterId);
  const demoScenarioEncounterIdRef = useRef(demoScenarioEncounterId);
  const legacySalesDemo =
    isLegacySalesDemoWorkspace(workspaceId) &&
    getAuthRuntimeMode().authProvider === "mock";
  const scopeMatches =
    liveQueueScope?.workspaceId === workspaceId &&
    liveQueueScope.date === selectedDate;

  useEffect(() => {
    hydrateAuthSession();
  }, [hydrateAuthSession]);

  useEffect(() => {
    selectedEncounterIdRef.current = selectedEncounterId;
  }, [selectedEncounterId]);

  useEffect(() => {
    explicitEncounterIdRef.current = explicitEncounterId;
  }, [explicitEncounterId]);

  useEffect(() => {
    demoScenarioEncounterIdRef.current = demoScenarioEncounterId;
  }, [demoScenarioEncounterId]);

  useEffect(() => {
    if (scopeMatches) return;

    setLiveQueueState({
      records: [],
      scope: { date: selectedDate, workspaceId },
      status: "idle",
    });
    if (legacySalesDemo) return;

    setSelectedQueueItem("treatment", "");
    selectedEncounterIdRef.current = "";
    selectEncounter("");
  }, [
    scopeMatches,
    legacySalesDemo,
    selectEncounter,
    selectedDate,
    setLiveQueueState,
    setSelectedQueueItem,
    workspaceId,
  ]);

  const refreshLiveQueue = useCallback(async () => {
    const requestSeq = requestSeqRef.current + 1;
    const requestedScope = { date: selectedDate, workspaceId };
    const currentScope = useChartStore.getState().liveQueueScope;
    const isDateTransition =
      currentScope !== undefined &&
      (currentScope.workspaceId !== workspaceId ||
        currentScope.date !== selectedDate ||
        currentScope.ignoreExplicitEncounter === true);

    requestSeqRef.current = requestSeq;
    setLiveQueueState({
      records: isDateTransition ? [] : undefined,
      scope: {
        ...requestedScope,
        ignoreExplicitEncounter: isDateTransition,
      },
      status: "loading",
    });

    const result = await loadChartLiveQueue({
      actorHeaders,
      date: selectedDate,
      workspaceId,
    });
    const latestScope = useChartStore.getState().liveQueueScope;

    if (
      requestSeqRef.current !== requestSeq ||
      latestScope?.workspaceId !== requestedScope.workspaceId ||
      latestScope.date !== requestedScope.date
    ) {
      return;
    }

    // Order links can target a completed encounter that is no longer on the day's queue.
    const route = new URL(window.location.href);
    const orderEncounterId = route.searchParams.get("orderChart") === "1" && route.searchParams.has("chartId")
      ? route.searchParams.get("encounterId")
      : null;
    if (orderEncounterId && result.ok) {
      const onQueue = result.queue.some((record) => record.encounter.id === orderEncounterId);
      const directRead = onQueue ? null : await loadChartPreconsultationContext({
        actorHeaders, encounterId: orderEncounterId, workspaceId,
      });
      const latestRoute = new URL(window.location.href);
      if (requestSeqRef.current !== requestSeq
        || latestRoute.pathname !== route.pathname
        || latestRoute.searchParams.get("orderChart") !== "1"
        || latestRoute.searchParams.get("encounterId") !== orderEncounterId) return;

      const context = directRead?.ok && directRead.context.encounter.id === orderEncounterId
        ? directRead.context : null;
      if (context) saveChartPreconsultationHandoff(workspaceId, context);
      const nextEncounterId = onQueue || context ? orderEncounterId : "";
      setLiveQueueState({
        records: result.queue,
        scope: requestedScope,
        status: "ready",
      });
      setSelectedQueueItem("treatment", nextEncounterId);
      selectedEncounterIdRef.current = nextEncounterId;
      void selectEncounter(nextEncounterId);
      return;
    }

    if (!result.ok) {
      if (legacySalesDemo) {
        setLiveQueueState({
          error: result.denialReason ?? result.error ?? "db_read_failed",
          records: [],
          scope: requestedScope,
          status: "error",
        });
        return;
      }

      setSelectedQueueItem("treatment", "");
      selectedEncounterIdRef.current = "";
      selectEncounter("");
      setLiveQueueState({
        error: result.denialReason ?? result.error ?? "db_read_failed",
        records: [],
        scope: requestedScope,
        status: "error",
      });
      if (!orderEncounterId) replaceLiveChartSelection({ encounterId: "", router, workspaceId });
      return;
    }

    result.queue.forEach((record) => {
      saveChartLiveEncounterHandoff({
        encounter: record.encounter,
        patient: record.patient,
        primaryGuardian: record.primaryGuardian,
        veterinarianName: record.veterinarianName,
      });
    });

    const queryEncounterId = isDateTransition
      ? null
      : new URLSearchParams(
          typeof window === "undefined" ? "" : window.location.search,
        ).get("encounterId");
    const recoveredLiveEncounterId = chooseRecoverableLiveEncounterId({
      currentEncounterId: isDateTransition
        ? ""
        : selectedEncounterIdRef.current,
      explicitEncounterId: queryEncounterId,
      records: result.queue,
    });
    const legacyExplicitEncounterId = explicitEncounterIdRef.current;
    const legacyCurrentEncounterId = selectedEncounterIdRef.current;
    const liveEncounterIds = new Set(
      result.queue.map((record) => record.encounter.id),
    );
    const validLegacyExplicitEncounterId =
      legacyExplicitEncounterId &&
      (demoScenarioEncounterIdRef.current === legacyExplicitEncounterId ||
        liveEncounterIds.has(legacyExplicitEncounterId))
        ? legacyExplicitEncounterId
        : "";
    const validLegacyCurrentEncounterId =
      legacyCurrentEncounterId &&
      (getChartEncounter(legacyCurrentEncounterId) ||
        liveEncounterIds.has(legacyCurrentEncounterId))
        ? legacyCurrentEncounterId
        : "";
    const nextSelectedEncounterId = legacySalesDemo
      ? validLegacyExplicitEncounterId ||
        validLegacyCurrentEncounterId ||
        (legacyExplicitEncounterId ? recoveredLiveEncounterId : "") ||
        legacySalesDemoDefaultEncounterId
      : recoveredLiveEncounterId;

    setLiveQueueState({
      records: result.queue,
      scope: requestedScope,
      status: "ready",
    });
    setSelectedQueueItem("treatment", nextSelectedEncounterId);
    selectedEncounterIdRef.current = nextSelectedEncounterId;
    selectEncounter(nextSelectedEncounterId);
    const currentSearchParams = new URLSearchParams(
      typeof window === "undefined" ? "" : window.location.search,
    );
    const preservesRequestedHistory =
      currentSearchParams.get("encounterId") === nextSelectedEncounterId &&
      currentSearchParams.has("historyEncounterId") &&
      currentSearchParams.has("chartId");
    if (
      (!legacySalesDemo ||
        (legacyExplicitEncounterId && !validLegacyExplicitEncounterId)) &&
      !preservesRequestedHistory
    ) {
      replaceLiveChartSelection({
        encounterId: nextSelectedEncounterId,
        router,
        workspaceId,
      });
    }
  }, [
    actorHeaders,
    legacySalesDemo,
    router,
    selectEncounter,
    selectedDate,
    setLiveQueueState,
    setSelectedQueueItem,
    workspaceId,
  ]);

  useEffect(() => {
    if (!authHydrated) return;
    const automaticRefreshKey = `${workspaceId}:${selectedDate}:${authSession?.id ?? "anonymous"}`;
    if (automaticRefreshKeyRef.current === automaticRefreshKey) return;

    automaticRefreshKeyRef.current = automaticRefreshKey;
    void refreshLiveQueue();
  }, [
    authHydrated,
    authSession?.id,
    refreshLiveQueue,
    selectedDate,
    workspaceId,
  ]);

  useQueueRealtimeRefresh({
    enabled: authHydrated,
    onQueueChange: refreshLiveQueue,
    scopeKey: `chart:${selectedDate}`,
    workspaceId,
  });

  useEffect(() => {
    setModuleRefreshAction("treatment", {
      isRefreshing: liveQueueStatus === "loading",
      label: "진료 대기열 새로고침",
      onRefresh: refreshLiveQueue,
    });

    return () => clearModuleRefreshAction("treatment");
  }, [
    clearModuleRefreshAction,
    liveQueueStatus,
    refreshLiveQueue,
    setModuleRefreshAction,
  ]);
}

export function ChartSlotAvailabilityProvider({
  children,
  workspaceId,
}: WorkspaceSlotAvailabilityProviderProps) {
  useChartLiveQueueCoordinator(workspaceId);
  const bundle = useActiveChartBundle(workspaceId);

  return children({
    hasContentAside: Boolean(bundle),
  });
}

function resolveChartBundleVeterinarianName(bundle: ChartBundle) {
  return (
    bundle.veterinarianName ??
    getChartStaffName(bundle.encounter.primaryVeterinarianId)
  );
}

function getChartBundleVeterinarianName(bundle: ChartBundle) {
  return resolveChartBundleVeterinarianName(bundle) ?? "담당 미정";
}

function getChartHistoryVeterinarianName(
  row: ChartHistoryRow,
  bundle: ChartBundle,
) {
  if (row.veterinarianName) return row.veterinarianName;

  if (row.encounter.id === bundle.encounter.id) {
    return resolveChartBundleVeterinarianName(bundle) ?? "미정";
  }

  return getChartStaffName(row.encounter.primaryVeterinarianId) ?? "미정";
}

function getChartHistoryRowsForBundle(
  bundle: ChartBundle,
  liveRows?: ChartPatientHistoryRecord[],
): ChartHistoryRow[] {
  if (liveRows) return liveRows;
  return getChartHistoryRows(bundle.patient.id);
}

function getChartHistoryRowId(row: ChartHistoryRow) {
  return row.chart?.id ?? `waiting:${row.encounter.id}`;
}

function getChartHistoryCreatedAt(row: ChartHistoryRow) {
  return row.chart?.createdAt ?? getEncounterVisitAt(row.encounter);
}

function mergeCurrentEncounterChartsIntoHistory({
  bundle,
  charts,
  historyRows,
}: {
  bundle: ChartBundle;
  charts: SoapNote[];
  historyRows: ChartHistoryRow[];
}) {
  const rowsByChartId = new Map(
    historyRows.map((row) => [getChartHistoryRowId(row), row] as const),
  );

  for (const chart of charts) {
    if (chart.status === "voided") continue;
    rowsByChartId.delete(`waiting:${chart.encounterId}`);
    rowsByChartId.set(chart.id, {
      chart,
      diagnoses: bundle.diagnoses.filter(
        (diagnosis) => diagnosis.encounterId === chart.encounterId,
      ),
      encounter: bundle.encounter,
      primaryGuardian: bundle.primaryGuardian,
      veterinarianName: bundle.veterinarianName,
    });
  }

  return [...rowsByChartId.values()].sort(
    (a, b) =>
      getChartHistoryCreatedAt(b).localeCompare(getChartHistoryCreatedAt(a)) ||
      getChartHistoryRowId(b).localeCompare(getChartHistoryRowId(a)),
  );
}

type ChartHistoryDateMode = "visit" | "created";

type NewChartEncounterCandidate = {
  chartCount: number;
  encounter: Encounter;
  veterinarianName?: string;
};

const chartHistoryDateModeItems = [
  { value: "visit", label: "진료일 기준" },
  { value: "created", label: "작성일 기준" },
] satisfies Array<{ value: ChartHistoryDateMode; label: string }>;

const chartCreationEncounterStatuses = new Set<Encounter["status"]>([
  "in_consultation",
  "ordered",
]);

function getEncounterVisitAt(encounter: Encounter) {
  return encounter.checkedInAt ?? encounter.createdAt;
}

function getEncounterVisitPurpose(encounter: Encounter) {
  return (
    encounter.visitPurpose?.trim() ||
    encounter.chiefComplaint?.trim() ||
    "방문 목적 미입력"
  );
}

function getNewChartEncounterStatusLabel(encounter: Encounter) {
  if (encounter.status === "in_consultation") return "진료 중";
  if (encounter.status === "ordered") return "오더 진행 중";
  if (encounter.status === "waiting") return "진료 시작 전";
  if (encounter.status === "ready_for_billing") return "진료 완료";
  if (encounter.status === "completed") return "진료 완료";
  return "진료 취소";
}

function getNewChartUnavailableReason(encounter: Encounter) {
  if (encounter.status === "waiting") {
    return "진료 시작 후 새 차트를 추가할 수 있습니다.";
  }

  return "완료된 진료에는 새 차트를 추가할 수 없습니다. 새 기록이 필요하면 새 접수를 만들어 주세요.";
}

function getNewChartEncounterCandidates({
  activeBundle,
  historyRows,
}: {
  activeBundle: ChartBundle | null;
  historyRows: ChartHistoryRow[];
}) {
  const candidateByEncounterId = new Map<string, NewChartEncounterCandidate>();

  for (const row of historyRows) {
    if (row.encounter.status === "cancelled") continue;
    const current = candidateByEncounterId.get(row.encounter.id);
    candidateByEncounterId.set(row.encounter.id, {
      chartCount: (current?.chartCount ?? 0) + (row.chart ? 1 : 0),
      encounter: row.encounter,
      veterinarianName: row.veterinarianName ?? current?.veterinarianName,
    });
  }

  if (activeBundle && activeBundle.encounter.status !== "cancelled") {
    const current = candidateByEncounterId.get(activeBundle.encounter.id);
    candidateByEncounterId.set(activeBundle.encounter.id, {
      chartCount: current?.chartCount ?? 0,
      encounter: activeBundle.encounter,
      veterinarianName:
        activeBundle.veterinarianName ?? current?.veterinarianName,
    });
  }

  return [...candidateByEncounterId.values()].sort(
    (a, b) =>
      getEncounterVisitAt(b.encounter).localeCompare(
        getEncounterVisitAt(a.encounter),
      ) || b.encounter.id.localeCompare(a.encounter.id),
  );
}

function getAdditionalChartIds(rows: ChartHistoryRow[]) {
  const rowsByEncounterId = new Map<string, ChartHistoryRow[]>();

  for (const row of rows) {
    if (!row.chart) continue;
    const encounterRows = rowsByEncounterId.get(row.encounter.id) ?? [];
    encounterRows.push(row);
    rowsByEncounterId.set(row.encounter.id, encounterRows);
  }

  const additionalIds = new Set<string>();
  for (const encounterRows of rowsByEncounterId.values()) {
    const ordered = encounterRows.sort(
      (a, b) =>
        getChartHistoryCreatedAt(a).localeCompare(getChartHistoryCreatedAt(b)) ||
        getChartHistoryRowId(a).localeCompare(getChartHistoryRowId(b)),
    );
    ordered.slice(1).forEach((row) => {
      if (row.chart) additionalIds.add(row.chart.id);
    });
  }

  return additionalIds;
}

function mapLiveChartQueueRecordToItem(
  record: ChartLiveQueueRecord,
): OrderQueueItem {
  return {
    id: record.encounter.id,
    instructionId: record.encounter.encounterNo,
    patientName: record.patient.name,
    guardianName: record.primaryGuardian?.name ?? "보호자 미지정",
    patientAge: getPatientDisplayAge(record.patient),
    patientBreed: record.patient.breed,
    patientSex: getPatientSexLabel(record.patient),
    receptionType: record.encounter.appointmentId ? "예약" : "외래",
    orderName:
      record.encounter.chiefComplaint ??
      record.encounter.visitPurpose ??
      "진료 대기",
    orderType: record.encounter.visitPurpose ?? "진료",
    orderTypeCategory: "treatment",
    requesterName: record.veterinarianName ?? "담당 미정",
    assigneeName: record.veterinarianName,
    startedAt: getShortClockTime(record.encounter.startedAt),
    statusId: getChartQueueStatusId(record.encounter, record.queueEntry),
    time: getShortClockTime(record.queueEntry.enteredAt),
  };
}

function getChartVitals(bundle: ChartBundle) {
  if (bundle.patient.id === "patient-kong") {
    return [
      { label: "체중", value: "2.3kg" },
      { label: "체온", value: "39.1℃" },
      { label: "호흡", value: "24rpm" },
      { label: "혈압", value: "130bpm" },
    ];
  }

  return [
    { label: "체중", value: "5.96kg" },
    { label: "체온", value: "39.3℃" },
    { label: "호흡", value: "20rpm" },
    { label: "혈압", value: "170bpm" },
  ];
}

function useScenarioEncounterSync(workspaceId: string) {
  const searchParams = useSearchParams();
  const lastAppliedQueryEncounterId = useRef<string | null>(null);
  const selectedEncounterId = useChartStore(
    (state) => state.selectedEncounterId,
  );
  const { records: liveQueueRecords, status: liveQueueStatus } =
    useScopedChartLiveQueue(workspaceId);
  const selectEncounter = useChartStore((state) => state.selectEncounter);
  const scenario = getDemoScenarioFromParams(searchParams);
  const queryEncounterId = scenario?.encounterId ?? null;
  const queryEncounterBundle = queryEncounterId
    ? (getChartEncounter(queryEncounterId) ??
      getLiveQueueBundle(queryEncounterId, liveQueueRecords) ??
      getLiveHandoffBundle(queryEncounterId))
    : null;
  const hasValidQueryEncounter =
    queryEncounterId !== null && queryEncounterBundle !== null;

  useEffect(() => {
    if (
      !isLegacySalesDemoWorkspace(workspaceId) ||
      getAuthRuntimeMode().authProvider !== "mock"
    ) return;
    if (liveQueueStatus === "ready" && liveQueueRecords.length === 0) return;
    if (!queryEncounterId || !hasValidQueryEncounter) return;
    if (lastAppliedQueryEncounterId.current === queryEncounterId) return;

    lastAppliedQueryEncounterId.current = queryEncounterId;
    if (selectedEncounterId !== queryEncounterId) {
      selectEncounter(queryEncounterId);
    }
  }, [
    hasValidQueryEncounter,
    liveQueueRecords,
    liveQueueStatus,
    queryEncounterId,
    selectEncounter,
    selectedEncounterId,
    workspaceId,
  ]);
}

function useExplicitChartEncounterId() {
  const searchParams = useSearchParams();
  const scenario = getDemoScenarioFromParams(searchParams);

  return searchParams.get("encounterId") ?? scenario?.encounterId ?? null;
}

function useDemoScenarioChartEncounterId() {
  const searchParams = useSearchParams();
  const scenario = getDemoScenarioFromParams(searchParams);

  return scenario?.encounterId ?? null;
}

export function ChartSidePanel({
  onNavigateWorkspaceSurface,
  workspaceId,
}: ShellComponentProps) {
  const router = useModuleSidePanelRouter();
  const panelPresentation = useModuleSidePanel();
  const passivePanel = Boolean(panelPresentation && (!panelPresentation.isCurrentModule || !panelPresentation.visible));
  const searchParams = useModuleSidePanelSearchParams();
  const selectedEncounterId = useChartStore(
    (state) => state.selectedEncounterId,
  );
  const { records: liveQueueRecords, status: liveQueueStatus, error: liveQueueError } = useScopedChartLiveQueue(workspaceId);
  const requestConsultationCall = useChartStore(
    (state) => state.requestConsultationCall,
  );
  const selectEncounter = useChartStore((state) => state.selectEncounter);
  const { setModulePanelOpen, setSelectedQueueItem } = useLayoutStore();
  const legacySalesDemo =
    isLegacySalesDemoWorkspace(workspaceId) &&
    getAuthRuntimeMode().authProvider === "mock";
  const { selectedDate, todayDate } = useChartOperatingDate(workspaceId);
  const requestedDate = searchParams.get("date");
  const { session: previewAuthSession } = useAuthClient();
  const previewActorHeaders = useMemo(() => getDemoActorHeader(previewAuthSession), [previewAuthSession]);
  const previewReadSeq = useRef(0);
  const foreignPreview = Boolean(panelPresentation?.visible && !panelPresentation.isCurrentModule);
  const refreshPreviewQueue = useCallback(async () => {
    const sequence = ++previewReadSeq.current;
    const queue = useChartStore.getState();
    const scope = { workspaceId, date: selectedDate };
    const sameScope = queue.liveQueueScope?.workspaceId === workspaceId && queue.liveQueueScope.date === selectedDate;
    queue.setLiveQueueState({ scope, status: "loading", records: sameScope ? undefined : [] });
    const result = await loadChartLiveQueue({ actorHeaders: previewActorHeaders, date: selectedDate, workspaceId });
    const latestScope = useChartStore.getState().liveQueueScope;
    if (previewReadSeq.current !== sequence || latestScope?.workspaceId !== workspaceId || latestScope.date !== selectedDate) return;
    queue.setLiveQueueState(result.ok
      ? { scope, status: "ready", records: result.queue }
      : { scope, status: "error", records: [], error: result.denialReason ?? result.error ?? "db_read_failed" });
  }, [previewActorHeaders, selectedDate, workspaceId]);
  useEffect(() => {
    if (!foreignPreview) return;
    void refreshPreviewQueue();
    return () => { previewReadSeq.current += 1; };
  }, [foreignPreview, refreshPreviewQueue]);
  useQueueRealtimeRefresh({
    enabled: foreignPreview,
    onQueueChange: refreshPreviewQueue,
    scopeKey: `chart-sidebar:${selectedDate}`,
    workspaceId,
  });

  const mockItems = useMemo(
    () => (legacySalesDemo ? getChartQueueItems() : emptyChartQueueItems),
    [legacySalesDemo],
  );
  const liveItems = useMemo(
    () => liveQueueRecords.map(mapLiveChartQueueRecordToItem),
    [liveQueueRecords],
  );
  const liveMode = liveQueueStatus === "ready" || liveQueueRecords.length > 0;
  const items = useMemo(
    () => (liveMode ? liveItems : mockItems),
    [liveItems, liveMode, mockItems],
  );
  const explicitQueryEncounterId = useExplicitChartEncounterId();
  useEffect(() => {
    if (passivePanel) return;
    if (requestedDate === null || isIsoOperatingDate(requestedDate)) return;

    router.replace(
      buildWorkspaceSurfaceRoute({
        moduleId: "treatment",
        params: { date: selectedDate },
        search: searchParams,
        workspaceId,
      }),
      { scroll: false },
    );
  }, [passivePanel, requestedDate, router, searchParams, selectedDate, workspaceId]);
  const selectWorkspaceEncounter = (itemId: string) => {
    const href = buildWorkspaceSurfaceRoute({
      moduleId: "treatment",
      params: { encounterId: itemId },
      removeParams: ["chartId", "historyEncounterId", "orderChart"],
      search: searchParams,
      workspaceId,
    });

    selectEncounter(itemId);
    setSelectedQueueItem("treatment", itemId);

    if (onNavigateWorkspaceSurface) {
      onNavigateWorkspaceSurface(href, "treatment");
      return;
    }
  };

  useEffect(() => {
    if (passivePanel) return;
    if (liveMode || items.length === 0) return;
    if (items.some((item) => item.id === selectedEncounterId)) return;
    if (explicitQueryEncounterId) return;
    selectEncounter(
      items.find((item) => item.id === legacySalesDemoDefaultEncounterId)?.id ??
        items[0].id,
    );
  }, [passivePanel, items,
    explicitQueryEncounterId,
    liveMode,
    selectEncounter,
    selectedEncounterId,
  ]);

  return (
    <EmrOrderQueueSidePanel
      emptyObjectLabel="진료 업무"
      getActionItems={(item, onSelect) =>
        getChartQueueActionItems({
          item,
          onRequestCall: () => requestConsultationCall(item.id),
          onSelect,
        })
      }
      getTaskCardItem={getChartTaskCardItem}
      items={items}
      listLabel="진료 대기열"
      loading={liveQueueStatus === "loading"}
      readStatus={liveQueueStatus === "error" ? (liveQueueError === "permission_missing" || liveQueueError === "unauthenticated" ? "permission_denied" : "error") : undefined}
      onRetry={() => {
        if (foreignPreview) void refreshPreviewQueue();
        else void useLayoutStore.getState().moduleRefreshActions.treatment?.onRefresh?.();
      }}
      loadingTitle="진료차트 정보를 불러오는 중입니다"
      selectedDate={selectedDate}
      selectedItemId={selectedEncounterId}
      statuses={getChartQueueStatuses()}
      title="진료/차트"
      todayDate={todayDate}
      typeFilterVisible={false}
      onCollapse={() => setModulePanelOpen(false)}
      onDateChange={(date) => {
        const href = buildWorkspaceSurfaceRoute({
          moduleId: "treatment",
          params: { date },
          removeParams: [
            "chartId",
            "encounterId",
            "historyEncounterId",
            "orderChart",
            "patientId",
            "scenario",
          ],
          search: searchParams,
          workspaceId,
        });
        router.replace(href, { scroll: false });
      }}
      onSelectItem={selectWorkspaceEncounter}
    />
  );
}

export function ChartHeader({ workspaceId }: ShellComponentProps) {
  const selectedEncounterId = useChartStore(
    (state) => state.selectedEncounterId,
  );
  const historyViewEncounterId = useChartStore(
    (state) => state.historyViewEncounterId,
  );
  const chartHistoryRecords = useChartStore(
    (state) => state.chartHistoryRecords,
  );
  const chartHistoryScope = useChartStore((state) => state.chartHistoryScope);
  const { session: authSession } = useAuthClient();
  const actorHeaders = useMemo(
    () => getDemoActorHeader(authSession),
    [authSession],
  );
  const [vitalDialogEncounterId, setVitalDialogEncounterId] = useState<
    string | null
  >(null);
  const { queueScopeMatches, records: liveQueueRecords, status: liveQueueStatus } =
    useScopedChartLiveQueue(workspaceId);
  const allowMockFallback =
    isLegacySalesDemoWorkspace(workspaceId) &&
    getAuthRuntimeMode().authProvider === "mock";
  const activeBundle = getSelectedBundle(
    queueScopeMatches || allowMockFallback ? selectedEncounterId : "",
    liveQueueRecords,
    { allowMockFallback },
  );
  const chartHistoryScopeMatches = Boolean(
    activeBundle &&
    chartHistoryScope?.workspaceId === workspaceId &&
    chartHistoryScope.patientId === activeBundle.patient.id,
  );
  const scopedChartHistoryRecords = useMemo(
    () => (chartHistoryScopeMatches ? chartHistoryRecords : []),
    [chartHistoryRecords, chartHistoryScopeMatches],
  );
  const bundle = getDisplayedChartBundle({
    activeBundle,
    historyRecords: scopedChartHistoryRecords,
    historyViewEncounterId,
  });
  const isHistoricalView = Boolean(
    bundle && activeBundle && bundle.encounter.id !== activeBundle.encounter.id,
  );
  const historicalHistoryRecord = isHistoricalView
    ? scopedChartHistoryRecords.find(
        (record) => record.encounter.id === bundle?.encounter.id,
      )
    : undefined;
  const selectedLiveQueueRecord = liveQueueRecords.find(
    (record) => record.encounter.id === selectedEncounterId,
  );
  const effectiveQueueEntry = isHistoricalView
    ? historicalHistoryRecord?.queueEntry
    : selectedLiveQueueRecord?.queueEntry;
  const isHistoricalWorkflowView = Boolean(
    isHistoricalView &&
      ((bundle?.encounter.status === "waiting" &&
        effectiveQueueEntry?.status === "waiting") ||
        ((bundle?.encounter.status === "in_consultation" ||
          bundle?.encounter.status === "ordered") &&
          (effectiveQueueEntry?.status === "in_progress" ||
            effectiveQueueEntry?.status === "called"))),
  );
  const isHistoricalReadOnlyView =
    isHistoricalView && !isHistoricalWorkflowView;
  const { openGuardianProfile, openPatientProfile } =
    useChartPatientGuardianProfileActions({
      patient: bundle?.patient,
      primaryGuardian: bundle?.primaryGuardian,
    });
  const chartStartLocked =
    bundle?.encounter.status === "waiting" &&
    effectiveQueueEntry?.status === "waiting";
  const latestVitals = usePatientLatestVitalItems({
    actorHeaders,
    encounterId: bundle?.encounter.id,
    fallbackItems:
      bundle && allowMockFallback ? getChartVitals(bundle) : undefined,
    workspaceId,
  });

  if (!bundle) {
    const initialLoading = liveQueueStatus === "idle" || liveQueueStatus === "loading";
    return (
      <EmrMainContentHeader heightMode="fixed" aria-hidden={!initialLoading || undefined}>
        {initialLoading ? (
          <ChartPatientContextBar
            loading
            patientName=""
            patientMeta=""
            guardianName=""
            guardianPhone=""
            doctorName=""
            vitalItems={latestVitals.items}
            memoItems={[
              { label: "방문목적", summary: "" },
              { label: "보호자메모", summary: "" },
              { label: "환자메모", summary: "" },
              { label: "수납메모", summary: "", disabled: true },
            ]}
          />
        ) : null}
      </EmrMainContentHeader>
    );
  }

  if (chartStartLocked) return null;

  const veterinarianName = getChartBundleVeterinarianName(bundle);
  const queueStatus = effectiveQueueEntry?.status;
  const vitalWriteStateAllowed =
    bundle.encounter.status === "in_consultation" &&
    queueStatus === "in_progress";
  const vitalActionDisabled =
    isHistoricalReadOnlyView ||
    !vitalWriteStateAllowed ||
    !latestVitals.canWriteVitals ||
    latestVitals.vitalSettingsStatus !== "ready";
  const vitalActionDisabledReason = isHistoricalReadOnlyView
    ? "과거 차트 보기에서는 바이탈을 수정할 수 없습니다."
    : !vitalWriteStateAllowed
      ? "진료 중인 접수에서만 바이탈을 입력할 수 있습니다."
      : latestVitals.vitalSettingsStatus === "error"
        ? "바이탈 필수 입력 설정을 불러오지 못했습니다. 다시 시도해 주세요."
      : latestVitals.vitalSettingsStatus === "loading"
        ? "바이탈 필수 입력 설정을 확인하는 중입니다."
      : latestVitals.status === "loading"
        ? "바이탈 입력 권한을 확인하고 있습니다."
        : latestVitals.status === "error"
          ? "바이탈 입력 권한을 확인하지 못했습니다."
          : "바이탈을 입력할 권한이 없습니다.";
  const currentEncounterVital =
    latestVitals.vital?.encounterId === bundle.encounter.id
      ? latestVitals.vital
      : undefined;
  const patientNotes = [
    bundle.patient.allergyNote,
    bundle.patient.handlingCautionNote,
    bundle.patient.specialNote,
  ].filter((note): note is string => Boolean(note));

  return (
    <>
      <EmrMainContentHeader heightMode="fixed">
        <ChartPatientContextBar
          patientName={bundle.patient.name}
          patientMeta={[
            bundle.patient.breed ?? getSpeciesLabel(bundle.patient),
            getPatientSexLabel(bundle.patient),
            getPatientDisplayAge(bundle.patient),
          ].join(" · ")}
          patientInteraction={{
            ariaLabel: `${bundle.patient.name} 환자 프로필 열기`,
            onActivate: openPatientProfile,
            preview: (
              <ChartProfilePreviewCard
                onOpenProfile={openPatientProfile}
                kind="patient"
                title={bundle.patient.name}
                items={[
                  {
                    label: "축종·품종",
                    value: `${getSpeciesLabel(bundle.patient)} · ${bundle.patient.breed ?? "품종 미입력"}`,
                  },
                  {
                    label: "나이",
                    value: getPatientDisplayAge(bundle.patient),
                  },
                  { label: "성별", value: getPatientSexLabel(bundle.patient) },
                ]}
                notes={patientNotes}
              />
            ),
          }}
          guardianName={`${bundle.primaryGuardian?.name ?? "보호자 미지정"}${bundle.primaryGuardian ? "(주보호자)" : ""}`}
          guardianPhone={
            bundle.primaryGuardian?.mobilePhone ??
            bundle.primaryGuardian?.phone ??
            "연락처 미입력"
          }
          guardianInteraction={
            bundle.primaryGuardian
              ? {
                  ariaLabel: `${bundle.primaryGuardian.name} 보호자 프로필 열기`,
                  onActivate: openGuardianProfile,
                  preview: (
                    <ChartProfilePreviewCard
                      onOpenProfile={openGuardianProfile}
                      kind="guardian"
                      title={bundle.primaryGuardian.name}
                      items={[
                        {
                          label: "대표 연락처",
                          value:
                            bundle.primaryGuardian.mobilePhone ??
                            bundle.primaryGuardian.phone,
                        },
                        {
                          label: "이메일",
                          value: bundle.primaryGuardian.email,
                        },
                        {
                          label: "환자 관계",
                          value: `${bundle.patient.name}의 주보호자`,
                        },
                      ]}
                    />
                  ),
                }
              : undefined
          }
          vitalItems={latestVitals.items}
          vitalAction={{
            ariaLabel: currentEncounterVital
              ? "오늘 바이탈 수정"
              : "오늘 바이탈 입력",
            disabled: vitalActionDisabled,
            disabledReason: vitalActionDisabledReason,
            onActivate: () => setVitalDialogEncounterId(bundle.encounter.id),
          }}
          doctorName={veterinarianName}
          memoItems={[
            {
              label: "방문목적",
              summary:
                bundle.encounter.visitPurpose ??
                bundle.encounter.chiefComplaint ??
                "방문 목적 기록 없음",
            },
            {
              label: "보호자메모",
              summary: bundle.primaryGuardian?.memo ?? "보호자 메모 없음",
            },
            {
              label: "환자메모",
              summary: patientNotes.join(" · ") || "환자 특이 메모 없음",
            },
            {
              label: "수납메모",
              disabled: true,
              summary: "수납 화면 연동 후 사용할 수 있습니다.",
            },
          ]}
        />
      </EmrMainContentHeader>
      <ChartVitalDialog
        actorHeaders={actorHeaders}
        encounterId={bundle.encounter.id}
        measurement={currentEncounterVital}
        mode="in_consultation"
        open={vitalDialogEncounterId === bundle.encounter.id}
        onOpenChange={(open) =>
          setVitalDialogEncounterId(open ? bundle.encounter.id : null)
        }
        onSaved={async (vital) => {
          await latestVitals.replaceVital(vital);
          toast.success("바이탈을 저장했습니다.");
        }}
        vitalSettings={latestVitals.vitalSettings}
        workspaceId={workspaceId}
      />
    </>
  );
}

export function ChartContentAside({ workspaceId }: ShellComponentProps) {
  const bundle = useDisplayedChartBundle(workspaceId);
  if (!bundle) return null;
  return <ChartHistoryAside key={`${workspaceId}:${bundle.patient.id}`} workspaceId={workspaceId} bundle={bundle} />;
}

const chartHistoryStatuses = ["waiting", "in_consultation", "ordered", "ready_for_billing", "completed", "cancelled"] as const;
type ChartHistoryFilters = { dates: HistoryDateRange; statuses: Array<(typeof chartHistoryStatuses)[number]>; veterinarians: string[] };
const emptyChartHistoryFilters: ChartHistoryFilters = { dates: emptyHistoryDateRange, statuses: [], veterinarians: [] };

function ChartHistoryAside({ workspaceId, bundle }: { workspaceId: string; bundle: ChartBundle }) {
  const activeBundle = useActiveChartBundle(workspaceId);
  const search = useHistorySearch();
  const searchTriggerRef = useRef<HTMLButtonElement>(null);
  const [direction, setDirection] = useState<HistorySortDirection>("newest");
  const [filters, setFilters] = useState(emptyChartHistoryFilters);
  const [draftFilters, setDraftFilters] = useState(emptyChartHistoryFilters);
  const [filterOpen, setFilterOpen] = useState(false);
  const resetFilters = () => { setFilters(emptyChartHistoryFilters); setCollapsedHistoryGroups(new Set()); };
  const { hydrated, session, hydrate } = useAuthClient();
  useEffect(() => { hydrate(); }, [hydrate]);
  const personalProfile = useCurrentPersonalProfile({ hydrated, session });
  const encounterCharts = useChartStore((state) => state.encounterCharts);
  const encounterChartsScope = useChartStore((state) => state.encounterChartsScope);
  const selectedChartId = useChartStore((state) => state.selectedChartId);
  const selectHistoryChart = useChartStore((state) => state.selectHistoryChart);
  const selectHistoryEncounter = useChartStore(
    (state) => state.selectHistoryEncounter,
  );
  const requestConsultationCall = useChartStore(
    (state) => state.requestConsultationCall,
  );
  const createChart = useChartStore((state) => state.createEncounterChart);
  const creatingChart = useChartStore((state) => state.encounterChartCreating);
  const chartsMatch = encounterChartsScope === `${workspaceId}:${session?.id ?? "signed-out"}:${bundle?.encounter.id ?? ""}`;
  const selectedEncounterId = useChartStore(
    (state) => state.selectedEncounterId,
  );
  const chartHistoryError = useChartStore((state) => state.chartHistoryError);
  const chartHistoryRecords = useChartStore(
    (state) => state.chartHistoryRecords,
  );
  const chartHistoryScope = useChartStore((state) => state.chartHistoryScope);
  const chartHistoryStatus = useChartStore((state) => state.chartHistoryStatus);
  const chartHistoryTotalCount = useChartStore(
    (state) => state.chartHistoryTotalCount,
  );
  const requestChartHistoryRefresh = useChartStore(
    (state) => state.requestChartHistoryRefresh,
  );
  const newChartDialogOpen = useChartStore(
    (state) => state.newChartDialogOpen,
  );
  const setNewChartDialogOpen = useChartStore(
    (state) => state.setNewChartDialogOpen,
  );
  const setContentAsideOpen = useLayoutStore(
    (state) => state.setContentAsideOpen,
  );
  const [collapsedHistoryGroups, setCollapsedHistoryGroups] = useState<
    Set<string>
  >(() => new Set());
  const [historyDateMode, setHistoryDateMode] =
    useState<ChartHistoryDateMode>("visit");
  const [newChartEncounterId, setNewChartEncounterId] = useState("");
  const [pastWaitingRecord, setPastWaitingRecord] =
    useState<ChartHistoryRow | null>(null);
  const { todayDate } = useChartOperatingDate(workspaceId);
  const liveHistoryScopeMatches = Boolean(
    bundle &&
    chartHistoryScope?.workspaceId === workspaceId &&
    chartHistoryScope.patientId === bundle.patient.id,
  );
  const usesLiveHistory =
    !isLegacySalesDemoWorkspace(workspaceId) ||
    getAuthRuntimeMode().authProvider === "supabase";
  const liveHistoryRows =
    usesLiveHistory &&
    liveHistoryScopeMatches &&
    chartHistoryStatus === "ready"
      ? chartHistoryRecords
      : undefined;
  const historyRows = useMemo(
    () =>
      bundle
        ? usesLiveHistory
          ? liveHistoryRows ?? []
          : getChartHistoryRowsForBundle(bundle)
        : [],
    [bundle, liveHistoryRows, usesLiveHistory],
  );
  const displayedHistoryRows = useMemo(
    () =>
      bundle &&
      chartsMatch &&
      (!usesLiveHistory ||
        (liveHistoryScopeMatches && chartHistoryStatus === "ready"))
        ? mergeCurrentEncounterChartsIntoHistory({
            bundle,
            charts: encounterCharts,
            historyRows,
          })
        : historyRows,
    [
      bundle,
      chartHistoryStatus,
      chartsMatch,
      encounterCharts,
      historyRows,
      liveHistoryScopeMatches,
      usesLiveHistory,
    ],
  );
  const historyCount =
    liveHistoryScopeMatches && chartHistoryStatus === "ready"
      ? Math.max(chartHistoryTotalCount, displayedHistoryRows.length)
      : displayedHistoryRows.length;
  const additionalChartIds = useMemo(
    () => getAdditionalChartIds(displayedHistoryRows),
    [displayedHistoryRows],
  );
  const veterinarianOptions = useMemo(() => Array.from(new Set(displayedHistoryRows.map((row) => getChartHistoryVeterinarianName(row, bundle)))), [bundle, displayedHistoryRows]);
  const visibleHistoryRows = useMemo(() => displayedHistoryRows.filter((row) => {
    const date = historyDateMode === "created" ? getChartHistoryCreatedAt(row) : getEncounterVisitAt(row.encounter);
    return matchesHistoryDate(date, filters.dates) &&
      (!filters.statuses.length || filters.statuses.includes(row.encounter.status)) &&
      (!filters.veterinarians.length || filters.veterinarians.includes(getChartHistoryVeterinarianName(row, bundle))) &&
      matchesHistoryQuery(search.searchQuery, [row.encounter.encounterNo, row.encounter.visitPurpose, row.encounter.chiefComplaint, getChartHistoryVeterinarianName(row, bundle), getStatusLabel("encounter", row.encounter.status), ...row.diagnoses.map((diagnosis) => diagnosis.diagnosisText), row.chart?.assessment]);
  }), [bundle, displayedHistoryRows, filters, historyDateMode, search.searchQuery]);
  const historyGroups = useMemo(
    () => {
      const orderedRows = [...visibleHistoryRows].sort((a, b) => {
        const aGroupAt =
          historyDateMode === "created"
            ? getChartHistoryCreatedAt(a)
            : getEncounterVisitAt(a.encounter);
        const bGroupAt =
          historyDateMode === "created"
            ? getChartHistoryCreatedAt(b)
            : getEncounterVisitAt(b.encounter);

        return (
          compareHistoryDates(aGroupAt, bGroupAt, direction) ||
          compareHistoryDates(getChartHistoryCreatedAt(a), getChartHistoryCreatedAt(b), direction) ||
          getChartHistoryRowId(b).localeCompare(getChartHistoryRowId(a))
        );
      });

      return orderedRows.reduce<Array<{ date: string; rows: ChartHistoryRow[] }>>(
        (groups, row) => {
          const groupAt =
            historyDateMode === "created"
              ? getChartHistoryCreatedAt(row)
              : getEncounterVisitAt(row.encounter);
          const date = getShortDateTime(groupAt).slice(0, 8);
          const group = groups.find((item) => item.date === date);

          if (group) {
            group.rows.push(row);
          } else {
            groups.push({ date, rows: [row] });
          }

          return groups;
        },
        [],
      );
    },
    [visibleHistoryRows, historyDateMode, direction],
  );
  const newChartCandidates = useMemo(
    () =>
      getNewChartEncounterCandidates({
        activeBundle,
        historyRows: displayedHistoryRows,
      }),
    [activeBundle, displayedHistoryRows],
  );
  const availableNewChartCandidates = useMemo(
    () =>
      newChartCandidates.filter((candidate) =>
        chartCreationEncounterStatuses.has(candidate.encounter.status),
      ),
    [newChartCandidates],
  );
  const unavailableNewChartCandidates = useMemo(
    () =>
      newChartCandidates.filter(
        (candidate) =>
          !chartCreationEncounterStatuses.has(candidate.encounter.status),
      ),
    [newChartCandidates],
  );
  const defaultNewChartEncounterId =
    availableNewChartCandidates.find(
      (candidate) => candidate.encounter.id === selectedEncounterId,
    )?.encounter.id ?? "";
  const resolvedNewChartEncounterId =
    newChartEncounterId || defaultNewChartEncounterId;
  const selectedNewChartCandidate = newChartCandidates.find(
    (candidate) => candidate.encounter.id === resolvedNewChartEncounterId,
  );
  const historyReadyForSelection =
    !usesLiveHistory ||
    (liveHistoryScopeMatches && chartHistoryStatus === "ready");
  const openNewChartDialog = () => {
    setNewChartEncounterId(defaultNewChartEncounterId);
    setNewChartDialogOpen(true);
  };
  const toggleHistoryGroup = (date: string) => {
    setCollapsedHistoryGroups((current) => {
      const next = new Set(current);

      if (next.has(date)) {
        next.delete(date);
      } else {
        next.add(date);
      }

      return next;
    });
  };

  const selectedHistoryGroupDate = useMemo(() => {
    const selectedRow = displayedHistoryRows.find(
      (row) => row.chart?.id === selectedChartId,
    );
    if (!selectedRow) return "";
    const groupAt =
      historyDateMode === "created"
        ? getChartHistoryCreatedAt(selectedRow)
        : getEncounterVisitAt(selectedRow.encounter);
    return getShortDateTime(groupAt).slice(0, 8);
  }, [displayedHistoryRows, historyDateMode, selectedChartId]);

  const filterActive = Boolean(filters.dates.start || filters.statuses.length || filters.veterinarians.length);
  const filterSummary = [
    filters.dates.start ? `${historyDateMode === "created" ? "작성일" : "진료일"} ${filters.dates.start}–${filters.dates.end}` : "",
    filters.statuses.length ? `진료 상태 ${filters.statuses.map((status) => getStatusLabel("encounter", status)).join(", ")}` : "",
    filters.veterinarians.length ? `담당 수의사 ${filters.veterinarians.join(", ")}` : "",
  ].filter(Boolean).join(" · ");

  if (!bundle) return null;

  return (
    <EmrContentAsidePanel id="chart-content-aside" className={historyLayoutStyles.panel}>
      <EmrContentAsideHeader
        count={visibleHistoryRows.length}
        label="차트 이력"
        className={historyLayoutStyles.header}
        search={search.open ? <EmrHistorySearch search={search} onQueryChange={() => setCollapsedHistoryGroups(new Set())} label="차트 이력 검색" onClose={() => { search.clear(); search.setOpen(false); requestAnimationFrame(() => searchTriggerRef.current?.focus()); }} /> : null}
        collapseAriaLabel="차트 이력 목록 접기"
        onCollapse={() => setContentAsideOpen(false)}
        actions={
          <>
            <EmrHistorySortButton direction={direction} onChange={setDirection} dateLabel={historyDateMode === "created" ? "작성일" : "진료일"} />
            <EmrHistoryFilterPopover open={filterOpen} onOpen={() => { setDraftFilters(filters); setFilterOpen(true); }} trigger={<EmrListHeaderIconButton ariaLabel="필터" aria-pressed={filterActive} className="relative [&>span]:overflow-visible"><CdsActionsListFilterIcon className="size-4" />{filterActive ? <span data-slot="history-filter-indicator" aria-hidden="true" className="pointer-events-none absolute right-[var(--clair-spacing-1)] top-[var(--clair-spacing-1)] size-[var(--clair-spacing-6)] rounded-full bg-[var(--clair-color-atomic-sky-500)]" /> : null}</EmrListHeaderIconButton>} tooltip={`필터 · ${filterSummary || "적용한 조건 없음"}`} title="차트 이력 필터" dateLabel={historyDateMode === "created" ? "작성일" : "진료일"} dates={draftFilters.dates} onDatesChange={(dates) => setDraftFilters((current) => ({ ...current, dates }))} onCancel={() => setFilterOpen(false)} onReset={() => setDraftFilters(emptyChartHistoryFilters)} onApply={() => { setFilters(draftFilters); setCollapsedHistoryGroups(new Set()); setFilterOpen(false); }}>
              <FieldSet className="gap-2!"><FieldLegend variant="label">진료 상태</FieldLegend><FieldGroup className="grid grid-cols-2 gap-2!">
                {chartHistoryStatuses.map((status) => <Field key={status} orientation="horizontal"><Checkbox id={`chart-history-status-${status}`} checked={draftFilters.statuses.includes(status)} onCheckedChange={(checked) => setDraftFilters((current) => ({ ...current, statuses: checked ? [...current.statuses, status] : current.statuses.filter((value) => value !== status) }))} /><FieldLabel htmlFor={`chart-history-status-${status}`}>{getStatusLabel("encounter", status)}</FieldLabel></Field>)}
              </FieldGroup></FieldSet>
              <FieldSet className="gap-2!"><FieldLegend variant="label">담당 수의사</FieldLegend><FieldGroup className="grid grid-cols-2 gap-2!">
                {veterinarianOptions.map((name, index) => <Field key={name} orientation="horizontal"><Checkbox id={`chart-history-vet-${index}`} checked={draftFilters.veterinarians.includes(name)} onCheckedChange={(checked) => setDraftFilters((current) => ({ ...current, veterinarians: checked ? [...current.veterinarians, name] : current.veterinarians.filter((value) => value !== name) }))} /><FieldLabel htmlFor={`chart-history-vet-${index}`}>{name}</FieldLabel></Field>)}
              </FieldGroup></FieldSet>
            </EmrHistoryFilterPopover>
            {!search.open ? <EmrListHeaderIconButton ref={searchTriggerRef} ariaLabel="검색" onClick={() => search.setOpen(true)}>
              <CdsActionsSearchIcon className="size-4" />
            </EmrListHeaderIconButton> : null}
          </>
        }
      />
      <div className="h-px w-full shrink-0 bg-[var(--emr-border-default)]" />
      <span className="sr-only" role="status" aria-live="polite">결과 {visibleHistoryRows.length} / 전체 {historyCount}건</span>
      <div
        className="flex shrink-0 items-center px-1 py-2"
        data-testid="chart-history-date-mode-toolbar"
      >
        <SegmentedControl
          aria-label="차트 이력 표시 기준"
          items={chartHistoryDateModeItems}
          size="sm"
          value={historyDateMode}
          onValueChange={setHistoryDateMode}
        />
      </div>
      <ScrollArea
        className={historyLayoutStyles.scrollArea}
        data-testid="chart-history-list-scroll-area"
      >
        <div className={historyLayoutStyles.groups}>
          {liveHistoryScopeMatches && chartHistoryStatus === "loading" ? (
            <div
              className="flex items-center gap-2 px-2 py-3 emr-text-metadata text-[var(--emr-text-secondary)]"
              data-testid="chart-history-loading-state"
              role="status"
            >
              <Skeleton className="h-3 w-20 motion-reduce:animate-none" />
              <span className="sr-only">차트 이력을 불러오는 중입니다</span>
            </div>
          ) : null}
          {liveHistoryScopeMatches && chartHistoryStatus === "error" ? (
            <EmrInlineAlert
              severity="error"
              title="차트 이력을 불러오지 못했습니다"
              action={
                <Button
                  size="sm"
                  variant="outline"
                  onClick={requestChartHistoryRefresh}
                >
                  다시 시도
                </Button>
              }
              testId="chart-history-error-alert"
            >
              {chartHistoryError === "permission_missing"
                ? "현재 계정의 차트 조회 권한을 확인해 주세요."
                : "연결 상태를 확인한 뒤 다시 시도해 주세요."}
            </EmrInlineAlert>
          ) : null}
          {historyGroups.map((group) => (
            <EmrContentHistoryGroup
              key={group.date}
              collapsed={
                group.date !== selectedHistoryGroupDate &&
                collapsedHistoryGroups.has(group.date)
              }
              count={group.rows.length}
              dataTestId={`chart-history-group-${group.date}`}
              icon={
                <CdsFilesCalendarIcon
                  aria-hidden="true"
                  className="size-[var(--emr-content-history-group-action-icon-size)] shrink-0 text-[var(--emr-content-history-group-title-icon)]"
                  data-testid="chart-history-group-calendar"
                />
              }
              label={group.date}
              onToggle={() => toggleHistoryGroup(group.date)}
            >
              {group.rows.map((row) => (
                <ChartHistoryItem
                  key={getChartHistoryRowId(row)}
                  bundle={bundle}
                  dateMode={historyDateMode}
                  isAdditional={Boolean(
                    row.chart && additionalChartIds.has(row.chart.id),
                  )}
                  mode="visit"
                  row={row}
                  selected={Boolean(row.chart?.id === selectedChartId)}
                  onSelect={async () => {
                    const chart = row.chart;
                    if (!chart) {
                      const visitDate =
                        getOperatingDateFromIso(
                          getEncounterVisitAt(row.encounter),
                        ) ?? getEncounterVisitAt(row.encounter).slice(0, 10);
                      if (visitDate < todayDate) {
                        setPastWaitingRecord(row);
                        return;
                      }
                      await selectHistoryEncounter(row.encounter.id);
                      requestConsultationCall(row.encounter.id);
                      return;
                    }
                    const selected = await selectHistoryChart(
                      row.encounter.id,
                      chart.id,
                      () => {
                        const url = new URL(window.location.href);
                        if (row.encounter.id === selectedEncounterId) {
                          url.searchParams.delete("historyEncounterId");
                        } else {
                          url.searchParams.delete("orderChart");
                          url.searchParams.set(
                            "historyEncounterId",
                            row.encounter.id,
                          );
                        }
                        url.searchParams.set("chartId", chart.id);
                        window.history.replaceState(
                          window.history.state,
                          "",
                          `${url.pathname}${url.search}`,
                        );
                      },
                    );
                    if (!selected) return;
                  }}
                />
              ))}
            </EmrContentHistoryGroup>
          ))}
          {!historyGroups.length && chartHistoryStatus !== "loading" && chartHistoryStatus !== "error" ? (
            <div className="flex min-h-52 items-center justify-center">
              <EmrEmptyState
                kind={!displayedHistoryRows.length ? "no-data" : search.searchQuery.trim() ? "no-search-results" : "no-filter-results"}
                priority="supporting" surface="content"
                title={!displayedHistoryRows.length ? "차트 이력이 없습니다" : search.searchQuery.trim() ? "검색 결과가 없습니다" : "조건에 맞는 차트가 없습니다"}
                description={!displayedHistoryRows.length ? "작성된 차트가 있으면 선택한 날짜 기준으로 표시됩니다." : "검색어와 필터 조건을 확인해 주세요."}
                primaryAction={displayedHistoryRows.length && Boolean(filters.dates.start || filters.statuses.length || filters.veterinarians.length) ? <Button size="sm" variant="outline" onClick={resetFilters}>필터 해제</Button> : undefined}
                testId="chart-history-empty-state"
              />
            </div>
          ) : null}
        </div>
      </ScrollArea>
      <div
        className="flex shrink-0 justify-end gap-2 border-t border-[var(--emr-border-default)] bg-[var(--emr-surface-workspace)] py-3"
        data-testid="chart-history-footer-actions"
      >
        <Button pending={creatingChart}
          size="xs"
          variant="outline"
          className="bg-card"
          disabled={!createChart || creatingChart}
          onClick={openNewChartDialog}
        >
          {creatingChart ? "생성 중" : "+ 새 차트"}
        </Button>
      </div>
      <Dialog
        open={newChartDialogOpen}
        onOpenChange={(open) => {
          if (creatingChart) return;
          setNewChartDialogOpen(open);
          if (!open) setNewChartEncounterId("");
        }}
      >
        <EmrDialogShell
          variant="form"
          title="새 차트를 어느 진료에 추가하시겠습니까?"
          description="방문 목적과 진료 일시를 확인한 뒤 차트를 추가할 진료를 선택해 주세요."
          primaryAction={
            <Button pending={creatingChart}
              size="sm"
              disabled={
                !historyReadyForSelection ||
                !selectedNewChartCandidate ||
                !chartCreationEncounterStatuses.has(
                  selectedNewChartCandidate.encounter.status,
                ) ||
                creatingChart
              }
              onClick={async () => {
                if (!selectedNewChartCandidate || !createChart) return;
                const created = await createChart(
                  selectedNewChartCandidate.encounter.id,
                );
                if (!created) return;
                setNewChartDialogOpen(false);
                // Hosted sends no realtime event when a chart reopens the visit.
                void useLayoutStore.getState().moduleRefreshActions.treatment?.onRefresh?.();
              }}
            >
              {creatingChart ? "추가 중" : "선택한 진료에 차트 추가"}
            </Button>
          }
          secondaryAction={
            <Button
              size="sm"
              variant="outline"
              disabled={creatingChart}
              onClick={() => setNewChartDialogOpen(false)}
            >
              취소
            </Button>
          }
        >
          {!historyReadyForSelection && chartHistoryStatus === "loading" ? (
            <div
              className="flex min-h-28 items-center gap-2 text-[var(--emr-text-secondary)]"
              data-testid="new-chart-encounter-loading"
              role="status"
            >
              <Skeleton className="h-4 w-28 motion-reduce:animate-none" />
              <span className="sr-only">진료 목록을 불러오는 중입니다</span>
            </div>
          ) : null}
          {!historyReadyForSelection && chartHistoryStatus === "error" ? (
            <EmrInlineAlert
              severity="error"
              title="진료 목록을 불러오지 못했습니다"
              action={
                <Button
                  size="sm"
                  variant="outline"
                  onClick={requestChartHistoryRefresh}
                >
                  다시 시도
                </Button>
              }
              testId="new-chart-encounter-error"
            >
              연결 상태를 확인한 뒤 다시 시도해 주세요.
            </EmrInlineAlert>
          ) : null}
          {historyReadyForSelection ? (
            <div className="grid gap-5">
              <NewChartEncounterSection
                candidates={availableNewChartCandidates}
                currentViewedEncounterId={bundle.encounter.id}
                emptyMessage="차트를 추가할 수 있는 진행 중 진료가 없습니다."
                label="추가 가능한 진료"
                selectedEncounterId={resolvedNewChartEncounterId}
                onSelect={setNewChartEncounterId}
              />
              {unavailableNewChartCandidates.length ? (
                <NewChartEncounterSection
                  candidates={unavailableNewChartCandidates}
                  currentViewedEncounterId={bundle.encounter.id}
                  label="추가할 수 없는 진료"
                  selectedEncounterId={resolvedNewChartEncounterId}
                  onSelect={setNewChartEncounterId}
                />
              ) : null}
              {selectedNewChartCandidate ? (
                <div
                  className="rounded-lg border border-[var(--emr-border-default)] bg-[var(--emr-surface-muted)] px-3 py-2.5 emr-text-metadata text-[var(--emr-text-secondary)]"
                  data-testid="new-chart-selection-summary"
                >
                  <p className="font-medium text-[var(--emr-text-primary)]">
                    {getShortDateTime(
                      getEncounterVisitAt(selectedNewChartCandidate.encounter),
                    ).slice(0, 8)}{" "}
                    {getEncounterVisitPurpose(
                      selectedNewChartCandidate.encounter,
                    )}{" "}
                    진료에 추가합니다.
                  </p>
                  <p className="mt-1">
                    새 차트 담당자: {personalProfile?.displayName ?? "현재 로그인 사용자"} · 오늘 작성
                  </p>
                </div>
              ) : null}
            </div>
          ) : null}
        </EmrDialogShell>
      </Dialog>
      <Dialog
        open={Boolean(pastWaitingRecord)}
        onOpenChange={(open) => {
          if (!open) setPastWaitingRecord(null);
        }}
      >
        <EmrDialogShell
          variant="confirm"
          title="지난 접수 건을 호출하시겠습니까?"
          description={
            pastWaitingRecord
              ? `${getShortDateTime(getEncounterVisitAt(pastWaitingRecord.encounter)).slice(0, 8)}에 등록된 접수입니다. 호출하면 지금 진료를 시작하고 차트는 오늘 날짜로 생성됩니다.`
              : undefined
          }
          primaryAction={
            <Button
              size="sm"
              onClick={async () => {
                if (!pastWaitingRecord) return;
                const encounterId = pastWaitingRecord.encounter.id;
                setPastWaitingRecord(null);
                await selectHistoryEncounter(encounterId);
                requestConsultationCall(encounterId);
              }}
            >
              계속해서 호출하기
            </Button>
          }
          secondaryAction={
            <Button
              size="sm"
              variant="outline"
              onClick={() => setPastWaitingRecord(null)}
            >
              취소
            </Button>
          }
        />
      </Dialog>
    </EmrContentAsidePanel>
  );
}

function NewChartEncounterSection({
  candidates,
  currentViewedEncounterId,
  emptyMessage,
  label,
  onSelect,
  selectedEncounterId,
}: {
  candidates: NewChartEncounterCandidate[];
  currentViewedEncounterId: string;
  emptyMessage?: string;
  label: string;
  onSelect: (encounterId: string) => void;
  selectedEncounterId: string;
}) {
  return (
    <section aria-label={label} className="grid gap-2">
      <h3 className="emr-text-metadata font-semibold text-[var(--emr-text-primary)]">
        {label}
      </h3>
      {candidates.length ? (
        <div className="grid gap-2">
          {candidates.map((candidate) => {
            const { encounter } = candidate;
            const selectable = chartCreationEncounterStatuses.has(
              encounter.status,
            );
            const selected = encounter.id === selectedEncounterId;
            const currentlyViewed = encounter.id === currentViewedEncounterId;
            const unavailableTooltipId = `new-chart-unavailable-${encounter.id}`;
            const option = (
              <button
                key={encounter.id}
                type="button"
                aria-describedby={
                  selectable ? undefined : unavailableTooltipId
                }
                aria-disabled={!selectable}
                aria-pressed={selected}
                className={cn(
                  "grid w-full grid-cols-[16px_minmax(0,1fr)] gap-3 rounded-lg border px-3 py-3 text-left outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50",
                  selected
                    ? "border-[var(--emr-state-selected-border)] bg-[var(--emr-state-selected)]"
                    : "border-[var(--emr-border-default)] bg-[var(--emr-surface-panel)]",
                  selectable
                    ? "cursor-pointer hover:bg-[var(--emr-state-hover)]"
                    : "cursor-not-allowed text-[var(--emr-text-disabled)] opacity-65",
                )}
                data-testid={`new-chart-encounter-${encounter.id}`}
                onClick={() => {
                  if (selectable) onSelect(encounter.id);
                }}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "mt-0.5 flex size-4 items-center justify-center rounded-full border",
                    selected
                      ? "border-primary"
                      : "border-[var(--emr-border-strong)]",
                  )}
                >
                  {selected ? (
                    <span className="size-2 rounded-full bg-primary" />
                  ) : null}
                </span>
                <span className="grid min-w-0 gap-1">
                  <span className="flex min-w-0 items-center gap-2">
                    <strong className="min-w-0 flex-1 truncate emr-text-dense font-semibold text-[var(--emr-text-primary)]">
                      {getEncounterVisitPurpose(encounter)}
                    </strong>
                    {currentlyViewed ? (
                      <Badge
                        variant="outline"
                        className="h-5 shrink-0 rounded-md px-1.5 emr-text-micro"
                      >
                        현재 보고 있는 진료
                      </Badge>
                    ) : null}
                  </span>
                  <span className="emr-text-metadata text-[var(--emr-text-secondary)]">
                    {getShortDateTime(getEncounterVisitAt(encounter))} · 담당{" "}
                    {candidate.veterinarianName ??
                      getChartStaffName(encounter.primaryVeterinarianId) ??
                      "미정"}
                  </span>
                  <span className="flex flex-wrap items-center gap-x-2 gap-y-1 emr-text-micro text-[var(--emr-text-tertiary)]">
                    <span>{getNewChartEncounterStatusLabel(encounter)}</span>
                    <span aria-hidden="true">·</span>
                    <span>기존 차트 {candidate.chartCount}개</span>
                    {!selectable ? (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-medium">차트 추가 불가</span>
                      </>
                    ) : null}
                  </span>
                </span>
              </button>
            );

            if (selectable) return option;

            return (
              <span
                key={encounter.id}
                className="group relative block rounded-lg"
              >
                {option}
                <span
                  id={unavailableTooltipId}
                  role="tooltip"
                  className="pointer-events-none invisible absolute right-2 top-full z-50 mt-1 w-max max-w-[min(320px,calc(100vw-32px))] rounded-md bg-foreground px-3 py-1.5 text-xs text-background opacity-0 shadow-md transition-opacity group-hover:visible group-hover:opacity-100 group-focus-within:visible group-focus-within:opacity-100"
                >
                  {getNewChartUnavailableReason(encounter)}
                </span>
              </span>
            );
          })}
        </div>
      ) : (
        <p className="rounded-lg border border-dashed border-[var(--emr-border-default)] px-3 py-4 emr-text-metadata text-[var(--emr-text-secondary)]">
          {emptyMessage ?? "표시할 진료가 없습니다."}
        </p>
      )}
    </section>
  );
}

function ChartInlineHistoryPanel({
  activeEncounterId,
  bundle,
  collapseContentId,
  historyError,
  historyRows,
  historyStatus,
  onCollapse,
  onRetry,
  onSelectEncounter,
}: {
  activeEncounterId: string;
  bundle: ChartBundle;
  collapseContentId: string;
  historyError?: string;
  historyRows: ChartHistoryRow[];
  historyStatus: "idle" | "loading" | "ready" | "error";
  onCollapse: () => void;
  onRetry: () => void;
  onSelectEncounter: (encounterId: string) => void;
}) {
  const [query, setQuery] = useState("");
  const normalizedQuery = query.trim().toLocaleLowerCase("ko-KR");
  const priorDiagnosisRows = useMemo(
    () => {
      const rowsByEncounterId = new Map<string, ChartHistoryRow>();
      for (const row of historyRows) {
        if (
          row.chart &&
          row.encounter.id !== activeEncounterId &&
          !rowsByEncounterId.has(row.encounter.id)
        ) {
          rowsByEncounterId.set(row.encounter.id, row);
        }
      }
      return [...rowsByEncounterId.values()];
    },
    [activeEncounterId, historyRows],
  );
  const visibleRows = useMemo(
    () =>
      normalizedQuery
        ? priorDiagnosisRows.filter((row) => {
            const diagnosisText = row.diagnoses
              .map((diagnosis) => diagnosis.diagnosisText)
              .join(" ");
            return [diagnosisText, getChartHistoryVeterinarianName(row, bundle)]
              .filter(Boolean)
              .join(" ")
              .toLocaleLowerCase("ko-KR")
              .includes(normalizedQuery);
          })
        : priorDiagnosisRows,
    [bundle, normalizedQuery, priorDiagnosisRows],
  );

  return (
    <ChartWorkspacePanel
      className="[&>div>h2]:text-[var(--clair-color-atomic-neutral-700)]"
      title="History"
      actions={
        <>
          <ChartPanelCollapseButton
            contentId={collapseContentId}
            label="History"
            onCollapse={onCollapse}
            panelId="history"
          />
          <ChartPanelActions />
        </>
      }
      toolbar={
        <div className="flex w-full min-w-0 items-center gap-2.5">
          <Select defaultValue="diagnosis">
            <SelectTrigger
              aria-label="차트 이력 종류"
              size="sm"
              className="w-[79px] shrink-0 rounded-lg bg-card px-2 emr-control-text-compact [&_svg]:size-3"
            >
              진단이력
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="diagnosis">진단이력</SelectItem>
            </SelectContent>
          </Select>
          <div className="relative min-w-0 flex-1">
            <CdsActionsSearchIcon
              aria-hidden="true"
              className="pointer-events-none absolute right-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              aria-label="진단 이력 검색"
              placeholder="키워드 입력"
              value={query}
              className="h-7 rounded-lg bg-card px-2 pr-8 emr-control-text-compact"
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
          <span aria-hidden="true" className="h-[18px] w-px shrink-0 bg-[var(--emr-border-default)]" />
          <Button
            type="button"
            variant="outline"
            size="xs"
            className="h-7 w-[58px] rounded-lg bg-card px-2"
            disabled
            title="준비 중"
          >
            <CdsActionsListFilterIcon data-icon="inline-start" />
            필터
          </Button>
        </div>
      }
    >
      <ScrollArea
        className={cn(
          "h-full bg-[var(--emr-surface-panel)]",
          historyStyles.inlineHistoryScrollArea,
        )}
        data-testid="chart-inline-history-scroll-area"
        viewportClassName="scroll-fade-y scroll-fade-8"
      >
        <div className="flex min-h-full flex-col px-3 pt-2 pb-0">
          {historyStatus === "loading" ? (
            <div
              className="flex items-center gap-2 px-2 py-3 emr-text-metadata text-[var(--emr-text-secondary)]"
              data-testid="chart-inline-history-loading-state"
              role="status"
            >
              <Skeleton className="h-3 w-24 motion-reduce:animate-none" />
              <span className="sr-only">차트 이력을 불러오는 중입니다</span>
            </div>
          ) : null}
          {historyStatus === "error" ? (
            <EmrInlineAlert
              severity="error"
              title="차트 이력을 불러오지 못했습니다"
              action={
                <Button size="sm" variant="outline" onClick={onRetry}>
                  다시 시도
                </Button>
              }
              testId="chart-inline-history-error-alert"
            >
              {historyError === "permission_missing"
                ? "현재 계정의 차트 조회 권한을 확인해 주세요."
                : "연결 상태를 확인한 뒤 다시 시도해 주세요."}
            </EmrInlineAlert>
          ) : null}
          <div data-testid="chart-diagnosis-history-list">
            {visibleRows.map((row) => {
              const eventAt = row.encounter.checkedInAt ?? row.encounter.createdAt;
              return (
                <ChartDiagnosisHistoryItem
                  key={row.encounter.id}
                  dateLabel={getShortDateTime(eventAt).slice(0, 8)}
                  diagnosisNames={row.diagnoses.map((diagnosis) => diagnosis.diagnosisText)}
                  encounterId={row.encounter.id}
                  onSelect={() => onSelectEncounter(row.encounter.id)}
                  query={normalizedQuery}
                />
              );
            })}
          </div>
          {!visibleRows.length &&
          historyStatus !== "loading" &&
          historyStatus !== "error" ? (
            <div className="flex min-h-52 flex-1 items-center justify-center">
              <EmrEmptyState
                kind={
                  priorDiagnosisRows.length ? "no-filter-results" : "no-data"
                }
                priority={
                  priorDiagnosisRows.length ? "local-recovery" : "supporting"
                }
                surface="content"
                size="md"
                title={
                  priorDiagnosisRows.length
                    ? "검색 결과가 없습니다"
                    : "과거 진단 이력이 없습니다"
                }
                description={
                  priorDiagnosisRows.length
                    ? "다른 키워드로 진단 이력을 검색해 주세요."
                    : "이 환자의 이전 진단이 기록되면 여기에 표시됩니다."
                }
                testId="chart-history-empty-state"
              />
            </div>
          ) : null}
        </div>
      </ScrollArea>
    </ChartWorkspacePanel>
  );
}

type ChartHistoryItemMode = "diagnosis" | "visit";

function getChartHistoryDiagnosisLabel(row: ChartHistoryRow) {
  const diagnosisLabels = row.diagnoses
    .map((diagnosis) => diagnosis.diagnosisText.trim())
    .filter(Boolean);

  if (!diagnosisLabels.length) return "진단 기록 없음";
  if (diagnosisLabels.length === 1) return diagnosisLabels[0];

  return `${diagnosisLabels[0]} 외 ${diagnosisLabels.length - 1}건`;
}

function ChartHistoryItem({
  bundle,
  dateMode = "visit",
  isAdditional = false,
  mode,
  onSelect,
  row,
  selected,
}: {
  bundle: ChartBundle;
  dateMode?: ChartHistoryDateMode;
  isAdditional?: boolean;
  mode: ChartHistoryItemMode;
  onSelect: () => void;
  row: ChartHistoryRow;
  selected: boolean;
}) {
  const chart = row.chart;
  const eventAt = mode === "visit"
    ? chart?.createdAt ?? getEncounterVisitAt(row.encounter)
    : row.encounter.checkedInAt ?? row.encounter.createdAt;
  const diagnosisLabel = getChartHistoryDiagnosisLabel(row);
  const visitPurpose = row.encounter.visitPurpose?.trim() || "방문 목적 미입력";
  const statusLabel = getChartProgressLabel(chart);
  const isDiagnosisHistory = mode === "diagnosis";
  const visitDate = getShortDateTime(getEncounterVisitAt(row.encounter)).slice(
    0,
    8,
  );
  const createdDate = getShortDateTime(
    chart?.createdAt ?? getEncounterVisitAt(row.encounter),
  ).slice(0, 8);
  const relationLabel =
    dateMode === "created"
      ? isAdditional && visitDate !== createdDate
        ? `추가 · ${visitDate} 진료`
        : isAdditional
          ? "추가 기록"
          : visitDate !== createdDate
            ? `${visitDate} 진료`
            : undefined
      : isAdditional
        ? "추가 기록"
        : undefined;

  if (!isDiagnosisHistory) {
    return (
      <button
        type="button"
        className={historyStyles.entry}
        data-slot="content-history-item"
        data-chart-id={chart?.id}
        data-encounter-id={row.encounter.id}
        data-testid={`chart-history-item-${chart?.id ?? `waiting-${row.encounter.id}`}`}
        data-selected={selected ? "true" : undefined}
        aria-pressed={selected}
        onClick={onSelect}
      >
        <span className={historyStyles.time}>
          <ClockIcon className="size-3 shrink-0" aria-hidden="true" />
          <span>{getShortClockTime(eventAt)}</span>
        </span>
        <span className={historyStyles.card}>
          <span className={historyStyles.titleRow}>
            <span className={historyStyles.title}>{visitPurpose}</span>
            {relationLabel ? (
              <span
                className={historyStyles.relation}
                data-testid={`chart-history-relation-${chart?.id ?? row.encounter.id}`}
              >
                {relationLabel}
              </span>
            ) : null}
          </span>
          <span className={historyStyles.meta}>
            <span className={historyStyles.person}>
              <span className={historyStyles.personLabel}>담당 </span>
              <span className="truncate">
                {chart?.authorDisplayName ??
                  getChartStaffName(chart?.authorUserId) ??
                  (chart?.authorUserId
                    ? "작성자 이름 미확인"
                    : getChartHistoryVeterinarianName(row, bundle))}
              </span>
            </span>
            <span className={historyStyles.status}>
              <span
                aria-hidden="true"
                className={historyStyles.dot}
                data-active={
                  chart?.status === "draft" || chart?.status === "autosaved"
                    ? "true"
                    : undefined
                }
              />
              {statusLabel}
            </span>
          </span>
        </span>
      </button>
    );
  }

  return (
    <EmrContentHistoryItem
      selected={selected}
      testId={`${isDiagnosisHistory ? "chart-diagnosis-history-item" : "chart-history-item"}-${isDiagnosisHistory ? row.encounter.id : chart?.id ?? `waiting-${row.encounter.id}`}`}
      title={isDiagnosisHistory ? diagnosisLabel : visitPurpose}
      badge={
        isDiagnosisHistory ? undefined : (
          <Badge
            variant="outline"
            className="h-5 shrink-0 rounded-md px-1.5 emr-text-micro"
          >
            {statusLabel}
          </Badge>
        )
      }
      subtitle={getShortClockTime(eventAt)}
      meta={
        <span className="truncate">
          담당 {getChartHistoryVeterinarianName(row, bundle)}
        </span>
      }
      onSelect={onSelect}
    />
  );
}

const hasSavedSoapContent = (soapNote?: SoapNote | null) =>
  Boolean(
    soapNote &&
    [
      soapNote.subjective,
      soapNote.objective,
      soapNote.assessment,
      soapNote.plan,
    ].some((value) => Boolean(value?.trim())),
  ) || hasMeaningfulSoapBlockDocumentContent(soapNote?.blockDocument);

function getSoapSystemIdentities(diagnoses: Diagnosis[]) {
  const identities = new Map<string, { systemId: string; systemLabel: string }>();
  for (const diagnosis of diagnoses) {
    const systemLabel = getSoapSystemLabel(diagnosis);
    if (!systemLabel) continue;
    const systemId = diagnosis.systemId ?? buildLegacySoapSystemId(systemLabel);
    identities.set(systemId, { systemId, systemLabel });
  }
  return Array.from(identities.values());
}

function getSoapInitialDocument(
  soapNote: SoapNote | undefined,
  diagnoses: Diagnosis[],
): SoapBlockDocumentV2 {
  return createSoapBlockDocumentV2({
    defaultBlocks: createLegacySoapTemplateBlocks(soapNote),
    document: soapNote?.blockDocument,
    systemIdentities: getSoapSystemIdentities(diagnoses),
  });
}

function snapshotSoapBlocks(blocks: readonly ChartSoapBlock[]) {
  return JSON.parse(JSON.stringify(blocks)) as unknown[];
}

function getDemoActorHeader(session: AuthSession | null) {
  return getDemoActorHeaders(session);
}

async function loadChartSoapNote({
  actorHeaders,
  encounterId,
  chartId,
  workspaceId,
}: {
  actorHeaders?: Record<string, string>;
  encounterId: string;
  chartId?: string;
  workspaceId: string;
}): Promise<ChartSoapNoteRouteResponse> {
  try {
    const response = await fetch(
      `/api/workspaces/${encodeURIComponent(workspaceId)}/chart/soap-notes?encounterId=${encodeURIComponent(encounterId)}${chartId ? `&chartId=${encodeURIComponent(chartId)}` : ""}`,
      {
        cache: "no-store",
        headers: actorHeaders,
      },
    );
    const body = (await response.json()) as ChartSoapNoteRouteResponse;

    if (!response.ok || !body.ok) {
      if (!body.ok) return { ...body, status: response.status };
      return { ok: false, status: response.status, error: "db_read_failed" };
    }

    return body;
  } catch {
    return { ok: false, status: 500, error: "db_read_failed" };
  }
}

async function saveChartSoapNote({
  actorHeaders,
  blockDocument,
  encounterId,
  chartId,
  expectedUpdatedAt,
  mode,
  workspaceId,
}: {
  actorHeaders?: Record<string, string>;
  blockDocument: SoapBlockDocument;
  encounterId: string;
  chartId?: string;
  expectedUpdatedAt?: string | null;
  mode: "autosave" | "manual_save";
  workspaceId: string;
}): Promise<ChartSoapNoteRouteResponse> {
  try {
    const response = await fetch(
      `/api/workspaces/${encodeURIComponent(workspaceId)}/chart/soap-notes`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "x-request-id": createChartSoapRequestId(),
          ...(actorHeaders ?? {}),
        },
        body: JSON.stringify({
          encounterId,
  chartId,
          editorCapability: "media_table_v1",
          expectedUpdatedAt,
          mode,
          blockDocument,
        }),
      },
    );
    const body = (await response.json()) as ChartSoapNoteRouteResponse;

    if (!response.ok || !body.ok) {
      if (!body.ok) return { ...body, status: response.status };
      return { ok: false, status: response.status, error: "db_write_failed" };
    }

    return body;
  } catch {
    return { ok: false, status: 500, error: "db_write_failed" };
  }
}

function createChartSoapRequestId() {
  const randomId = globalThis.crypto?.randomUUID?.();
  return `chart-soap-${randomId ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`}`;
}

async function loadChartDiagnoses({
  actorHeaders,
  encounterId,
  chartId,
  workspaceId,
}: {
  actorHeaders?: Record<string, string>;
  encounterId: string;
  chartId?: string;
  workspaceId: string;
}): Promise<ChartDiagnosisRouteResponse> {
  try {
    const response = await fetch(
      `/api/workspaces/${encodeURIComponent(workspaceId)}/chart/diagnoses?encounterId=${encodeURIComponent(encounterId)}${chartId ? `&chartId=${encodeURIComponent(chartId)}` : ""}`,
      {
        cache: "no-store",
        headers: actorHeaders,
      },
    );
    const body = (await response.json()) as ChartDiagnosisRouteResponse;

    if (!response.ok || !body.ok) {
      if (!body.ok) return { ...body, status: response.status };
      return { ok: false, status: response.status, error: "db_read_failed" };
    }

    return body;
  } catch {
    return { ok: false, status: 500, error: "db_read_failed" };
  }
}

async function saveChartDiagnosesRoute({
  actorHeaders,
  diagnoses,
  expectedVersion,
  encounterId,
  chartId,
  workspaceId,
}: {
  actorHeaders?: Record<string, string>;
  diagnoses: EditableDiagnosis[];
  expectedVersion?: string;
  encounterId: string;
  chartId?: string;
  workspaceId: string;
}): Promise<ChartDiagnosisRouteResponse> {
  try {
    const response = await fetch(
      `/api/workspaces/${encodeURIComponent(workspaceId)}/chart/diagnoses`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          ...(actorHeaders ?? {}),
        },
        body: JSON.stringify({
          encounterId,
  chartId,
          expectedVersion,
          diagnoses: diagnoses.map((diagnosis, index) => ({
            id: diagnosis.id,
            diagnosisCatalogId: diagnosis.diagnosisCatalogId,
            diagnosisText: diagnosis.diagnosisText,
            diagnosisType: diagnosis.diagnosisType,
            isClosed: Boolean(diagnosis.closedAt),
            isPrimary: diagnosis.isPrimary,
            sortOrder: index,
          })),
        }),
      },
    );
    const body = (await response.json()) as ChartDiagnosisRouteResponse;

    if (!response.ok || !body.ok) {
      if (!body.ok) return { ...body, status: response.status };
      return { ok: false, status: response.status, error: "db_write_failed" };
    }

    return body;
  } catch {
    return { ok: false, status: 500, error: "db_write_failed" };
  }
}

async function loadChartOrderDraft({
  actorHeaders,
  encounterId,
  workspaceId,
}: {
  actorHeaders?: Record<string, string>;
  encounterId: string;
  workspaceId: string;
}): Promise<ChartOrderDraftRouteResponse> {
  try {
    const response = await fetch(
      `/api/workspaces/${encodeURIComponent(workspaceId)}/chart/order-drafts?encounterId=${encodeURIComponent(encounterId)}`,
      {
        cache: "no-store",
        headers: actorHeaders,
      },
    );
    const body = (await response.json()) as ChartOrderDraftRouteResponse;

    if (!response.ok || !body.ok) {
      if (!body.ok) return { ...body, status: response.status };
      return { ok: false, status: response.status, error: "db_read_failed" };
    }

    return {
      ...body,
      etag: body.etag ?? response.headers.get("etag") ?? undefined,
    };
  } catch {
    return { ok: false, status: 500, error: "db_read_failed" };
  }
}

async function loadChartLiveQueue({
  actorHeaders,
  date,
  workspaceId,
}: {
  actorHeaders?: Record<string, string>;
  date: string;
  workspaceId: string;
}): Promise<ChartLiveQueueResponse> {
  try {
    const response = await fetch(
      `/api/workspaces/${encodeURIComponent(workspaceId)}/chart/live-queue?date=${encodeURIComponent(date)}`,
      {
        cache: "no-store",
        headers: actorHeaders,
      },
    );
    if (response.status === 401 || response.status === 403) {
      return { ok: false, status: response.status === 401 ? 401 : 403, denialReason: response.status === 401 ? "unauthenticated" : "permission_missing" };
    }
    const body = (await response.json()) as ChartLiveQueueResponse;

    if (!response.ok || !body.ok) {
      if (!body.ok) return { ...body, status: response.status };
      return { ok: false, status: response.status, error: "db_read_failed" };
    }

    return body;
  } catch {
    return { ok: false, status: 500, error: "db_read_failed" };
  }
}

async function loadChartOrderSetPreview({
  actorHeaders,
  encounterId,
  orderSetId,
  revisionId,
  selectionIntent,
  workspaceId,
}: {
  actorHeaders?: Record<string, string>;
  encounterId: string;
  orderSetId: string;
  revisionId: string;
  selectionIntent: ChartOrderSetSelectionIntent;
  workspaceId: string;
}): Promise<ChartOrderSetPreviewRouteResponse> {
  try {
    const params = new URLSearchParams({
      encounterId,
      revisionId,
      selectionIntent: JSON.stringify(selectionIntent),
    });
    const response = await fetch(
      `/api/workspaces/${encodeURIComponent(workspaceId)}/hospital-admin/order-sets/${encodeURIComponent(orderSetId)}/expand?${params.toString()}`,
      { cache: "no-store", headers: actorHeaders },
    );
    const body = (await response.json()) as ChartOrderSetPreviewRouteResponse;
    if (!response.ok || !body.ok) {
      if (!body.ok) return { ...body, status: response.status };
      return { ok: false, status: response.status, error: "preview_failed" };
    }
    return body;
  } catch {
    return { ok: false, status: 500, error: "preview_failed" };
  }
}

function getChartOrderSetSelectionIntentForDraftRow(
  row: ChartOrderDraftRow,
): ChartOrderSetSelectionIntent | undefined {
  if (row.setSelectionIntent) return row.setSelectionIntent;

  const runtime = row.runtimeRow;
  const runtimeIntent = runtime
    ? readChartOrderSetSelectionIntent(
        runtime.appliedSnapshot.selectionIntent ??
          runtime.calculationInputs.selectionIntent,
      )
    : undefined;
  if (runtimeIntent) return runtimeIntent;

  const preview = row.setPreview;
  if (!preview) return undefined;

  return {
    items: preview.items.map((item) => ({
      revisionItemId: item.revisionItemId,
      selected: item.selected,
      quantity: item.quantity,
    })),
    ...(preview.pricing.rangeInput === null
      ? {}
      : { rangeInput: preview.pricing.rangeInput }),
  };
}

async function saveChartOrderDraftRoute({
  actorHeaders,
  chartId,
  encounterId,
  expectedEtag,
  primaryVeterinarianId,
  removedOrderIds = [],
  rows,
  workspaceId,
}: {
  actorHeaders?: Record<string, string>;
  chartId?: string;
  encounterId: string;
  expectedEtag: string;
  primaryVeterinarianId?: string;
  removedOrderIds?: string[];
  rows: ChartOrderDraftRow[];
  workspaceId: string;
}): Promise<ChartOrderDraftRouteResponse> {
  if (!/^"[0-9a-f]{64}"$/.test(expectedEtag)) {
    return { ok: false, status: 428, error: "if_match_required" };
  }
  let draftRows: ChartOrderDraftRowInput[];
  try {
    draftRows = rows.flatMap<ChartOrderDraftRowInput>((row) => {
      if (isChartOrderConfirmedRow(row)) return [];
      // Children are server-expanded rows. Sending them back as individual
      // draft inputs would lose the set parent/child discriminator on retry.
      if (row.runtimeRow?.rowType === "set_child") return [];

      // RPC rows are upserts, not a replacement list. Re-submitting an
      // untouched row would rebase its pinned snapshot (or reject a paused
      // source). Keep it locally and submit only new/edited roots; a changed
      // set child still requires its parent and the complete child inputs.
      if (
        row.runtimeRow &&
        !isChartOrderDraftRowDirty(row) &&
        !rows.some(
          (child) =>
            child.runtimeRow?.rowType === "set_child" &&
            child.runtimeRow.parentOrderId === row.order.id &&
            isChartOrderDraftRowDirty(child),
        )
      ) return [];

      const isSet =
        row.runtimeRow?.rowType === "set" ||
        row.catalogSearchRow?.rowType === "set" ||
        Boolean(row.setPreview);
      if (isSet) {
        const selectionIntent = getChartOrderSetSelectionIntentForDraftRow(row);
        const sourceSetId =
          row.runtimeRow?.sourceSetId ??
          row.catalogSearchRow?.sourceSetId ??
          row.catalogSearchRow?.sourcePresetId;
        const sourceSetRevisionId =
          row.runtimeRow?.sourceSetRevisionId ??
          row.catalogSearchRow?.sourceSetRevisionId;
        const sourceSetRevisionNo =
          row.runtimeRow?.sourceSetRevisionNo ??
          row.catalogSearchRow?.sourceSetRevisionNo;
        if (
          !selectionIntent ||
          !sourceSetId ||
          !sourceSetRevisionId ||
          typeof sourceSetRevisionNo !== "number"
        ) {
          throw new Error("order_set_preview_required");
        }
        const persistedChildInputs = rows
          .filter(
            (candidate) =>
              candidate.runtimeRow?.rowType === "set_child" &&
              candidate.runtimeRow.parentOrderId === row.order.id &&
              Boolean(candidate.runtimeRow.sourceSetRevisionItemId),
          )
          .map((candidate) => ({
            revisionItemId: candidate.runtimeRow?.sourceSetRevisionItemId ?? "",
            detailInputs: mergeChartOrderRuntimeDetailInputs({
              clinicalOrderType: candidate.runtimeRow?.clinicalOrderType,
              detailInputs: candidate.detailInputs,
              primaryVeterinarianId,
            }),
            detailSchemaVersion: candidate.detailSchemaVersion,
            priority: candidate.priority,
          }));
        const childInputs =
          persistedChildInputs.length > 0
            ? persistedChildInputs
            : (row.setPreview?.items ?? [])
                .filter((item) => item.selected)
                .map((item) => ({
                  revisionItemId: item.revisionItemId,
                  detailInputs: mergeChartOrderRuntimeDetailInputs({
                    clinicalOrderType: isClinicalOrderType(
                      item.appliedSnapshot?.clinicalOrderType,
                    )
                      ? item.appliedSnapshot.clinicalOrderType
                      : undefined,
                    detailInputs: readCatalogDefaultDetailInputs(item),
                    primaryVeterinarianId,
                  }),
                  detailSchemaVersion: 1,
                  priority: "normal" as const,
                }));
        return [
          {
            rowType: "set" as const,
            orderId: row.order.id,
            sourceSetId,
            sourceSetRevisionId,
            sourceSetRevisionNo,
            selectionIntent,
            instruction: row.order.instruction ?? "",
            childInputs,
            detailInputs: row.detailInputs,
            detailSchemaVersion: row.detailSchemaVersion,
            priority: row.priority,
          },
        ];
      }

      return [
        {
          rowType: "individual" as const,
          orderId: row.order.id,
          workspaceCatalogItemId: getChartOrderDraftCatalogItemId(row),
          quantity: getDraftQuantity(row.quantityInput) ?? 0,
          detailInputs: mergeChartOrderRuntimeDetailInputs({
            clinicalOrderType:
              row.runtimeRow?.clinicalOrderType ??
              row.catalogSearchRow?.clinicalOrderType,
            detailInputs: row.detailInputs,
            primaryVeterinarianId,
          }),
          detailSchemaVersion: row.detailSchemaVersion,
          priority: row.priority,
        },
      ];
    });
  } catch {
    return { ok: false, status: 422, error: "order_set_preview_required" };
  }

  try {
    const response = await fetch(
      `/api/workspaces/${encodeURIComponent(workspaceId)}/chart/order-drafts`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          [chartOrderExpectedEtagHeader]: expectedEtag,
          ...(actorHeaders ?? {}),
        },
        body: JSON.stringify({
          chartId,
          encounterId,
          expectedEtag,
          removedOrderIds,
          rows: draftRows,
        }),
      },
    );
    const body = (await response.json()) as ChartOrderDraftRouteResponse;

    if (!response.ok || !body.ok) {
      if (!body.ok) return { ...body, status: response.status };
      return { ok: false, status: response.status, error: "db_write_failed" };
    }

    return body;
  } catch {
    return { ok: false, status: 500, error: "db_write_failed" };
  }
}

function getChartOrderDraftCatalogItemId(row: ChartOrderDraftRow) {
  return (
    row.catalogSearchRow?.workspaceCatalogItemId ??
    row.catalogSearchRow?.appliedSnapshot.workspaceCatalogItemId ??
    row.order.workspaceCatalogItemId ??
    row.order.serviceItemId ??
    row.order.id
  );
}

function matchesPersistedConfirmationDraft({
  desiredRows,
  orderIds,
  persistedRows,
}: {
  desiredRows: ChartOrderDraftRow[];
  orderIds: string[];
  persistedRows: ChartOrderRuntimeRow[];
}) {
  const desiredDraftRows = desiredRows.filter(
    (row) =>
      !isChartOrderConfirmedRow(row) && row.runtimeRow?.rowType !== "set_child",
  );
  if (
    desiredDraftRows.some(
      (row) =>
        row.runtimeRow?.rowType === "set" ||
        row.catalogSearchRow?.rowType === "set" ||
        Boolean(row.setPreview),
    )
  ) {
    return false;
  }
  const persistedDraftRows = persistedRows.filter(
    (row) =>
      row.rowType !== "set_child" &&
      (row.orderConfirmationStatus === undefined ||
        row.orderConfirmationStatus === "draft" ||
        row.orderConfirmationStatus === "pending"),
  );
  if (desiredDraftRows.length !== persistedDraftRows.length) return false;

  const desiredById = new Map(
    desiredDraftRows.map((row) => [row.order.id, row]),
  );
  const persistedById = new Map(
    persistedDraftRows.map((row) => [row.orderId, row]),
  );
  if (orderIds.some((orderId) => !desiredById.has(orderId))) return false;

  return desiredDraftRows.every((desired) => {
    const orderId = desired.order.id;
    const persisted = persistedById.get(orderId);
    if (
      !persisted ||
      persisted.rowType !== "individual" ||
      (persisted.orderConfirmationStatus !== undefined &&
        persisted.orderConfirmationStatus !== "draft" &&
        persisted.orderConfirmationStatus !== "pending")
    ) {
      return false;
    }

    return (
      persisted.workspaceCatalogItemId ===
        getChartOrderDraftCatalogItemId(desired) &&
      persisted.quantity === (getDraftQuantity(desired.quantityInput) ?? 0) &&
      persisted.detailSchemaVersion === desired.detailSchemaVersion &&
      persisted.priority === desired.priority &&
      JSON.stringify(persisted.detailInputs) ===
        JSON.stringify(desired.detailInputs)
    );
  });
}

function matchesPersistedConfirmationResult({
  orderIds,
  result,
}: {
  orderIds: string[];
  result: ChartOrderActionRouteResponse;
}) {
  if (!result.ok || orderIds.length === 0) return false;

  const confirmedOrderIds = new Set(
    (result.rows ?? [])
      .filter(
        (row) =>
          row.orderConfirmationStatus === "confirmed" ||
          row.status === "confirmed",
      )
      .map((row) => row.orderId),
  );

  return orderIds.every((orderId) => confirmedOrderIds.has(orderId));
}

async function loadChartOrderActions({
  actorHeaders,
  encounterId,
  workspaceId,
}: {
  actorHeaders?: Record<string, string>;
  encounterId: string;
  workspaceId: string;
}): Promise<ChartOrderActionRouteResponse> {
  try {
    const response = await fetch(
      `/api/workspaces/${encodeURIComponent(workspaceId)}/chart/order-actions?encounterId=${encodeURIComponent(encounterId)}`,
      {
        cache: "no-store",
        headers: actorHeaders,
      },
    );
    const body = (await response.json()) as ChartOrderActionRouteResponse;

    if (!response.ok || !body.ok) {
      if (!body.ok) return { ...body, status: response.status };
      return { ok: false, status: response.status, error: "db_read_failed" };
    }

    return {
      ...body,
      etag: body.etag ?? response.headers.get("etag") ?? undefined,
    };
  } catch {
    return { ok: false, status: 500, error: "db_read_failed" };
  }
}

async function loadChartOrderLifecycles({
  actorHeaders,
  encounterId,
  workspaceId,
}: {
  actorHeaders?: Record<string, string>;
  encounterId: string;
  workspaceId: string;
}): Promise<ChartOrderLifecycleRouteResponse> {
  try {
    const response = await fetch(
      `/api/workspaces/${encodeURIComponent(workspaceId)}/chart/order-lifecycle?encounterId=${encodeURIComponent(encounterId)}`,
      {
        cache: "no-store",
        headers: actorHeaders,
      },
    );
    const body = (await response.json()) as ChartOrderLifecycleRouteResponse;

    if (!response.ok || !body.ok) {
      if (!body.ok) return { ...body, status: response.status };
      return { ok: false, status: response.status, error: "db_read_failed" };
    }

    return body;
  } catch {
    return { ok: false, status: 500, error: "db_read_failed" };
  }
}

async function loadChartOrderExecution({
  actorHeaders,
  encounterId,
  workspaceId,
}: {
  actorHeaders?: Record<string, string>;
  encounterId: string;
  workspaceId: string;
}): Promise<ChartOrderExecutionReadRouteResponse> {
  try {
    const response = await fetch(
      `/api/workspaces/${encodeURIComponent(workspaceId)}/chart/order-execution?encounterId=${encodeURIComponent(encounterId)}`,
      {
        cache: "no-store",
        headers: actorHeaders,
      },
    );
    const body =
      (await response.json()) as ChartOrderExecutionReadRouteResponse;
    if (!response.ok || !body.ok) {
      if (!body.ok) return { ...body, status: response.status };
      return { ok: false, status: response.status, error: "db_read_failed" };
    }
    return body;
  } catch {
    return { ok: false, status: 500, error: "db_read_failed" };
  }
}

async function loadChartBillingCandidates({
  actorHeaders,
  encounterId,
  workspaceId,
}: {
  actorHeaders?: Record<string, string>;
  encounterId: string;
  workspaceId: string;
}): Promise<ChartBillingCandidateRouteResponse> {
  try {
    const response = await fetch(
      `/api/workspaces/${encodeURIComponent(workspaceId)}/billing/invoice-candidates?encounterId=${encodeURIComponent(encounterId)}`,
      {
        cache: "no-store",
        headers: actorHeaders,
      },
    );
    const body = (await response.json()) as ChartBillingCandidateRouteResponse;

    if (!response.ok || !body.ok) {
      if (!body.ok) return { ...body, status: response.status };
      return { ok: false, status: response.status, error: "db_read_failed" };
    }

    return body;
  } catch {
    return { ok: false, status: 500, error: "db_read_failed" };
  }
}

async function saveChartOrderActionRoute({
  actualRecords,
  action,
  actorHeaders,
  chartId,
  encounterId,
  expectedEtag,
  idempotencyKey,
  orderIds,
  workspaceId,
}: {
  actualRecords?: ChartActualRecords;
  action: ChartOrderActionKind;
  actorHeaders?: Record<string, string>;
  chartId?: string;
  encounterId: string;
  expectedEtag?: string;
  idempotencyKey?: string;
  orderIds: string[];
  workspaceId: string;
}): Promise<ChartOrderActionRouteResponse> {
  try {
    const response = await fetch(
      `/api/workspaces/${encodeURIComponent(workspaceId)}/chart/order-actions`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          [chartOrderExpectedEtagHeader]: expectedEtag ?? "",
          ...(actorHeaders ?? {}),
        },
        body: JSON.stringify({
          chartId,
          actualRecords,
          action,
          encounterId,
          expectedEtag: expectedEtag ?? "",
          idempotencyKey,
          orderIds,
        }),
      },
    );
    const body = (await response.json()) as ChartOrderActionRouteResponse;

    if (!response.ok || !body.ok) {
      if (!body.ok) return { ...body, status: response.status };
      return { ok: false, status: response.status, error: "db_write_failed" };
    }

    return body;
  } catch {
    return { ok: false, status: 500, error: "db_write_failed" };
  }
}

async function loadChartOrderBillingSummaryRoute({
  actorHeaders,
  encounterId,
  workspaceId,
}: {
  actorHeaders?: Record<string, string>;
  encounterId: string;
  workspaceId: string;
}): Promise<ChartOrderBillingSummaryRouteResponse> {
  try {
    const response = await fetch(
      `/api/workspaces/${encodeURIComponent(workspaceId)}/chart/order-billing-summary?encounterId=${encodeURIComponent(encounterId)}`,
      { cache: "no-store", headers: actorHeaders },
    );
    const body =
      (await response.json()) as ChartOrderBillingSummaryRouteResponse;
    return body.ok
      ? { ...body, status: 200 }
      : { ...body, status: response.status };
  } catch {
    return { ok: false, status: 500, error: "network_error" };
  }
}

async function requestChartOrderBillingRoute({
  actorHeaders, workspaceId, encounterId, orderIds, expectedEtag, idempotencyKey, acknowledgeUnfinished,
}: { actorHeaders?: Record<string, string>; workspaceId: string; encounterId: string;
  orderIds: string[]; expectedEtag: string; idempotencyKey: string; acknowledgeUnfinished: boolean;
}): Promise<ChartOrderBillingSummaryRouteResponse> {
  try {
    const response = await fetch(`/api/workspaces/${encodeURIComponent(workspaceId)}/chart/order-billing-summary`, {
      method: "POST", headers: { ...actorHeaders, "Content-Type": "application/json", "If-Match": expectedEtag },
      body: JSON.stringify({ encounterId, orderIds, expectedEtag, idempotencyKey, acknowledgeUnfinished }),
    });
    const body = await response.json() as ChartOrderBillingSummaryRouteResponse;
    return response.ok && body.ok ? body : !body.ok ? { ...body, status: response.status } : { ok: false, status: response.status, error: "db_write_failed" };
  } catch { return { ok: false, status: 500, error: "network_error" }; }
}

async function saveChartOrderPrebillingOverrideRoute({
  actorHeaders,
  encounterId,
  expectedVersion,
  idempotencyKey,
  orderId,
  override,
  workspaceId,
}: {
  actorHeaders?: Record<string, string>;
  encounterId: string;
  expectedVersion: number;
  idempotencyKey: string;
  orderId: string;
  override: ChartOrderPrebillingOverridePatch;
  workspaceId: string;
}): Promise<ChartOrderPrebillingOverrideRouteResponse> {
  try {
    const response = await fetch(
      `/api/workspaces/${encodeURIComponent(workspaceId)}/chart/order-prebilling-overrides`,
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          ...actorHeaders,
        },
        body: JSON.stringify({
          encounterId,
          expectedVersion,
          idempotencyKey,
          orderId,
          override,
        }),
      },
    );
    const body =
      (await response.json()) as ChartOrderPrebillingOverrideRouteResponse;
    return body.ok
      ? { ...body, status: 200 }
      : { ...body, status: response.status };
  } catch {
    return { ok: false, status: 500, error: "network_error" };
  }
}

async function loadChartOrderIntendedAssigneesRoute({
  actorHeaders,
  orderId,
  workspaceId,
}: {
  actorHeaders?: Record<string, string>;
  orderId: string;
  workspaceId: string;
}): Promise<ChartOrderIntendedAssigneesRouteResponse> {
  try {
    const response = await fetch(
      `/api/workspaces/${encodeURIComponent(workspaceId)}/chart/orders/${encodeURIComponent(orderId)}/intended-assignee`,
      { cache: "no-store", headers: actorHeaders },
    );
    const body =
      (await response.json()) as ChartOrderIntendedAssigneesRouteResponse;
    return body.ok
      ? { ...body, status: 200 }
      : { ...body, status: response.status };
  } catch {
    return { ok: false, status: 500, error: "network_error" };
  }
}

async function saveChartOrderIntendedAssigneeRoute({
  actorHeaders,
  expectedOrderUpdatedAt,
  idempotencyKey,
  intendedAssigneeUserId,
  orderId,
  workspaceId,
}: {
  actorHeaders?: Record<string, string>;
  expectedOrderUpdatedAt: string;
  idempotencyKey: string;
  intendedAssigneeUserId: string | null;
  orderId: string;
  workspaceId: string;
}): Promise<ChartOrderIntendedAssigneeSaveRouteResponse> {
  try {
    const response = await fetch(
      `/api/workspaces/${encodeURIComponent(workspaceId)}/chart/orders/${encodeURIComponent(orderId)}/intended-assignee`,
      {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
          ...actorHeaders,
        },
        body: JSON.stringify({
          expectedOrderUpdatedAt,
          idempotencyKey,
          intendedAssigneeUserId,
        }),
      },
    );
    const body =
      (await response.json()) as ChartOrderIntendedAssigneeSaveRouteResponse;
    return body.ok
      ? { ...body, status: 200 }
      : { ...body, status: response.status };
  } catch {
    return { ok: false, status: 500, error: "network_error" };
  }
}

async function saveChartOrderActualDispenseRoute({
  actorHeaders,
  actualQuantity,
  expectedOrderUpdatedAt,
  idempotencyKey,
  orderId,
  mode,
  legacyReason,
  workspaceId,
}: {
  actorHeaders?: Record<string, string>;
  actualQuantity: number;
  expectedOrderUpdatedAt: string;
  idempotencyKey: string;
  orderId: string;
  mode: ChartOrderDispenseSaveMode;
  legacyReason?: string | null;
  workspaceId: string;
}): Promise<ChartOrderActualDispenseSaveRouteResponse> {
  try {
    const response = await fetch(
      `/api/workspaces/${encodeURIComponent(workspaceId)}/chart/orders/${encodeURIComponent(orderId)}/actual-dispense`,
      {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
          ...actorHeaders,
        },
        body: JSON.stringify({
          actualQuantity,
          expectedOrderUpdatedAt,
          idempotencyKey,
          mode,
          ...(mode === "legacy" ? { reason: legacyReason } : {}),
        }),
      },
    );
    const body =
      (await response.json()) as ChartOrderActualDispenseSaveRouteResponse;
    return body.ok
      ? { ...body, status: 200 }
      : { ...body, status: response.status };
  } catch {
    return { ok: false, status: 500, error: "network_error" };
  }
}

async function saveChartOrderExecutionMutationRoute({
  action,
  actorHeaders,
  chartId,
  changes,
  expectedRevisionNo,
  idempotencyKey,
  orderId,
  reason,
  workspaceId,
}: {
  action: ChartOrderExecutionMutationAction;
  actorHeaders?: Record<string, string>;
  chartId?: string;
  changes: Record<string, unknown>;
  expectedRevisionNo: number;
  idempotencyKey: string;
  orderId: string;
  reason: string;
  workspaceId: string;
}): Promise<ChartOrderExecutionMutationRouteResponse> {
  try {
    const response = await fetch(
      `/api/workspaces/${encodeURIComponent(workspaceId)}/chart/order-execution-mutations`,
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          ...actorHeaders,
        },
        body: JSON.stringify({
          chartId,
          action,
          changes,
          expectedRevisionNo,
          idempotencyKey,
          orderId,
          reason,
        }),
      },
    );
    const body =
      (await response.json()) as ChartOrderExecutionMutationRouteResponse;
    return body.ok
      ? { ...body, status: 200 }
      : { ...body, status: response.status };
  } catch {
    return { ok: false, status: 500, error: "network_error" };
  }
}

async function mutateConsultationFlowRoute({
  action,
  actorHeaders,
  encounterId,
  roomId,
  workspaceId,
}: {
  action: "call" | "start" | "return_to_waiting";
  actorHeaders?: Record<string, string>;
  encounterId: string;
  roomId?: string;
  workspaceId: string;
}): Promise<ConsultationFlowRouteResponse> {
  try {
    const response = await fetch(
      `/api/workspaces/${encodeURIComponent(workspaceId)}/chart/consultation-flow`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          ...(actorHeaders ?? {}),
        },
        body: JSON.stringify({
          action,
          encounterId,
          ...(roomId ? { roomId } : {}),
        }),
      },
    );
    const body = (await response.json()) as ConsultationFlowRouteResponse;

    if (!response.ok || !body.ok) {
      if (!body.ok) return { ...body, status: response.status };
      return { ok: false, status: response.status, error: "db_write_failed" };
    }

    return body;
  } catch {
    return { ok: false, status: 500, error: "db_write_failed" };
  }
}

async function cancelEncounterRoute({
  actorHeaders,
  cancelReason,
  encounterId,
  workspaceId,
}: {
  actorHeaders?: Record<string, string>;
  cancelReason: string;
  encounterId: string;
  workspaceId: string;
}): Promise<EncounterCancelRouteResponse> {
  try {
    const response = await fetch(
      `/api/workspaces/${encodeURIComponent(workspaceId)}/reception/encounters/${encodeURIComponent(encounterId)}/cancel`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          ...(actorHeaders ?? {}),
        },
        body: JSON.stringify({ cancelReason }),
      },
    );
    const body = (await response.json()) as EncounterCancelRouteResponse;

    if (!response.ok || !body.ok) {
      if (!body.ok) return { ...body, status: response.status };
      return { ok: false, status: response.status, error: "db_write_failed" };
    }

    return body;
  } catch {
    return { ok: false, status: 500, error: "db_write_failed" };
  }
}

type SoapPanelReference = {
  charts: ChartSoapReferenceChart[];
  chartsStatus: "loading" | "ready" | "error";
  firstVisit: boolean;
  onOpenChart: (encounterId: string, chartId: string) => void;
  onOpenLabResult?: (target: { date?: string; orderId: string; workItemId: string }) => void;
  onRetryCharts: () => void;
  patientId: string;
  vitalSettings: WorkspaceVitalSettingsSnapshot;
};

// The reference column starts open only where the S/O body keeps a readable width beside it.
const soapReferenceWideScreenQuery = "(min-width: 1440px)";
function subscribeSoapReferenceWideScreen(onChange: () => void) {
  const media = window.matchMedia(soapReferenceWideScreenQuery);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}
function readSoapReferenceWideScreen() {
  return window.matchMedia(soapReferenceWideScreenQuery).matches;
}

function SoapPanel({
  actorHeaders,
  collapseContentId,
  diagnoses,
  diagnosisCatalogStatus,
  diagnosisSystems,
  encounterId,
  chartId,
  loading,
  maximizeContext,
  readError,
  onRetryRead,
  onCollapse,
  onPersistedSoapNote,
  recordInsertionItems,
  recordSources,
  reference,
  soapNote,
  readOnly,
  writeDisabled: parentWriteDisabled,
  workspaceId,
}: {
  actorHeaders?: Record<string, string>;
  collapseContentId: string;
  diagnoses: Diagnosis[];
  diagnosisCatalogStatus: AssessmentClassificationCatalogStatus;
  diagnosisSystems: AssessmentClassificationCatalogPage["systems"];
  encounterId: string;
  chartId?: string;
  loading: boolean;
  maximizeContext: ChartPanelMaximizeContext;
  readError: boolean;
  onRetryRead: () => void;
  onCollapse: () => void;
  onPersistedSoapNote: (soapNote: SoapNote) => void;
  recordInsertionItems?: readonly ChartSoapRecordInsertionItem[];
  recordSources?: readonly ChartSoapRecordSource[];
  /** 크게 보기의 참고 기록 칸에 보여 줄 환자 기록. */
  reference: SoapPanelReference;
  soapNote?: SoapNote;
  readOnly: boolean;
  writeDisabled: boolean;
  workspaceId: string;
}) {
  const [maximized, setMaximized] = useState(false);
  // 참고 기록 칸. A wide screen starts with it open and a narrow one with it closed, until the user chooses.
  const wideScreen = useSyncExternalStore(subscribeSoapReferenceWideScreen, readSoapReferenceWideScreen, () => true);
  const [referenceChoice, setReferenceChoice] = useState<boolean | null>(null);
  const referenceOpen = referenceChoice ?? wideScreen;
  // The column mounts when it is first shown and then stays, so closing it keeps the chosen dates.
  const [referenceMounted, setReferenceMounted] = useState(false);
  if (maximized && referenceOpen && !referenceMounted) setReferenceMounted(true);
  if (!maximized && referenceMounted) setReferenceMounted(false);
  const insertSoapTextRef = useRef<((text: string) => void) | null>(null);
  // 크게 보기의 본문 폭. The reading width is remembered per user; the chart's own panel always uses the full width.
  const [bodyWidth, setBodyWidth] = useDocumentWidthPreference(workspaceId, "treatment:soap-maximized", "narrow", { readSession: false });
  const [systemPickerOpen, setSystemPickerOpen] = useState(false);
  const [systemSearch, setSystemSearch] = useState("");
  const [selectedSystemIds, setSelectedSystemIds] = useState<string[]>([]);
  const systemPickerTriggerRef = useRef<HTMLButtonElement>(null);
  const isSigned = soapNote?.status === "signed" || soapNote?.status === "amended";
  const writeDisabled = parentWriteDisabled || !chartId || isSigned;
  const [soapDocument, setSoapDocument] = useState<SoapBlockDocumentV2>(() =>
    getSoapInitialDocument(soapNote, diagnoses),
  );
  const soapDocumentRef = useRef(soapDocument);
  const [editorVersion, setEditorVersion] = useState(0);
  const returnScope = useChartReturnScope(workspaceId, encounterId, chartId);
  const [activeSoapId, setActiveSoapId] = useState<string>(
    returnScope ?? SOAP_DEFAULT_SCOPE_KEY,
  );
  const [resetDialogOpen, setResetDialogOpen] = useState(false);
  const [saveState, setSaveState] = useState<SoapSaveState>("idle");
  const [saveNoticeVersion, setSaveNoticeVersion] = useState(0);
  const [saveErrorMessage, setSaveErrorMessage] = useState<string | null>(null);
  const locallyEditedRef = useRef(false);
  const saveAfterEditorReadyRef = useRef(false);
  const lastSavedUpdatedAtRef = useRef<string | null>(null);
  const lastHydratedUpdatedAtRef = useRef<string | null>(
    soapNote?.updatedAt ?? null,
  );
  const diagnosisSystemIdentities = useMemo(
    () => getSoapSystemIdentities(diagnoses),
    [diagnoses],
  );
  const diagnosisSystemTabs = useMemo(() => {
    const tabs = new Map<
      string,
      { id: string; label: string; systemId: string }
    >();
    for (const scope of soapDocument.scopes) {
      if (
        scope.scope !== "system" ||
        !scope.systemId
      ) {
        continue;
      }
      tabs.set(scope.scopeKey, {
        id: scope.scopeKey,
        label: scope.systemLabel,
        systemId: scope.systemId,
      });
    }
    for (const identity of diagnosisSystemIdentities) {
      const id = buildSystemSoapScopeKey(identity.systemId);
      const legacyLabelAlreadyPresent = identity.systemId.startsWith("legacy-label:") &&
        Array.from(tabs.values()).some((tab) => tab.label === identity.systemLabel);
      if (!tabs.has(id) && !legacyLabelAlreadyPresent) {
        tabs.set(id, { id, label: identity.systemLabel, systemId: identity.systemId });
      }
    }
    return Array.from(tabs.values());
  }, [diagnosisSystemIdentities, soapDocument.scopes]);
  const resolvedActiveSoapId =
    activeSoapId === SOAP_DEFAULT_SCOPE_KEY ||
    diagnosisSystemTabs.some((tab) => tab.id === activeSoapId)
      ? activeSoapId
      : SOAP_DEFAULT_SCOPE_KEY;
  const soapTabItems = useMemo(
    () => [
      { value: SOAP_DEFAULT_SCOPE_KEY, label: "기본 S/O" },
      ...diagnosisSystemTabs.map((tab) => ({
        value: tab.id,
        label: tab.label,
      })),
    ],
    [diagnosisSystemTabs],
  );
  const activeSystemTab = diagnosisSystemTabs.find(
    (tab) => tab.id === resolvedActiveSoapId,
  );
  const activeScope = getSoapDocumentScope(soapDocument, resolvedActiveSoapId);
  const editorContent = (activeScope?.blocks ??
    (activeSystemTab
      ? createSystemSoapTemplateBlocks()
      : createLegacySoapTemplateBlocks(soapNote))) as ChartSoapPartialBlock[];
  const existingSystemIds = useMemo(
    () => {
      const legacyDiagnosisLabels = new Set(
        diagnosisSystemIdentities
          .filter((identity) => identity.systemId.startsWith("legacy-label:"))
          .map((identity) => identity.systemLabel.toLocaleLowerCase("ko-KR")),
      );
      return new Set([
        ...diagnosisSystemIdentities.map((identity) => identity.systemId),
        ...diagnosisSystems.flatMap((system) =>
          legacyDiagnosisLabels.has(system.name.toLocaleLowerCase("ko-KR"))
            ? [system.systemId ?? system.id]
            : [],
        ),
        ...soapDocument.scopes.flatMap((scope) =>
          scope.scope === "system" && scope.systemId ? [scope.systemId] : [],
        ),
      ]);
    },
    [diagnosisSystemIdentities, diagnosisSystems, soapDocument.scopes],
  );
  const filteredDiagnosisSystems = useMemo(() => {
    const query = systemSearch.trim().toLocaleLowerCase("ko-KR");
    return diagnosisSystems.filter((system) =>
      !query || system.name.toLocaleLowerCase("ko-KR").includes(query),
    );
  }, [diagnosisSystems, systemSearch]);
  const canAddSystemScopes = !writeDisabled && !loading && !readError &&
    diagnosisCatalogStatus === "ready";
  const handleSystemPickerOpenChange = (open: boolean) => {
    setSystemPickerOpen(open);
    if (open) {
      setSystemSearch("");
      setSelectedSystemIds([]);
    } else {
      requestAnimationFrame(() => systemPickerTriggerRef.current?.focus({ preventScroll: true }));
    }
  };

  const coordinator = useMemo(
    () =>
      new SoapAutosaveCoordinator({
        expectedUpdatedAt: null,
        request: async ({ document, expectedUpdatedAt, mode }) => {
          const result = await saveChartSoapNote({
            actorHeaders,
            blockDocument: document,
            encounterId,
            chartId,
            expectedUpdatedAt,
            mode,
            workspaceId,
          });

          if (!result.ok || !result.soapNote) {
            return result.ok
              ? { ok: false, status: 500, error: "db_write_failed" }
              : result;
          }

          return {
            ok: true,
            soapNote: result.soapNote,
            auditRecorded: result.auditRecorded ?? true,
          };
        },
        reconcileConflict: async ({ ambiguousWrite, document }) => {
          const latest = await loadChartSoapNote({
            actorHeaders,
            encounterId,
            chartId,
            workspaceId,
          });
          if (
            !latest.ok ||
            !latest.soapNote?.blockDocument ||
            !areSoapBlockDocumentsEqual(latest.soapNote.blockDocument, document)
          ) {
            return null;
          }

          return {
            ok: true,
            soapNote: latest.soapNote,
            auditRecorded: !ambiguousWrite,
          };
        },
        onPersisted: () => undefined,
        onStateChange: () => undefined,
      }),
    [actorHeaders, chartId, encounterId, workspaceId],
  );

  useEffect(() => {
    coordinator.setCallbacks(
      (savedSoapNote) => {
        lastSavedUpdatedAtRef.current = savedSoapNote.updatedAt;
        onPersistedSoapNote(savedSoapNote);
      },
      (state, result) => {
        setSaveState(state);
        if (state === "error" || state === "conflict" || state === "saved_with_warning") {
          setSaveNoticeVersion((version) => version + 1);
        }
        if (state === "error") {
          const failedResult = result && !result.ok ? result : undefined;
          setSaveErrorMessage(
            failedResult?.denialReason === "permission_missing"
              ? "SOAP 저장 권한이 없어 서버에 반영하지 못했습니다."
              : failedResult?.denialReason === "soap_editor_upgrade_required"
                ? "현재 편집기 버전으로는 이 SOAP를 저장할 수 없습니다. 입력 내용을 보관한 뒤 화면을 새로 열어 주세요."
              : failedResult?.denialReason === "signed_chart_read_only"
                ? completedChartReadOnlyMessage
              : "입력한 내용은 화면에 남아 있지만 서버에 저장되지 않았습니다.",
          );
        } else {
          setSaveErrorMessage(null);
        }
      },
    );
  }, [coordinator, onPersistedSoapNote]);

  useEffect(() => {
    coordinator.attach();
    const flush = () => coordinator.flushPending();
    useChartStore.setState({ flushActiveChart: flush });
    const beforeUnload = (event: BeforeUnloadEvent) => {
      if (!coordinator.hasUnsavedChanges()) return;
      event.preventDefault(); event.returnValue = "";
    };
    window.addEventListener("beforeunload", beforeUnload);
    return () => {
      window.removeEventListener("beforeunload", beforeUnload);
      if (useChartStore.getState().flushActiveChart === flush) useChartStore.setState({ flushActiveChart: undefined });
      coordinator.dispose();
    };
  }, [coordinator]);

  useEffect(() => {
    coordinator.setExpectedUpdatedAt(soapNote?.updatedAt ?? null);

    if (
      !soapNote?.updatedAt ||
      soapNote.updatedAt === lastHydratedUpdatedAtRef.current ||
      soapNote.updatedAt === lastSavedUpdatedAtRef.current ||
      locallyEditedRef.current
    ) {
      return;
    }

    lastHydratedUpdatedAtRef.current = soapNote.updatedAt;
    const nextDocument = getSoapInitialDocument(soapNote, diagnoses);
    soapDocumentRef.current = nextDocument;
    setSoapDocument(nextDocument);
    setEditorVersion((current) => current + 1);
  }, [coordinator, diagnoses, soapNote]);

  useEffect(() => {
    const reconciled = createSoapBlockDocumentV2({
      defaultBlocks: createLegacySoapTemplateBlocks(soapNote),
      document: soapDocumentRef.current,
      systemIdentities: diagnosisSystemIdentities,
    });
    if (areSoapBlockDocumentsEqual(reconciled, soapDocumentRef.current)) return;
    soapDocumentRef.current = reconciled;
    setSoapDocument(reconciled);
    setEditorVersion((current) => current + 1);
  }, [diagnosisSystemIdentities, soapNote]);

  const mergeActiveScope = useCallback(
    (blocks: readonly ChartSoapBlock[]) => {
      const nextDocument = replaceSoapDocumentScope({
        blocks: snapshotSoapBlocks(blocks),
        document: soapDocumentRef.current,
        scopeKey: resolvedActiveSoapId,
        systemId: activeSystemTab?.systemId,
        systemLabel: activeSystemTab?.label ?? "기본 SOAP",
      });
      soapDocumentRef.current = nextDocument;
      setSoapDocument(nextDocument);
      return nextDocument;
    },
    [activeSystemTab?.label, activeSystemTab?.systemId, resolvedActiveSoapId],
  );

  const handleEditorReady = useCallback(
    (blocks: readonly ChartSoapBlock[]) => {
      if (saveAfterEditorReadyRef.current) {
        saveAfterEditorReadyRef.current = false;
        locallyEditedRef.current = true;
        coordinator.change(mergeActiveScope(blocks));
      } else {
        coordinator.hydrate(mergeActiveScope(blocks));
      }
    },
    [coordinator, mergeActiveScope],
  );

  const handleDocumentChange = useCallback(
    (blocks: readonly ChartSoapBlock[]) => {
      if (writeDisabled) return;
      const previousDocument = soapDocumentRef.current;
      const nextDocument = mergeActiveScope(blocks);
      if (areSoapBlockDocumentsEqual(previousDocument, nextDocument)) return;
      locallyEditedRef.current = true;
      coordinator.change(nextDocument);
    },
    [coordinator, mergeActiveScope, writeDisabled],
  );

  const addSelectedSystemScopes = () => {
    if (!canAddSystemScopes) return;

    const currentDocument = soapDocumentRef.current;
    const addedSystemIds = new Set([
      ...existingSystemIds,
      ...diagnosisSystemIdentities.map((identity) => identity.systemId),
      ...currentDocument.scopes.flatMap((scope) =>
        scope.scope === "system" && scope.systemId ? [scope.systemId] : [],
      ),
    ]);
    let nextDocument = currentDocument;
    let firstAddedScopeKey: string | null = null;
    let addedCount = 0;

    for (const selectedSystemId of selectedSystemIds) {
      const system = diagnosisSystems.find(
        (candidate) => (candidate.systemId ?? candidate.id) === selectedSystemId,
      );
      if (!system || addedSystemIds.has(selectedSystemId)) continue;

      const scopeKey = buildSystemSoapScopeKey(selectedSystemId);
      nextDocument = replaceSoapDocumentScope({
        blocks: [createEmptySoapParagraphBlock()],
        document: nextDocument,
        scopeKey,
        systemId: selectedSystemId,
        systemLabel: system.name,
      });
      addedSystemIds.add(selectedSystemId);
      firstAddedScopeKey ??= scopeKey;
      addedCount += 1;
    }

    if (nextDocument === currentDocument) {
      handleSystemPickerOpenChange(false);
      return;
    }

    soapDocumentRef.current = nextDocument;
    setSoapDocument(nextDocument);
    setActiveSoapId(firstAddedScopeKey ?? SOAP_DEFAULT_SCOPE_KEY);
    locallyEditedRef.current = true;
    coordinator.change(nextDocument);
    setSelectedSystemIds([]);
    setSystemSearch("");
    handleSystemPickerOpenChange(false);
    toast.success(`${addedCount}개 진단계통 탭을 추가했습니다.`);
  };

  const confirmReset = () => {
    if (writeDisabled) return;
    const resetBlocks = [createEmptySoapParagraphBlock()];
    const nextDocument = replaceSoapDocumentScope({
      blocks: resetBlocks,
      document: soapDocumentRef.current,
      scopeKey: resolvedActiveSoapId,
      systemId: activeSystemTab?.systemId,
      systemLabel: activeSystemTab?.label ?? "기본 SOAP",
    });
    soapDocumentRef.current = nextDocument;
    setSoapDocument(nextDocument);
    saveAfterEditorReadyRef.current = true;
    setEditorVersion((current) => current + 1);
    setResetDialogOpen(false);
    toast.success(
      `${activeSystemTab?.label ?? "기본 S/O"} 내용을 초기화했습니다.`,
    );
  };

  const activeStatusText = readError ? "SOAP 조회 실패" : loading
    ? "SOAP 정보를 불러오는 중"
    : saveState === "saving"
      ? "자동저장 중"
      : saveState === "saved"
        ? "저장됨"
        : saveState === "saved_with_warning"
          ? "SOAP 저장됨 · 변경 이력 기록 확인 필요"
          : saveState === "conflict"
            ? "저장 충돌"
            : saveState === "error"
              ? "저장 실패"
              : getSoapSectionStatusText(
                  soapNote?.status,
                  soapNote?.signedAt ??
                    soapNote?.autosavedAt ??
                    soapNote?.updatedAt,
                );

  const panelActions = (
    <>
      <Button
      ref={systemPickerTriggerRef}
      type="button"
      variant="ghost"
      size="icon-xs"
      aria-label="S/O 추가"
      title="S/O 추가"
      disabled={!canAddSystemScopes}
      className="size-7 rounded-lg text-[var(--clair-color-atomic-neutral-900)] hover:!text-[var(--clair-color-atomic-neutral-900)] disabled:opacity-50 [&_svg]:!size-4"
      onClick={() => handleSystemPickerOpenChange(true)}
    >
      <CdsActionsPlusIcon />
    </Button>
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            aria-label="SOAP 작업"
            className="size-7 rounded-lg text-[var(--clair-color-atomic-neutral-900)] hover:!text-[var(--clair-color-atomic-neutral-900)] aria-expanded:!text-[var(--clair-color-atomic-neutral-900)] [&_svg]:!size-4"
          >
            <CdsFilesMoreHorizontalIcon />
          </Button>
        }
      />
      <DropdownMenuContent align="end" className="w-40">
        <DropdownMenuItem
          className="h-8 cursor-pointer"
          disabled={writeDisabled}
          onClick={() => setResetDialogOpen(true)}
        >
          <CdsActionsRotateCcwIcon data-icon="inline-start" />
          내용 초기화
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem className="h-8" disabled>
          이미지 · 동영상 연동 준비 중
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
    </>
  );

  return (
    <ChartPanelMaximize maximized={maximized} onMaximizedChange={setMaximized} title="Subject/Object">
    <div className={maximized ? "flex min-h-0 flex-1 flex-col" : "contents"}>
    {maximized ? (
      <ChartPanelMaximizedHeader
        title="Subject/Object"
        context={maximizeContext}
        actions={panelActions}
        viewToggle={
          <ClinicalToggle
            size="sm"
            pressed={referenceOpen}
            onPressedChange={(pressed) => setReferenceChoice(pressed)}
            aria-controls="chart-soap-reference-column"
            aria-expanded={referenceOpen}
          >
            <CdsNavigationSidebarIcon className="-scale-x-100" aria-hidden="true" />
            참고 기록
          </ClinicalToggle>
        }
        onMinimize={() => setMaximized(false)}
      />
    ) : null}
    <div className={maximized ? chartPanelMaximizedBodyClassName : "contents"}>
    <div
      className={maximized ? "grid min-h-0 flex-1 gap-2" : "contents"}
      style={maximized ? { gridTemplateColumns: referenceOpen ? `minmax(0, 1fr) ${CHART_SOAP_REFERENCE_COLUMN_WIDTH_PX}px` : "minmax(0, 1fr)" } : undefined}
    >
    <section
      data-slot="chart-workspace-panel"
      className={chartWorkspacePanelClassName}
    >
      {maximized ? null : (
        <div className="relative z-30 flex h-[38px] min-h-[38px] shrink-0 items-center justify-between gap-3 px-3 pt-2 pb-0.5">
          <h2
            aria-label="Subject/Object"
            className="min-w-0 truncate text-sm font-semibold leading-5 text-foreground"
          >
            Subject/Object
          </h2>
          <ChartPanelActionGroup>
            <ChartPanelCollapseButton
              contentId={collapseContentId}
              label="S/O"
              onCollapse={onCollapse}
              panelId="soap"
            />
            <ChartPanelMaximizeButton panelLabel="S/O" onClick={() => setMaximized(true)} />
            {panelActions}
          </ChartPanelActionGroup>
        </div>
      )}

      <div
        data-slot="chart-soap-toolbar"
        className="relative z-20 flex h-[45px] min-h-[45px] shrink-0 items-stretch border-b border-[var(--emr-border-default)] px-3"
      >
        <div className="relative z-20 flex min-w-0 flex-1 items-stretch gap-2.5">
          <ChartLineTabGroup
            aria-label="진단계통 탭"
            items={soapTabItems}
            value={resolvedActiveSoapId}
            onValueChange={setActiveSoapId}
          />
        </div>
        {maximized ? (
          <div className="flex shrink-0 items-center gap-2 pl-3">
            <span className="emr-text-metadata text-[var(--emr-text-tertiary)]">본문 폭</span>
            <SegmentedControl
              size="xs"
              aria-label="본문 폭"
              value={bodyWidth}
              onValueChange={(value) => setBodyWidth(value === "wide" ? "wide" : "narrow")}
              items={[{ value: "narrow", label: "좁게" }, { value: "wide", label: "넓게" }]}
            />
          </div>
        ) : null}
      </div>

      {readError ? (
        <ChartNotice severity="error" title="SOAP를 불러오지 못했습니다"
          className="mx-3 my-2 w-auto shrink-0 emr-text-metadata" testId="chart-soap-read-error"
          action={<Button size="sm" variant="outline" onClick={onRetryRead}>다시 불러오기</Button>}>
          최신 내용을 확인할 때까지 편집할 수 없습니다.
        </ChartNotice>
      ) : null}

      {soapNote?.blockDocumentError === "invalid_stored_document" ? (
        <ChartNotice
          severity="warning"
          key={`recovery-${soapNote.updatedAt}`}
          title="저장된 문서를 열지 못해 기존 SOAP 내용을 표시했습니다"
          className="mx-3 my-2 w-auto shrink-0 emr-text-metadata"
          testId="chart-soap-document-recovery-warning"
        >
          표시된 내용을 확인한 뒤 저장해 주세요.
        </ChartNotice>
      ) : null}

      {saveState === "conflict" ? (
        <ChartNotice key={`conflict-${saveNoticeVersion}`} severity="warning"
          title="SOAP 저장 충돌 · 현재 입력 미저장"
          className="mx-3 my-2 w-auto shrink-0 emr-text-metadata"
          testId="chart-soap-conflict"
          action={<Button size="sm" variant="outline" disabled={writeDisabled} onClick={() => coordinator.retry()}>최신 상태 확인</Button>}>
          서버의 최신 SOAP와 현재 입력이 달라 자동으로 덮어쓰지 않았습니다. 현재 입력은 유지됩니다. 필요한 내용을 보관한 뒤 최신 상태를 다시 확인해 주세요.
        </ChartNotice>
      ) : null}

      {saveState === "saved_with_warning" ? (
        <ChartNotice
          key={`audit-${saveNoticeVersion}`}
          severity="warning"
          title="SOAP는 저장되었지만 변경 이력 기록을 확인해야 합니다"
          className="mx-3 my-2 w-auto shrink-0 emr-text-metadata"
          testId="chart-soap-audit-warning"
        >
          임상 기록은 서버에 반영되었습니다. 중복 저장하지 말고 관리자에게 변경
          이력 상태를 확인해 주세요.
        </ChartNotice>
      ) : null}

      {saveState === "error" ? (
        <ChartNotice
          key={`save-${saveNoticeVersion}`}
          severity="error"
          title="SOAP를 저장하지 못했습니다"
          className="mx-3 my-2 w-auto shrink-0 emr-text-metadata"
          action={
            <Button
              size="sm"
              variant="outline"
              disabled={writeDisabled}
              onClick={() => coordinator.retry()}
            >
              다시 저장
            </Button>
          }
          testId="chart-soap-save-error"
        >
          {saveErrorMessage ??
            "입력한 내용은 화면에 남아 있지만 서버에 저장되지 않았습니다."}
        </ChartNotice>
      ) : null}

      {loading ? (
        <div className="border-b border-[var(--emr-border-default)] bg-[var(--emr-surface-muted)] px-4 py-2">
          <ChartPanelPendingState
            title="SOAP 정보를 불러오는 중"
            description="기록 영역은 유지하면서 최신 SOAP 내용을 확인하고 있습니다."
          />
        </div>
      ) : null}

      <div
        id="chart-soap-editor-panel"
        role="tabpanel"
        aria-label={activeSystemTab?.label ?? "기본 S/O"}
        className="flex min-h-0 flex-1 flex-col bg-[var(--emr-surface-panel)]"
      >
        <span className="sr-only" aria-live="polite">
          {activeStatusText}
        </span>
        <ChartSoapLiveBlockEditor
          key={`${encounterId}-${resolvedActiveSoapId}-${editorVersion}`}
          chartId={chartId}
          scopeKey={resolvedActiveSoapId}
          readyForReturn={!loading && !readError}
          allowSoapTemplateCommands={false}
          disabled={writeDisabled}
          reserveToolbarSpace={!readOnly && !isSigned}
          bodyLayout={maximized ? (bodyWidth === "wide" ? "maximized-wide" : "maximized-narrow") : undefined}
          initialContent={editorContent}
          insertTextRef={insertSoapTextRef}
          onDocumentChange={handleDocumentChange}
          onNotice={(message) => toast.info(message)}
          onReady={handleEditorReady}
          encounterId={encounterId}
          recordInsertionItems={recordInsertionItems}
          recordSources={recordSources}
          workspaceId={workspaceId}
        />
      </div>

      <Dialog open={resetDialogOpen} onOpenChange={setResetDialogOpen}>
        <EmrConfirmDialogContent
          title={`${activeSystemTab?.label ?? "기본 S/O"} 내용 초기화`}
          description="현재 탭의 내용만 비우고 자동저장합니다. 탭과 다른 진단계통의 내용은 유지됩니다."
          cancelLabel="취소"
          confirmLabel="초기화"
          confirmDisabled={writeDisabled}
          onCancel={() => setResetDialogOpen(false)}
          onConfirm={confirmReset}
        />
      </Dialog>
      <Dialog
        open={systemPickerOpen}
        onOpenChange={handleSystemPickerOpenChange}
      >
        <EmrDialogShell
          variant="form"
          title="S/O 추가"
          description="추가할 진단계통을 선택해주세요. 여러 개 선택할 수 있습니다."
          secondaryAction={<Button variant="outline" onClick={() => handleSystemPickerOpenChange(false)}>취소</Button>}
          primaryAction={
            <Button
              disabled={!canAddSystemScopes || selectedSystemIds.length === 0}
              onClick={addSelectedSystemScopes}
            >
              추가{selectedSystemIds.length ? ` (${selectedSystemIds.length})` : ""}
            </Button>
          }
        >
          <div className="grid gap-3">
            <div className="relative">
              <CdsActionsSearchIcon className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                autoFocus
                aria-label="진단계통 검색"
                className="pl-9"
                placeholder="진단계통 검색"
                value={systemSearch}
                onChange={(event) => setSystemSearch(event.target.value)}
              />
            </div>
            <div
              aria-label="진단계통 선택"
              className="max-h-72 overflow-y-auto rounded-lg border border-[var(--emr-border-default)]"
              role="group"
            >
              {filteredDiagnosisSystems.length ? filteredDiagnosisSystems.map((system) => {
                const systemId = system.systemId ?? system.id;
                const alreadyExists = existingSystemIds.has(systemId);
                const selected = selectedSystemIds.includes(systemId);
                return (
                  <div
                    key={systemId}
                    className="flex min-h-11 items-center gap-3 border-b border-[var(--emr-border-default)] px-3 last:border-b-0"
                  >
                    <Checkbox
                      aria-label={`${system.name} 진단계통`}
                      checked={selected}
                      disabled={alreadyExists || !canAddSystemScopes}
                      onCheckedChange={(checked) => {
                        setSelectedSystemIds((current) => checked
                          ? current.includes(systemId) ? current : [...current, systemId]
                          : current.filter((id) => id !== systemId));
                      }}
                    />
                    <span className="min-w-0 flex-1 truncate emr-text-body">{system.name}</span>
                    {alreadyExists ? (
                      <span className="shrink-0 emr-text-metadata text-muted-foreground">이미 추가됨</span>
                    ) : null}
                  </div>
                );
              }) : (
                <p className="px-3 py-8 text-center emr-text-body text-muted-foreground">
                  {diagnosisCatalogStatus === "loading"
                    ? "진단계통을 불러오는 중입니다."
                    : "검색 결과가 없습니다."}
                </p>
              )}
            </div>
          </div>
        </EmrDialogShell>
      </Dialog>
    </section>
    {maximized && referenceMounted ? (
      <ChartSoapReferenceColumn
        id="chart-soap-reference-column"
        hidden={!referenceOpen}
        actorHeaders={actorHeaders}
        workspaceId={workspaceId}
        encounterId={encounterId}
        patientId={reference.patientId}
        charts={reference.charts}
        chartsStatus={reference.chartsStatus}
        firstVisit={reference.firstVisit}
        vitalSettings={reference.vitalSettings}
        canPaste={!writeDisabled && !loading && !readError}
        onPaste={(text) => {
          const insert = insertSoapTextRef.current;
          if (!insert) return false;
          insert(text);
          return true;
        }}
        onRetryCharts={reference.onRetryCharts}
        onOpenChart={(referenceEncounterId, referenceChartId) => {
          setMaximized(false);
          reference.onOpenChart(referenceEncounterId, referenceChartId);
        }}
        onOpenLabResult={reference.onOpenLabResult}
      />
    ) : null}
    </div>
    </div>
    </div>
    </ChartPanelMaximize>
  );
}
function AssessmentPanel({
  classificationCatalog,
  classificationCatalogDiseaseGroups,
  classificationCatalogError,
  classificationCatalogNextCursor,
  classificationCatalogStatus,
  classificationCatalogSystems,
  collapseContentId,
  assessmentSummary,
  diagnosisRows,
  loading,
  onCollapse,
  onDiagnosisRowsChange,
  saveStatusText,
  searchClassificationCatalog,
  setDiagnosisRows,
  soapNote,
  writeDisabled,
}: {
  classificationCatalog: DiagnosisCatalogItem[];
  classificationCatalogDiseaseGroups: AssessmentClassificationCatalogPage["diseaseGroups"];
  classificationCatalogError?: string;
  classificationCatalogNextCursor: string | null;
  classificationCatalogStatus: AssessmentClassificationCatalogStatus;
  classificationCatalogSystems: AssessmentClassificationCatalogPage["systems"];
  collapseContentId: string;
  assessmentSummary?: ReactNode;
  diagnosisRows: EditableDiagnosis[];
  loading: boolean;
  onCollapse: () => void;
  onDiagnosisRowsChange: (rows: EditableDiagnosis[]) => void;
  saveStatusText: string;
  searchClassificationCatalog: (
    query: DiagnosisCatalogClientQuery,
    signal: AbortSignal,
  ) => Promise<DiagnosisCatalogClientResult>;
  setDiagnosisRows: Dispatch<SetStateAction<EditableDiagnosis[]>>;
  soapNote?: SoapNote;
  writeDisabled: boolean;
}) {
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [classificationSearchOpen, setClassificationSearchOpen] =
    useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedSystem, setSelectedSystem] = useState("all");
  const diagnosisSystems = useMemo(
    () =>
      Array.from(
        new Set([
          ...classificationCatalog.map((item) => item.systemLabel),
          ...diagnosisRows.map((diagnosis) => diagnosis.systemLabel),
        ]),
      ),
    [classificationCatalog, diagnosisRows],
  );
  const searchResults = useMemo(
    () =>
      getDiagnosisSearchResults(
        searchQuery,
        classificationCatalog,
        soapNote,
      ).filter(
        (item) =>
          selectedSystem === "all" || item.systemLabel === selectedSystem,
      ),
    [classificationCatalog, searchQuery, selectedSystem, soapNote],
  );
  const visibleDiagnosisRows = useMemo(
    () =>
      diagnosisRows.filter(
        (diagnosis) =>
          selectedSystem === "all" || diagnosis.systemLabel === selectedSystem,
      ),
    [diagnosisRows, selectedSystem],
  );
  const normalizedSearchQuery = normalizeDiagnosisQuery(searchQuery);
  const canAddFreeText =
    normalizedSearchQuery.length > 0 &&
    !classificationCatalog.some(
      (item) => normalizeDiagnosisQuery(item.name) === normalizedSearchQuery,
    );
  const resultModeLabel = normalizedSearchQuery
    ? "검색 결과"
    : "SOAP/주호소 기반 추천";
  const commitDiagnosisRows = (nextRows: EditableDiagnosis[]) => {
    if (writeDisabled) return;
    setDiagnosisRows(nextRows);
    onDiagnosisRowsChange(nextRows);
  };

  const addDiagnosisFromCatalog = (item: DiagnosisCatalogItem) => {
    if (diagnosisRows.some((row) => row.diagnosisText === item.name)) return;

    commitDiagnosisRows([
      ...diagnosisRows,
      {
        catalogMatched: true,
        createdAt: new Date().toISOString(),
        createdByUserId: "user-vet-suji",
        diagnosisCatalogId: item.id,
        diagnosisText: item.name,
        diagnosisType: item.defaultType,
        encounterId: soapNote?.encounterId ?? "session-only-encounter",
        id: `diagnosis-session-${item.id}`,
        isPrimary: diagnosisRows.length === 0,
        sortOrder: diagnosisRows.length,
        systemLabel: item.systemLabel,
      },
    ]);
    setSearchQuery("");
    setSearchOpen(false);
  };

  const addFreeTextDiagnosis = () => {
    const diagnosisText = searchQuery.trim();
    if (!diagnosisText) return;

    if (
      diagnosisRows.some(
        (row) =>
          normalizeDiagnosisQuery(row.diagnosisText) === normalizedSearchQuery,
      )
    ) {
      return;
    }

    commitDiagnosisRows([
      ...diagnosisRows,
      {
        catalogMatched: false,
        createdAt: new Date().toISOString(),
        createdByUserId: "user-vet-suji",
        diagnosisText,
        diagnosisType: "suspected",
        encounterId: soapNote?.encounterId ?? "session-only-encounter",
        id: `diagnosis-session-free-${normalizedSearchQuery.replace(/\s+/g, "-")}`,
        isPrimary: diagnosisRows.length === 0,
        sortOrder: diagnosisRows.length,
        systemLabel: getDiagnosisSystemLabel({
          createdAt: "",
          createdByUserId: "",
          diagnosisText,
          diagnosisType: "suspected",
          encounterId: "",
          id: "",
        }),
      },
    ]);
    setSearchQuery("");
    setSearchOpen(false);
  };

  const setConfirmedDiagnosis = (diagnosisId: string, checked: boolean) => {
    commitDiagnosisRows(
      diagnosisRows.map((row) =>
        row.id === diagnosisId
          ? {
              ...row,
              diagnosisType: checked
                ? "confirmed"
                : row.diagnosisType === "confirmed"
                  ? "suspected"
                  : row.diagnosisType,
            }
          : row,
      ),
    );
  };

  const setPrimaryDiagnosis = (diagnosisId: string, checked: boolean) => {
    commitDiagnosisRows(
      diagnosisRows.map((row) =>
        row.id === diagnosisId ? { ...row, isPrimary: checked } : row,
      ),
    );
  };

  const setClosedDiagnosis = (diagnosisId: string, checked: boolean) => {
    commitDiagnosisRows(
      diagnosisRows.map((row) =>
        row.id === diagnosisId
          ? {
              ...row,
              closedAt: checked
                ? (row.closedAt ?? new Date().toISOString())
                : undefined,
              closedByUserId: checked
                ? (row.closedByUserId ?? row.createdByUserId)
                : undefined,
            }
          : row,
      ),
    );
  };

  const removeDiagnosis = (diagnosisId: string) => {
    commitDiagnosisRows(diagnosisRows.filter((row) => row.id !== diagnosisId));
  };

  const classificationInitialSelection = useMemo(() => {
    const catalogById = new Map(
      classificationCatalog.map((item) => [item.id, item]),
    );

    return diagnosisRows.flatMap<AssessmentClassificationSelection>((row) => {
      if (!row.diagnosisCatalogId) return [];
      const catalogItem = catalogById.get(row.diagnosisCatalogId) ?? {
        id: row.diagnosisCatalogId,
        name: row.diagnosisText,
        systemLabel: row.systemLabel,
        categoryLabel: row.diseaseGroupLabel ?? "",
        synonyms: [],
        defaultType: row.diagnosisType,
      };

      return [
        {
          ...catalogItem,
          diagnosisType: row.diagnosisType,
          isPrimary: row.isPrimary,
        },
      ];
    });
  }, [classificationCatalog, diagnosisRows]);

  const applyDiagnosesFromClassification = (
    selections: AssessmentClassificationSelection[],
  ) => {
    const existingByCatalogId = new Map(
      diagnosisRows.flatMap((row) =>
        row.diagnosisCatalogId ? [[row.diagnosisCatalogId, row] as const] : [],
      ),
    );
    const toDiagnosisRow = (
      item: AssessmentClassificationSelection,
    ): EditableDiagnosis => {
      const existing = existingByCatalogId.get(item.id);
      if (existing) {
        return {
          ...existing,
          diagnosisType: item.diagnosisType,
          isPrimary: item.isPrimary,
        };
      }

      return {
        catalogMatched: true,
        createdAt: new Date().toISOString(),
        createdByUserId: "user-vet-suji",
        diagnosisCatalogId: item.id,
        diagnosisText: item.name,
        diagnosisType: item.diagnosisType,
        diseaseGroupLabel: item.categoryLabel,
        encounterId: soapNote?.encounterId ?? "session-only-encounter",
        id: `diagnosis-session-${item.id}`,
        isPrimary: item.isPrimary,
        sortOrder: 0,
        systemLabel: item.systemLabel,
      };
    };
    let selectionIndex = 0;
    const nextRows: EditableDiagnosis[] = [];

    diagnosisRows.forEach((row) => {
      if (!row.diagnosisCatalogId) {
        nextRows.push(row);
        return;
      }
      const selection = selections[selectionIndex];
      selectionIndex += 1;
      if (selection) nextRows.push(toDiagnosisRow(selection));
    });
    selections
      .slice(selectionIndex)
      .forEach((selection) => nextRows.push(toDiagnosisRow(selection)));

    const orderedRows = nextRows.map((row, index) => ({
      ...row,
      sortOrder: index,
    }));
    const currentFingerprint = diagnosisRows.map((row) => [
      row.id,
      row.diagnosisCatalogId,
      row.diagnosisType,
      row.isPrimary,
      row.sortOrder,
    ]);
    const nextFingerprint = orderedRows.map((row) => [
      row.id,
      row.diagnosisCatalogId,
      row.diagnosisType,
      row.isPrimary,
      row.sortOrder,
    ]);
    if (JSON.stringify(currentFingerprint) !== JSON.stringify(nextFingerprint))
      commitDiagnosisRows(orderedRows);
  };

  return (
    <section
      aria-label="진단명 관리"
      data-slot="chart-workspace-panel"
      className={chartWorkspacePanelClassName}
    >
      {assessmentSummary}
      <div className="flex h-[38px] min-h-[38px] shrink-0 items-center justify-between gap-3 px-3 pt-2 pb-0.5">
        <h2 className="truncate text-sm font-semibold leading-5 text-foreground">
          Assessment
        </h2>
        <span className="sr-only" aria-live="polite">
          <span data-testid="chart-diagnosis-save-status">
            {saveStatusText}
          </span>
        </span>
        <ChartPanelActionGroup>
          <ChartPanelCollapseButton
            contentId={collapseContentId}
            label="Assessment"
            onCollapse={onCollapse}
            panelId="assessment"
          />
          <ChartPanelActions />
        </ChartPanelActionGroup>
      </div>
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-[var(--emr-surface-panel)]">
        <div className="flex min-h-0 flex-1 flex-col">
          <div
            data-slot="chart-assessment-toolbar"
            className="grid h-11 shrink-0 grid-cols-[auto_minmax(0,1fr)_1px_66px] items-center gap-2.5 border-b border-[var(--emr-border-default)] px-3 py-2"
          >
            <Select
              value={selectedSystem}
              onValueChange={(value) => value && setSelectedSystem(value)}
            >
              <SelectTrigger
                aria-label="진단계통 필터"
                size="sm"
                className="w-fit min-w-24 rounded-lg bg-card px-2 emr-control-text-compact"
              >
                <SelectValue>
                  {selectedSystem === "all" ? "계통 전체" : selectedSystem}
                </SelectValue>
              </SelectTrigger>
              <SelectContent align="start">
                <SelectGroup>
                  <SelectItem value="all">계통 전체</SelectItem>
                  {diagnosisSystems.map((systemLabel) => (
                    <SelectItem key={systemLabel} value={systemLabel}>
                      {systemLabel}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
            <Popover
              open={searchOpen}
              onOpenChange={(open) => !writeDisabled && setSearchOpen(open)}
            >
              <PopoverTrigger
                nativeButton={false}
                render={<div className="relative min-w-0 w-full" />}
              >
                <CdsActionsSearchIcon
                  aria-hidden="true"
                  className="pointer-events-none absolute right-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                />
                <Input
                  ref={searchInputRef}
                  aria-label="진단명 검색"
                  autoComplete="off"
                  disabled={writeDisabled}
                  placeholder="키워드를 입력해주세요"
                  value={searchQuery}
                  className="h-7 rounded-lg bg-card px-2 pr-8 emr-control-text-compact"
                  onFocus={() => setSearchOpen(true)}
                  onChange={({ target: { value } }) => {
                    setSearchQuery(value);
                    setSearchOpen(true);
                  }}
                />
              </PopoverTrigger>
              <PopoverContent
                align="start"
                className="max-h-72 w-[var(--anchor-width)] gap-1 overflow-y-auto p-1.5"
                initialFocus={false}
              >
                <div className="px-2 py-1 emr-text-micro font-semibold text-muted-foreground">
                  {resultModeLabel}
                </div>
                <div
                  role="listbox"
                  aria-label="진단명 검색 결과"
                  className="grid gap-1"
                >
                  {searchResults.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      role="option"
                      aria-selected={diagnosisRows.some(
                        (row) => row.diagnosisText === item.name,
                      )}
                      disabled={writeDisabled}
                      className="grid gap-1 rounded-md px-2.5 py-2 text-left transition-colors hover:bg-[var(--emr-state-hover)] aria-selected:bg-[var(--emr-state-selected)]"
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => addDiagnosisFromCatalog(item)}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <Badge variant="outline" className="shrink-0">
                          {item.systemLabel}
                        </Badge>
                        <span className="truncate emr-text-dense font-semibold text-foreground">
                          {item.name}
                        </span>
                        <span className="shrink-0 emr-text-micro text-muted-foreground">
                          {diagnosisTypeLabel[item.defaultType]}
                        </span>
                      </span>
                      <span className="truncate emr-text-micro text-muted-foreground">
                        {item.hint}
                      </span>
                    </button>
                  ))}
                  {canAddFreeText ? (
                    <button
                      type="button"
                      role="option"
                      aria-selected="false"
                      disabled={writeDisabled}
                      className="rounded-md border border-dashed border-[var(--emr-border-default)] px-2.5 py-2 text-left emr-text-dense transition-colors hover:bg-[var(--emr-state-hover)]"
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={addFreeTextDiagnosis}
                    >
                      <span className="font-semibold">
                        ‘{searchQuery.trim()}’ 직접 추가
                      </span>
                      <span className="mt-0.5 block emr-text-micro text-muted-foreground">
                        카탈로그 미연결 진단명으로 이 차트에만 표시
                      </span>
                    </button>
                  ) : null}
                  {!searchResults.length && !canAddFreeText ? (
                    <div className="px-2.5 py-3 emr-text-metadata text-muted-foreground">
                      표시할 추천 진단명이 없습니다.
                    </div>
                  ) : null}
                </div>
              </PopoverContent>
            </Popover>
            <Separator
              orientation="vertical"
              className="h-[18px] self-center"
              style={{ alignSelf: "center" }}
            />
            <Button
              variant="outline"
              size="xs"
              className="h-7 rounded-lg bg-card px-2"
              disabled={writeDisabled}
              onClick={() => {
                setSearchOpen(false);
                setClassificationSearchOpen(true);
              }}
            >
              분류 검색
            </Button>
          </div>
          {saveStatusText === "저장 실패" ? (
            <ChartNotice
              severity="error"
              title="진단명을 저장하지 못했습니다"
              className="mx-3 mt-2 w-auto shrink-0 emr-text-metadata"
              testId="chart-diagnosis-save-error"
            >
              변경 내용은 화면에 남아 있지만 서버에는 반영되지 않았습니다.
              권한과 연결 상태를 확인한 뒤 다시 시도해 주세요.
            </ChartNotice>
          ) : null}
          <div className="min-h-0 min-w-0 flex-1 bg-[var(--emr-surface-panel)]">
            <ChartAssessmentTable
              diagnoses={visibleDiagnosisRows}
              loading={loading}
              writeDisabled={writeDisabled}
              getVeterinarianName={(userId) =>
                getChartStaffName(userId) ?? "미정"
              }
              onConfirmedChange={setConfirmedDiagnosis}
              onPrimaryChange={setPrimaryDiagnosis}
              onClosedChange={setClosedDiagnosis}
              onRemove={removeDiagnosis}
              loadingState={
                <ChartPanelPendingState
                  title="진단명 정보를 불러오는 중"
                  description="진단 목록과 확정 상태를 확인하고 있습니다."
                />
              }
              emptyState={
                <EmrEmptyState
                  kind={
                    diagnosisRows.length ? "no-filter-results" : "no-data"
                  }
                  priority="supporting"
                  surface="table"
                  title={
                    diagnosisRows.length
                      ? "선택한 진단계통에 등록된 진단이 없습니다"
                      : "선택된 진단이 없습니다."
                  }
                  description={
                    diagnosisRows.length
                      ? "다른 진단계통을 선택하거나 진단명을 추가해 주세요."
                      : undefined
                  }
                  primaryAction={
                    diagnosisRows.length ? undefined : (
                      <Button
                        type="button"
                        variant="outline"
                        size="xs"
                        disabled={writeDisabled}
                        onClick={() => searchInputRef.current?.focus()}
                      >
                        <CdsActionsPlusIcon aria-hidden="true" />
                        진단명 추가
                      </Button>
                    )
                  }
                  testId="chart-assessment-empty-state"
                />
              }
            />
          </div>
        </div>
      </div>
      <AssessmentClassificationSearchDialog
        catalog={classificationCatalog}
        catalogErrorMessage={classificationCatalogError}
        catalogStatus={classificationCatalogStatus}
        diseaseGroups={classificationCatalogDiseaseGroups}
        initialSelection={classificationInitialSelection}
        nextCursor={classificationCatalogNextCursor}
        open={classificationSearchOpen}
        systems={classificationCatalogSystems}
        writeDisabled={writeDisabled}
        onComplete={applyDiagnosesFromClassification}
        onOpenChange={setClassificationSearchOpen}
        onSearchCatalog={searchClassificationCatalog}
      />
    </section>
  );
}

type ChartOrderSelectionCohort = "draft" | "confirmed";

type ChartOrderInlineFieldColumn = {
  displayOrder: number;
  key: string;
  label: string;
};

const chartOrderInlineFieldColumns = (() => {
  const columns = new Map<string, ChartOrderInlineFieldColumn>();
  for (const clinicalOrderType of CLINICAL_ORDER_TYPES) {
    for (const definition of [...CLINICAL_ORDER_FIELD_SCHEMAS[clinicalOrderType].fields,
      ...(getClinicalOrderFieldSchema(clinicalOrderType, 2)?.fields ?? [])]) {
      if (definition.placement !== "inline") continue;
      const current = columns.get(definition.key);
      if (current) {
        current.displayOrder = Math.min(
          current.displayOrder,
          definition.displayOrder,
        );
        continue;
      }
      columns.set(definition.key, {
        displayOrder: definition.displayOrder,
        key: definition.key,
        label: definition.label,
      });
    }
  }
  return Array.from(columns.values()).sort(
    (left, right) =>
      left.displayOrder - right.displayOrder ||
      left.label.localeCompare(right.label, "ko-KR"),
  );
})();

const chartOrderFieldOptionLabels: Record<string, string> = {
  blood: "혈액",
  serum: "혈청",
  plasma: "혈장",
  urine: "소변",
  feces: "분변",
  swab: "면봉",
  tissue: "조직",
  patient: "환자 기준",
  kg: "체중 기준",
  body_surface_area: "체표면적 기준",
  tablet: "정",
  capsule: "캡슐",
  drop: "방울",
  pipette: "피펫",
  application: "회분",
  spray: "회 분사",
  before_meal: "식전",
  after_meal: "식후",
  with_meal: "식사와 함께",
  any_time: "시간 무관",
  room_temp: "실온",
  room_temp_light_protected: "실온·차광",
  refrigerated: "냉장",
  refrigerated_light_protected: "냉장·차광",
  transdermal: "경피",
  oromucosal: "구강점막",
  inhalation: "흡입",
  nasal: "비강",
  once: "1회",
  sid: "SID",
  bid: "BID",
  tid: "TID",
  qid: "QID",
  prn: "필요 시",
  custom: "직접 입력",
  now: "즉시",
  scheduled: "예약",
  standard: "표준",
  enhanced: "강화",
  intensive: "집중",
  isolation: "격리",
  other: "기타",
  preparation: "준비",
  procedure: "처치·시술",
  surgery: "수술",
  dental: "치과 처치",
  administration: "투여",
  device_session: "장비 세션",
  measurement: "측정",
  monitoring: "관찰·모니터링",
  session: "회",
  load: "적재 회차",
  not_applicable: "해당 없음",
  separate_medication_order: "별도 약품 오더 연결",
  direct_quantity: "재료·용액 사용량 직접 계획",
};

function isChartOrderConfirmedRow(row: ChartOrderDraftRow) {
  return isChartOrderPresentationConfirmed(row);
}

function getChartOrderSelectionCohort(
  row: ChartOrderDraftRow,
): ChartOrderSelectionCohort {
  return isChartOrderConfirmedRow(row) ? "confirmed" : "draft";
}

function isChartOrderTopLevelRow(row: ChartOrderDraftRow) {
  return row.runtimeRow?.rowType !== "set_child";
}

function getChartOrderFieldValue(
  row: ChartOrderDraftRow,
  definition: ClinicalOrderFieldDefinition,
) {
  return row.detailInputs[definition.key];
}

function getChartOrderFieldOptionLabel(fieldKey: string, value: string) {
  if (fieldKey === "doseBasis") {
    return ({ patient: "head", kg: "kg", body_surface_area: "m²" } as Record<string, string>)[value] ?? value;
  }
  if (fieldKey === "frequency") {
    return formatOrderFrequency(value);
  }
  if (["doseUnit", "totalQuantityUnit"].includes(fieldKey)) {
    return formatOrderUnit(value);
  }
  if (fieldKey === "route") return value;
  return chartOrderFieldOptionLabels[value] ?? value;
}

function formatChartOrderFieldValue(
  value: unknown,
  definition: ClinicalOrderFieldDefinition,
) {
  if (value === null || value === undefined || value === "") return "-";
  if (typeof value === "boolean") return value ? "예" : "아니오";
  if (Array.isArray(value)) return value.length ? `${value.length}개` : "-";
  const formatted = getChartOrderFieldOptionLabel(definition.key, String(value));
  return definition.unit ? `${formatted}${definition.unit}` : formatted;
}

function getChartOrderSetPreviewItemDisplayName(
  item: ChartOrderSetPreviewItem,
) {
  const snapshot = item.appliedSnapshot;
  if (!snapshot) return item.workspaceCatalogItemId;
  const displayName = [
    snapshot.appliedDisplayName,
    snapshot.inHospitalOrderName,
    snapshot.standardOrderName,
    snapshot.displayName,
  ].find(
    (value): value is string => typeof value === "string" && value.length > 0,
  );
  return displayName ?? item.workspaceCatalogItemId;
}

type ChartOrderSortKey =
  | "confirmation"
  | "groupTitle"
  | "orderType"
  | "status"
  | "displayName"
  | "billingName"
  | "totalOccurrences"
  | "chargeAmount"
  | "quantity"
  | "unitPrice"
  | "lineTotal"
  | "requestedBy";

type ChartOrderSortState = {
  direction: "asc" | "desc";
  key: ChartOrderSortKey;
} | null;

const chartOrderSortLabels: Record<ChartOrderSortKey, string> = {
  confirmation: "확정 여부",
  billingName: "청구서명",
  chargeAmount: "총 청구금액",
  displayName: "Order 명",
  groupTitle: "그룹",
  lineTotal: "합계",
  orderType: "분류",
  quantity: "수량",
  requestedBy: "요청 수의사",
  status: "업무 상태",
  unitPrice: "단가",
  totalOccurrences: "총횟수",
};

const chartOrderStatusOrder: EmrOrderStatus[] = [
  "requested",
  "re_requested",
  "in_progress",
  "confirmed",
  "completed",
  "cancelled",
];

const CHART_ORDER_SCROLL_COLUMN_WIDTH_PX = 137.25;
const CHART_ORDER_COLUMN_SIZES: Record<string, number> = {
  select: 20,
  orderType: 72,
  confirmation: 88,
  displayName: 180,
  status: 96,
  billingName: 144,
  billingReflection: 64,
  durationDays: 56,
  frequency: 72,
  totalOccurrences: 72,
  doseBasis: 80,
  "detail-dose": 88,
  "detail-doseUnit": 88,
  dosePerAdministration: 96,
  ingredientStrength: 104,
  calculatedDispenseQuantity: 96,
  actualDispenseQuantity: 120,
  storageMethod: 88,
  administration: 120,
  unitPrice: 96,
  quantity: 64,
  lineTotal: 104,
  adjustmentAmount: 104,
  adjustmentPercent: 64,
  chargeAmount: 112,
  adjustmentReason: 126,
  taxClass: 56,
  assignee: 72,
  requestedBy: 96,
};
function getChartOrderColumnSize(id: string) {
  return CHART_ORDER_COLUMN_SIZES[id] ?? CHART_ORDER_SCROLL_COLUMN_WIDTH_PX;
}
const chartOrderColumnOrder: ColumnOrderState = [
  "select",
  "orderType",
  "confirmation",
  "displayName",
  "status",
  "billingName",
  "billingReflection",
  "durationDays",
  "frequency",
  "totalOccurrences",
  "doseBasis",
  "detail-dose",
  "detail-doseUnit",
  "dosePerAdministration",
  "ingredientStrength",
  "calculatedDispenseQuantity",
  "actualDispenseQuantity",
  "storageMethod",
  "administration",
  "unitPrice",
  "quantity",
  "lineTotal",
  "adjustmentAmount",
  "adjustmentPercent",
  "chargeAmount",
  "adjustmentReason",
  "taxClass",
  "assignee",
  "requestedBy",
];
const chartOrderColumnPinning: ColumnPinningState = {
  left: ["select", "orderType", "confirmation", "displayName"],
  right: [],
};
const chartOrderColumnVisibility = {
  groupTitle: false,
  instruction: false,
  priority: false,
  actualDispenseQuantity: true,
  ...Object.fromEntries(
    chartOrderInlineFieldColumns.map((field) => [`detail-${field.key}`, ["dose", "doseUnit"].includes(field.key)]),
  ),
};

const getChartOrderDraftRows = (
  orderGroups: ChartOrderGroup[],
): ChartOrderDraftRow[] =>
  orderGroups.flatMap(({ group, orders }) =>
    orders.map((order) => {
      const invoiceLine = getChartInvoiceLineByOrderId(order.id);
      const quantityInput = String(invoiceLine?.quantity ?? 1);
      const billingName = invoiceLine?.description ?? order.displayName;
      const canonical = getChartOrderCanonicalDefaults(order);

      return {
        billingName,
        committedBillingName: billingName,
        committedQuantityInput: quantityInput,
        detailInputs: {},
        detailSchemaVersion: canonical.detailSchemaVersion,
        groupTitle: group?.title ?? "개별 오더",
        order,
        priority: order.priority === "urgent" ? "urgent" : "normal",
        quantityInput,
        unitPrice: invoiceLine?.unitPrice,
      };
    }),
  );

const applyPersistedOrderDrafts = (
  rows: ChartOrderDraftRow[],
  snapshots: ChartOrderRuntimeRow[],
  workspaceId: string,
  options: { preserveMissingRows?: boolean } = {},
): ChartOrderDraftRow[] => {
  const snapshotByOrderId = new Map(
    snapshots.map((snapshot) => [snapshot.orderId, snapshot]),
  );
  const snapshotRows = snapshots.map((snapshot, index) => {
    const fallback = rows.find((row) => row.order.id === snapshot.orderId);
    return buildChartOrderDraftRowFromRuntime(
      snapshot,
      workspaceId,
      fallback,
      rows.length + index + 1,
    );
  });
  const restoredOrderIds = new Set(snapshotRows.map((row) => row.order.id));
  const preservedRows = options.preserveMissingRows
    ? rows.filter((row) => !restoredOrderIds.has(row.order.id))
    : [];

  // Keep the server's discriminated runtime rows as the source of truth. A
  // set parent and its selected children therefore remain separate rows after
  // reload, while a legacy/individual row keeps the existing chart shape.
  return [...preservedRows, ...snapshotRows].filter(
    (row) => options.preserveMissingRows || snapshotByOrderId.has(row.order.id),
  );
};

function buildChartOrderDraftRowFromRuntime(
  snapshot: ChartOrderRuntimeRow,
  workspaceId: string,
  fallback: ChartOrderDraftRow | undefined,
  sortOrder: number,
): ChartOrderDraftRow {
  const applied = snapshot.appliedSnapshot ?? {};
  const getString = (...keys: string[]) =>
    keys
      .map((key) => applied[key])
      .find((value): value is string => typeof value === "string");
  const getNumber = (...keys: string[]) =>
    keys
      .map((key) => applied[key])
      .find((value): value is number => typeof value === "number");
  const rowType = snapshot.rowType;
  const displayName =
    getString(
      "displayName",
      "appliedDisplayName",
      "inHospitalOrderName",
      "standardOrderName",
      "appliedStandardOrderName",
    ) ??
    fallback?.order.displayName ??
    snapshot.orderId;
  const billingName =
    getString("billingName", "appliedBillingName") ??
    fallback?.billingName ??
    displayName;
  const orderType =
    snapshot.orderType === "set"
      ? "treatment"
      : (snapshot.orderType as EmrOrderType);
  const status = chartOrderStatusOrder.includes(
    snapshot.status as EmrOrderStatus,
  )
    ? (snapshot.status as EmrOrderStatus)
    : (fallback?.order.status ?? "requested");
  const setPreview =
    rowType === "set"
      ? (fallback?.setPreview ?? buildChartOrderSetPreviewFromRuntime(snapshot))
      : undefined;
  const setSelectionIntent =
    rowType === "set"
      ? (readChartOrderSetSelectionIntent(
          applied.selectionIntent ?? snapshot.calculationInputs.selectionIntent,
        ) ??
        (setPreview
          ? {
              items: setPreview.items.map((item) => ({
                revisionItemId: item.revisionItemId,
                selected: item.selected,
                quantity: item.quantity,
              })),
              ...(setPreview.pricing.rangeInput === null
                ? {}
                : { rangeInput: setPreview.pricing.rangeInput }),
            }
          : undefined))
      : undefined;
  const order: EmrOrder = {
    ...(fallback?.order ?? {}),
    id: snapshot.orderId,
    workspaceId,
    encounterId: snapshot.encounterId,
    serviceItemId:
      rowType === "individual" ? fallback?.order.serviceItemId : undefined,
    workspaceCatalogItemId: snapshot.workspaceCatalogItemId ?? undefined,
    sourceMasterRecordId:
      getString("sourceMasterRecordId") ?? fallback?.order.sourceMasterRecordId,
    sourceMasterRevision:
      getNumber("sourceMasterRevision") ?? fallback?.order.sourceMasterRevision,
    workspaceCatalogRevision:
      snapshot.workspaceCatalogRevision ??
      fallback?.order.workspaceCatalogRevision,
    categoryGroup:
      (getString("categoryGroup") as EmrOrder["categoryGroup"] | undefined) ??
      fallback?.order.categoryGroup,
    billingCategory:
      (getString("billingCategory") as
        EmrOrder["billingCategory"] | undefined) ??
      fallback?.order.billingCategory,
    originChartId: snapshot.originChartId ?? undefined,
    unitPriceSnapshot: snapshot.unitPriceSnapshot,
    appliedSnapshot: applied,
    orderType,
    displayName,
    status,
    workStatus: status === "completed" ? "completed" : "pending",
    priority: snapshot.priority,
    requestedByUserId: resolveChartOrderRequester(snapshot, fallback?.order.requestedByUserId, getChartStaffName).id,
    requestedAt: fallback?.order.requestedAt ?? snapshot.updatedAt,
    instruction:
      snapshot.instruction ?? getString("internalInstruction", "appliedInternalInstruction") ??
      fallback?.order.instruction,
    sortOrder,
    createdAt: fallback?.order.createdAt ?? snapshot.updatedAt,
    updatedAt: snapshot.updatedAt,
  };
  const quantityInput = String(snapshot.preBillingOverride?.billingQuantity ?? snapshot.quantity);

  return {
    ...(fallback ?? {}),
    billingCandidateId: fallback?.billingCandidateId,
    billingCandidateStatus:
      snapshot.billingCandidateStatus ?? fallback?.billingCandidateStatus,
    billingName: typeof snapshot.preBillingOverride?.billingName === "string" ? snapshot.preBillingOverride.billingName : billingName,
    committedBillingName: typeof snapshot.preBillingOverride?.billingName === "string" ? snapshot.preBillingOverride.billingName : billingName,
    committedQuantityInput: quantityInput,
    detailInputs: snapshot.detailInputs,
    detailSchemaVersion: snapshot.detailSchemaVersion,
    groupTitle:
      rowType === "set"
        ? "Order 세트"
        : rowType === "set_child"
          ? "Order 세트 구성"
          : (fallback?.groupTitle ?? "개별 오더"),
    order,
    priority: snapshot.priority,
    quantityInput,
    runtimeRow: snapshot,
    setChildIncluded:
      rowType === "set_child" ? applied.selected !== false : undefined,
    setPreview,
    setSelectionIntent,
    unitPrice: typeof snapshot.preBillingOverride?.unitPriceKrw === "number" ? snapshot.preBillingOverride.unitPriceKrw : snapshot.unitPriceSnapshot ?? getNumber("priceKrw") ?? null,
  };
}

function readChartOrderSetSelectionIntent(
  value: unknown,
): ChartOrderSetSelectionIntent | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value))
    return undefined;
  const input = value as Record<string, unknown>;
  if (!Array.isArray(input.items)) return undefined;
  const items = input.items
    .filter(
      (item): item is Record<string, unknown> =>
        Boolean(item) && typeof item === "object" && !Array.isArray(item),
    )
    .map((item) => ({
      revisionItemId:
        typeof item.revisionItemId === "string" ? item.revisionItemId : "",
      selected: item.selected === true,
      quantity:
        typeof item.quantity === "number"
          ? item.quantity
          : Number(item.quantity),
    }))
    .filter((item) => item.revisionItemId && Number.isFinite(item.quantity));
  if (items.length !== input.items.length) return undefined;
  return typeof input.rangeInput === "number"
    ? { items, rangeInput: input.rangeInput }
    : { items };
}

function buildChartOrderSetPreviewFromRuntime(
  snapshot: ChartOrderRuntimeRow,
): ChartOrderSetPreview | undefined {
  const applied = snapshot.appliedSnapshot ?? {};
  if (
    snapshot.rowType !== "set" ||
    !snapshot.sourceSetId ||
    !snapshot.sourceSetRevisionId ||
    !Array.isArray(applied.items)
  ) {
    return undefined;
  }
  const items = applied.items as ChartOrderSetPreview["items"];
  const amountBasis = applied.amountBasis ?? snapshot.appliedPriceSnapshot.amountBasis;
  if (
    amountBasis !== "included_order_sum" &&
    amountBasis !== "set_fixed_price" &&
    amountBasis !== "range_price"
  ) {
    return undefined;
  }
  const rangeBasis =
    applied.rangeBasis === "patient_weight_kg" ||
    applied.rangeBasis === "manual_value"
      ? applied.rangeBasis
      : null;
  return {
    schemaVersion: 1,
    operation: "draft",
    set: {
      sourceSetId: snapshot.sourceSetId,
      sourceSetRevisionId: snapshot.sourceSetRevisionId,
      sourceSetRevisionNo: snapshot.sourceSetRevisionNo ?? 1,
      sourceSetVersion:
        snapshot.sourceSetVersion ??
        `order-set-revision-${snapshot.sourceSetRevisionNo ?? 1}`,
      amountBasis,
      setPriceKrw: snapshot.unitPriceSnapshot,
      rangeBasis,
      taxType: applied.taxType === "non_taxable" ? "non_taxable" : "taxable",
      priceRanges: Array.isArray(applied.priceRanges)
        ? (applied.priceRanges as ChartOrderSetPreview["set"]["priceRanges"])
        : [],
      billingReflectionEnabled: snapshot.billingReflectionEnabled,
      displayName:
        typeof applied.displayName === "string"
          ? applied.displayName
          : undefined,
      billingName:
        typeof applied.billingName === "string"
          ? applied.billingName
          : undefined,
    },
    items,
    pricing: {
      selectedSetInput:
        typeof applied.rangeInput === "number" ? applied.rangeInput : null,
      selectedRangeId:
        typeof applied.selectedRangeId === "string"
          ? applied.selectedRangeId
          : null,
      rangeInput:
        typeof applied.rangeInput === "number" ? applied.rangeInput : null,
      childSubtotalKrw:
        typeof snapshot.calculationOutputs.childSubtotalKrw === "number"
          ? snapshot.calculationOutputs.childSubtotalKrw
          : 0,
      explicitExtraSubtotalKrw:
        typeof snapshot.calculationOutputs.explicitExtraSubtotalKrw === "number"
          ? snapshot.calculationOutputs.explicitExtraSubtotalKrw
          : 0,
      finalTotalKrw: snapshot.lineTotalSnapshot,
    },
    selectionFingerprint:
      typeof applied.selectionFingerprint === "string"
        ? applied.selectionFingerprint
        : "",
    calculationInputs: snapshot.calculationInputs,
    calculationOutputs: snapshot.calculationOutputs,
  };
}

const applyPersistedOrderActions = (
  rows: ChartOrderDraftRow[],
  snapshots: ChartOrderRuntimeRow[],
  workspaceId: string,
  legacySnapshots: ChartOrderActionSnapshot[] = [],
): ChartOrderDraftRow[] => {
  const snapshotByOrderId = new Map(
    snapshots.map((snapshot) => [snapshot.orderId, snapshot]),
  );
  const legacySnapshotByOrderId = new Map(
    legacySnapshots.map((snapshot) => [snapshot.orderId, snapshot]),
  );

  const nextRows = rows.map((row) => {
    const candidateRuntimeSnapshot = snapshotByOrderId.get(row.order.id);
    const runtimeSnapshot =
      candidateRuntimeSnapshot?.orderConfirmationStatus === "draft"
        ? undefined
        : candidateRuntimeSnapshot;
    const legacySnapshot = legacySnapshotByOrderId.get(row.order.id);
    if (!runtimeSnapshot && !legacySnapshot) return row;

    if (runtimeSnapshot) {
      const nextRow = buildChartOrderDraftRowFromRuntime(
        runtimeSnapshot,
        workspaceId,
        row,
        rows.indexOf(row) + 1,
      );
      return {
        ...nextRow,
        order: {
          ...nextRow.order,
          requestedByUserId:
            resolveChartOrderRequester(runtimeSnapshot, row.order.requestedByUserId || legacySnapshot?.confirmedByUserId || undefined, getChartStaffName).id,
        },
        billingCandidateId:
          legacySnapshot?.billingCandidateId ?? row.billingCandidateId,
        billingCandidateStatus:
          legacySnapshot?.billingCandidateStatus === "candidate_created" ||
          legacySnapshot?.billingCandidateStatus === "invoice_linked" ||
          legacySnapshot?.billingCandidateStatus === "cancelled"
            ? legacySnapshot.billingCandidateStatus
            : row.billingCandidateStatus,
      };
    }

    return {
      ...row,
      billingCandidateId:
        legacySnapshot?.billingCandidateId === undefined
          ? row.billingCandidateId
          : legacySnapshot.billingCandidateId,
      billingCandidateStatus:
        legacySnapshot?.billingCandidateStatus === "candidate_created" ||
        legacySnapshot?.billingCandidateStatus === "invoice_linked" ||
        legacySnapshot?.billingCandidateStatus === "cancelled"
          ? legacySnapshot.billingCandidateStatus
          : row.billingCandidateStatus,
      order: {
        ...row.order,
        status: legacySnapshot?.status ?? row.order.status,
        updatedAt: legacySnapshot?.updatedAt ?? row.order.updatedAt,
      },
    };
  });

  const existingOrderIds = new Set(nextRows.map((row) => row.order.id));
  const restoredRows = snapshots
    .filter(
      (snapshot) =>
        snapshot.orderConfirmationStatus !== "draft" &&
        !existingOrderIds.has(snapshot.orderId),
    )
    .map((snapshot, index) => {
      const restoredRow = buildChartOrderDraftRowFromRuntime(
        snapshot,
        workspaceId,
        undefined,
        rows.length + index + 1,
      );
      return {
        ...restoredRow,
        order: {
          ...restoredRow.order,
          requestedByUserId:
            resolveChartOrderRequester(snapshot, legacySnapshotByOrderId.get(snapshot.orderId)?.confirmedByUserId || undefined, getChartStaffName).id,
        },
      };
    });

  return [...nextRows, ...restoredRows];
};

const applyPersistedOrderLifecycles = (
  rows: ChartOrderDraftRow[],
  snapshots: ChartOrderLifecycleSnapshot[],
): ChartOrderDraftRow[] => {
  const snapshotByOrderId = new Map(
    snapshots.map((snapshot) => [snapshot.orderId, snapshot]),
  );

  return rows.map((row) => {
    const snapshot = snapshotByOrderId.get(row.order.id);
    if (!snapshot) return row;
    const currentStatusIndex = chartOrderStatusOrder.indexOf(row.order.status);
    const nextStatusIndex = chartOrderStatusOrder.indexOf(snapshot.status);
    if (
      currentStatusIndex >= 0 &&
      nextStatusIndex >= 0 &&
      nextStatusIndex < currentStatusIndex
    ) {
      return row;
    }

    return {
      ...row,
      order: {
        ...row.order,
        status: snapshot.status,
        updatedAt: snapshot.updatedAt,
      },
    };
  });
};

const applyOrderExecutionTasks = (
  rows: ChartOrderDraftRow[],
  tasks: ChartOrderExecutionTask[],
): ChartOrderDraftRow[] => {
  const latestTaskByOrderId = new Map<string, ChartOrderExecutionTask>();
  tasks.forEach((task) => {
    const current = latestTaskByOrderId.get(task.orderId);
    if (
      !current ||
      task.attemptNo > current.attemptNo ||
      (task.attemptNo === current.attemptNo &&
        task.updatedAt > current.updatedAt)
    ) {
      latestTaskByOrderId.set(task.orderId, task);
    }
  });

  return rows.map((row) => {
    const task = latestTaskByOrderId.get(row.order.id);
    if (!task) return row;
    const status: EmrOrderStatus =
      task.status === "returned"
        ? "re_requested"
        : task.status === "complete"
        ? "completed"
        : task.status === "cancelled"
          ? "cancelled"
          : task.attemptNo > 1 && task.status === "pending"
            ? "re_requested"
            : task.status === "in_progress" ||
                task.status === "paused" ||
                task.status === "partial_complete"
              ? "in_progress"
              : "confirmed";
    return {
      ...row,
      executionTask: task,
      order: {
        ...row.order,
        priority: task.priority,
        status,
        updatedAt: task.updatedAt,
      },
      priority: task.priority,
    };
  });
};

const applyBillingCandidatesToOrderRows = (
  rows: ChartOrderDraftRow[],
  candidates: ChartBillingCandidateSnapshot[],
): ChartOrderDraftRow[] => {
  const candidateByOrderId = new Map(
    candidates.map((candidate) => [candidate.orderId, candidate]),
  );

  return rows.map((row) => {
    const candidate = candidateByOrderId.get(row.order.id);
    if (!candidate) return row;

    return {
      ...row,
      billingCandidateId: candidate.billingCandidateId,
      billingCandidateStatus: candidate.status ?? "invoice_linked",
    };
  });
};

const getChartOrderStatusLabel = (row: ChartOrderDraftRow) => {
  const task = row.executionTask;
  if (!task) return "";
  if (task.status === "returned") return "반려";
  if (task.status === "cancelled") return "취소";
  if (task.status === "paused") return "일시중지";
  if (task.status === "complete") {
    return task.clinicalOrderType === "imaging" ? "판독완" : "완료";
  }
  if (task.status === "partial_complete") return "부분완";
  if (task.status === "pending") {
    return (task.requestCycle ?? task.attemptNo) > 1 ? "재요청" : "대기";
  }
  const detailedPhaseLabels: Record<string, string> = {
    acquisition_preparing: "촬영준비",
    acquisition_completed: "촬영종료",
    interpretation_in_progress: "판독중",
    interpretation_completed: "판독완",
    inputting: "입력중",
    partial_complete: "부분완",
    dispensing: "조제중",
    treatment: "처치중",
    surgery: "수술중",
    surgery_completed: "수술완",
  };
  if (task.detailedPhase && detailedPhaseLabels[task.detailedPhase]) {
    return detailedPhaseLabels[task.detailedPhase];
  }
  if (task.clinicalOrderType === "dispensing") return "조제중";
  if (task.clinicalOrderType === "treatment") return "처치중";
  return "진행중";
};

function getChartOrderAppliedSnapshot(row: ChartOrderDraftRow) {
  return (
    row.runtimeRow?.appliedSnapshot ??
    row.catalogSearchRow?.appliedSnapshot ??
    row.order.appliedSnapshot ??
    {}
  ) as Record<string, unknown>;
}

function getChartOrderAuthority(
  row: ChartOrderDraftRow,
): PlanOrderAuthorityConfig | null {
  return resolvePlanOrderAuthority({
    appliedSnapshot: getChartOrderAppliedSnapshot(row),
    dedicatedSnapshot: row.runtimeRow?.dispensingAuthoritySnapshot,
  });
}

function getChartOrderSelectableUnits(
  row: ChartOrderDraftRow,
  definition: ClinicalOrderFieldDefinition,
  detailInputs = row.detailInputs,
) {
  if (getChartOrderClinicalType(row) !== "dispensing" ||
      (definition.key !== "doseUnit" && definition.key !== "totalQuantityUnit")) return undefined;
  return getPlanOrderSelectableUnits({ config: getChartOrderAuthority(row),
    candidates: definition.options, fieldKey: definition.key, doseBasis: detailInputs.doseBasis });
}

function getChartOrderDetailNumber(row: ChartOrderDraftRow, key: string) {
  const value = row.detailInputs[key];
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function getChartOrderDetailString(row: ChartOrderDraftRow, key: string) {
  const value = row.detailInputs[key];
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function getChartOrderFrequencyCount(frequency: string | null) {
  if (frequency === "once" || frequency === "sid") return 1;
  if (frequency === "bid") return 2;
  if (frequency === "tid") return 3;
  if (frequency === "qid") return 4;
  return null;
}

function getChartOrderTotalOccurrences(row: ChartOrderDraftRow) {
  const explicit =
    getChartOrderDetailNumber(row, "totalOccurrences") ??
    getChartOrderDetailNumber(row, "maximumAuthorizedCount");
  if (explicit !== null) return explicit;
  const days = getChartOrderDetailNumber(row, "durationDays");
  const frequency = getChartOrderFrequencyCount(
    getChartOrderDetailString(row, "frequency"),
  );
  return days !== null && frequency !== null ? days * frequency : null;
}

function getChartOrderIngredientStrength(row: ChartOrderDraftRow) {
  const strength = getChartOrderAuthority(row)?.productStrength;
  return strength
    ? `${strength.numeratorValue} ${formatPlanOrderTableUnit(strength.numeratorUnit)}/${strength.denominatorValue === 1 ? "" : `${strength.denominatorValue} `}${formatPlanOrderTableUnit(strength.denominatorUnit)}`
    : "";
}

function getChartOrderCalculationFailure(row: ChartOrderDraftRow) {
  const outputs = row.runtimeRow?.calculationOutputs;
  if (outputs?.calculationStatus !== "blocked") return null;
  const reasons: Record<string, string> = {
    configuration_missing: "제품 계산 정보가 없습니다.", strength_configuration_missing: "제품 함량을 확인해 주세요.",
    weight_missing: "해당 진료의 체중이 없습니다.", unit_conversion_missing: "단위 환산 정보가 없습니다.",
    dose_unit_missing: "용량 단위를 입력해 주세요.", dispense_unit_missing: "제품 단위를 확인해 주세요.",
    invalid_dose_input: "처방 용량과 기준을 확인해 주세요.", occurrence_plan_required: "일수와 횟수를 입력해 주세요.",
    occurrence_plan_conflict: "총횟수와 처방 조건이 일치하지 않습니다.", rule_unit_mismatch: "규칙과 약품의 단위가 다릅니다.",
    historical_quantity_scope_missing: "과거 요청의 전체량 기준을 확인해 주세요.",
    dispense_rule_invalid: "조제 규칙을 확인해 주세요.", prepared_quantity_out_of_range: "규칙 적용 결과가 유효하지 않습니다.",
  };
  return `계산 불가 · ${reasons[String(outputs.calculationError)] ?? "처방 조건과 제품 정보를 확인해 주세요."}`;
}

function getChartOrderCalculatedDispense(row: ChartOrderDraftRow) {
  const failure = getChartOrderCalculationFailure(row);
  if (failure) return failure;
  const outputs = row.runtimeRow?.calculationOutputs ?? {};
  if (getChartOrderClinicalType(row) !== "dispensing" && outputs.dispenseApplicability !== true) return "";
  const quantity = [
    outputs.calculatedDispenseQuantity,
    outputs.theoreticalDispenseQuantity,
  ].find((value): value is number => typeof value === "number");
  const authority = getChartOrderAuthority(row);
  if (quantity !== undefined && authority?.dispenseUnit) {
    return `${quantity} ${formatPlanOrderTableUnit(authority.dispenseUnit)}`;
  }
  return authority?.calculationMode === "not_applicable" ? "" : "계산 불가";
}

function getChartOrderActualDispense(row: ChartOrderDraftRow) {
  const failure = getChartOrderCalculationFailure(row);
  if (failure) return failure;
  const outputs = row.runtimeRow?.calculationOutputs ?? {};
  const quantity = getDispenseRequestCourseQuantity(outputs);
  const unit = typeof outputs.actualDispenseUnit === "string" ? formatPlanOrderTableUnit(outputs.actualDispenseUnit) : "";
  if (typeof quantity === "number" && Number.isFinite(quantity)) return `${formatDispenseRequestQuantity(quantity, getDispenseRequestDisplayPrecision(outputs))}${unit ? ` ${unit}` : ""}`;
  if (isChartOrderConfirmedRow(row)) return "미기록";
  if (outputs.dispenseApplicability === false) return "";
  return getChartOrderClinicalType(row) === "dispensing" ||
    outputs.dispenseApplicability === true
    ? "계산 필요"
    : "";
}

function isChartOrderActualDispenseConfirmationValid(row: ChartOrderDraftRow) {
  if (isChartOrderConfirmedRow(row) || row.runtimeRow?.rowType === "set") {
    return true;
  }
  const outputs = row.runtimeRow?.calculationOutputs ?? {};
  const applies = outputs.dispenseApplicability === true;
  if (!applies) return getChartOrderClinicalType(row) !== "dispensing";
  return (
    outputs.calculationStatus === "ready" &&
    typeof outputs.actualDispenseQuantity === "number" &&
    Number.isFinite(outputs.actualDispenseQuantity) &&
    outputs.actualDispenseQuantity > 0 &&
    outputs.requiresReconfirmation !== true
  );
}

function getChartOrderBillingReflection(row: ChartOrderDraftRow) {
  return getChartOrderBillingReflectionValue(row) === false
    ? "미반영"
    : getChartOrderBillingReflectionValue(row) === true
      ? "반영"
      : "미설정";
}

function getChartOrderBillingReflectionValue(row: ChartOrderDraftRow) {
  const applied = getChartOrderAppliedSnapshot(row);
  const value =
    row.runtimeRow?.billingReflectionEnabled ??
    applied.billingReflectionEnabled;
  return typeof value === "boolean" ? value : null;
}

function getChartOrderAdministration(row: ChartOrderDraftRow) {
  const route = getChartOrderDetailString(row, "route");
  const timing = getChartOrderDetailString(row, "medicationInstruction");
  return [route, timing ? chartOrderFieldOptionLabels[timing] ?? timing : null]
    .filter(Boolean)
    .join(" · ");
}

function getChartOrderTaxValue(row: ChartOrderDraftRow) {
  const effectiveTax = getChartOrderBillingOverride(row).taxClass;
  if (effectiveTax === "taxable") return true;
  if (effectiveTax === "non_taxable") return false;
  const authority = getChartOrderAuthority(row);
  if (authority?.taxClass === "taxable") return true;
  if (authority?.taxClass === "non_taxable") return false;
  const legacy = getChartOrderAppliedSnapshot(row).taxIncluded;
  return typeof legacy === "boolean" ? legacy : null;
}

function ChartOrderTableSwitch({
  ariaLabel,
  checked,
  disabled,
  readOnly,
  onCheckedChange,
}: {
  ariaLabel: string;
  checked: boolean;
  disabled?: boolean;
  readOnly?: boolean;
  onCheckedChange?: (checked: boolean) => void;
}) {
  return (
    <Switch
      aria-label={ariaLabel}
      checked={checked}
      className="ml-0"
      data-row-interactive={onCheckedChange ? "true" : undefined}
      disabled={disabled}
      onCheckedChange={onCheckedChange}
      readOnly={readOnly}
    />
  );
}

function ChartOrderUnknownState({ label }: { label: string }) {
  const tooltipId = useId();
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <span
            aria-describedby={tooltipId}
            aria-label={`${label} 미설정`}
            className="inline-flex items-center text-[var(--clair-color-atomic-neutral-400)]"
            tabIndex={0}
          />
        }
      >
        -
      </TooltipTrigger>
      <TooltipContent id={tooltipId} role="tooltip">
        데이터 없음
      </TooltipContent>
    </Tooltip>
  );
}

function ChartOrderEmptyValue(props: {
  className?: string;
  fullText?: string;
}) {
  return <EmrTableEmptyValue {...props} />;
}

function getChartOrderDestinationModule(row: ChartOrderDraftRow) {
  const destination =
    row.executionTask?.destinationModule ??
    getChartOrderAppliedSnapshot(row).destinationModule;
  return typeof destination === "string" && destination.trim()
    ? destination
    : null;
}

function getChartOrderAssignee(
  row: ChartOrderDraftRow,
  eligibleAssignees: FulfillmentEligibleAssignee[] = [],
) {
  const assigneeId =
    row.executionTask?.assignedToUserId ??
    row.runtimeRow?.intendedAssigneeUserId;
  if (!getChartOrderDestinationModule(row) && row.runtimeRow?.rowType !== "set") return null;
  if (!assigneeId) return { id: null, name: "미지정" };
  return {
    id: assigneeId,
    name:
      row.executionTask?.assignedToDisplayName ??
      eligibleAssignees.find((candidate) => candidate.userId === assigneeId)
        ?.displayName ??
      getChartStaffName(assigneeId) ??
      "미기록",
  };
}

function getChartOrderBillingOverride(row: ChartOrderDraftRow) {
  const value =
    row.runtimeRow?.preBillingOverride ??
    getChartOrderAppliedSnapshot(row).preBillingOverride;
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function getChartOrderPrebillingVersion(row: ChartOrderDraftRow) {
  const value = getChartOrderBillingOverride(row).versionNo;
  return typeof value === "number" && Number.isInteger(value) && value >= 0
    ? value
    : 0;
}

function isChartOrderPrebillingEditable(row: ChartOrderDraftRow) {
  return (
    isChartOrderConfirmedRow(row) &&
    row.order.status !== "cancelled" &&
    row.runtimeRow?.orderConfirmationStatus !== "billed" &&
    row.billingCandidateStatus === "candidate_created"
  );
}

function applyChartOrderPrebillingOverride(
  rows: ChartOrderDraftRow[],
  override: ChartOrderPrebillingOverride,
) {
  return rows.map((row) => {
    if (row.order.id !== override.orderId) return row;
    return {
      ...row,
      billingName: override.billingName,
      committedBillingName: override.billingName,
      committedQuantityInput: String(override.billingQuantity),
      quantityInput: String(override.billingQuantity),
      runtimeRow: row.runtimeRow
        ? {
            ...row.runtimeRow,
            billingReflectionEnabled: override.billingReflectionEnabled,
            preBillingOverride: { ...override },
          }
        : row.runtimeRow,
    };
  });
}

function applyChartOrderIntendedAssignee(
  rows: ChartOrderDraftRow[],
  state: OrderIntendedAssigneeState,
) {
  return rows.map((row) => {
    if (row.order.id !== state.orderId || !row.runtimeRow) return row;
    return {
      ...row,
      order: { ...row.order, updatedAt: state.updatedAt },
      runtimeRow: {
        ...row.runtimeRow,
        intendedAssigneeUserId: state.intendedAssigneeUserId,
        updatedAt: state.updatedAt,
      },
    };
  });
}

function applyChartOrderActualDispense(
  rows: ChartOrderDraftRow[],
  state: OrderActualDispenseState,
) {
  return rows.map((row) => {
    if (row.order.id !== state.orderId || !row.runtimeRow) return row;
    return {
      ...row,
      order: { ...row.order, updatedAt: state.updatedAt },
      runtimeRow: {
        ...row.runtimeRow,
        calculationOutputs: {
          ...row.runtimeRow.calculationOutputs,
          actualDispenseOverride: state.actualDispenseOverride,
          actualDispenseQuantity: state.actualDispenseQuantity,
          actualDispenseSource: state.actualDispenseSource,
          actualDispenseUnit: state.actualDispenseUnit,
          ...(state.preparationSchemaVersion === 2 ? {
            preparationSchemaVersion: 2,
            preparationQuantityScope: state.preparationQuantityScope,
            plannedPracticalDispenseQuantity: state.plannedPracticalDispenseQuantity,
            plannedPracticalDispenseUnit: state.actualDispenseUnit,
            plannedPracticalDispenseSource: state.actualDispenseSource,
            plannedPracticalTotalQuantity: state.plannedPracticalTotalQuantity,
            totalRequiredDispenseQuantity: state.plannedPracticalTotalQuantity,
          } : {}),
          requiresReconfirmation: state.requiresReconfirmation,
        },
        updatedAt: state.updatedAt,
      },
    };
  });
}

function getChartOrderAdjustmentAmount(row: ChartOrderDraftRow) {
  const value = getChartOrderBillingOverride(row).adjustmentAmountKrw;
  return typeof value === "number" && Number.isSafeInteger(value) ? value : 0;
}

function getChartOrderAdjustmentPercent(row: ChartOrderDraftRow) {
  const value = getChartOrderBillingOverride(row).adjustmentPercent;
  if (typeof value === "number" && Number.isFinite(value)) return value;
  const base = getDraftLineTotal(row) ?? 0;
  return base > 0 ? (getChartOrderAdjustmentAmount(row) / base) * 100 : 0;
}

type ChartOrderAdjustmentDraft = {
  amountText: string;
  percentText: string;
  reasonText: string;
  source: "amount" | "percent" | null;
  dirtySource: "amount" | "percent" | null;
  reasonDirty: boolean;
  version: number;
};

function roundChartOrderAdjustment(value: number) {
  return value < 0 ? -Math.round(Math.abs(value)) : Math.round(value);
}

function formatChartOrderPercent(value: number) {
  return String(Number(value.toFixed(2)));
}

function parseChartOrderAmountDraft(value: string) {
  return /^-?\d+$/.test(value) ? Number(value) : null;
}

function parseChartOrderPercentDraft(value: string) {
  if (!value || value === "-" || value === "." || value === "-.") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function getChartOrderAdjustmentBaseAmount(row: ChartOrderDraftRow) {
  const value = getDraftLineTotal(row);
  return typeof value === "number" && Number.isFinite(value) ? Math.round(value) : 0;
}

function getChartOrderAdjustmentDraft(row: ChartOrderDraftRow): ChartOrderAdjustmentDraft {
  const override = getChartOrderBillingOverride(row);
  const reason = typeof override.adjustmentReason === "string"
    ? override.adjustmentReason
    : "";
  return {
    amountText: String(getChartOrderAdjustmentAmount(row)),
    percentText: formatChartOrderPercent(getChartOrderAdjustmentPercent(row)),
    reasonText: reason,
    source:
      override.adjustmentSource === "amount" || override.adjustmentSource === "percent"
        ? override.adjustmentSource
        : null,
    dirtySource: null,
    reasonDirty: false,
    version: getChartOrderPrebillingVersion(row),
  };
}

function normalizeChartOrderReason(value: string) {
  return value.trim() || null;
}

function getChartOrderChargeAmount(row: ChartOrderDraftRow) {
  if (getChartOrderBillingReflection(row) !== "반영") return 0;
  const baseAmount = Math.round(getDraftLineTotal(row) ?? 0);
  const override = getChartOrderBillingOverride(row);
  if (typeof override.chargeAmountKrw === "number" && Number.isSafeInteger(override.chargeAmountKrw)) {
    return override.chargeAmountKrw;
  }
  const adjustment =
    override.adjustmentSource === "percent"
      ? { source: "percent" as const, percent: getChartOrderAdjustmentPercent(row) }
      : { source: "amount" as const, amountKrw: getChartOrderAdjustmentAmount(row) };
  const result = calculatePlanOrderCharge({ baseAmountKrw: baseAmount, adjustment });
  return result.ok ? result.chargeAmountKrw : 0;
}

function createPlanOrderDisplayColumn({
  align = "left",
  badge = false,
  id,
  label,
  numericSuffix,
  sortableKey,
  value,
}: {
  align?: "left" | "right";
  badge?: boolean;
  id: string;
  label: string;
  numericSuffix?: string;
  sortableKey?: ChartOrderSortKey;
  value: (row: ChartOrderDraftRow) => string | number | null | undefined;
}): ColumnDef<ChartOrderDraftRow, unknown> {
  return {
    id,
    accessorFn: value,
    size: getChartOrderColumnSize(id),
    minSize: getChartOrderColumnSize(id),
    enableSorting: Boolean(sortableKey),
    header: label,
    sortingFn: sortableKey
      ? (rowA, rowB) =>
          compareChartOrderValues(rowA.original, rowB.original, sortableKey)
      : undefined,
    cell: ({ row }) => {
      const displayed = value(row.original);
      const displayText =
        displayed === null || displayed === undefined || displayed === ""
          ? ""
          : typeof displayed === "number"
            ? `${displayed.toLocaleString("ko-KR", { maximumFractionDigits: 3 })}${numericSuffix ?? ""}`
            : displayed;
      if (badge && displayText) {
        return (
          <Badge
            className="h-[22px] rounded-[var(--clair-radius-atomic-6)] border-0 bg-[var(--clair-color-atomic-black-alpha-4)] px-2 py-[3px] text-[12px] leading-4 tracking-[0.3px] text-[var(--clair-color-atomic-neutral-900)]"
            data-chart-order-storage-badge="true"
            size="md"
          >
            {displayText}
          </Badge>
        );
      }
      return (
        <EmrTableCellText
          mode="one-line"
          className={align === "right" ? "text-right tabular-nums" : undefined}
          fullText={displayText}
        >
          {displayText ? displayText : <ChartOrderEmptyValue />}
        </EmrTableCellText>
      );
    },
    meta: {
      align,
      label,
      headerInteraction: sortableKey ? "sortable" : undefined,
      resize: "data-column",
      textMode: "one-line",
    },
  };
}

const chartOrderLegacyProjectionColumns: ColumnDef<
  ChartOrderDraftRow,
  unknown
>[] = [
  createPlanOrderDisplayColumn({
    align: "right",
    id: "durationDays",
    label: "일수",
    value: (row) => getChartOrderDetailNumber(row, "durationDays"),
  }),
  createPlanOrderDisplayColumn({
    align: "right",
    id: "frequency",
    label: "횟수",
    value: (row) => {
      const frequency = getChartOrderDetailString(row, "frequency");
      return frequency
        ? getChartOrderFieldOptionLabel("frequency", frequency)
        : getChartOrderDetailNumber(row, "occurrenceCount");
    },
  }),
  createPlanOrderDisplayColumn({
    align: "right",
    id: "totalOccurrences",
    label: "총횟수",
    sortableKey: "totalOccurrences",
    value: getChartOrderTotalOccurrences,
  }),
  createPlanOrderDisplayColumn({
    align: "right",
    id: "doseBasis",
    label: "head/kg당",
    value: (row) => {
      const basis = getChartOrderDetailString(row, "doseBasis");
      return basis ? getChartOrderFieldOptionLabel("doseBasis", basis) : basis;
    },
  }),
  createPlanOrderDisplayColumn({
    align: "right",
    id: "dosePerAdministration",
    label: "1회 조제량",
    value: getChartOrderCalculatedDispense,
  }),
  createPlanOrderDisplayColumn({
    align: "right",
    id: "ingredientStrength",
    label: "성분량",
    value: getChartOrderIngredientStrength,
  }),
  createPlanOrderDisplayColumn({
    align: "right",
    id: "calculatedDispenseQuantity",
    label: "총 조제량",
    value: (row) => {
      const failure = getChartOrderCalculationFailure(row);
      if (failure) return failure;
      const outputs = row.runtimeRow?.calculationOutputs ?? {};
      if (getChartOrderClinicalType(row) !== "dispensing" && outputs.dispenseApplicability !== true) return "";
      const per = outputs.theoreticalDispenseQuantity;
      const count = outputs.totalOccurrences;
      const total = outputs.theoreticalTotalQuantity ?? (typeof per === "number" && typeof count === "number" ? per * count : null);
      return typeof total === "number" ? `${formatDispenseRequestQuantity(total)} ${formatPlanOrderTableUnit(getChartOrderAuthority(row)?.dispenseUnit)}` : "계산 불가";
    },
  }),
  createPlanOrderDisplayColumn({
    badge: true,
    id: "storageMethod",
    label: "보관",
    value: (row) => {
      const storage = getChartOrderDetailString(row, "storageMethod");
      return storage ? chartOrderFieldOptionLabels[storage] ?? storage : null;
    },
  }),
  createPlanOrderDisplayColumn({
    id: "administration",
    label: "투여/복약",
    value: getChartOrderAdministration,
  }),
  createPlanOrderDisplayColumn({
    align: "right",
    id: "chargeAmount",
    label: "총 청구금액",
    numericSuffix: "원",
    sortableKey: "chargeAmount",
    value: getChartOrderChargeAmount,
  }),
];

const getDraftQuantity = (quantityInput: string) => {
  const quantity = Number(quantityInput);

  return Number.isFinite(quantity) && quantity > 0 ? quantity : null;
};

const getDraftLineTotal = (row: ChartOrderDraftRow) => {
  const quantity = getDraftQuantity(row.quantityInput);
  const authority = getChartOrderAuthority(row);
  return getChartOrderProjectedLineTotal({
    amountBasis: getChartOrderDraftAmountBasis(row),
    draftQuantity: quantity,
    priceBasis: authority?.priceBasis,
    totalRequiredDispenseQuantity:
      row.runtimeRow?.calculationOutputs.totalRequiredDispenseQuantity,
    unitPrice: row.unitPrice,
  });
};

const getChartOrderDraftAmountBasis = (row: ChartOrderDraftRow) => {
  const catalogBasis = row.catalogSearchRow?.appliedSnapshot.appliedAmountBasis;
  if (catalogBasis) return catalogBasis;
  const runtimeSnapshot = row.runtimeRow?.appliedSnapshot;
  const runtimeBasis =
    runtimeSnapshot?.amountBasis ?? runtimeSnapshot?.appliedAmountBasis;
  return typeof runtimeBasis === "string" ? runtimeBasis : "unit_price";
};

function getChartOrderDraftBillableAmount(row: ChartOrderDraftRow) {
  if (
    row.order.status === "cancelled" ||
    row.runtimeRow?.billingEligible === false ||
    row.runtimeRow?.billingReflectionEnabled === false ||
    row.catalogSearchRow?.billingEligible === false ||
    row.catalogSearchRow?.appliedSnapshot.billingReflectionEnabled === false
  ) {
    return 0;
  }

  const rowType =
    row.runtimeRow?.rowType ?? row.catalogSearchRow?.rowType ?? "individual";
  if (rowType === "set_child") {
    return isChartOrderSetChildIncluded(row)
      ? (getDraftLineTotal(row) ?? 0)
      : 0;
  }
  if (rowType !== "set") return getDraftLineTotal(row) ?? 0;

  const amountBasis =
    row.setPreview?.set.amountBasis ??
    row.runtimeRow?.appliedSnapshot.amountBasis;
  if (amountBasis !== "included_order_sum") {
    return getDraftLineTotal(row) ?? row.setPreview?.pricing.finalTotalKrw ?? 0;
  }

  // Persisted included-order-sum sets expose their reflecting child rows.
  // Before the first save, use the preview leaves because no child rows exist.
  if (row.runtimeRow) return 0;
  return (row.setPreview?.items ?? []).reduce((sum, item) => {
    if (
      !item.selected ||
      !item.billingReflectionEnabled ||
      typeof item.priceKrw !== "number"
    ) {
      return sum;
    }
    return sum + item.priceKrw * item.quantity;
  }, 0);
}

function getChartOrderScopedChargeAmount(row: ChartOrderDraftRow) {
  const baseAmount = getChartOrderDraftBillableAmount(row);
  if (baseAmount <= 0) return 0;
  const override = getChartOrderBillingOverride(row);
  return typeof override.chargeAmountKrw === "number" &&
    Number.isSafeInteger(override.chargeAmountKrw)
    ? override.chargeAmountKrw
    : (() => {
        const adjustment =
          override.adjustmentSource === "percent"
            ? { source: "percent" as const, percent: getChartOrderAdjustmentPercent(row) }
            : { source: "amount" as const, amountKrw: getChartOrderAdjustmentAmount(row) };
        const result = calculatePlanOrderCharge({
          baseAmountKrw: Math.round(baseAmount),
          adjustment,
        });
        return result.ok ? result.chargeAmountKrw : 0;
      })();
}

const isChartOrderDraftRowDirty = (row: ChartOrderDraftRow) =>
  (row.runtimeRow?.rowType === "set" &&
    (row.order.instruction ?? "") !==
      (row.runtimeRow.instruction ??
        [row.runtimeRow.appliedSnapshot.internalInstruction, row.runtimeRow.appliedSnapshot.appliedInternalInstruction]
          .find((value): value is string => typeof value === "string") ?? "")) ||
  row.billingName !== row.committedBillingName ||
  row.quantityInput !== row.committedQuantityInput ||
  (row.runtimeRow !== undefined &&
    (JSON.stringify(row.detailInputs) !==
      JSON.stringify(row.runtimeRow.detailInputs) ||
      row.detailSchemaVersion !== row.runtimeRow.detailSchemaVersion ||
      row.priority !== row.runtimeRow.priority)) ||
  (row.runtimeRow?.rowType === "set" &&
    JSON.stringify(row.setSelectionIntent) !==
      JSON.stringify(
        readChartOrderSetSelectionIntent(
          row.runtimeRow.appliedSnapshot.selectionIntent ??
            row.runtimeRow.calculationInputs.selectionIntent,
        ) ??
          (row.setPreview
            ? {
                items: row.setPreview.items.map((item) => ({
                  revisionItemId: item.revisionItemId,
                  selected: item.selected,
                  quantity: item.quantity,
                })),
                ...(row.setPreview.pricing.rangeInput === null
                  ? {}
                  : { rangeInput: row.setPreview.pricing.rangeInput }),
              }
            : undefined),
      ));

function getChartOrderNumericValue(
  row: ChartOrderDraftRow,
  key: "chargeAmount" | "quantity" | "unitPrice" | "lineTotal" | "totalOccurrences",
) {
  if (key === "chargeAmount") return getChartOrderChargeAmount(row);
  if (key === "totalOccurrences") return getChartOrderTotalOccurrences(row);
  if (key === "quantity") return getDraftQuantity(row.quantityInput);
  if (key === "unitPrice") return row.unitPrice ?? null;

  return getDraftLineTotal(row) ?? null;
}

function compareNullableNumbers(a: number | null, b: number | null) {
  if (a === null && b === null) return 0;
  if (a === null) return 1;
  if (b === null) return -1;

  return a - b;
}

function compareChartOrderValues(
  a: ChartOrderDraftRow,
  b: ChartOrderDraftRow,
  key: ChartOrderSortKey,
) {
  if (key === "confirmation") return 0; // Validation-aware ordering is owned by ChartOrderTable.
  if (key === "groupTitle") {
    return a.groupTitle.localeCompare(b.groupTitle, "ko-KR", {
      numeric: true,
      sensitivity: "base",
    });
  }

  if (key === "orderType") {
    return (
      chartOrderTabs.findIndex(
        (tab) => tab.value === getChartOrderClinicalType(a),
      ) -
      chartOrderTabs.findIndex(
        (tab) => tab.value === getChartOrderClinicalType(b),
      )
    );
  }

  if (key === "status") {
    return (
      chartOrderStatusOrder.indexOf(a.order.status) -
      chartOrderStatusOrder.indexOf(b.order.status)
    );
  }

  if (key === "displayName") {
    return a.order.displayName.localeCompare(b.order.displayName, "ko-KR", {
      numeric: true,
      sensitivity: "base",
    });
  }

  if (key === "billingName") {
    return a.billingName.localeCompare(b.billingName, "ko-KR", {
      numeric: true,
      sensitivity: "base",
    });
  }

  if (key === "requestedBy") {
    return (
      resolveChartOrderRequester(a.runtimeRow, a.order.requestedByUserId, getChartStaffName).name
    ).localeCompare(
      resolveChartOrderRequester(b.runtimeRow, b.order.requestedByUserId, getChartStaffName).name,
      "ko-KR",
      { numeric: true, sensitivity: "base" },
    );
  }

  return compareNullableNumbers(
    getChartOrderNumericValue(a, key),
    getChartOrderNumericValue(b, key),
  );
}

type ChartOrderCellValidityChange = (key: string, orderId: string, error: string | null) => void;

/** Keep cell feedback out of table layout; keyboard focus and hover both reveal it. */
function ChartOrderCellFeedback({ children, message, messageId }: {
  children: ReactNode;
  message: string | null;
  messageId: string;
}) {
  const [focused, setFocused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  return <Tooltip open={Boolean(message) && !dismissed && (focused || hovered)}>
    <TooltipTrigger render={<span className="flex min-w-0 flex-1 items-center gap-1"
      onFocusCapture={() => { setFocused(true); setDismissed(false); }}
      onBlurCapture={() => setFocused(false)}
      onMouseEnter={() => { setHovered(true); setDismissed(false); }}
      onMouseLeave={() => setHovered(false)}
      onKeyDownCapture={event => { if (event.key === "Escape") setDismissed(true); }}
    />}>
      {children}
      {message && <span id={messageId} role="alert" className="sr-only">{message}</span>}
    </TooltipTrigger>
    {message && <TooltipContent side="top" aria-hidden="true">{message}</TooltipContent>}
  </Tooltip>;
}

function ChartOrderNumericFieldCell({ definition, inputCache, onCommit, onValidityChange, row, value }: {
  definition: ClinicalOrderFieldDefinition;
  inputCache: ChartOrderDispenseInputCache;
  onCommit: (value: number | undefined) => void;
  onValidityChange: ChartOrderCellValidityChange;
  row: ChartOrderDraftRow;
  value: unknown;
}) {
  const errorId = useId();
  const canonical = typeof value === "number" ? formatDispenseRequestQuantity(value) : "";
  const cacheKey = `${row.order.id}:${definition.key}`;
  const [draft, setDraft] = useState(() => inputCache.get(cacheKey) ?? { source: canonical, value: canonical });
  const text = draft.source === canonical ? draft.value : canonical;
  const update = (nextValue: string) => {
    const next = { source: canonical, value: nextValue };
    inputCache.set(cacheKey, next);
    setDraft(next);
  };
  const trimmed = text.trim();
  const numeric = Number(trimmed);
  const error = !trimmed ? definition.required ? `${definition.label}을 입력해 주세요.` : null
    : !/^-?(?:\d+(?:\.\d*)?|\.\d+)$/.test(trimmed) || !Number.isFinite(numeric) ? "숫자만 입력해 주세요."
      : definition.validation.precision === 0 && !Number.isInteger(numeric) ? "정수로 입력해 주세요."
        : definition.validation.min !== undefined && numeric < definition.validation.min ? `${definition.validation.min} 이상 입력해 주세요.`
          : definition.validation.max !== undefined && numeric > definition.validation.max ? `${definition.validation.max} 이하로 입력해 주세요.` : null;
  useEffect(() => { onValidityChange(cacheKey, row.order.id, error); }, [cacheKey, row.order.id, error, onValidityChange]);
  const commit = () => {
    if (error || trimmed === canonical) return;
    onCommit(trimmed ? numeric : undefined);
  };
  return <ChartOrderCellFeedback message={error} messageId={errorId}>
    <Input aria-label={`${row.order.displayName} ${definition.label}`} aria-invalid={Boolean(error)}
      aria-describedby={error ? errorId : undefined} data-row-interactive="true"
      className="h-7 w-full min-w-0 flex-1 bg-[var(--emr-surface-panel)] px-2 text-right tabular-nums"
      type="text" inputMode={definition.validation.precision === 0 ? "numeric" : "decimal"}
      value={text} onChange={event => update(event.target.value)} onBlur={commit}
      onKeyDown={event => {
        if (event.key === "Enter") { event.preventDefault(); event.currentTarget.blur(); }
        if (event.key === "Escape") { event.preventDefault(); update(canonical); }
      }} />
  </ChartOrderCellFeedback>;
}

function ChartOrderInlineFieldCell({
  definition,
  inputCache,
  onValidityChange,
  onFlushDraft,
  onUpdateDetailInput,
  row,
  writeDisabled,
}: {
  definition?: ClinicalOrderFieldDefinition;
  onValidityChange: ChartOrderCellValidityChange;
  inputCache: ChartOrderDispenseInputCache;
  onFlushDraft: () => void;
  onUpdateDetailInput: (
    orderId: string,
    fieldKey: string,
    value: unknown | undefined,
  ) => void;
  row: ChartOrderDraftRow;
  writeDisabled: boolean;
}) {
  if (!definition || row.runtimeRow?.rowType === "set") {
    return <ChartOrderEmptyValue fullText="해당 없음" />;
  }
  const value = getChartOrderFieldValue(row, definition);
  const unitOptions = getChartOrderSelectableUnits(row, definition);
  const options = unitOptions ?? definition.options;
  const selectedValue = unitOptions !== undefined && typeof value === "string" ? canonicalDispensingUnit(value) : value;
  const unsupportedUnit = unitOptions !== undefined && typeof selectedValue === "string" && selectedValue !== "" && !options.includes(selectedValue);
  if (definition.key === "responsibleClinicianId") {
    const clinicianId = typeof value === "string" ? value.trim() : "";
    return (
      <EmrTableCellText
        mode="one-line"
        fullText={clinicianId
          ? `${clinicianId} · 진료 담당 수의사에서 자동 결정됩니다.`
          : "진료 담당 수의사가 미배정되어 있습니다. 접수에서 지정한 뒤 다시 불러와 주세요."}
      >
        {clinicianId || "담당 수의사 미배정"}
      </EmrTableCellText>
    );
  }
  const editable =
    !writeDisabled &&
    !isChartOrderConfirmedRow(row) &&
    definition.preConfirmEditable;
  const ariaLabel = `${row.order.displayName} ${definition.label}`;
  if (!editable) {
    return (
      <EmrTableCellText
        mode="one-line"
        fullText={formatChartOrderFieldValue(value, definition)}
      >
        {formatChartOrderFieldValue(value, definition)}
      </EmrTableCellText>
    );
  }

  if (definition.control === "switch") {
    if (typeof value !== "boolean") return (
      <Select value={null} onValueChange={(next) => onUpdateDetailInput(row.order.id, definition.key, next === null ? undefined : next === "true")}>
        <SelectTrigger aria-label={ariaLabel}><SelectValue placeholder="-" /></SelectTrigger>
        <SelectContent><SelectItem value="true">예</SelectItem><SelectItem value="false">아니오</SelectItem></SelectContent>
      </Select>
    );
    return (
      <span
        className="inline-flex min-h-7 items-center gap-2"
        data-row-interactive="true"
      >
        <Switch
          aria-label={ariaLabel}
          checked={value === true}
          onCheckedChange={(checked) => {
            onUpdateDetailInput(row.order.id, definition.key, checked);
          }}
        />
        <span className="emr-text-micro text-[var(--emr-text-secondary)]">
          {value === true ? "예" : "아니오"}
        </span>
      </span>
    );
  }

  if (definition.control === "select" && (options.length > 0 || unitOptions !== undefined)) {
    return (
      <Select
        disabled={options.length === 0}
        value={typeof selectedValue === "string" && selectedValue ? selectedValue : null}
        onValueChange={(nextValue) => {
          const doseDraft = inputCache.get(`${row.order.id}:dose`);
          if (definition.key === "doseUnit" && doseDraft && doseDraft.value !== doseDraft.source &&
              (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(doseDraft.value.trim()) || Number(doseDraft.value) <= 0)) {
            toast.error("처방 용량을 먼저 올바르게 입력해 주세요."); return;
          }
          onUpdateDetailInput(row.order.id, definition.key, nextValue);
          queueMicrotask(onFlushDraft);
        }}
      >
        <SelectTrigger
          aria-label={ariaLabel}
          aria-invalid={unsupportedUnit || undefined}
          title={unitOptions !== undefined && (options.length === 0 || unsupportedUnit)
            ? "이 약품의 계산 설정에서 사용할 수 있는 단위를 확인해 주세요. 기존 값은 유지됩니다." : undefined}
          className={cn(
            "h-7 w-full min-w-0 flex-1 bg-[var(--emr-surface-panel)] px-2",
            ["doseBasis", "frequency", "doseUnit"].includes(definition.key) && "gap-0.5 px-0.5 [&_svg]:size-3",
          )}
          data-row-interactive="true"
        >
          <SelectValue className="min-w-0" placeholder={unitOptions !== undefined ? "단위 설정 필요" : "선택"}>
            {typeof value === "string" && value
              ? getChartOrderFieldOptionLabel(definition.key, value)
              : undefined}
          </SelectValue>
        </SelectTrigger>
        <SelectContent>
          <SelectGroup>
            {unsupportedUnit ? <SelectItem value={String(value)} disabled>
              {getChartOrderFieldOptionLabel(definition.key, String(value))} (사용 불가)
            </SelectItem> : null}
            {options.map((option) => (
              <SelectItem key={option} value={option}>
                {getChartOrderFieldOptionLabel(definition.key, option)}
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
    );
  }

  if (definition.key === "dose" || definition.key === "durationDays") {
    return <ChartOrderNumericFieldCell definition={definition} row={row} value={value} inputCache={inputCache} onValidityChange={onValidityChange}
      onCommit={next => { onUpdateDetailInput(row.order.id, definition.key, next); queueMicrotask(onFlushDraft); }} />;
  }

  const stringValue =
    typeof value === "number" ? formatDispenseRequestQuantity(value) : typeof value === "string" ? value : "";
  const invalid = definition.required && stringValue.trim() === "";
  return (
    <Input
      aria-label={ariaLabel}
      aria-invalid={invalid}
      className={cn(
        "h-7 w-full min-w-[112px] flex-1 bg-[var(--emr-surface-panel)] px-2",
        definition.valueType === "number" && "text-right tabular-nums",
        invalid && "border-[var(--emr-status-danger-border)]",
      )}
      data-row-interactive="true"
      inputMode={definition.valueType === "number" ? "decimal" : undefined}
      max={definition.validation.max}
      maxLength={definition.validation.maxLength}
      min={definition.validation.min}
      step={
        definition.valueType === "number"
          ? definition.validation.precision === 0
            ? 1
            : "any"
          : undefined
      }
      type={definition.valueType === "number" ? "number" : "text"}
      value={stringValue}
      onChange={(event) => {
        const nextValue = event.target.value;
        onUpdateDetailInput(
          row.order.id,
          definition.key,
          definition.valueType === "number"
            ? nextValue === ""
              ? undefined
              : Number(nextValue)
            : nextValue,
        );
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter") event.currentTarget.blur();
      }}
    />
  );
}

function getLegacyChartOrderActualDispense(row: ChartOrderDraftRow) {
  const outputs = row.runtimeRow?.calculationOutputs ?? {};
  const quantity = outputs.preparationSchemaVersion === 2
    ? outputs.plannedPracticalDispenseQuantity : outputs.actualDispenseQuantity;
  const unit = typeof outputs.actualDispenseUnit === "string"
    ? formatPlanOrderTableUnit(outputs.actualDispenseUnit)
    : "";
  const precision = getChartOrderAuthority(row)?.preparationPolicy
    ?.displayPrecision;
  if (typeof quantity === "number" && Number.isFinite(quantity)) {
    const formatted = quantity.toLocaleString("ko-KR", {
      maximumFractionDigits:
        typeof precision === "number" ? precision : 6,
      minimumFractionDigits:
        typeof precision === "number" ? precision : 0,
      useGrouping: false,
    });
    const scope = outputs.preparationSchemaVersion === 2
      ? outputs.preparationQuantityScope === "course_total" ? " (전체)" : " (1회)" : "";
    return `${formatted}${unit ? ` ${unit}` : ""}${scope}`;
  }
  if (isChartOrderConfirmedRow(row)) return "미기록";
  if (outputs.dispenseApplicability === false) return "";
  return getChartOrderClinicalType(row) === "dispensing" ||
    outputs.dispenseApplicability === true
    ? "계산 필요"
    : "";
}

const actualDispenseSuggestedReasons = [
  "계량 단위 보정",
  "제형·분할 제한",
  "희석 또는 조제 편의",
  "환자 상태에 따른 조정",
] as const;

function ChartOrderLegacyActualDispenseCell({
  disabled,
  onSave,
  row,
  saving,
}: {
  disabled: boolean;
  onSave: (actualQuantity: number, reason: string | null) => void;
  row: ChartOrderDraftRow;
  saving: boolean;
}) {
  const outputs = row.runtimeRow?.calculationOutputs ?? {};
  const authority = getChartOrderAuthority(row);
  const policy = authority?.preparationPolicy;
  const actualQuantity =
    typeof outputs.actualDispenseQuantity === "number" &&
    Number.isFinite(outputs.actualDispenseQuantity)
      ? outputs.actualDispenseQuantity
      : null;
  const proposedQuantity =
    typeof outputs.proposedActualDispenseQuantity === "number" &&
    Number.isFinite(outputs.proposedActualDispenseQuantity)
      ? outputs.proposedActualDispenseQuantity
      : null;
  const override =
    outputs.actualDispenseOverride &&
    typeof outputs.actualDispenseOverride === "object" &&
    !Array.isArray(outputs.actualDispenseOverride)
      ? (outputs.actualDispenseOverride as Record<string, unknown>)
      : null;
  const inputSource = `${actualQuantity ?? ""}:${row.runtimeRow?.updatedAt ?? ""}`;
  const canonicalInput = actualQuantity === null ? "" : String(actualQuantity);
  const [inputState, setInputState] = useState({
    source: inputSource,
    value: canonicalInput,
  });
  const input = inputState.source === inputSource ? inputState.value : canonicalInput;
  const setInput = (value: string) =>
    setInputState({ source: inputSource, value });
  const [reasonOpen, setReasonOpen] = useState(false);
  const [customReason, setCustomReason] = useState("");

  const nextQuantity = Number(input);
  const incrementValid =
    policy && Number.isFinite(nextQuantity)
      ? Math.abs(nextQuantity / policy.increment - Math.round(nextQuantity / policy.increment)) <=
        0.000000001
      : false;
  const inputValid = Boolean(
    policy &&
      nextQuantity > 0 &&
      incrementValid &&
      (policy.minimum === undefined ||
        policy.minimum === null ||
        nextQuantity >= policy.minimum) &&
      (policy.maximum === undefined ||
        policy.maximum === null ||
        nextQuantity <= policy.maximum),
  );
  const changed =
    inputValid && actualQuantity !== null && nextQuantity !== actualQuantity;
  const differsFromProposal =
    inputValid &&
    proposedQuantity !== null &&
    nextQuantity !== proposedQuantity;
  const reasonRequired = Boolean(
    differsFromProposal &&
      (policy?.noReasonTolerance === undefined ||
        policy.noReasonTolerance === null ||
        Math.abs(nextQuantity - proposedQuantity!) - policy.noReasonTolerance >
          0.000000001),
  );
  const editable = Boolean(
    !disabled &&
      !isChartOrderConfirmedRow(row) &&
      row.runtimeRow?.rowType !== "set" &&
      outputs.calculationStatus === "ready" &&
      outputs.dispenseApplicability === true &&
      policy &&
      actualQuantity !== null &&
      proposedQuantity !== null,
  );

  if (!editable) {
    const displayed = getLegacyChartOrderActualDispense(row);
    if (!override) {
      return (
        <EmrTableCellText
          mode="one-line"
          className={cn(
            "text-right tabular-nums",
            outputs.requiresReconfirmation === true &&
              "text-[var(--emr-status-warning-text)]",
          )}
          fullText={displayed}
        >
          {displayed ? displayed : <ChartOrderEmptyValue className="text-right tabular-nums" />}
        </EmrTableCellText>
      );
    }
    const reason =
      typeof override.reason === "string" && override.reason.trim()
        ? override.reason
        : "사유 없이 허용 범위 안에서 조정";
    return (
      <span className="flex min-w-0 items-center justify-end gap-1">
        <EmrTableCellText
          mode="one-line"
          className="min-w-0 text-right tabular-nums"
          fullText={displayed}
        >
          {displayed ? displayed : <ChartOrderEmptyValue className="text-right tabular-nums" />}
        </EmrTableCellText>
        <Popover>
          <PopoverTrigger
            render={
              <Button
                aria-label={`${row.order.displayName} 준비 예정량 변경 사유`}
                className="size-[18px] rounded-[var(--clair-radius-atomic-4)] p-[2px] [&_svg:not([class*='size-'])]:size-[14px]"
                size="icon-xs"
                type="button"
                variant="ghost"
              />
            }
          >
            <CdsContentEdit2Icon aria-hidden="true" />
          </PopoverTrigger>
          <PopoverContent align="end" className="w-64">
            <p className="emr-text-metadata font-semibold">준비 예정량 변경</p>
            <p className="emr-text-metadata text-[var(--emr-text-secondary)]">
              {reason}
            </p>
          </PopoverContent>
        </Popover>
      </span>
    );
  }

  const precision = policy?.displayPrecision ?? 6;
  const dispenseUnit = formatPlanOrderTableUnit(authority?.dispenseUnit);
  const validationTitle = !inputValid
    ? `${policy!.increment}${dispenseUnit ? ` ${dispenseUnit}` : ""} 단위${
        policy!.minimum !== undefined && policy!.minimum !== null
          ? `, 최소 ${policy!.minimum}`
          : ""
      }${
        policy!.maximum !== undefined && policy!.maximum !== null
          ? `, 최대 ${policy!.maximum}`
          : ""
      } 범위로 입력해 주세요.`
    : undefined;
  return (
    <span className="flex min-w-0 items-center gap-1" data-row-interactive="true">
      <Input
        aria-label={`${row.order.displayName} 준비 예정량`}
        aria-invalid={!inputValid}
        className={cn(
          "h-7 w-full flex-1 min-w-0 bg-[var(--emr-surface-panel)] px-2 text-right tabular-nums",
          outputs.requiresReconfirmation === true &&
            "border-[var(--emr-status-warning-border)]",
        )}
        disabled={saving}
        inputMode="decimal"
        max={policy!.maximum ?? undefined}
        min={policy!.minimum ?? policy!.increment}
        onChange={(event) => setInput(event.target.value)}
        step={policy!.increment}
        title={validationTitle ?? (outputs.preparationSchemaVersion === 2
          ? outputs.preparationQuantityScope === "course_total"
            ? "처방 전체의 준비 예정량 · 실제 조제 결과가 아님"
            : "1회 준비 예정량 · 실제 조제 결과가 아님"
          : "준비 예정량 · 실제 조제 결과가 아님")}
        type="number"
        value={input}
      />
      <Popover
        open={reasonOpen}
        onOpenChange={(open) => {
          if (!open) {
            setReasonOpen(false);
            return;
          }
          if (!inputValid || !changed) return;
          if (!reasonRequired) {
            onSave(nextQuantity, null);
            return;
          }
          setReasonOpen(true);
        }}
      >
        <PopoverTrigger
          render={
            <Button
              aria-label={`${row.order.displayName} 준비 예정량 저장`}
              disabled={!inputValid || !changed || saving}
              size="icon-xs"
              type="button"
              variant="outline"
            />
          }
        >
          <CdsActionsCheckIcon aria-hidden="true" />
        </PopoverTrigger>
        <PopoverContent align="end" className="w-72">
          <p className="emr-text-metadata font-semibold">
            준비 예정량 변경 사유가 필요합니다
          </p>
          <p className="emr-text-micro text-[var(--emr-text-secondary)]">
            기준값 {proposedQuantity!.toFixed(precision)}{dispenseUnit ? ` ${dispenseUnit}` : ""}
          </p>
          <div className="grid gap-1">
            {actualDispenseSuggestedReasons.map((reason) => (
              <Button
                key={reason}
                className="justify-start"
                onClick={() => {
                  onSave(nextQuantity, reason);
                  setReasonOpen(false);
                }}
                size="xs"
                type="button"
                variant="ghost"
              >
                {reason}
              </Button>
            ))}
          </div>
          <Textarea
            aria-label={`${row.order.displayName} 기타 준비 예정량 변경 사유`}
            maxLength={500}
            onChange={(event) => setCustomReason(event.target.value)}
            placeholder="기타 사유를 3자 이상 입력해 주세요"
            value={customReason}
          />
          <Button
            disabled={customReason.trim().length < 3}
            onClick={() => {
              onSave(nextQuantity, customReason.trim());
              setCustomReason("");
              setReasonOpen(false);
            }}
            size="sm"
            type="button"
          >
            기타 사유로 저장
          </Button>
        </PopoverContent>
      </Popover>
      {override ? (
        <Popover>
          <PopoverTrigger
            render={
              <Button
                aria-label={`${row.order.displayName} 준비 예정량 변경 사유`}
                className="size-[18px] rounded-[var(--clair-radius-atomic-4)] p-[2px] [&_svg:not([class*='size-'])]:size-[14px]"
                size="icon-xs"
                type="button"
                variant="ghost"
              />
            }
          >
            <CdsContentEdit2Icon aria-hidden="true" />
          </PopoverTrigger>
          <PopoverContent align="end" className="w-64">
            <p className="emr-text-metadata font-semibold">준비 예정량 변경</p>
            <p className="emr-text-metadata text-[var(--emr-text-secondary)]">
              {typeof override.reason === "string" && override.reason.trim()
                ? override.reason
                : "사유 없이 허용 범위 안에서 조정"}
            </p>
          </PopoverContent>
        </Popover>
      ) : null}
      {outputs.requiresReconfirmation === true && proposedQuantity !== null ? (
        <Button
          aria-label={`${row.order.displayName} 자동 계산값으로 되돌리기`}
          disabled={saving}
          onClick={() => onSave(proposedQuantity, null)}
          className="size-[18px] rounded-[var(--clair-radius-atomic-4)] p-[2px] [&_svg:not([class*='size-'])]:size-[14px]"
          size="icon-xs"
          title="자동 계산값으로 되돌리기"
          type="button"
          variant="ghost"
        >
          <CdsActionsRotateCcwIcon aria-hidden="true" />
        </Button>
      ) : null}
    </span>
  );
}

type ChartOrderDispenseInputDraft = { source: string; value: string };
type ChartOrderDispenseInputCache = Map<string, ChartOrderDispenseInputDraft>;
type ChartOrderDispenseSaveMode = "manual" | "automatic" | "reconfirm" | "legacy";
function ChartOrderActualDispenseCell(props: {
  onValidityChange: ChartOrderCellValidityChange;
  inputCache: ChartOrderDispenseInputCache;
  disabled: boolean; row: ChartOrderDraftRow; saving: boolean;
  onSave: (quantity: number, mode: ChartOrderDispenseSaveMode, legacyReason?: string | null) => void;
}) {
  return getChartOrderClinicalType(props.row) === "dispensing"
    ? <ChartOrderDispenseRequestCell {...props} />
    : <ChartOrderLegacyActualDispenseCell {...props} onSave={(quantity, reason) => props.onSave(quantity, "legacy", reason)} />;
}

function ChartOrderDispenseRequestCell({ disabled, onSave, row, saving, inputCache, onValidityChange }: {
  onValidityChange: ChartOrderCellValidityChange;
  inputCache: ChartOrderDispenseInputCache;
  disabled: boolean;
  onSave: (actualQuantity: number, mode: "manual" | "automatic" | "reconfirm") => void;
  row: ChartOrderDraftRow;
  saving: boolean;
}) {
  const errorId = useId();
  const outputs = row.runtimeRow?.calculationOutputs ?? {};
  const quantity = getDispenseRequestCourseQuantity(outputs);
  const rawProposal = outputs.proposedActualDispenseQuantity;
  const proposal = typeof rawProposal === "number"
    ? outputs.preparationQuantityScope === "course_total" ? rawProposal
      : typeof outputs.totalOccurrences === "number" ? rawProposal * outputs.totalOccurrences : null
    : null;
  const formatted = quantity === null ? "" : formatDispenseRequestQuantity(quantity, getDispenseRequestDisplayPrecision(outputs));
  const source = `${row.runtimeRow?.updatedAt}:${quantity}`;
  const [draft, setDraft] = useState(() => inputCache.get(row.order.id) ?? { source, value: formatted });
  const updateInput = (value: string) => {
    const next = { source, value };
    inputCache.set(row.order.id, next);
    setDraft(next);
  };
  const value = draft.source === source ? draft.value : formatted;
  const trimmed = value.trim();
  const numeric = Number(trimmed);
  const error = trimmed === "" ? "실 조제량을 입력해 주세요."
    : !/^-?(?:\d+(?:\.\d*)?|\.\d+)$/.test(trimmed) || !Number.isFinite(numeric) ? "숫자만 입력해 주세요."
      : numeric <= 0 ? "0보다 큰 숫자를 입력해 주세요." : null;
  const valid = error === null;
  const reconfirm = outputs.requiresReconfirmation === true;
  const editable = !disabled && !isChartOrderConfirmedRow(row) && row.runtimeRow?.rowType !== "set" &&
    outputs.calculationStatus === "ready" && outputs.dispenseApplicability === true && quantity !== null && proposal !== null;
  const unit = formatPlanOrderTableUnit(typeof outputs.actualDispenseUnit === "string" ? outputs.actualDispenseUnit : getChartOrderAuthority(row)?.dispenseUnit);
  useEffect(() => {
    onValidityChange(`${row.order.id}:actual`, row.order.id, editable ? error : null);
  }, [row.order.id, editable, error, onValidityChange]);
  if (!editable) return <EmrTableCellText mode="one-line" fullText={getChartOrderActualDispense(row)}>{getChartOrderActualDispense(row) || "—"}</EmrTableCellText>;
  const save = (explicitReconfirm = false) => {
    if (!valid || saving || (numeric === quantity && !(explicitReconfirm && reconfirm))) return;
    onSave(numeric, reconfirm && numeric === quantity ? "reconfirm" : "manual");
  };
  const feedback = error ?? (reconfirm ? "처방이 변경되었습니다. 실 조제량을 확인한 뒤 Enter를 눌러 주세요." : null);
  return <span className="flex min-w-0 items-center" data-row-interactive="true" aria-busy={saving}>
    <ChartOrderCellFeedback message={feedback} messageId={errorId}>
      <Input aria-label={`${row.order.displayName} 실 조제량`} aria-invalid={!valid} aria-describedby={feedback ? errorId : undefined} disabled={saving}
        inputMode="decimal" type="text"
        className={cn("h-7 min-w-0 flex-1 px-2 text-right tabular-nums", reconfirm && valid && "border-[var(--emr-status-warning-border)]")}
        value={value} onChange={event => updateInput(event.target.value)}
        onBlur={() => save()}
        onKeyDown={event => { if (event.key === "Enter") { event.preventDefault(); save(true); } if (event.key === "Escape") { event.preventDefault(); updateInput(formatted); } }} />
      <span className="shrink-0 emr-text-micro">{unit}</span>
    </ChartOrderCellFeedback>
  </span>;
}

function ChartOrderDisabledAction({
  children,
  reason,
}: {
  children: ReactNode;
  reason?: string;
}) {
  if (!reason) return children;

  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <span className="inline-flex" tabIndex={0} aria-label={reason} />
        }
      >
        {children}
      </TooltipTrigger>
      <TooltipContent>{reason}</TooltipContent>
    </Tooltip>
  );
}

/** An icon-only row action names itself on hover and focus; a disabled one explains why. */
function ChartOrderRowAction({
  children,
  label,
  reason,
}: {
  children: ReactElement;
  label: string;
  reason?: string;
}) {
  if (reason) return <ChartOrderDisabledAction reason={reason}>{children}</ChartOrderDisabledAction>;

  return (
    <Tooltip>
      <TooltipTrigger render={children} />
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

// Row actions: borderless 28px targets with 16px icons, like the header icon buttons.
const CHART_ORDER_ROW_ACTION_CLASS_NAME =
  "size-7 text-[var(--emr-text-secondary)] disabled:opacity-50";
const CHART_ORDER_ROW_MENU_TRIGGER_CLASS_NAME =
  "size-7 shrink-0 border-0 bg-transparent p-0 text-[var(--emr-text-secondary)] shadow-none hover:bg-[var(--emr-state-hover)] hover:text-[var(--emr-text-primary)] data-popup-open:bg-[var(--emr-state-selected)] data-popup-open:text-[var(--emr-text-primary)] [&_svg]:size-4";

type ChartOrderSetChildMotion = "enter" | "exit";
// Match --motion-panel-enter/--motion-panel-exit, which the setChild animations use.
const CHART_ORDER_SET_CHILD_ENTER_MS = 160;
const CHART_ORDER_SET_CHILD_EXIT_MS = 120;

function ChartOrderSetChildCount({
  childRows,
}: {
  childRows: ChartOrderDraftRow[];
}) {
  const includedCount = childRows.filter(isChartOrderSetChildIncluded).length;
  const excludedCount = childRows.length - includedCount;

  // The set row's confirmation badge already reports missing input, so this
  // badge only carries the child count to fit the name column.
  return (
    <Badge
      data-testid="chart-order-set-child-count"
      variant="secondary"
      className="shrink-0 tabular-nums"
      aria-label={
        excludedCount > 0
          ? `구성 ${childRows.length}개 중 포함 ${includedCount}개, 제외 ${excludedCount}개`
          : `구성 ${childRows.length}개`
      }
      title={
        excludedCount > 0
          ? `포함 ${includedCount} · 제외 ${excludedCount}`
          : `구성 ${childRows.length}개`
      }
    >
      {excludedCount > 0 ? `${includedCount}/${childRows.length}` : childRows.length}
    </Badge>
  );
}

function ChartOrderTable({
  blockedCancellationOrderIds,
  chartCompleted,
  collapsedSetOrderIds,
  setChildMotionByParentId,
  detailOpen,
  quickAdd,
  quickAddOpen,
  quickAddSessionActive,
  quickAddOrderIds,
  highlightedOrderId,
  selectionActionsHidden,
  actualDispenseSavingOrderIds,
  intendedAssigneeLoadingOrderIds,
  intendedAssigneeOptionsByOrderId,
  intendedAssigneeSavingOrderIds,
  confirmationDisabled,
  density,
  executionTasks,
  hasAnyRows,
  invalidOrderIds: persistedInvalidOrderIds,
  loading,
  onDeleteOrder,
  onFlushDraft,
  maximized = false,
  onAddOrder,
  onConfirmOrder,
  onConfirmSelected,
  onDeleteSelected,
  onOpenBulkMutation,
  onRequestBilling,
  onOpenDetail,
  onOpenHistory,
  onOpenMutation,
  onOpenInstruction,
  onOpenInstructionNavigation,
  workScreenQueuesByTaskId,
  onEditDraftInstruction,
  instructionOrderIds,
  onLoadIntendedAssignees,
  onSaveActualDispense,
  onSavePrebillingOverride,
  onSaveIntendedAssignee,
  onSelectionChange,
  onSort,
  onToggleSetChild,
  onToggleSetExpanded,
  onUpdateBillingName,
  onUpdateDetailInput,
  onUpdatePriority,
  onUpdateQuantity,
  prebillingSavingOrderIds,
  pendingRemovalOrderIds,
  rows,
  selectedOrderIds,
  sortState,
  writeDisabled,
  draftWriteDisabled,
}: {
  blockedCancellationOrderIds: ReadonlySet<string>;
  chartCompleted: boolean;
  /** Set parents whose child rows are hidden; their row shows a child summary. */
  collapsedSetOrderIds: ReadonlySet<string>;
  /** Set parents whose child rows are currently fading in or out. */
  setChildMotionByParentId: Readonly<Record<string, ChartOrderSetChildMotion>>;
  quickAdd?: ReactNode;
  quickAddOpen: boolean;
  quickAddSessionActive: boolean;
  quickAddOrderIds: string[];
  highlightedOrderId?: string;
  detailOpen: boolean;
  selectionActionsHidden: boolean;
  actualDispenseSavingOrderIds: Set<string>;
  intendedAssigneeLoadingOrderIds: Set<string>;
  intendedAssigneeOptionsByOrderId: Record<
    string,
    FulfillmentEligibleAssignee[]
  >;
  intendedAssigneeSavingOrderIds: Set<string>;
  confirmationDisabled: boolean;
  density: EmrTableDensity;
  executionTasks: ChartOrderExecutionTask[];
  instructionOrderIds: Set<string>;
  onOpenInstruction: (orderId: string) => void;
  onOpenInstructionNavigation?: (target: ChartInstructionTarget) => void;
  workScreenQueuesByTaskId: ReadonlyMap<string, ChartOrderQueueProjection>;
  onEditDraftInstruction: (orderId: string) => void;
  hasAnyRows: boolean;
  invalidOrderIds: Set<string>;
  loading: boolean;
  /** 크게 보기: the empty state fills a whole screen, so it uses the workspace size. */
  maximized?: boolean;
  onAddOrder: () => void;
  onConfirmOrder: (orderId: string, trigger: HTMLElement) => void;
  onConfirmSelected: (trigger: HTMLElement) => void;
  onDeleteOrder: (orderId: string) => void;
  onDeleteSelected: (orderIds: string[]) => void;
  onOpenBulkMutation: (
    action: Extract<ChartOrderExecutionMutationAction, "priority_change" | "re_request">,
    orderIds: string[],
  ) => void;
  onRequestBilling: (orderIds: string[]) => void;
  onFlushDraft: () => void;
  onOpenDetail: (orderId: string) => void;
  onOpenHistory: (orderId: string) => void;
  onOpenMutation: (
    orderId: string,
    action: ChartOrderExecutionMutationAction | "edit",
  ) => void;
  onLoadIntendedAssignees: (orderId: string) => void;
  onSaveActualDispense: (
    orderId: string,
    actualQuantity: number,
    mode: ChartOrderDispenseSaveMode,
    legacyReason?: string | null,
  ) => void;
  onSavePrebillingOverride: (
    orderId: string,
    override: ChartOrderPrebillingOverridePatch,
  ) => void;
  onSaveIntendedAssignee: (
    orderId: string,
    intendedAssigneeUserId: string | null,
  ) => void;
  onSelectionChange: (orderIds: Set<string>) => void;
  onSort: (key: ChartOrderSortKey) => void;
  onToggleSetChild: (orderId: string) => void;
  onToggleSetExpanded: (orderId: string) => void;
  onUpdateBillingName: (orderId: string, billingName: string) => void;
  onUpdateDetailInput: (
    orderId: string,
    fieldKey: string,
    value: unknown | undefined,
  ) => void;
  onUpdatePriority: (orderId: string, priority: ClinicalOrderPriority) => void;
  onUpdateQuantity: (orderId: string, quantityInput: string) => void;
  prebillingSavingOrderIds: Set<string>;
  pendingRemovalOrderIds: Set<string>;
  rows: ChartOrderDraftRow[];
  selectedOrderIds: Set<string>;
  sortState: ChartOrderSortState;
  writeDisabled: boolean;
  draftWriteDisabled: boolean;
}) {
  const tableHeaderHeight =
    emrTableDensityOptions.find((option) => option.value === density)
      ?.headerHeight ?? 36;
  // Table column updates can remount a cell; preserve unsaved edits for retry.
  const [actualDispenseInputCache] = useState<ChartOrderDispenseInputCache>(() => new Map());
  const [cellErrors, setCellErrors] = useState<Record<string, { orderId: string; error: string }>>({});
  const onCellValidityChange = useCallback<ChartOrderCellValidityChange>((key, orderId, error) => {
    setCellErrors(current => {
      if ((current[key]?.error ?? null) === error) return current;
      const next = { ...current };
      if (error) next[key] = { orderId, error };
      else delete next[key];
      return next;
    });
  }, []);
  const invalidOrderIds = useMemo(() => {
    const result = new Set(persistedInvalidOrderIds);
    for (const { orderId } of Object.values(cellErrors)) {
      const row = rows.find(candidate => candidate.order.id === orderId);
      if (!row || isChartOrderConfirmedRow(row) || !isChartOrderSetChildIncluded(row)) continue;
      result.add(orderId);
      if (row.runtimeRow?.parentOrderId) result.add(row.runtimeRow.parentOrderId);
    }
    return result;
  }, [cellErrors, persistedInvalidOrderIds, rows]);
  const [columnSizing, setColumnSizing] = useState<Record<string, number>>({});
  const [adjustmentDrafts, setAdjustmentDrafts] = useState<
    Record<string, ChartOrderAdjustmentDraft>
  >({});
  const [orderTablePinned, setOrderTablePinned] = useState(true);
  const [orderTableMaxSize, setOrderTableMaxSize] = useState(400);
  const handleColumnSizingChange = (
    updater: Updater<Record<string, number>>,
  ) => {
    setColumnSizing((current) => {
      const next = typeof updater === "function" ? updater(current) : updater;
      const orderWidth = next.displayName;
      if (orderWidth === undefined) return next;
      return {
        ...next,
        displayName: Math.min(orderTableMaxSize, Math.max(160, orderWidth)),
      };
    });
  };
  useEffect(() => {
    setAdjustmentDrafts((current) => {
      let changed = false;
      const next = { ...current };
      for (const [orderId, draft] of Object.entries(current)) {
        const row = rows.find((candidate) => candidate.order.id === orderId);
        if (!row || getChartOrderPrebillingVersion(row) > draft.version) {
          delete next[orderId];
          changed = true;
        }
      }
      return changed ? next : current;
    });
  }, [rows]);
  const [sortHold, setSortHold] = useState<{ ids: string[]; source: "inline" | "detail" } | null>(null);
  const checkboxPointerCleanupRef = useRef<(() => void) | null>(null);
  useEffect(() => () => checkboxPointerCleanupRef.current?.(), []);
  const releaseInlineSortHold = () => {
    checkboxPointerCleanupRef.current?.();
    setSortHold(current => current?.source === "inline" ? null : current);
  };
  const holdCheckboxPointer = (pointerId: number) => {
    checkboxPointerCleanupRef.current?.();
    let frame: number | null = null;
    const stopListening = () => {
      window.removeEventListener("pointerup", finish, true);
      window.removeEventListener("pointercancel", finish, true);
      window.removeEventListener("blur", releaseInlineSortHold);
    };
    const finish = (event: globalThis.PointerEvent) => {
      if (event.pointerId !== pointerId) return;
      stopListening();
      if (event.type === "pointercancel") {
        releaseInlineSortHold();
      } else {
        // pointerup precedes click. Release after click, also if no click arrives.
        frame = window.requestAnimationFrame(releaseInlineSortHold);
      }
    };
    checkboxPointerCleanupRef.current = () => {
      stopListening();
      if (frame !== null) window.cancelAnimationFrame(frame);
      checkboxPointerCleanupRef.current = null;
    };
    window.addEventListener("pointerup", finish, true);
    window.addEventListener("pointercancel", finish, true);
    window.addEventListener("blur", releaseInlineSortHold);
  };
  // Closing the detail editor commits the editing boundary before sorting again.
  if (sortHold?.source === "detail" && !detailOpen) setSortHold(null);
  const sortedRows = useMemo(() => sortChartOrderGroups(rows, (a, b) => {
    if (!sortState || sortState.key === "confirmation") {
      const difference = chartOrderConfirmationRank[getChartOrderConfirmationState(a, invalidOrderIds)] -
        chartOrderConfirmationRank[getChartOrderConfirmationState(b, invalidOrderIds)];
      return sortState?.direction === "desc" ? -difference : difference;
    }
    const difference = sortState.key === "status"
      ? getChartOrderWorkPresentation(a).label.localeCompare(getChartOrderWorkPresentation(b).label, "ko-KR")
      : compareChartOrderValues(a, b, sortState.key);
    return sortState.direction === "desc" ? -difference : difference;
  }, sortHold?.ids), [rows, sortState, invalidOrderIds, sortHold]);
  const displayedRows = useMemo(
    () =>
      collapsedSetOrderIds.size
        ? sortedRows.filter((row) => {
          const parentOrderId = row.runtimeRow?.rowType === "set_child"
            ? row.runtimeRow.parentOrderId
            : undefined;
          return !parentOrderId || !collapsedSetOrderIds.has(parentOrderId);
        })
        : sortedRows,
    [sortedRows, collapsedSetOrderIds],
  );
  const openDetail = (orderId: string) => {
    setSortHold({ ids: sortedRows.map(row => row.order.id), source: "detail" });
    onOpenDetail(orderId);
  };

  const showQuickAdd = hasAnyRows && !loading && Boolean(quickAdd);
  const quickAddLayoutKey = useMemo(() => ({ columnSizing, density, rows, sortState }), [columnSizing, density, rows, sortState]);
  const { surfaceRef: quickAddSurfaceRef, composerRef: quickAddComposerRef, dockRef: quickAddDockRef, clearance: quickAddClearance } = useChartOrderQuickAddLayout({
    visible: showQuickAdd,
    open: quickAddOpen,
    sessionActive: quickAddSessionActive,
    orderIds: quickAddOrderIds,
    sorted: Boolean(sortState),
    layoutKey: quickAddLayoutKey,
  });
  useLayoutEffect(() => {
    const surface = quickAddSurfaceRef.current;
    if (!surface) return;

    const updatePinning = () => {
      const availableOrderWidth =
        surface.getBoundingClientRect().width - 232 - 8 - 240;
      const canPin = availableOrderWidth >= 160;
      const maxOrderWidth = canPin ? Math.min(400, availableOrderWidth) : 400;
      setOrderTablePinned((current) => (current === canPin ? current : canPin));
      setOrderTableMaxSize((current) =>
        current === maxOrderWidth ? current : maxOrderWidth,
      );
      if (canPin) {
        const nextOrderWidth = Math.min(
          400,
          Math.max(160, availableOrderWidth),
        );
        setColumnSizing((current) => {
          const currentOrderWidth = current.displayName ?? 180;
          if (currentOrderWidth <= nextOrderWidth) return current;
          return { ...current, displayName: nextOrderWidth };
        });
      } else {
        // Preserve the mounted sizing while the table is temporarily unpinned.
        // The retained value is clamped when the minimum fit returns.
      }
    };

    updatePinning();
    const observer = new ResizeObserver(updatePinning);
    observer.observe(surface);
    return () => observer.disconnect();
  }, [quickAddSurfaceRef]);
  const editableCallbacksRef = useRef({
    openDetail,
    onFlushDraft,
    onLoadIntendedAssignees,
    onSaveActualDispense,
    onSaveIntendedAssignee,
    onSavePrebillingOverride,
    onToggleSetChild,
    onToggleSetExpanded,
    onUpdateBillingName,
    onUpdateDetailInput,
    onUpdatePriority,
    onUpdateQuantity,
  });
  editableCallbacksRef.current = {
    openDetail,
    onFlushDraft,
    onLoadIntendedAssignees,
    onSaveActualDispense,
    onSaveIntendedAssignee,
    onSavePrebillingOverride,
    onToggleSetChild,
    onToggleSetExpanded,
    onUpdateBillingName,
    onUpdateDetailInput,
    onUpdatePriority,
    onUpdateQuantity,
  };
  const invalidOrderIdsRef = useRef(invalidOrderIds);
  invalidOrderIdsRef.current = invalidOrderIds;
  const pendingRemovalOrderIdsRef = useRef(pendingRemovalOrderIds);
  pendingRemovalOrderIdsRef.current = pendingRemovalOrderIds;
  const latestTaskByOrderId = useMemo(() => {
    const latest = new Map<string, ChartOrderExecutionTask>();
    executionTasks.forEach((task) => {
      const current = latest.get(task.orderId);
      if (!current || task.attemptNo > current.attemptNo) {
        latest.set(task.orderId, task);
      }
    });
    return latest;
  }, [executionTasks]);
  // The same order given more than once (another time of day): each confirmed line shows
  // when it was confirmed so the two lines can be told apart.
  const repeatedOrderTimeLabels = useMemo(() => {
    const firstRequestedAt = new Map<string, string>();
    executionTasks.forEach((task) => {
      const current = firstRequestedAt.get(task.orderId);
      if (!current || task.createdAt < current) firstRequestedAt.set(task.orderId, task.createdAt);
    });
    const index = buildChartOrderExistingIndex(rows, { firstRequestedAtByOrderId: firstRequestedAt });
    const labels = new Map<string, string>();
    index.forEach((entries) => {
      const topLevel = entries.filter((entry) => !entry.setName);
      if (topLevel.length < 2) return;
      topLevel.forEach((entry) => {
        if (entry.timeLabel) labels.set(entry.orderId, entry.timeLabel);
      });
    });
    return labels;
  }, [executionTasks, rows]);
  const getPrimaryEditAction = (
    orderRow: ChartOrderDraftRow,
  ): "amend" | "re_request" | null => {
    if (
      orderRow.runtimeRow?.rowType === "set" ||
      (orderRow.runtimeRow?.rowType === "set_child" && !supportsConfirmedOrderEdit(getChartOrderClinicalType(orderRow)))
    ) {
      return null;
    }
    const currentTask = latestTaskByOrderId.get(orderRow.order.id);
    if (currentTask) {
      if (currentTask.taskRole !== "execution") return null;
      if (currentTask.status === "pending") return "amend";
      if (
        ["in_progress", "paused", "complete", "returned"].includes(
          currentTask.status,
        )
      ) {
        return "re_request";
      }
      return null;
    }
    if (orderRow.order.status === "confirmed") return "amend";
    if (
      ["in_progress", "completed", "re_requested"].includes(
        orderRow.order.status,
      )
    ) {
      return "re_request";
    }
    return null;
  };
  const canRepeatRequest = (orderRow: ChartOrderDraftRow) => {
    const currentTask = latestTaskByOrderId.get(orderRow.order.id);
    if (currentTask) {
      const expectedRole =
        orderRow.runtimeRow?.rowType === "set" ? "aggregate" : "execution";
      return (
        currentTask.taskRole === expectedRole &&
        ["complete", "returned"].includes(currentTask.status)
      );
    }
    return ["completed", "re_requested"].includes(orderRow.order.status);
  };
  const rowsByOrderId = new Map(rows.map((row) => [row.order.id, row]));
  // Shortcuts of the work status menu. They reuse the row actions, so the same rules apply.
  const getWorkStatusMenu = (orderId: string): ChartOrderWorkStatusMenu | undefined => {
    const orderRow = rowsByOrderId.get(orderId);
    if (!orderRow || !isChartOrderConfirmedRow(orderRow)) return undefined;
    if (orderRow.runtimeRow?.rowType === "set") return undefined;
    const { order } = orderRow;
    const setChild = orderRow.runtimeRow?.rowType === "set_child";
    const cancelled = order.status === "cancelled";
    const task = orderRow.executionTask?.taskRole === "execution" ? orderRow.executionTask : undefined;
    const taskOpen = Boolean(task) && !["complete", "cancelled"].includes(task?.status ?? "");
    const queue = task ? workScreenQueuesByTaskId.get(task.taskId) : undefined;
    const queueType = queue?.orderId === order.id ? getChartWorkScreenQueueType(queue.queueType) : undefined;
    const items: ChartOrderWorkStatusMenuItem[] = [];
    if (onOpenInstructionNavigation && queue && queueType) {
      items.push({
        key: "open-work-screen",
        label: queueType === "lab" || queueType === "imaging" ? "결과지 보러가기" : "지시서 보러가기",
        onSelect: () => {
          // The worklist files a work item under the day it was created, which is when its task was created.
          const taskCreatedAt = executionTasks.find((candidate) => candidate.taskId === queue.taskId)?.createdAt;
          onOpenInstructionNavigation({
            date: getOperatingDateFromIso(taskCreatedAt),
            orderId: order.id,
            queueType,
            workItemId: queue.workItemId,
          });
        },
      });
    }
    if (!cancelled && taskOpen && task) {
      if (instructionOrderIds.has(order.id) && (queueType === "dispensing" || queueType === "treatment")) {
        // The instruction dialog owns completion of dispensing and treatment work.
        items.push({ key: "complete", label: "완료 처리", onSelect: () => onOpenInstruction(order.id) });
      } else if (!queueType && (task.destinationModule
        ? ["hospitalization", "other"].includes(task.clinicalOrderType)
        : isChartActualType(task.clinicalOrderType))) {
        // Work without its own screen is recorded and completed in the order history sheet.
        items.push({ key: "complete", label: "완료 처리", onSelect: () => onOpenHistory(order.id) });
      }
    }
    if (!setChild && canRepeatRequest(orderRow)) {
      items.push({
        key: "re-request", label: "재요청하기", disabled: writeDisabled, separatorBefore: true,
        onSelect: () => onOpenMutation(order.id, "re_request"),
      });
    }
    if (!setChild && !cancelled && !blockedCancellationOrderIds.has(order.id)) {
      items.push({
        key: "cancel", label: "취소하기", disabled: writeDisabled, variant: "destructive",
        separatorBefore: !items.some((item) => item.key === "re-request"),
        onSelect: () => onOpenMutation(order.id, "cancel"),
      });
    }
    return items.length > 0 ? { orderName: order.displayName, items } : undefined;
  };
  const sorting = useMemo<SortingState>(
    () =>
      sortState
        ? [{ desc: sortState.direction === "desc", id: sortState.key }]
        : [{ id: "confirmation", desc: false }],
    [sortState],
  );
  const rowSelection = useMemo<RowSelectionState>(
    () =>
      Object.fromEntries(
        Array.from(selectedOrderIds).map((orderId) => [orderId, true]),
      ),
    [selectedOrderIds],
  );
  const handleRowSelectionChange = (updater: Updater<RowSelectionState>) => {
    const nextSelection =
      typeof updater === "function" ? updater(rowSelection) : updater;
    const eligibleRows = rows.filter(isChartOrderTopLevelRow);
    const requestedRows = eligibleRows.filter(
      (row) => nextSelection[row.order.id],
    );
    if (requestedRows.length === 0) {
      onSelectionChange(new Set());
      return;
    }
    onSelectionChange(
      new Set(requestedRows.map((row) => row.order.id)),
    );
  };
  const handleSortingChange = (updater: Updater<SortingState>) => {
    const nextSorting =
      typeof updater === "function" ? updater(sorting) : updater;
    const nextSort = nextSorting[0];

    if (!nextSort) {
      if (sortState) onSort(sortState.key);
      return;
    }

    onSort(nextSort.id as ChartOrderSortKey);
  };
  const { session: actorSession } = useAuthClient();
  const actorUserId = actorSession && "userId" in actorSession ? actorSession.userId : null;
  const columns = useMemo<ColumnDef<ChartOrderDraftRow, unknown>[]>(
    () => {
      const getAdjustmentDraft = (row: ChartOrderDraftRow) =>
        adjustmentDrafts[row.order.id] ?? getChartOrderAdjustmentDraft(row);
      const updateAdjustmentDraft = (
        row: ChartOrderDraftRow,
        update: (draft: ChartOrderAdjustmentDraft) => ChartOrderAdjustmentDraft,
      ) => {
        setAdjustmentDrafts((current) => {
          const draft = current[row.order.id] ?? getChartOrderAdjustmentDraft(row);
          return { ...current, [row.order.id]: update(draft) };
        });
      };
      const updateAdjustmentField = (
        row: ChartOrderDraftRow,
        source: "amount" | "percent",
        value: string,
      ) => {
        updateAdjustmentDraft(row, (draft) => {
          if (source === "amount") {
            const amount = parseChartOrderAmountDraft(value);
            return {
              ...draft,
              amountText: value,
              percentText:
                amount !== null
                  ? formatChartOrderPercent(
                      getChartOrderAdjustmentBaseAmount(row) === 0
                        ? 0
                        : (amount / getChartOrderAdjustmentBaseAmount(row)) * 100,
                    )
                  : draft.percentText,
              source,
              dirtySource: source,
            };
          }
          const percent = parseChartOrderPercentDraft(value);
          return {
            ...draft,
            amountText:
              percent !== null
                ? String(
                    roundChartOrderAdjustment(
                      (getChartOrderAdjustmentBaseAmount(row) * percent) / 100,
                    ),
                  )
                : draft.amountText,
            percentText: value,
            source,
            dirtySource: source,
          };
        });
      };
      const saveAdjustmentField = (
        row: ChartOrderDraftRow,
        source: "amount" | "percent",
      ) => {
        const draft = getAdjustmentDraft(row);
        if (draft.dirtySource !== source) return;
        const value = source === "amount"
          ? parseChartOrderAmountDraft(draft.amountText)
          : parseChartOrderPercentDraft(draft.percentText);
        if (value === null) return;
        editableCallbacksRef.current.onSavePrebillingOverride(
          row.order.id,
          source === "amount"
            ? {
                adjustmentAmountKrw: value,
                adjustmentReason: normalizeChartOrderReason(draft.reasonText),
                adjustmentSource: source,
              }
            : {
                adjustmentPercent: value,
                adjustmentReason: normalizeChartOrderReason(draft.reasonText),
                adjustmentSource: source,
              },
        );
      };
      const saveAdjustmentReason = (row: ChartOrderDraftRow) => {
        const draft = getAdjustmentDraft(row);
        if (!draft.reasonDirty) return;
        editableCallbacksRef.current.onSavePrebillingOverride(row.order.id, {
          adjustmentReason: normalizeChartOrderReason(draft.reasonText),
        });
      };
      return [
      {
        id: "select",
        size: 20,
        minSize: 20,
        maxSize: 20,
        enableResizing: false,
        enableSorting: false,
        header: ({ table }) => (
          <EmrTableCheckbox
            aria-label="오더 전체 선택"
            checked={table.getIsAllRowsSelected()}
            indeterminate={table.getIsSomeRowsSelected()}
            disabled={writeDisabled || !table.getRowModel().rows.length}
            onCheckedChange={(checked) =>
              table.toggleAllRowsSelected(Boolean(checked))
            }
          />
        ),
        cell: ({ row }) => (
          <EmrTableCheckbox
            aria-label={`${row.original.order.displayName} 선택`}
            checked={row.getIsSelected()}
            disabled={
              writeDisabled ||
              pendingRemovalOrderIdsRef.current.has(row.original.order.id) ||
              !row.getCanSelect() ||
              row.original.runtimeRow?.rowType === "set_child"
            }
            onCheckedChange={(checked) => row.toggleSelected(Boolean(checked))}
          />
        ),
        meta: {
          label: "선택",
          role: "selection",
          resize: "none",
        },
      },
      {
        id: "groupTitle",
        accessorKey: "groupTitle",
        size: CHART_ORDER_SCROLL_COLUMN_WIDTH_PX,
        minSize: CHART_ORDER_SCROLL_COLUMN_WIDTH_PX,
        header: chartOrderSortLabels.groupTitle,
        sortingFn: (rowA, rowB) =>
          compareChartOrderValues(rowA.original, rowB.original, "groupTitle"),
        meta: {
          label: chartOrderSortLabels.groupTitle,
          headerInteraction: "sortable",
          resize: "data-column",
          textMode: "one-line",
        },
      },
      {
        id: "orderType",
        accessorFn: (row) => row.order.orderType,
        size: getChartOrderColumnSize("orderType"),
        minSize: getChartOrderColumnSize("orderType"),
        maxSize: getChartOrderColumnSize("orderType"),
        enableResizing: false,
        header: chartOrderSortLabels.orderType,
        sortingFn: (rowA, rowB) =>
          compareChartOrderValues(rowA.original, rowB.original, "orderType"),
        cell: ({ row }) => {
          const clinicalOrderType = getChartOrderClinicalType(row.original);
          const label =
            row.original.runtimeRow?.rowType === "set" ||
            row.original.catalogSearchRow?.rowType === "set" ||
            Boolean(row.original.setPreview)
              ? "세트"
              : row.original.runtimeRow?.rowType === "set_child"
                ? CLINICAL_ORDER_FIELD_SCHEMAS[clinicalOrderType].label
                : CLINICAL_ORDER_FIELD_SCHEMAS[clinicalOrderType].label;

          const badge = (
            <Badge variant="outline" className="max-w-full truncate">
              {label}
            </Badge>
          );
          if (row.original.runtimeRow?.rowType !== "set_child") return badge;

          // Mirrors the order name indent so set children read as nested.
          return (
            <span className="flex min-w-0 items-center gap-1.5 before:h-5 before:w-px before:shrink-0 before:bg-[var(--emr-border-default)]">
              {badge}
            </span>
          );
        },
        meta: {
          label: chartOrderSortLabels.orderType,
          align: "left",
          headerInteraction: "sortable",
          resize: "none",
        },
      },
      {
        id: "confirmation",
        accessorFn: (row) => getChartOrderConfirmationState(row, invalidOrderIdsRef.current),
        size: getChartOrderColumnSize("confirmation"),
        minSize: getChartOrderColumnSize("confirmation"),
        maxSize: getChartOrderColumnSize("confirmation"),
        enableResizing: false,
        header: chartOrderSortLabels.confirmation,
        cell: ({ row }) => (
          <ChartOrderConfirmationBadge
            state={getChartOrderConfirmationState(row.original, invalidOrderIdsRef.current)}
            disabled={pendingRemovalOrderIdsRef.current.has(row.original.order.id)}
            issueDescription={getChartOrderInputIssues(row.original).map(issue => `${issue.label}: ${issue.message}`).join(" · ")}
            onOpenDetail={() => editableCallbacksRef.current.openDetail(row.original.order.id)}
          />
        ),
        meta: { label: chartOrderSortLabels.confirmation, headerInteraction: "sortable", resize: "none" },
      },
      {
        id: "status",
        accessorFn: (row) => getChartOrderWorkPresentation(row).label,
        size: getChartOrderColumnSize("status"),
        minSize: getChartOrderColumnSize("status"),
        header: chartOrderSortLabels.status,
        sortingFn: (rowA, rowB) =>
          compareChartOrderValues(rowA.original, rowB.original, "status"),
        cell: ({ row }) => <ChartOrderWorkStatus row={row.original} />,
        meta: {
          label: chartOrderSortLabels.status,
          headerInteraction: "sortable",
          resize: "data-column",
        },
      },
      {
        id: "displayName",
        accessorFn: (row) => row.order.displayName,
        size: 180,
        minSize: 160,
        maxSize: orderTableMaxSize,
        header: chartOrderSortLabels.displayName,
        sortingFn: (rowA, rowB) =>
          compareChartOrderValues(rowA.original, rowB.original, "displayName"),
        cell: ({ row }) => {
          const { order } = row.original;
          const isSetChild = row.original.runtimeRow?.rowType === "set_child";
          const isSetParent = row.original.runtimeRow?.rowType === "set";
          const included = isChartOrderSetChildIncluded(row.original);
          const confirmed = isChartOrderConfirmedRow(row.original);
          const setCollapsed = isSetParent && collapsedSetOrderIds.has(order.id);

          return (
            <div
              className={cn(
                "flex min-w-0 items-center gap-1.5",
                orderScrollStyles.instructionCell,
                isSetParent && "w-full",
                isSetChild &&
                  "pl-4 before:h-5 before:w-px before:bg-[var(--emr-border-default)]",
              )}
            >
              <EmrTableCellText
                mode="one-line"
                fullText={order.displayName}
                tooltipOnOverflow
                className={cn(
                  "font-medium",
                  isSetParent && "font-semibold",
                  isSetChild &&
                    !included &&
                    "text-[var(--emr-text-disabled)] line-through",
                )}
              >
                {order.displayName}
              </EmrTableCellText>
              {repeatedOrderTimeLabels.has(order.id) ? (
                <span
                  className="shrink-0 emr-text-metadata text-[var(--emr-text-tertiary)]"
                  data-testid={`chart-order-repeat-time-${order.id}`}
                  title="같은 오더를 여러 번 내렸습니다. 확정 시각입니다."
                >
                  {repeatedOrderTimeLabels.get(order.id)}
                </span>
              ) : null}
              {isSetParent ? (
                <>
                  <ChartOrderSetChildCount
                    childRows={rows.filter(
                      (candidate) =>
                        candidate.runtimeRow?.rowType === "set_child" &&
                        candidate.runtimeRow.parentOrderId === order.id,
                    )}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="icon-xs"
                    aria-expanded={!setCollapsed}
                    aria-label={`${order.displayName} 세트 ${setCollapsed ? "펼치기" : "접기"}`}
                    title={setCollapsed ? "펼치기" : "접기"}
                    className={cn("ml-auto shrink-0", orderScrollStyles.instructionAction)}
                    data-row-interactive="true"
                    onClick={() =>
                      editableCallbacksRef.current.onToggleSetExpanded(order.id)
                    }
                  >
                    {setCollapsed ? (
                      <CdsNavigationChevronDownIcon aria-hidden="true" />
                    ) : (
                      <CdsNavigationChevronUpIcon aria-hidden="true" />
                    )}
                  </Button>
                </>
              ) : null}
              {isSetChild && !confirmed ? (
                <Button
                  aria-label={`${order.displayName} 세트 ${included ? "제외" : "포함"}`}
                  aria-pressed={included}
                  className="h-5 shrink-0 px-1.5"
                  data-row-interactive="true"
                  disabled={
                    writeDisabled || draftWriteDisabled ||
                    pendingRemovalOrderIdsRef.current.has(row.original.order.id)
                  }
                  size="xs"
                  variant={included ? "outline" : "ghost"}
                  onClick={() =>
                    editableCallbacksRef.current.onToggleSetChild(order.id)
                  }
                >
                  {included ? "포함" : "제외"}
                </Button>
              ) : null}
            </div>
          );
        },
        meta: {
          label: chartOrderSortLabels.displayName,
          headerInteraction: "sortable",
          resize: "pinned-order-boundary",
          resetSize: 180,
          textMode: "one-line",
        },
      },
      {
        id: "priority",
        accessorFn: (row) => row.priority,
        size: 92,
        minSize: 92,
        maxSize: 92,
        enableResizing: false,
        enableSorting: false,
        header: "긴급",
        cell: ({ row }) => {
          const confirmed = isChartOrderConfirmedRow(row.original);
          return (
            <span
              className="inline-flex min-h-7 items-center gap-2"
              data-row-interactive="true"
            >
              <Switch
                aria-label={`${row.original.order.displayName} 긴급`}
                checked={row.original.priority === "urgent"}
                disabled={
                  writeDisabled || draftWriteDisabled ||
                  confirmed ||
                  pendingRemovalOrderIdsRef.current.has(row.original.order.id)
                }
                onCheckedChange={(checked) =>
                  editableCallbacksRef.current.onUpdatePriority(
                    row.original.order.id,
                    checked ? "urgent" : "normal",
                  )
                }
              />
              <span className="emr-text-micro text-[var(--emr-text-secondary)]">
                {row.original.priority === "urgent" ? "긴급" : "일반"}
              </span>
            </span>
          );
        },
        meta: {
          label: "긴급",
          resize: "none",
        },
      },
      {
        id: "instruction",
        accessorFn: (row) =>
          row.order.instruction ?? orderTypeMeta[row.order.orderType].handoff,
        size: CHART_ORDER_SCROLL_COLUMN_WIDTH_PX,
        minSize: CHART_ORDER_SCROLL_COLUMN_WIDTH_PX,
        enableSorting: false,
        header: "지시사항",
        cell: ({ row }) => {
          const instruction =
            row.original.order.instruction ??
            orderTypeMeta[row.original.order.orderType].handoff;

          return (
            <EmrTableCellText mode="one-line" fullText={instruction}>
              {instruction}
            </EmrTableCellText>
          );
        },
        meta: {
          label: "지시사항",
          resize: "data-column",
          textMode: "one-line",
        },
      },
      ...chartOrderInlineFieldColumns.map(
        (field): ColumnDef<ChartOrderDraftRow, unknown> => ({
          id: `detail-${field.key}`,
          accessorFn: (row) => {
            const definition =
              getClinicalOrderFieldSchema(getChartOrderClinicalType(row), row.detailSchemaVersion)?.fields.find(definition => definition.key === field.key);
            return definition ? getChartOrderFieldValue(row, definition) : null;
          },
          size: getChartOrderColumnSize(`detail-${field.key}`),
          minSize: getChartOrderColumnSize(`detail-${field.key}`),
          enableSorting: false,
          header: field.key === "dose" ? "처방 용량" : field.key === "doseUnit" ? "용량 단위" : field.label,
          cell: ({ row }) => (
            field.key === "wardOrCage" && getChartOrderClinicalType(row.original) === "hospitalization"
              ? <Button size="icon-xs" className="size-[18px] rounded-[var(--clair-radius-atomic-4)] p-[2px] [&_svg:not([class*='size-'])]:size-[14px]" variant="outline" onClick={() => onOpenDetail(row.original.order.id)}>병동·케이지 선택/보기</Button>
              : <ChartOrderInlineFieldCell
              inputCache={actualDispenseInputCache}
          onValidityChange={onCellValidityChange}
              definition={
                getClinicalOrderFieldSchema(getChartOrderClinicalType(row.original), row.original.detailSchemaVersion)?.fields.find(definition => definition.key === field.key)
              }
              onFlushDraft={() => editableCallbacksRef.current.onFlushDraft()}
              onUpdateDetailInput={(orderId, fieldKey, value) =>
                editableCallbacksRef.current.onUpdateDetailInput(
                  orderId,
                  fieldKey,
                  value,
                )
              }
              row={row.original}
              writeDisabled={
                writeDisabled || draftWriteDisabled ||
                pendingRemovalOrderIdsRef.current.has(row.original.order.id)
              }
            />
          ),
          meta: {
            align:
              CLINICAL_ORDER_FIELD_SCHEMAS.dispensing.fields.find(definition => definition.key === field.key)?.valueType === "number"
                ? "right"
                : "left",
            label: field.key === "dose" ? "처방 용량" : field.key === "doseUnit" ? "용량 단위" : field.label,
            resize: "data-column",
            textMode: "one-line",
          },
        }),
      ),
      {
        id: "billingName",
        accessorKey: "billingName",
        size: getChartOrderColumnSize("billingName"),
        minSize: getChartOrderColumnSize("billingName"),
        header: chartOrderSortLabels.billingName,
        sortingFn: (rowA, rowB) =>
          compareChartOrderValues(rowA.original, rowB.original, "billingName"),
        cell: ({ row }) => {
          const confirmed = isChartOrderConfirmedRow(row.original);
          const prebillingEditable = isChartOrderPrebillingEditable(row.original);
          const isSetRow =
            row.original.runtimeRow?.rowType === "set" ||
            row.original.runtimeRow?.rowType === "set_child" ||
            row.original.catalogSearchRow?.rowType === "set" ||
            Boolean(row.original.setPreview);
          if (confirmed && prebillingEditable) {
            return (
              <Input
                key={`${row.original.order.id}-billing-name-${getChartOrderPrebillingVersion(row.original)}-${prebillingSavingOrderIds.has(row.original.order.id)}-${row.original.billingName}`}
                aria-label={`${row.original.order.displayName} 확정 청구서명 수정`}
                className="mr-1.5 h-7 w-full max-w-full min-w-0 flex-1 bg-[var(--emr-surface-panel)] px-2.5 !text-[12px] !leading-4"
                data-row-interactive="true"
                defaultValue={row.original.billingName}
                disabled={
                  writeDisabled ||
                  prebillingSavingOrderIds.has(row.original.order.id)
                }
                onBlur={(event) => {
                  const nextValue = event.currentTarget.value.trim();
                  if (nextValue && nextValue !== row.original.billingName) {
                    editableCallbacksRef.current.onSavePrebillingOverride(
                      row.original.order.id,
                      { billingName: nextValue },
                    );
                  } else {
                    event.currentTarget.value = row.original.billingName;
                  }
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter") event.currentTarget.blur();
                }}
              />
            );
          }
          if (isSetRow || confirmed) {
            return (
              <EmrTableCellText
                mode="one-line"
                fullText={row.original.billingName}
              >
                {row.original.billingName}
              </EmrTableCellText>
            );
          }

          return (
            <Input
              aria-label={`${row.original.order.displayName} 청구서명 수정`}
              data-row-interactive="true"
              disabled={
                writeDisabled || draftWriteDisabled ||
                pendingRemovalOrderIdsRef.current.has(row.original.order.id)
              }
              value={row.original.billingName}
              className="mr-1.5 h-7 w-full max-w-full min-w-0 flex-1 bg-[var(--emr-surface-panel)] px-2.5 !text-[12px] !leading-4"
              data-emr-table-input="true"
              onChange={(event) =>
                editableCallbacksRef.current.onUpdateBillingName(
                  row.original.order.id,
                  event.target.value,
                )
              }
              onKeyDown={(event) => {
                if (event.key === "Enter") event.currentTarget.blur();
              }}
            />
          );
        },
        meta: {
          cellPadding: "none",
          label: chartOrderSortLabels.billingName,
          headerInteraction: "sortable",
          resize: "data-column",
        },
      },
      {
        id: "quantity",
        accessorFn: (row) => getDraftQuantity(row.quantityInput),
        size: getChartOrderColumnSize("quantity"),
        minSize: getChartOrderColumnSize("quantity"),
        header: chartOrderSortLabels.quantity,
        sortingFn: (rowA, rowB) =>
          compareChartOrderValues(rowA.original, rowB.original, "quantity"),
        cell: ({ row }) => {
          const invalidQuantity =
            getDraftQuantity(row.original.quantityInput) === null;
          const prebillingEditable = isChartOrderPrebillingEditable(row.original);
          const quantityEditable =
            !isChartOrderConfirmedRow(row.original) &&
            row.original.runtimeRow?.rowType !== "set" &&
            row.original.runtimeRow?.quantitySource !== "fixed_one" &&
            row.original.catalogSearchRow?.rowType !== "set" &&
            !row.original.setPreview;

          if (prebillingEditable) {
            return (
              <Input
                key={`${row.original.order.id}-billing-quantity-${getChartOrderPrebillingVersion(row.original)}-${prebillingSavingOrderIds.has(row.original.order.id)}-${row.original.quantityInput}`}
                aria-label={`${row.original.order.displayName} 확정 청구 수량 수정`}
                className="ml-2.5 h-7 w-full max-w-none min-w-0 flex-1 bg-[var(--emr-surface-panel)] px-2.5 text-right !text-[12px] !leading-4 tabular-nums"
                data-row-interactive="true"
                data-emr-table-input="true"
                defaultValue={row.original.quantityInput}
                disabled={
                  writeDisabled ||
                  prebillingSavingOrderIds.has(row.original.order.id)
                }
                inputMode="decimal"
                onBlur={(event) => {
                  const billingQuantity = Number(event.currentTarget.value);
                  if (
                    Number.isFinite(billingQuantity) &&
                    billingQuantity > 0 &&
                    billingQuantity !== getDraftQuantity(row.original.quantityInput)
                  ) {
                    editableCallbacksRef.current.onSavePrebillingOverride(
                      row.original.order.id,
                      { billingQuantity },
                    );
                  } else {
                    event.currentTarget.value = row.original.quantityInput;
                  }
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter") event.currentTarget.blur();
                }}
              />
            );
          }

          if (!quantityEditable) {
            return (
              <EmrTableCellText
                mode="one-line"
                className="mr-2.5 text-right tabular-nums"
              >
                {row.original.quantityInput}
              </EmrTableCellText>
            );
          }

          return (
            <Input
              aria-label={`${row.original.order.displayName} 수량 수정`}
              aria-invalid={invalidQuantity}
              data-row-interactive="true"
              disabled={
                writeDisabled || draftWriteDisabled ||
                pendingRemovalOrderIdsRef.current.has(row.original.order.id)
              }
              inputMode="decimal"
              title={
                invalidQuantity ? "수량은 숫자로 입력해 주세요." : undefined
              }
              value={row.original.quantityInput}
              className={cn(
                "ml-2.5 h-7 w-full max-w-none min-w-0 flex-1 bg-[var(--emr-surface-panel)] px-2.5 text-right !text-[12px] !leading-4 tabular-nums",
                invalidQuantity && "border-[var(--emr-status-danger-border)]",
              )}
              data-emr-table-input="true"
              onChange={(event) =>
                editableCallbacksRef.current.onUpdateQuantity(
                  row.original.order.id,
                  event.target.value,
                )
              }
              onKeyDown={(event) => {
                if (event.key === "Enter") event.currentTarget.blur();
              }}
            />
          );
        },
        meta: {
          align: "right",
          cellPadding: "none",
          label: chartOrderSortLabels.quantity,
          headerInteraction: "sortable",
          resize: "data-column",
        },
      },
      {
        id: "unitPrice",
        accessorFn: (row) => row.unitPrice ?? null,
        size: getChartOrderColumnSize("unitPrice"),
        minSize: getChartOrderColumnSize("unitPrice"),
        header: chartOrderSortLabels.unitPrice,
        sortingFn: (rowA, rowB) =>
          compareChartOrderValues(rowA.original, rowB.original, "unitPrice"),
        cell: ({ row }) => (
          row.original.unitPrice !== undefined && row.original.unitPrice !== null ? (
            <EmrTableCellText mode="one-line">
              {`${row.original.unitPrice.toLocaleString("ko-KR")}원`}
            </EmrTableCellText>
          ) : (
            <ChartOrderEmptyValue className="text-right tabular-nums" />
          )
        ),
        meta: {
          align: "right",
          label: chartOrderSortLabels.unitPrice,
          headerInteraction: "sortable",
          resize: "data-column",
        },
      },
      {
        id: "lineTotal",
        accessorFn: (row) => getDraftLineTotal(row) ?? null,
        size: getChartOrderColumnSize("lineTotal"),
        minSize: getChartOrderColumnSize("lineTotal"),
        header: chartOrderSortLabels.lineTotal,
        sortingFn: (rowA, rowB) =>
          compareChartOrderValues(rowA.original, rowB.original, "lineTotal"),
        cell: ({ row }) => (
          getDraftLineTotal(row.original) !== null && getDraftLineTotal(row.original) !== undefined ? (
            <EmrTableCellText mode="one-line">
              {`${getDraftLineTotal(row.original)!.toLocaleString("ko-KR")}원`}
            </EmrTableCellText>
          ) : (
            <ChartOrderEmptyValue className="text-right tabular-nums" />
          )
        ),
        meta: {
          align: "right",
          label: chartOrderSortLabels.lineTotal,
          headerInteraction: "sortable",
          resize: "data-column",
        },
      },
      ...chartOrderLegacyProjectionColumns.filter(column => !["storageMethod", "administration", "chargeAmount"].includes(String(column.id))).map(column => {
        if (!["durationDays", "frequency", "doseBasis"].includes(String(column.id))) return column;
        return { ...column, cell: ({ row }: { row: { original: ChartOrderDraftRow } }) => <ChartOrderInlineFieldCell
          inputCache={actualDispenseInputCache}
          onValidityChange={onCellValidityChange}
          definition={getClinicalOrderFieldSchema(getChartOrderClinicalType(row.original), row.original.detailSchemaVersion)?.fields.find(field => field.key === column.id)}
          row={row.original} writeDisabled={writeDisabled || draftWriteDisabled || pendingRemovalOrderIdsRef.current.has(row.original.order.id)}
          onFlushDraft={() => editableCallbacksRef.current.onFlushDraft()}
          onUpdateDetailInput={(id, key, value) => editableCallbacksRef.current.onUpdateDetailInput(id, key, value)} /> };
      }),
      {
        id: "actualDispenseQuantity",
        accessorFn: getChartOrderActualDispense,
        size: getChartOrderColumnSize("actualDispenseQuantity"),
        minSize: getChartOrderColumnSize("actualDispenseQuantity"),
        enableSorting: false,
        header: "실 조제량",
        cell: ({ row }) => (
          <ChartOrderActualDispenseCell
            inputCache={actualDispenseInputCache}
          onValidityChange={onCellValidityChange}
            disabled={writeDisabled}
            onSave={(actualQuantity, mode, legacyReason) =>
              editableCallbacksRef.current.onSaveActualDispense(
                row.original.order.id,
                actualQuantity,
                mode,
                legacyReason,
              )
            }
            row={row.original}
            saving={actualDispenseSavingOrderIds.has(
              row.original.order.id,
            )}
          />
        ),
        meta: {
          align: "right",
          label: "실 조제량",
          resize: "data-column",
          textMode: "one-line",
        },
      },
      ...chartOrderLegacyProjectionColumns.filter(column => ["storageMethod", "administration", "chargeAmount"].includes(String(column.id))),
      {
        id: "billingReflection",
        accessorFn: getChartOrderBillingReflectionValue,
        size: getChartOrderColumnSize("billingReflection"),
        minSize: getChartOrderColumnSize("billingReflection"),
        enableSorting: false,
        header: "청구반영",
        cell: ({ row }) => {
          const enabled = getChartOrderBillingReflectionValue(row.original);
          if (enabled === null) {
            return <ChartOrderUnknownState label={`${row.original.order.displayName} 청구반영`} />;
          }
          const editable = isChartOrderPrebillingEditable(row.original);
          return (
            <span className="inline-flex w-full items-center justify-center">
              <ChartOrderTableSwitch
                ariaLabel={`${row.original.order.displayName} 청구반영`}
                checked={enabled}
                disabled={
                  writeDisabled ||
                  prebillingSavingOrderIds.has(row.original.order.id)
                }
                readOnly={!editable}
                onCheckedChange={
                  editable
                    ? (billingReflectionEnabled) =>
                        editableCallbacksRef.current.onSavePrebillingOverride(
                          row.original.order.id,
                          { billingReflectionEnabled },
                        )
                    : undefined
                }
              />
            </span>
          );
        },
        meta: {
          align: "center",
          label: "청구반영",
          resize: "data-column",
          textMode: "one-line",
        },
      },
      {
        id: "taxClass",
        accessorFn: getChartOrderTaxValue,
        size: getChartOrderColumnSize("taxClass"),
        minSize: getChartOrderColumnSize("taxClass"),
        enableSorting: false,
        header: "과세",
        cell: ({ row }) => {
          const taxable = getChartOrderTaxValue(row.original);
          if (taxable === null) {
            return <ChartOrderUnknownState label={`${row.original.order.displayName} 과세`} />;
          }
          return (
            <span className="inline-flex w-full items-center justify-center">
              <ChartOrderTableSwitch
                ariaLabel={`${row.original.order.displayName} 과세`}
                checked={taxable}
                disabled={writeDisabled}
                readOnly
              />
            </span>
          );
        },
        meta: {
          align: "center",
          label: "과세",
          resize: "data-column",
          textMode: "one-line",
        },
      },
      {
        id: "adjustmentAmount",
        accessorFn: getChartOrderAdjustmentAmount,
        size: getChartOrderColumnSize("adjustmentAmount"),
        minSize: getChartOrderColumnSize("adjustmentAmount"),
        enableSorting: false,
        header: "할인/할증",
        cell: ({ row }) => {
          const amount = getChartOrderAdjustmentAmount(row.original);
          if (!isChartOrderPrebillingEditable(row.original)) {
            return (
              <EmrTableCellText
                mode="one-line"
                className="text-right tabular-nums"
              >
                {amount.toLocaleString("ko-KR")}원
              </EmrTableCellText>
            );
          }
          const draft = getAdjustmentDraft(row.original);
          return (
            <span className="relative inline-flex w-full min-w-0 flex-1">
              <Input
                aria-label={`${row.original.order.displayName} 할인할증 금액`}
                className="h-7 w-full min-w-0 bg-[var(--emr-surface-panel)] pr-7 pl-2.5 text-right !text-[12px] !leading-4 tabular-nums"
                data-emr-table-input="true"
                data-row-interactive="true"
                disabled={
                  writeDisabled ||
                  prebillingSavingOrderIds.has(row.original.order.id)
                }
                inputMode="numeric"
                value={draft.amountText}
                onChange={(event) =>
                  updateAdjustmentField(
                    row.original,
                    "amount",
                    event.currentTarget.value,
                  )
                }
                onBlur={() => saveAdjustmentField(row.original, "amount")}
                onKeyDown={(event) => {
                  if (event.key === "Enter") event.currentTarget.blur();
                }}
              />
              <span className="pointer-events-none absolute inset-y-0 right-2.5 inline-flex items-center emr-text-metadata">원</span>
            </span>
          );
        },
        meta: {
          align: "right",
          label: "할인/할증",
          resize: "data-column",
          textMode: "one-line",
        },
      },
      {
        id: "adjustmentPercent",
        accessorFn: getChartOrderAdjustmentPercent,
        size: getChartOrderColumnSize("adjustmentPercent"),
        minSize: getChartOrderColumnSize("adjustmentPercent"),
        enableSorting: false,
        header: "%",
        cell: ({ row }) => {
          const percent = getChartOrderAdjustmentPercent(row.original);
          if (!isChartOrderPrebillingEditable(row.original)) {
            return (
              <EmrTableCellText
                mode="one-line"
                className="text-right tabular-nums"
              >
                {percent.toLocaleString("ko-KR", {
                  maximumFractionDigits: 2,
                })}
                %
              </EmrTableCellText>
            );
          }
          const draft = getAdjustmentDraft(row.original);
          return (
            <span className="relative inline-flex w-full min-w-0 flex-1">
              <Input
                aria-label={`${row.original.order.displayName} 할인할증 퍼센트`}
                className="h-7 w-full min-w-0 bg-[var(--emr-surface-panel)] pr-[22px] pl-2.5 text-right !text-[12px] !leading-4 tabular-nums"
                data-emr-table-input="true"
                data-row-interactive="true"
                disabled={
                  writeDisabled ||
                  prebillingSavingOrderIds.has(row.original.order.id)
                }
                inputMode="decimal"
                value={draft.percentText}
                onChange={(event) =>
                  updateAdjustmentField(
                    row.original,
                    "percent",
                    event.currentTarget.value,
                  )
                }
                onBlur={() => saveAdjustmentField(row.original, "percent")}
                onKeyDown={(event) => {
                  if (event.key === "Enter") event.currentTarget.blur();
                }}
              />
              <span className="pointer-events-none absolute inset-y-0 right-2.5 inline-flex items-center emr-text-metadata">%</span>
            </span>
          );
        },
        meta: {
          align: "right",
          label: "%",
          resize: "data-column",
          textMode: "one-line",
        },
      },
      {
        id: "adjustmentReason",
        accessorFn: (row) => {
          const value = getChartOrderBillingOverride(row).adjustmentReason;
          return typeof value === "string" ? value : "";
        },
        size: getChartOrderColumnSize("adjustmentReason"),
        minSize: getChartOrderColumnSize("adjustmentReason"),
        enableSorting: false,
        header: "할인/할증 사유",
        cell: ({ row }) => {
          const draft = getAdjustmentDraft(row.original);
          if (!isChartOrderPrebillingEditable(row.original)) {
            return (
              <EmrTableCellText mode="one-line" fullText={draft.reasonText}>
                {draft.reasonText ? draft.reasonText : <ChartOrderEmptyValue />}
              </EmrTableCellText>
            );
          }
          return (
            <Input
              aria-label={`${row.original.order.displayName} 할인할증 사유`}
              className="h-7 w-full min-w-0 bg-[var(--emr-surface-panel)] px-2.5 !text-[12px] !leading-4"
              data-emr-table-input="true"
              data-row-interactive="true"
              disabled={
                writeDisabled ||
                prebillingSavingOrderIds.has(row.original.order.id)
              }
              value={draft.reasonText}
              onChange={(event) => {
                const value = event.currentTarget.value;
                updateAdjustmentDraft(row.original, (current) => ({
                  ...current,
                  reasonText: value,
                  reasonDirty: true,
                }));
              }}
              onBlur={() => saveAdjustmentReason(row.original)}
              onKeyDown={(event) => {
                if (event.key === "Enter") event.currentTarget.blur();
              }}
            />
          );
        },
        meta: {
          label: "할인/할증 사유",
          resize: "data-column",
          textMode: "one-line",
        },
      },
      {
        id: "assignee",
        accessorFn: (row) =>
          getChartOrderAssignee(
            row,
            intendedAssigneeOptionsByOrderId[row.order.id] ?? [],
          )?.name ?? "",
        size: getChartOrderColumnSize("assignee"),
        minSize: getChartOrderColumnSize("assignee"),
        enableSorting: false,
        header: "업무 담당",
        cell: ({ row }) => {
          const orderId = row.original.order.id;
          if (row.original.runtimeRow?.rowType === "set") {
            const children = rows.filter((candidate) =>
              candidate.runtimeRow?.parentOrderId === orderId && candidate.order.status !== "cancelled",
            );
            if (!children.length || children.some((child) =>
              !["dispensing", "treatment"].includes(getChartOrderDestinationModule(child) ?? ""),
            )) return <ChartOrderEmptyValue fullText="담당자 데이터 없음" />;
          }
          const options = intendedAssigneeOptionsByOrderId[orderId] ?? [];
          const setParent = rows.find((candidate) =>
            candidate.order.id === row.original.runtimeRow?.parentOrderId && candidate.runtimeRow?.rowType === "set",
          );
          const parentChildren = setParent ? rows.filter((candidate) =>
            candidate.runtimeRow?.parentOrderId === setParent.order.id && candidate.order.status !== "cancelled",
          ) : [];
          const inheritedOwner = setParent && parentChildren.length
            && parentChildren.every((child) => ["dispensing", "treatment"].includes(getChartOrderDestinationModule(child) ?? ""))
            && !isChartOrderConfirmedRow(row.original);
          const assignee = inheritedOwner
            ? getChartOrderAssignee(setParent, intendedAssigneeOptionsByOrderId[setParent.order.id] ?? [])
            : getChartOrderAssignee(row.original, options);
          if (inheritedOwner && assignee) return <EmrAssigneeIdentity name={assignee.id ? assignee.name : null} label="업무 담당" />;
          if (!assignee) return <ChartOrderEmptyValue fullText="담당자 데이터 없음" />;
          const confirmed = isChartOrderConfirmedRow(row.original);
          if (!confirmed) {
            const loadingAssignees =
              intendedAssigneeLoadingOrderIds.has(orderId);
            const savingAssignee = intendedAssigneeSavingOrderIds.has(orderId);
            const persisted = Boolean(row.original.runtimeRow);
            return (
              <EmrAssigneeCell
                name={assignee.id ? assignee.name : null}
                label={`${row.original.order.displayName} 담당자`}
                options={options}
                currentUserId={assignee.id}
                actorUserId={actorUserId}
                allowUnassigned
                loading={loadingAssignees}
                pending={savingAssignee}
                disabled={writeDisabled || !persisted}
                disabledReason={persisted ? undefined : "오더 저장 후 지정할 수 있습니다."}
                onOpenChange={(open) => {
                  if (open && persisted) {
                    editableCallbacksRef.current.onLoadIntendedAssignees(orderId);
                  }
                }}
                onSelect={(nextAssignee) => {
                  editableCallbacksRef.current.onSaveIntendedAssignee(orderId, nextAssignee);
                }}
              />
            );
          }
          return (
            <EmrAssigneeIdentity label="업무 담당" name={assignee.id ? assignee.name : null} />
          );
        },
        meta: {
          label: "업무 담당",
          resize: "data-column",
          textMode: "one-line",
        },
      },
      {
        id: "requestedBy",
        accessorFn: (row) =>
          resolveChartOrderRequester(row.runtimeRow, row.order.requestedByUserId, getChartStaffName).name,
        size: getChartOrderColumnSize("requestedBy"),
        minSize: getChartOrderColumnSize("requestedBy"),
        enableResizing: false,
        header: chartOrderSortLabels.requestedBy,
        sortingFn: (rowA, rowB) =>
          compareChartOrderValues(rowA.original, rowB.original, "requestedBy"),
        cell: ({ row }) => {
          const requestedBy =
            resolveChartOrderRequester(row.original.runtimeRow, row.original.order.requestedByUserId, getChartStaffName).name;

          return (
            <EmrAssigneeIdentity label="요청 수의사" name={requestedBy} />
          );
        },
        meta: {
          label: chartOrderSortLabels.requestedBy,
          headerInteraction: "sortable",
        },
      },
      ];
    },
    [
      rows,
      collapsedSetOrderIds,
      actualDispenseInputCache,
      onCellValidityChange,
      actualDispenseSavingOrderIds,
      adjustmentDrafts,
      onOpenDetail,
      intendedAssigneeLoadingOrderIds,
      intendedAssigneeOptionsByOrderId,
      intendedAssigneeSavingOrderIds,
      actorUserId,
      prebillingSavingOrderIds,
      orderTableMaxSize,
      repeatedOrderTimeLabels,
      writeDisabled,
      draftWriteDisabled,
    ],
  );
  // The renderers above close over row data and saving state, so `columns` is
  // rebuilt whenever those change. React treats a rebuilt renderer as a new
  // component and remounts every cell: the focused input is lost and the whole
  // table repeats its mount work. Give the table one renderer identity per
  // column and call the latest definition through it.
  const latestColumnsRef = useRef(columns);
  latestColumnsRef.current = columns;
  const columnCount = columns.length;
  const stableColumnRenderers = useMemo(
    () =>
      Array.from({ length: columnCount }, (_, index) => ({
        cell: (context: CellContext<ChartOrderDraftRow, unknown>) => {
          const cell = latestColumnsRef.current[index]?.cell;
          return typeof cell === "function" ? cell(context) : cell;
        },
        header: (context: HeaderContext<ChartOrderDraftRow, unknown>) => {
          const header = latestColumnsRef.current[index]?.header;
          return typeof header === "function" ? header(context) : header;
        },
      })),
    [columnCount],
  );
  const tableColumns = useMemo(
    () =>
      columns.map((column, index) => ({
        ...column,
        ...(typeof column.cell === "function"
          ? { cell: stableColumnRenderers[index].cell }
          : null),
        ...(typeof column.header === "function"
          ? { header: stableColumnRenderers[index].header }
          : null),
      })) as ColumnDef<ChartOrderDraftRow, unknown>[],
    [columns, stableColumnRenderers],
  );
  // TanStack Table owns the controller lifecycle; React Compiler cannot safely memoize it.
  // eslint-disable-next-line react-hooks/incompatible-library
  const table = useReactTable({
    // No pagination here. The default reset writes table state after every
    // data change and renders the whole table a second time.
    autoResetPageIndex: false,
    columns: tableColumns,
    data: displayedRows,
    enableColumnPinning: true,
    columnResizeMode: "onChange",
    enableColumnResizing: true,
    enableRowSelection: (row) =>
      !writeDisabled &&
      !pendingRemovalOrderIds.has(row.original.order.id) &&
      isChartOrderTopLevelRow(row.original),
    getCoreRowModel: getCoreRowModel(),
    getRowId: (row) => row.order.id,
    manualSorting: true,
      onColumnSizingChange: handleColumnSizingChange,
    onRowSelectionChange: handleRowSelectionChange,
    onSortingChange: handleSortingChange,
    state: {
      columnOrder: chartOrderColumnOrder,
      columnPinning: orderTablePinned ? chartOrderColumnPinning : { left: [], right: [] },
      columnSizing,
      columnVisibility: chartOrderColumnVisibility,
      rowSelection,
      sorting,
    },
  });


  return (
    <ChartOrderWorkStatusMenuContext.Provider value={getWorkStatusMenu}>
    <div
      data-slot="chart-order-table-surface"
      onPointerDownCapture={(event) => {
        if ((event.target as HTMLElement).closest('[role="checkbox"]')) {
          holdCheckboxPointer(event.pointerId);
        }
      }}
      onFocusCapture={(event) => {
        const target = event.target as HTMLElement;
        if (target.matches('input:not([type="checkbox"]), textarea, select, [contenteditable="true"], [role="combobox"]')) {
          setSortHold(current => current ?? { ids: sortedRows.map(row => row.order.id), source: "inline" });
        }
      }}
      onClickCapture={(event) => {
        // Let a clicked row action fire before releasing the edited row position.
        if ((event.target as HTMLElement).closest('button:not([role="combobox"]), [role="checkbox"]')) {
          releaseInlineSortHold();
        }
      }}
      onKeyDownCapture={(event) => {
        if ((event.target as HTMLElement).closest('[role="checkbox"]') &&
          (event.key === "Tab" || event.key === "Escape")) {
          releaseInlineSortHold();
        }
      }}
      onBlurCapture={(event) => {
        const next = event.relatedTarget as HTMLElement | null;
        if ((event.target as HTMLElement).closest('[role="checkbox"]')) {
          releaseInlineSortHold();
          return;
        }
        if (next?.closest('[role="listbox"], [role="dialog"], [data-slot="popover-content"]')) return;
        if (next && event.currentTarget.contains(next) && next.closest('button, [role="checkbox"]')) return;
        if (next && event.currentTarget.contains(next) && next.matches('input:not([type="checkbox"]), textarea, select, [contenteditable="true"], [role="combobox"]')) return;
        setSortHold(current => current?.source === "inline" ? null : current);
      }}
      className="h-full overflow-hidden bg-[var(--emr-surface-panel)]"
    >
      <div
        ref={quickAddSurfaceRef}
        className={cn(
          "relative h-full min-h-0 min-w-0",
          orderScrollStyles.surface,
          orderScrollStyles.scrollbarRevealRoot,
        )}
      >
        <div className="flex h-full min-h-0">
        <EmrDataTable
          aria-label="처방/오더 테이블"
          className="!w-auto bg-[var(--emr-surface-panel)] [&_[data-column-id=select]_.emr-table-cell-content]:!ms-2 [&_[data-column-id=select]_.emr-table-cell-content]:!me-0"
          columnGap={8}
          density={density}
          growLastColumn={false}
          leadingInset={0}
          trailingSpace={110}
          initialLoading={loading && rows.length === 0}
          overscrollAxes="horizontal"
          renderAfterRows={({ visibleColumnCount }) =>
            loading && rows.length > 0 ? (
              <TableRow className="border-[var(--emr-border-default)] bg-[var(--emr-surface-muted)] hover:bg-[var(--emr-surface-muted)]">
                <TableCell colSpan={visibleColumnCount} className="h-16">
                  <ChartPanelPendingState
                    title="오더 정보를 불러오는 중"
                    description="이전 차트 오더와 청구 후보 상태를 확인하고 있습니다."
                    className="justify-center"
                  />
                </TableCell>
              </TableRow>
            ) : quickAddClearance > 0 ? (
              <TableRow aria-hidden="true" data-testid="chart-order-quick-add-clearance" className="border-0">
                <TableCell colSpan={visibleColumnCount} style={{ height: quickAddClearance, padding: 0, border: 0 }} />
              </TableRow>
            ) : null
          }
          skeletonRowCount={5}
          table={table}
          viewportMode="fill"
          getRowState={(row) =>
            writeDisabled || pendingRemovalOrderIds.has(row.original.order.id) ? "disabled" : "normal"
          }
          getRowOverlayAriaLabel={(row) =>
            `${row.original.order.displayName} 행 작업`
          }
          rowOverlayWidth={126}
          renderRowOverlay={({ row }) => {
            const orderRow = row.original;
            const { order } = orderRow;
            const pendingRemoval = pendingRemovalOrderIds.has(order.id);
            const confirmed = isChartOrderConfirmedRow(orderRow);
            const setChild = orderRow.runtimeRow?.rowType === "set_child";
            const setParent = orderRow.runtimeRow?.rowType === "set";
            const included = isChartOrderSetChildIncluded(orderRow);
            const primaryEditAction = getPrimaryEditAction(orderRow);
            const repeatRequestAvailable = canRepeatRequest(orderRow);

            if (!confirmed) {
              if (pendingRemoval) return null;
              const confirmationReason = setChild
                ? "세트 자식은 세트 단위로 확정해 주세요."
                : writeDisabled
                  ? "오더 수정 권한이 없습니다."
                  : draftWriteDisabled
                    ? "저장이 끝난 뒤 확정할 수 있습니다."
                    : confirmationDisabled
                      ? "삭제 저장 또는 충돌 해결 후 확정할 수 있습니다."
                      : invalidOrderIds.has(order.id)
                        ? "확정에 필요한 수량과 세부값을 입력해 주세요."
                        : undefined;
              const deletionReason = setChild
                ? "세트 자식은 세트 구성에서 제외해 주세요."
                : writeDisabled
                  ? "오더 수정 권한이 없습니다."
                  : draftWriteDisabled
                    ? "저장이 끝난 뒤 삭제할 수 있습니다."
                    : undefined;
              return (
                <>
                  <ChartOrderRowAction label="확정" reason={confirmationReason}>
                    <EmrIconButton
                      aria-label={`${order.displayName} 확정`}
                      className={CHART_ORDER_ROW_ACTION_CLASS_NAME}
                      disabled={Boolean(confirmationReason)}
                      iconSize="md"
                      onClick={(event) => onConfirmOrder(order.id, event.currentTarget)}
                      type="button"
                    >
                      <CdsActionsCheckIcon aria-hidden="true" />
                    </EmrIconButton>
                  </ChartOrderRowAction>
                  <ChartOrderRowAction label="후보 삭제" reason={deletionReason}>
                    <EmrIconButton
                      aria-label={`${order.displayName} 후보 삭제`}
                      className={cn(CHART_ORDER_ROW_ACTION_CLASS_NAME, "text-destructive hover:text-destructive")}
                      disabled={Boolean(deletionReason)}
                      iconSize="md"
                      onClick={() => onDeleteOrder(order.id)}
                      type="button"
                    >
                      <CdsActionsTrash2Icon aria-hidden="true" />
                    </EmrIconButton>
                  </ChartOrderRowAction>
                  <EmrRowActionMenu
                    ariaLabel={`${order.displayName} 더보기`}
                    density="compact"
                    items={[
                      ...(setParent ? [{ key: "common-instruction", label: "공통 지시", disabled: writeDisabled || draftWriteDisabled,
                        onSelect: () => onEditDraftInstruction(order.id) }] : []),
                      ...(setChild
                        ? [
                            {
                              key: "set-membership",
                              label: included ? "세트에서 제외" : "세트에 포함",
                              disabled: writeDisabled || draftWriteDisabled,
                              onSelect: () => onToggleSetChild(order.id),
                            },
                          ]
                        : []),
                      {
                        key: "detail",
                        label: setParent ? "세트 상세" : "오더 상세·수정",
                        onSelect: () => openDetail(order.id),
                      },
                    ]}
                    testId={`chart-order-more-${order.id}`}
                    tooltip="더보기"
                    triggerClassName={CHART_ORDER_ROW_MENU_TRIGGER_CLASS_NAME}
                  />
                </>
              );
            }

            const usesConfirmedEditor = supportsConfirmedOrderEdit(getChartOrderClinicalType(orderRow)) &&
              (["dispensing", "treatment"].includes(getChartOrderClinicalType(orderRow)) || latestTaskByOrderId.get(order.id)?.status !== "returned");
            const editReason = chartCompleted
              ? "완료된 차트는 수정할 수 없습니다."
              : setChild && !supportsConfirmedOrderEdit(getChartOrderClinicalType(orderRow))
              ? "세트 자식은 개별 수정할 수 없습니다."
              : setParent
                ? "세트 오더는 더보기에서 재요청할 수 있습니다."
                : writeDisabled && !usesConfirmedEditor
                  ? "오더 수정 권한이 없습니다."
                  : !primaryEditAction
                    ? "현재 상태에서는 수정할 수 없습니다."
                    : undefined;
            return (
              <>
                <ChartOrderRowAction label="수정" reason={editReason}>
                  <EmrIconButton
                    aria-label={`${order.displayName} 수정`}
                    className={CHART_ORDER_ROW_ACTION_CLASS_NAME}
                    disabled={Boolean(editReason)}
                    iconSize="md"
                    onClick={() =>
                      primaryEditAction &&
                      onOpenMutation(order.id, usesConfirmedEditor ? "edit" : primaryEditAction)
                    }
                    type="button"
                  >
                    <CdsContentEdit2Icon aria-hidden="true" />
                  </EmrIconButton>
                </ChartOrderRowAction>
                <EmrRowActionMenu
                  ariaLabel={`${order.displayName} 더보기`}
                  density="compact"
                  items={[
                    {
                      key: "detail",
                      label: setParent ? "세트 상세" : "오더 상세",
                      onSelect: () => openDetail(order.id),
                    },
                    ...(instructionOrderIds.has(order.id) ? [{
                      key: "instruction", label: "지시서·완료",
                      onSelect: () => onOpenInstruction(order.id),
                    }] : []),
                    {
                      key: "history",
                      label: "이력",
                      onSelect: () => onOpenHistory(order.id),
                    },
                    {
                      key: "priority",
                      label: "긴급 변경",
                      disabled: writeDisabled || setParent || setChild,
                      onSelect: () =>
                        onOpenMutation(order.id, "priority_change"),
                    },
                    {
                      key: "re-request",
                      label: "재요청",
                      disabled:
                        writeDisabled || setChild || !repeatRequestAvailable,
                      onSelect: () => onOpenMutation(order.id, "re_request"),
                    },
                    ...(!blockedCancellationOrderIds.has(order.id)
                      ? [{
                          key: "cancel",
                          label: "취소",
                          disabled: writeDisabled || setChild,
                          onSelect: () => onOpenMutation(order.id, "cancel"),
                          variant: "destructive" as const,
                        }]
                      : []),
                  ]}
                  testId={`chart-order-more-${order.id}`}
                  tooltip="더보기"
                  triggerClassName={CHART_ORDER_ROW_MENU_TRIGGER_CLASS_NAME}
                />
              </>
            );
          }}
          renderSelectionActionBar={({ selectedRows: selected }) => {
            if (selectionActionsHidden) return null;
            const selectedOriginalRows = selected.map((row) => row.original);
            const selectedDraftRows = selectedOriginalRows.filter(
              (row) => !isChartOrderConfirmedRow(row),
            );
            const selectedConfirmedRows = selectedOriginalRows.filter(
              isChartOrderConfirmedRow,
            );
            const hasMixedSelection =
              selectedDraftRows.length > 0 && selectedConfirmedRows.length > 0;
            const selectedBillingRows = selectedConfirmedRows.filter(
              (row) =>
                row.billingCandidateStatus === "candidate_created" &&
                getChartOrderScopedChargeAmount(row) > 0,
            );
            return (
              <>
                <div className="inline-flex h-7 shrink-0 items-center px-2 py-1.5 text-xs font-medium whitespace-nowrap">
                  {selectedOriginalRows.length}개 오더 선택
                </div>
                <div
                  aria-hidden="true"
                  className="h-6 w-px shrink-0 bg-[var(--emr-border-default)]"
                />
                {selectedDraftRows.length > 0 ? (
                  <Button
                    disabled={
                      confirmationDisabled ||
                      writeDisabled ||
                      selectedDraftRows.some((selectedRow) =>
                        invalidOrderIds.has(selectedRow.order.id),
                      )
                    }
                    size="default"
                    variant={hasMixedSelection ? "outline" : "default"}
                    onClick={(event) => onConfirmSelected(event.currentTarget)}
                  >
                    {selectedDraftRows.length}개 Order 확정
                  </Button>
                ) : null}
                {selectedConfirmedRows.length > 0 ? (
                  <>
                    {selectedBillingRows.length > 0 ? (
                      <Button
                        disabled={writeDisabled}
                        variant={hasMixedSelection ? "outline" : "default"}
                        size="default"
                        onClick={() =>
                          onRequestBilling(
                            selectedBillingRows.map(
                              (selectedRow) => selectedRow.order.id,
                            ),
                          )
                        }
                      >
                        {selectedBillingRows.length}개 Order 수납 청구
                      </Button>
                    ) : null}
                    {!hasMixedSelection ? (
                      <>
                        <ChartOrderDisabledAction reason={selectedConfirmedRows.length !== 1 ? "한 번에 한 오더를 선택해 주세요." : undefined}>
                          <Button variant="outline" disabled={chartCompleted || selectedConfirmedRows.length !== 1 || !supportsConfirmedOrderEdit(getChartOrderClinicalType(selectedConfirmedRows[0])) || selectedConfirmedRows[0]?.runtimeRow?.rowType === "set"}
                            onClick={() => onOpenMutation(selectedConfirmedRows[0].order.id, "edit")}>수정</Button>
                        </ChartOrderDisabledAction>
                        <Button
                          size="default"
                          variant="outline"
                          disabled={writeDisabled}
                          onClick={() =>
                            onOpenBulkMutation(
                              "re_request",
                              selectedConfirmedRows.map(
                                (selectedRow) => selectedRow.order.id,
                              ),
                            )
                          }
                        >
                          재요청
                        </Button>
                        <Button
                          size="default"
                          variant="destructive"
                          disabled={writeDisabled}
                          onClick={() =>
                            onOpenBulkMutation(
                              "priority_change",
                              selectedConfirmedRows.map(
                                (selectedRow) => selectedRow.order.id,
                              ),
                            )
                          }
                        >
                          긴급
                        </Button>
                      </>
                    ) : null}
                  </>
                ) : (
                  selectedDraftRows.length > 0 ? (
                    <Button
                      size="default"
                      variant="destructive"
                      disabled={writeDisabled}
                      onClick={() =>
                        onDeleteSelected(
                          selectedDraftRows.map(
                            (selectedRow) => selectedRow.order.id,
                          ),
                        )
                      }
                    >
                      삭제
                    </Button>
                  ) : null
                )}
                <Button
                  size="default"
                  variant="ghost"
                  onClick={() => onSelectionChange(new Set())}
                >
                  선택 해제
                </Button>
              </>
            );
          }}
          getRowProps={(row) => ({
            "data-order-confirmation": getChartOrderConfirmationState(row.original, invalidOrderIds),
            className: cn(
              "text-[var(--emr-text-secondary)]",
              row.original.runtimeRow?.rowType === "set_child" &&
                row.original.runtimeRow.parentOrderId &&
                {
                  enter: orderScrollStyles.setChildEnter,
                  exit: orderScrollStyles.setChildExit,
                }[setChildMotionByParentId[row.original.runtimeRow.parentOrderId] ?? ""],
            ),
            style: row.original.order.id === highlightedOrderId && !invalidOrderIds.has(row.original.order.id)
              ? orderNavigationHighlightStyle
              : undefined,
            "data-dirty": isChartOrderDraftRowDirty(row.original)
              ? "true"
              : undefined,
            "data-pending-removal": pendingRemovalOrderIds.has(
              row.original.order.id,
            )
              ? "true"
              : undefined,
            "data-testid": `chart-order-row-${row.original.order.id}`,
          })}
        />
        {!loading && !rows.length ? (
          <EmrTableFeedbackSurface
            className={cn("absolute inset-x-0 bottom-0 z-20 overflow-auto", panelFeedbackStyles.viewport)}
            data-testid="chart-order-empty-body"
            style={{ top: tableHeaderHeight }}
          >
            <EmrEmptyState
              description={
                hasAnyRows
                  ? "분류나 필터를 바꾸면 오더가 다시 보입니다."
                  : maximized && !(writeDisabled || draftWriteDisabled)
                    ? "오더를 추가해 주세요."
                    : undefined
              }
              icon={hasAnyRows || maximized ? undefined : false}
              size={maximized ? "xl" : undefined}
              kind={hasAnyRows ? "no-filter-results" : "no-data"}
              primaryAction={
                hasAnyRows ? undefined : (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={writeDisabled || draftWriteDisabled}
                    onClick={onAddOrder}
                  >
                    <CdsActionsPlusIcon aria-hidden="true" className="size-4" />
                    오더 추가
                  </Button>
                )
              }
              priority={hasAnyRows ? "local-recovery" : "supporting"}
              surface="table"
              testId="chart-order-empty-state"
              title={
                hasAnyRows ? "표시할 오더가 없습니다" : "등록된 오더가 없습니다"
              }
            />
          </EmrTableFeedbackSurface>
        ) : null}
        </div>
        <div ref={quickAddDockRef} hidden aria-hidden="true" data-testid="chart-order-quick-add-dock"
          className="pointer-events-none absolute inset-x-0 z-[25] border-[var(--emr-border-default)] bg-[var(--emr-surface-panel)] data-[placement=dock]:border-t data-[placement=inline]:border-b" />
        {showQuickAdd ? (
          <div
            ref={quickAddComposerRef}
            data-testid="chart-order-quick-add"
            className="absolute z-30"
          >
            {quickAdd}
          </div>
        ) : null}
      </div>
    </div>
    </ChartOrderWorkStatusMenuContext.Provider>
  );
}

function ChartOrderFieldControl({
  definition,
  disabled,
  medicationOrders,
  onChange,
  orderName,
  value,
  unitOptions,
}: {
  definition: ClinicalOrderFieldDefinition;
  disabled: boolean;
  medicationOrders?: Array<{ id: string; name: string }>;
  onChange: (value: unknown | undefined) => void;
  orderName: string;
  value: unknown;
  unitOptions?: string[];
}) {
  const options = unitOptions ?? definition.options;
  const selectedValue = unitOptions !== undefined && typeof value === "string" ? canonicalDispensingUnit(value) : value;
  const unsupportedUnit = unitOptions !== undefined && typeof selectedValue === "string" && selectedValue !== "" && !options.includes(selectedValue);
  const ariaLabel = `${orderName} ${definition.label}`;
  if (definition.key === "responsibleClinicianId") {
    const clinicianId = typeof value === "string" ? value.trim() : "";
    return (
      <div className="space-y-1">
        <Input
          aria-label={ariaLabel}
          disabled={disabled}
          readOnly
          value={clinicianId}
          placeholder="담당 수의사 미배정"
        />
        <p className="emr-text-metadata text-[var(--emr-text-secondary)]">
          {clinicianId
            ? "진료 담당 수의사에서 자동 결정됩니다."
            : "진료 담당 수의사가 미배정되어 있습니다. 접수에서 지정한 뒤 다시 불러와 주세요."}
        </p>
      </div>
    );
  }
  if (definition.key === "linkedMedicationOrderId" && medicationOrders) {
    const selected = typeof value === "string" && value ? value : null;
    return <Select disabled={disabled} value={selected} onValueChange={next => onChange(next === "__clear__" ? undefined : next)}>
      <SelectTrigger aria-label={ariaLabel}><SelectValue placeholder="같은 진료의 약품 오더 선택" /></SelectTrigger>
      <SelectContent><SelectItem value="__clear__">연결 해제</SelectItem>
        {selected && !medicationOrders.some(order => order.id === selected) ? <SelectItem value={selected} disabled>현재 선택할 수 없는 오더 · {selected}</SelectItem> : null}
        {medicationOrders.map(order => <SelectItem key={order.id} value={order.id}>{order.name} · {order.id.slice(-8)}</SelectItem>)}
      </SelectContent>
    </Select>;
  }
  if (definition.control === "switch") {
    if (typeof value !== "boolean") return (
      <Select disabled={disabled} value={null} onValueChange={(next) => onChange(next === null ? undefined : next === "true")}>
        <SelectTrigger aria-label={ariaLabel}><SelectValue placeholder="미설정" /></SelectTrigger>
        <SelectContent><SelectItem value="true">예</SelectItem><SelectItem value="false">아니오</SelectItem></SelectContent>
      </Select>
    );
    return (
      <span className="inline-flex min-h-9 items-center gap-2">
        <Switch
          aria-label={ariaLabel}
          checked={value === true}
          disabled={disabled}
          onCheckedChange={onChange}
        />
        <span className="emr-text-metadata text-[var(--emr-text-secondary)]">
          {value === true ? "예" : "아니오"}
        </span>
      </span>
    );
  }
  if (definition.control === "select" && (options.length > 0 || unitOptions !== undefined)) {
    return (
      <Select
        disabled={disabled || options.length === 0}
        value={typeof selectedValue === "string" && selectedValue ? selectedValue : null}
        onValueChange={onChange}
      >
        <SelectTrigger aria-label={ariaLabel} className="w-full"
          aria-invalid={unsupportedUnit || undefined}
          title={unitOptions !== undefined && (options.length === 0 || unsupportedUnit)
            ? "이 약품의 계산 설정에서 사용할 수 있는 단위를 확인해 주세요. 기존 값은 유지됩니다." : undefined}>
          <SelectValue placeholder={unitOptions !== undefined ? "단위 설정 필요" : "선택"}>
            {typeof value === "string" && value ? getChartOrderFieldOptionLabel(definition.key, value) : undefined}
          </SelectValue>
        </SelectTrigger>
        <SelectContent>
          <SelectGroup>
            {unsupportedUnit ? <SelectItem value={String(value)} disabled>
              {getChartOrderFieldOptionLabel(definition.key, String(value))} (사용 불가)
            </SelectItem> : null}
            {options.map((option) => (
              <SelectItem key={option} value={option}>
                {getChartOrderFieldOptionLabel(definition.key, option)}
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
    );
  }
  if (definition.control === "textarea" || definition.control === "schedule") {
    return (
      <Textarea
        aria-label={ariaLabel}
        disabled={disabled}
        maxLength={definition.validation.maxLength}
        rows={4}
        value={typeof value === "string" ? value : ""}
        onChange={(event) => onChange(event.target.value)}
      />
    );
  }
  if (
    definition.valueType === "attachment_array" ||
    definition.valueType === "string_array"
  ) {
    return (
      <Input
        aria-label={ariaLabel}
        disabled={disabled}
        placeholder="참조를 쉼표로 구분"
        value={Array.isArray(value) ? value.join(", ") : ""}
        onChange={(event) =>
          onChange(
            event.target.value
              .split(",")
              .map((entry) => entry.trim())
              .filter(Boolean),
          )
        }
      />
    );
  }
  const stringValue =
    typeof value === "string" || typeof value === "number" ? String(value) : "";
  return (
    <Input
      aria-label={ariaLabel}
      disabled={disabled}
      inputMode={definition.valueType === "number" ? "decimal" : undefined}
      max={definition.validation.max}
      maxLength={definition.validation.maxLength}
      min={definition.validation.min}
      step={
        definition.valueType === "number"
          ? definition.validation.precision === 0
            ? 1
            : "any"
          : undefined
      }
      type={definition.valueType === "number" ? "number" : "text"}
      value={stringValue}
      onChange={(event) => {
        const nextValue = event.target.value;
        onChange(
          definition.valueType === "number"
            ? nextValue === ""
              ? undefined
              : Number(nextValue)
            : nextValue,
        );
      }}
    />
  );
}

function getChartOrderInputIssues(row: ChartOrderDraftRow) {
  if (isChartOrderConfirmedRow(row) || row.runtimeRow?.rowType === "set") return [];
  const type = getChartOrderClinicalType(row);
  const schema = getClinicalOrderFieldSchema(type, row.detailSchemaVersion);
  const validation = validateClinicalOrderDetailInputs({ clinicalOrderType: type,
    schemaVersion: row.detailSchemaVersion, detailInputs: row.detailInputs, requireComplete: true });
  const issues = validation.valid ? [] : Object.entries(validation.fieldErrors).map(([key, code]) => ({
    key, label: schema?.fields.find(field => field.key === key)?.label ?? "오더 설정",
    message: code === "required" ? "값을 입력하거나 선택해 주세요." : "입력값과 선택 가능한 옵션을 확인해 주세요.",
  }));
  if (getDraftQuantity(row.quantityInput) === null) issues.unshift({ key: "quantity", label: "수량", message: "테이블의 수량을 올바르게 입력해 주세요." });
  if (!isChartOrderActualDispenseConfirmationValid(row)) issues.push({ key: "actualDispense", label: "조제 수량", message: "테이블에서 실제 조제 수량과 변경 사유를 확인해 주세요." });
  return issues;
}

function ChartOrderDetailSheet({
  medicationOrders,
  workspaceId,
  onBeforeProfileSelect,
  onProfileSelected,
  onFlushDraft,
  onOpenChange,
  onUpdateDetailInput,
  onUpdatePriority,
  open,
  row,
  writeDisabled,
}: {
  medicationOrders: Array<{ id: string; name: string }>;
  workspaceId: string;
  onBeforeProfileSelect: () => Promise<boolean>;
  onProfileSelected: () => void;
  onFlushDraft: () => void;
  onOpenChange: (open: boolean) => void;
  onUpdateDetailInput: (
    orderId: string,
    fieldKey: string,
    value: unknown | undefined,
  ) => void;
  onUpdatePriority: (
    orderId: string,
    priority: ClinicalOrderPriority,
  ) => void;
  open: boolean;
  row?: ChartOrderDraftRow;
  writeDisabled: boolean;
}) {
  if (!row) return null;
  const confirmed = isChartOrderConfirmedRow(row);
  const clinicalOrderType = getChartOrderClinicalType(row);
  const contract = getClinicalOrderFieldSchema(clinicalOrderType, row.detailSchemaVersion);
  if (!contract) return null;
  const orderFields = contract.fields;
  const setParent = row.runtimeRow?.rowType === "set";
  const setChild = row.runtimeRow?.rowType === "set_child";
  const inputIssues = getChartOrderInputIssues(row);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full sm:max-w-xl">
        <SheetHeader className="border-b border-[var(--emr-border-default)] pr-12">
          <SheetTitle>{row.order.displayName} 상세</SheetTitle>
          <SheetDescription>
            {setParent
              ? "세트 구성과 snapshot"
              : `${contract.label} 임상 입력과 master snapshot`}
          </SheetDescription>
        </SheetHeader>
        <ScrollArea className="min-h-0 flex-1 px-4">
          <div className="grid gap-4 py-4">
            {inputIssues.length > 0 ? <div role="status" className="rounded-lg border border-[var(--emr-status-warning-border)] bg-[var(--emr-status-warning-bg)] p-3 text-sm text-[var(--emr-status-warning-text)]">
              <p className="font-medium">확정 전에 다음 항목을 확인해 주세요.</p>
              <ul className="mt-2 grid gap-1">
                {inputIssues.map(issue => <li key={issue.key}>{issue.label}: {issue.message}</li>)}
              </ul>
            </div> : null}
            <div className="grid grid-cols-2 gap-2 rounded-[var(--emr-radius-control)] border border-[var(--emr-border-default)] bg-[var(--emr-surface-muted)] p-3 emr-text-metadata">
              <span>상태</span>
              <strong>{confirmed ? "확정 snapshot" : "공유 Draft"}</strong>
              <span>분류</span>
              <strong>{setParent ? "Order 세트" : contract.label}</strong>
              <span>실행</span>
              <strong>
                {row.runtimeRow?.executionMode ??
                  getChartOrderCanonicalDefaults(row.order).executionMode}
              </strong>
              <span>Revision</span>
              <strong>{row.runtimeRow?.revisionNo ?? 0}</strong>
              <span>그룹</span>
              <strong>{row.groupTitle}</strong>
            </div>
            {row.order.instruction ? (
              <div className="grid gap-1 rounded-[var(--emr-radius-control)] border border-[var(--emr-border-default)] p-3">
                <strong className="text-sm">지시/메모</strong>
                <p className="text-sm text-[var(--emr-text-secondary)]">
                  {row.order.instruction}
                </p>
              </div>
            ) : null}
            {setParent ? (
              <div className="grid gap-2">
                <h3 className="text-sm font-semibold">세트 구성</h3>
                {(row.setPreview?.items ?? []).map((item) => (
                  <div
                    key={item.revisionItemId}
                    className="flex items-center justify-between gap-3 rounded-lg border border-[var(--emr-border-default)] px-3 py-2 emr-text-metadata"
                  >
                    <span className="min-w-0 truncate">
                      {getChartOrderSetPreviewItemDisplayName(item)}
                    </span>
                    <span className="shrink-0">
                      {item.selected ? "포함" : "제외"} · {item.quantity}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <label className="flex min-h-10 items-center justify-between gap-3 rounded-lg border border-[var(--emr-border-default)] px-3">
                <span className="text-sm font-medium">긴급</span>
                <Switch
                  aria-label={`${row.order.displayName} 긴급`}
                  checked={row.priority === "urgent"}
                  disabled={writeDisabled || confirmed || setChild}
                  onCheckedChange={(checked) =>
                    onUpdatePriority(
                      row.order.id,
                      checked ? "urgent" : "normal",
                    )
                  }
                />
              </label>
            )}
            {!setParent && ["clinical_lab", "external_lab"].includes(clinicalOrderType) && row.order.id ? <LabResultProfileSelection
              workspaceId={workspaceId} orderId={row.order.id} disabled={writeDisabled || confirmed}
              onBeforeSelect={onBeforeProfileSelect} onSelected={onProfileSelected} /> : null}
            {!setParent && orderFields.length ? (
              orderFields.map((definition) => (
                <label key={definition.key} className="grid gap-1.5">
                  <span className="flex items-center gap-1 text-sm font-medium">
                    {definition.label}
                    {definition.required ? (
                      <span className="text-destructive">*</span>
                    ) : null}
                  </span>
                  {clinicalOrderType === "hospitalization" && definition.key === "wardOrCage" ? <InpatientLocationPicker
                    workspaceId={workspaceId} value={String(getChartOrderFieldValue(row, definition) ?? "")}
                    disabled={writeDisabled || confirmed} onChange={value => onUpdateDetailInput(row.order.id, definition.key, value)} /> : <ChartOrderFieldControl
                    definition={definition}
                    unitOptions={getChartOrderSelectableUnits(row, definition)}
                    disabled={writeDisabled || confirmed}
                    medicationOrders={medicationOrders}
                    onChange={(value) =>
                      onUpdateDetailInput(row.order.id, definition.key, value)
                    }
                    orderName={row.order.displayName}
                    value={getChartOrderFieldValue(row, definition)}
                  />}
                  {inputIssues.filter(issue => issue.key === definition.key).map(issue =>
                    <p key={issue.key} className="text-sm text-destructive">{issue.message}</p>)}
                </label>
              ))
            ) : !setParent ? (
              <p className="rounded-lg border border-dashed border-[var(--emr-border-default)] p-4 text-sm text-[var(--emr-text-secondary)]">
                이 타입에는 상세 패널 전용 필드가 없습니다.
              </p>
            ) : null}
          </div>
        </ScrollArea>
        <SheetFooter className="border-t border-[var(--emr-border-default)]">
          <Button
            variant="outline"
            onClick={() => {
              if (!confirmed) onFlushDraft();
              onOpenChange(false);
            }}
          >
            {confirmed ? "닫기" : "저장하고 닫기"}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}

function ChartOrderHistorySheet({
  workspaceId,
  onExecutionSaved,
  execution,
  onOpenChange,
  open,
  row,
}: {
  workspaceId: string;
  onExecutionSaved: () => Promise<void>;
  execution?: ChartOrderExecutionReadModel;
  onOpenChange: (open: boolean) => void;
  open: boolean;
  row?: ChartOrderDraftRow;
}) {
  if (!row) return null;
  const scopedExecution =
    execution?.workspaceId === workspaceId &&
    execution.encounterId === row.order.encounterId
      ? execution
      : undefined;
  const tasks =
    scopedExecution?.tasks
      .filter((task) => task.orderId === row.order.id)
      .sort((left, right) => right.attemptNo - left.attemptNo) ?? [];
  const planTask = tasks.find((task) =>
    task.effectiveSnapshot.snapshotSchemaVersion === 1 &&
    task.effectiveSnapshot.workspaceId === workspaceId &&
    task.effectiveSnapshot.encounterId === row.order.encounterId &&
    task.effectiveSnapshot.orderId === row.order.id,
  );
  const taskIds = new Set(tasks.map((task) => task.taskId));
  const events =
    scopedExecution?.events
      .filter((event) => taskIds.has(event.taskId))
      .sort((left, right) => right.createdAt.localeCompare(left.createdAt)) ??
    [];
  const revisions =
    scopedExecution?.revisions
      .filter((revision) => revision.orderId === row.order.id)
      .sort((left, right) => right.revisionNo - left.revisionNo) ?? [];
  const queues =
    scopedExecution?.queues.filter((queue) => taskIds.has(queue.taskId)) ?? [];
  const billingCandidates =
    scopedExecution?.billingCandidates.filter(
      (candidate) => candidate.orderId === row.order.id,
    ) ?? [];
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full sm:max-w-lg">
        <SheetHeader className="border-b border-[var(--emr-border-default)] pr-12">
          <SheetTitle>{row.order.displayName} 이력</SheetTitle>
          <SheetDescription>
            Task 수행 계획과 revision/attempt 연결은 원본을 덮어쓰지 않습니다.
          </SheetDescription>
        </SheetHeader>
        <div className="grid gap-3 overflow-y-auto p-4">
          <div className="rounded-lg border border-[var(--emr-border-default)] p-3">
            <strong className="text-sm">
              현재 revision {row.runtimeRow?.revisionNo ?? 0}
            </strong>
            <p className="mt-1 emr-text-metadata text-[var(--emr-text-secondary)]">
              {getChartOrderStatusLabel(row)} ·{" "}
              {getShortDateTime(row.order.updatedAt)}
            </p>
          </div>
          <div className="rounded-lg border border-[var(--emr-border-default)] p-3">
            <strong className="text-sm">수행 계획 snapshot</strong>
            <p className="mt-1 emr-text-metadata text-[var(--emr-text-secondary)]">
              {planTask
                ? `Task 계획 보관됨 · attempt ${planTask.attemptNo}`
                : "수행 계획 snapshot을 확인하지 못했습니다. 확정 전 후보 또는 이전 형식의 이력일 수 있습니다."}
            </p>
            {row.runtimeRow?.snapshotHash ? (
              <p className="mt-1 break-all emr-text-metadata text-[var(--emr-text-secondary)]">
                {`세트 적용 hash ${row.runtimeRow.snapshotHash}`}
              </p>
            ) : null}
          </div>
          {tasks.length > 0 ? (
            tasks.map((task) => (
              <div
                className="rounded-lg border border-[var(--emr-border-default)] p-3"
                key={task.taskId}
              >
                <div className="flex items-center justify-between gap-3">
                  <strong className="text-sm">
                    {task.taskRole === "aggregate" ? "세트 집계" : "실행"} Task
                    · attempt {task.attemptNo}
                  </strong>
                  <Badge variant="outline">
                    {getUniversalTaskStatusLabel(task.status)}
                  </Badge>
                </div>
                <p className="mt-1 emr-text-metadata text-[var(--emr-text-secondary)]">
                  {task.destinationModule
                    ? `${task.destinationModule} Queue 투영`
                    : "차트 소유 · Queue 없음"}
                  {task.reRequestedFromTaskId ? " · 이전 attempt 연결" : ""}
                </p>
                <p className="mt-1 break-all emr-text-micro text-[var(--emr-text-tertiary)]">
                  Task {task.taskId} · {getShortDateTime(task.updatedAt)}
                </p>
                {isRecordValue(task.effectiveSnapshot.inpatientLocation) && typeof task.effectiveSnapshot.inpatientLocation.label === "string"
                  ? <p className="mt-1 text-sm">확정 입원 위치: {task.effectiveSnapshot.inpatientLocation.label}</p> : null}
                {open && task.taskRole === "execution" && !task.destinationModule && isChartActualType(task.clinicalOrderType)
                  ? <ChartActualHistory key={`${workspaceId}:${task.taskId}`} workspaceId={workspaceId} taskId={task.taskId} onSaved={onExecutionSaved} /> : null}
                {open && ["hospitalization", "other"].includes(task.clinicalOrderType) && task.destinationModule
                  ? queues.filter(queue => queue.taskId === task.taskId).map(queue => <ChartRoutedExecutionActions
                    key={`${workspaceId}:${queue.workItemId}:${task.taskId}`} workspaceId={workspaceId} queue={queue} taskId={task.taskId} onSaved={onExecutionSaved} />) : null}
              </div>
            ))
          ) : (
            <div className="rounded-lg border border-dashed border-[var(--emr-border-default)] p-3 emr-text-metadata text-[var(--emr-text-secondary)]">
              확정 전 후보이거나 아직 universal Task read model에 연결되지
              않았습니다.
            </div>
          )}
          {(queues.length > 0 || billingCandidates.length > 0) && (
            <div className="rounded-lg border border-[var(--emr-border-default)] p-3">
              <strong className="text-sm">Downstream 연결</strong>
              <p className="mt-1 emr-text-metadata text-[var(--emr-text-secondary)]">
                Queue {queues.length}건 · 수납 후보 {billingCandidates.length}건
              </p>
            </div>
          )}
          {revisions.map((revision) => (
            <ChartOrderRevisionHistoryItem
              key={revision.revisionId}
              revision={revision}
            />
          ))}
          {events.map((event) => (
            <ChartOrderTaskEventHistoryItem event={event} key={event.eventId} />
          ))}
        </div>
      </SheetContent>
    </Sheet>
  );
}

function ChartOrderRevisionHistoryItem({
  revision,
}: {
  revision: ChartOrderExecutionRevision;
}) {
  return (
    <div className="rounded-lg border border-[var(--emr-border-default)] p-3">
      <strong className="text-sm">
        revision {revision.revisionNo} ·{" "}
        {getOrderRevisionChangeLabel(revision.changeType)}
      </strong>
      <p className="mt-1 emr-text-metadata text-[var(--emr-text-secondary)]">
        {revision.reason ?? "기존 이력"} ·{" "}
        {getShortDateTime(revision.createdAt)}
      </p>
    </div>
  );
}

function ChartOrderTaskEventHistoryItem({
  event,
}: {
  event: ChartOrderExecutionTaskEvent;
}) {
  return (
    <div className="rounded-lg border border-[var(--emr-border-default)] p-3">
      <strong className="text-sm">
        {getOrderTaskEventLabel(event.eventType)}
      </strong>
      <p className="mt-1 emr-text-metadata text-[var(--emr-text-secondary)]">
        attempt {event.taskAttemptNo} · {event.reason ?? "시스템 기록"} ·{" "}
        {getShortDateTime(event.createdAt)}
      </p>
    </div>
  );
}

function getUniversalTaskStatusLabel(
  status: ChartOrderExecutionTask["status"],
) {
  return {
    pending: "대기",
    in_progress: "진행 중",
    paused: "일시 중지",
    partial_complete: "일부 완료",
    complete: "완료",
    returned: "반려",
    cancelled: "취소",
  }[status];
}

function getOrderRevisionChangeLabel(
  changeType: ChartOrderExecutionRevision["changeType"],
) {
  return {
    legacy: "기존 이력",
    amendment: "정정",
    cancellation: "취소",
    priority_change: "긴급 변경",
    billing_correction: "수납 정정",
    re_request: "재요청",
  }[changeType];
}

function getOrderTaskEventLabel(
  eventType: ChartOrderExecutionTaskEvent["eventType"],
) {
  return {
    created: "Task 생성",
    assigned: "담당자 변경",
    started: "실행 시작",
    phase_changed: "상세 단계 변경",
    paused: "실행 일시 중지",
    resumed: "실행 재개",
    handed_off: "담당자 인계",
    completed: "실행 완료",
    returned: "실행 반려",
    cancelled: "실행 취소",
    amended: "실행 snapshot 정정",
    re_requested: "linked attempt 재요청",
    priority_changed: "긴급 변경",
    legacy_accepted_migrated: "이전 접수 상태 이관",
  }[eventType];
}

type ChartOrderMutationDraft = {
  action: ChartOrderExecutionMutationAction;
  actualDispenseInput: string;
  actualDispenseMode: "manual" | "automatic";
  detailInputs: Record<string, unknown>;
  error?: string;
  orderId: string;
  priority: ClinicalOrderPriority;
  reason: string;
  saving: boolean;
};

type ChartOrderBulkMutationDraft = {
  action: Extract<ChartOrderExecutionMutationAction, "priority_change" | "re_request">;
  error?: string;
  orderIds: string[];
  saving: boolean;
};

const chartOrderMutationLabels: Record<
  ChartOrderExecutionMutationAction,
  string
> = {
  amend: "오더 수정",
  cancel: "오더 취소",
  priority_change: "긴급 변경",
  re_request: "수정 후 재요청",
};

function ChartOrderMutationDialog({
  draft,
  medicationOrders,
  onChange,
  onConfirm,
  onOpenChange,
  row,
  submitDisabled,
}: {
  draft: ChartOrderMutationDraft | null;
  medicationOrders: Array<{ id: string; name: string }>;
  onChange: (draft: ChartOrderMutationDraft) => void;
  onConfirm: () => void;
  onOpenChange: (open: boolean) => void;
  row?: ChartOrderDraftRow;
  submitDisabled: boolean;
}) {
  if (!draft || !row) return null;
  const contract = getClinicalOrderFieldSchema(getChartOrderClinicalType(row), row.detailSchemaVersion);
  if (!contract) return null;
  const editsClinicalSnapshot =
    (draft.action === "amend" || draft.action === "re_request") && row.runtimeRow?.rowType !== "set";
  const canSubmit = !submitDisabled && draft.reason.trim().length >= 3 && !draft.saving;
  const outputs = row.runtimeRow?.calculationOutputs ?? {};
  const authority = getChartOrderAuthority(row);

  const correctionUsesActualDispense =
    draft.action === "re_request" &&
    (outputs.dispenseApplicability === true ||
      getChartOrderClinicalType(row) === "dispensing");

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[min(88vh,760px)] overflow-hidden p-0 sm:max-w-[720px]">
        <DialogHeader className="border-b border-[var(--emr-border-default)] px-5 py-4 pr-12">
          <DialogTitle>
            {row.order.displayName} · {chartOrderMutationLabels[draft.action]}
          </DialogTitle>
          <DialogDescription>
            {draft.action === "re_request"
              ? "이전 확정값과 완료 결과는 이력으로 보존하고, 수정한 값은 새 revision과 linked attempt의 최신 확정 snapshot으로 기록합니다."
              : "확정 snapshot과 완료 결과는 유지하고 actor, 사유, before/after를 새 revision과 event로 기록합니다."}
          </DialogDescription>
        </DialogHeader>
        <div className="grid min-h-0 gap-4 overflow-y-auto px-5 py-4">
          {editsClinicalSnapshot ? (
            <div className="grid gap-3 sm:grid-cols-2">
              {contract.fields.map((definition) => (
                <label
                  key={definition.key}
                  className={cn(
                    "grid gap-1.5",
                    (definition.control === "textarea" ||
                      definition.control === "schedule") &&
                      "sm:col-span-2",
                  )}
                >
                  <span className="text-sm font-medium">
                    {definition.label}
                    {definition.required ? (
                      <span className="text-destructive"> *</span>
                    ) : null}
                  </span>
                  <ChartOrderFieldControl
                    definition={definition}
                    unitOptions={getChartOrderSelectableUnits(row, definition, draft.detailInputs)}
                    disabled={draft.saving}
                    medicationOrders={medicationOrders}
                    onChange={(value) => {
                      const detailInputs = { ...draft.detailInputs };
                      if (value === undefined || value === "") {
                        delete detailInputs[definition.key];
                      } else {
                        detailInputs[definition.key] = value;
                      }
                      if (getChartOrderClinicalType(row) === "dispensing") {
                        const updated = updateDispensingPrescriptionWithUnits(draft.detailInputs, definition.key, value, getChartOrderAuthority(row));
                        onChange(updated.ok ? { ...draft, detailInputs: updated.inputs, error: undefined } : { ...draft, error: updated.message });
                      } else onChange({ ...draft, detailInputs, error: undefined });
                    }}
                    orderName={row.order.displayName}
                    value={
                      draft.detailInputs[definition.key]
                    }
                  />
                </label>
              ))}
              {draft.action === "re_request" ? (
                <>
                  {getChartOrderClinicalType(row) === "dispensing" ? (correctionUsesActualDispense ? (
                    <label className="grid gap-1.5 sm:col-span-2">
                      <span className="text-sm font-medium">재확정 실 조제량</span>
                      <div className="flex items-center gap-2">
                        <Input aria-label={`${row.order.displayName} 재확정 실 조제량`} disabled={draft.saving}
                          inputMode="decimal" type="number" min="0" step="any"
                          placeholder={draft.actualDispenseMode === "automatic" ? "현재 처방 조건으로 자동 계산" : "전체 요청량"}
                          value={draft.actualDispenseInput}
                          onChange={event => onChange({ ...draft, actualDispenseInput: event.target.value, actualDispenseMode: "manual", error: undefined })} />
                        <span className="shrink-0 emr-text-metadata">{formatPlanOrderTableUnit(getChartOrderAuthority(row)?.dispenseUnit)}</span>
                        <Button type="button" variant="outline" disabled={draft.saving} onClick={() => onChange({ ...draft,
                          actualDispenseInput: "", actualDispenseMode: "automatic", error: undefined })}>자동 계산으로 되돌리기</Button>
                      </div>
                      <span className="emr-text-micro text-[var(--emr-text-secondary)]">
                        {draft.actualDispenseMode === "automatic" ? "현재 처방 조건으로 전체 요청량을 다시 계산합니다." : "직접 수정한 전체 요청량입니다. 변경한 처방 조건과 함께 확인해 주세요."}
                      </span>
                    </label>
                  ) : null) : (correctionUsesActualDispense ? (
                    authority?.preparationPolicy ? (
                      <label className="grid gap-1.5">
                        <span className="text-sm font-medium">
                          재확정 준비 예정량
                        </span>
                        <Input
                          aria-label={`${row.order.displayName} 재확정 준비 예정량`}
                          disabled={draft.saving}
                          inputMode="decimal"
                          max={
                            authority.preparationPolicy.maximum ?? undefined
                          }
                          min={
                            authority.preparationPolicy.minimum ??
                            authority.preparationPolicy.increment
                          }
                          onChange={(event) =>
                            onChange({
                              ...draft,
                              actualDispenseInput: event.target.value,
                              error: undefined,
                            })
                          }
                          step={authority.preparationPolicy.increment}
                          type="number"
                          value={draft.actualDispenseInput}
                        />
                        <span className="emr-text-micro text-[var(--emr-text-secondary)]">
                          서버가 변경된 처방값으로 다시 계산한 뒤 이 값을 검증합니다.
                        </span>
                      </label>
                    ) : (
                      <EmrInlineAlert
                        className="sm:col-span-2"
                        severity="info"
                        title="서버 계산값으로 재확정"
                      >
                        마스터에 수동 조정 규칙이 없어서 재확정 시 서버 계산값을 그대로 적용합니다.
                      </EmrInlineAlert>
                    )
                  ) : null)}
                  <label className="flex min-h-9 items-center justify-between gap-3 rounded-lg border border-[var(--emr-border-default)] px-3 sm:col-span-2">
                    <span className="text-sm font-medium">새 attempt 긴급</span>
                    <Switch
                      checked={draft.priority === "urgent"}
                      disabled={draft.saving}
                      onCheckedChange={(checked) =>
                        onChange({
                          ...draft,
                          error: undefined,
                          priority: checked ? "urgent" : "normal",
                        })
                      }
                    />
                  </label>
                </>
              ) : null}
            </div>
          ) : null}
          {draft.action === "priority_change" ? (
            <label className="flex min-h-10 items-center justify-between gap-3 rounded-lg border border-[var(--emr-border-default)] px-3">
              <span className="text-sm font-medium">긴급</span>
              <Switch
                checked={draft.priority === "urgent"}
                disabled={draft.saving}
                onCheckedChange={(checked) =>
                  onChange({
                    ...draft,
                    error: undefined,
                    priority: checked ? "urgent" : "normal",
                  })
                }
              />
            </label>
          ) : null}
          <label className="grid gap-1.5">
            <span className="text-sm font-medium">사유 *</span>
            <Textarea
              aria-invalid={
                draft.reason.length > 0 && draft.reason.trim().length < 3
              }
              disabled={draft.saving}
              maxLength={500}
              placeholder="사유를 3자 이상 입력해 주세요."
              rows={3}
              value={draft.reason}
              onChange={(event) =>
                onChange({
                  ...draft,
                  error: undefined,
                  reason: event.target.value,
                })
              }
            />
          </label>
          {draft.error ? (
            <EmrInlineAlert severity="error" title="변경을 반영하지 못했습니다">
              {draft.error}
            </EmrInlineAlert>
          ) : null}
        </div>
        <DialogFooter className="border-t border-[var(--emr-border-default)] px-5 py-4">
          <Button
            disabled={draft.saving}
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            취소
          </Button>
          <Button pending={draft.saving}
            disabled={!canSubmit}
            variant={draft.action === "cancel" ? "destructive" : "default"}
            onClick={onConfirm}
          >
            {draft.saving ? "반영 중" : chartOrderMutationLabels[draft.action]}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

type OrderActionDialogType = "actual" | "confirm";
type ChartUnavailableAction = "order-history" | "order-print" | "order-request";

const chartUnavailableActionCopy = {
  "order-history": {
    title: "Order 이력 상세는 아직 연결되지 않았습니다",
    body: "선택 오더의 상세 이력 화면은 후속 상세 화면 범위에 포함됩니다. 현재 테이블의 상태와 갱신 시간을 기준으로 확인해 주세요.",
  },
  "order-print": {
    title: "Order 출력은 아직 연결되지 않았습니다",
    body: "실제 문서 생성, 프린트, PDF 출력 연동은 이번 MVP 범위에 포함되지 않습니다. 화면의 오더 목록을 기준으로 데모를 진행해 주세요.",
  },
  "order-request": {
    title: "Order 요청 흐름은 아직 연결되지 않았습니다",
    body: "검사실, 영상실, 처치실 같은 외부/부서 요청 전송은 후속 연동 범위입니다. 현재는 차트 내부 상태만 저장합니다.",
  },
} as const satisfies Record<
  ChartUnavailableAction,
  { body: string; title: string }
>;

function ChartNotice({
  children,
  severity = "info",
  ...props
}: EmrInlineAlertProps) {
  const [dismissed, setDismissed] = useState(false);
  if (dismissed) {
    if (severity === "info" || severity === "success") return null;
    return (
      <div role="status" data-testid={props.testId ? `${props.testId}-collapsed` : undefined}
        className={cn("flex shrink-0 flex-wrap items-center gap-2 text-xs text-[var(--emr-text-secondary)]", props.className)}>
        <span>{props.title}</span>
        {props.action}
        {props.secondaryAction}
      </div>
    );
  }
  return (
    <EmrInlineAlert {...props} severity={severity}
      dismissAction={<Button type="button" size="icon-xs" variant="ghost" aria-label="안내 닫기" onClick={() => setDismissed(true)}>
        <CdsActionsXIcon data-icon="inline-start" />
      </Button>}>
      {children}
    </EmrInlineAlert>
  );
}

function ChartUnavailableAlert({
  action,
  className,
  targetName,
  onDismiss,
}: {
  action: ChartUnavailableAction;
  className?: string;
  onDismiss: () => void;
  targetName?: string;
}) {
  const copy = chartUnavailableActionCopy[action];

  return (
    <EmrInlineAlert
      severity="info"
      title={copy.title}
      className={cn("emr-text-metadata", className)}
      dismissAction={
        <Button
          type="button"
          size="icon-xs"
          variant="ghost"
          aria-label="안내 닫기"
          onClick={onDismiss}
        >
          <CdsActionsXIcon data-icon="inline-start" />
        </Button>
      }
      testId="chart-unavailable-action-alert"
    >
      {targetName ? `${targetName}: ` : null}
      {copy.body}
    </EmrInlineAlert>
  );
}

function mapCatalogCategoryToOrderType(
  row: ChartOrderCatalogRow,
): EmrOrderType {
  const type = row.clinicalOrderType ?? row.appliedSnapshot.clinicalOrderType;
  if (type === "clinical_lab" || type === "external_lab") return "lab";
  if (type === "imaging") return "imaging";
  if (type === "dispensing") return "dispensing";
  // Compatibility bucket only: canonical type/routing remains in appliedSnapshot.
  // EmrOrderType has four historical values, unlike the nine clinical order types.
  return "treatment";
}

function getCatalogCandidateInstruction(row: ChartOrderCatalogRow) {
  // A set parent's instruction is saved as the set's common instruction and
  // shown on every child in the work sheets, so it must start empty.
  if (row.rowType === "set") return undefined;

  const type = row.clinicalOrderType ?? row.appliedSnapshot.clinicalOrderType;
  if (!type) return "업무유형 미설정";
  return `${CLINICAL_ORDER_FIELD_SCHEMAS[type].label} · ${row.executionMode === "immediate_complete" ? "차트 기록" : "업무 전달"}`;
}

function getCatalogCandidatePriceLabel(row: ChartOrderCatalogRow) {
  if (row.rowType === "set") {
    if (row.sourceSetAmountBasis === "included_order_sum") {
      return "구성 항목 합계";
    }
    if (row.sourceSetAmountBasis === "range_price") {
      return "가격 범위";
    }
    if (row.sourceSetPriceKrw === 0) return "무료";
    if (typeof row.sourceSetPriceKrw === "number") {
      return `${row.sourceSetPriceKrw.toLocaleString()}원`;
    }
    return "가격 미설정";
  }

  return row.appliedSnapshot.appliedPriceKrw === null
    ? "가격 미설정"
    : `${row.appliedSnapshot.appliedPriceKrw.toLocaleString()}원`;
}

function getChartOrderPersistenceErrorMessage(error?: string) {
  switch (error) {
    case "instruction_ack_required":
      return "최신 지시사항을 확인한 뒤 다시 확정해 주세요.";
    case "invalid_chart_actual":
    case "chart_actual_record_required":
    case "invalid_performed_at":
      return "차트 내 완료 항목의 실제 수행 시각·본인 확인·결과를 입력해 주세요.";
    case "chart_actual_finding_mismatch":
    case "chart_actual_scope_mismatch":
      return "실제 기록과 확정할 오더가 일치하지 않습니다. 최신 후보와 소견을 다시 확인해 주세요.";
    case "inpatient_location_required":
    case "inpatient_location_unavailable":
      return "이 병원에 등록된 사용 가능한 병동·케이지를 선택해 주세요.";
    case "confirmed_inpatient_location_immutable":
      return "이미 확정된 입원 위치는 직접 변경할 수 없습니다. 재요청 흐름을 이용해 주세요.";
    case "etag_header_body_mismatch":
    case "revision_conflict":
      return "다른 사용자가 오더를 변경했습니다. 다시 불러온 뒤 저장해 주세요.";
    case "stale_status":
      return "차트 상태가 변경되어 오더를 저장할 수 없습니다.";
    case "signed_chart_read_only":
      return completedChartReadOnlyMessage;
    case "invalid_removed_order_ids":
    case "order_removal_unavailable":
      return "삭제할 수 없는 오더 후보가 포함되어 있습니다. 최신 상태를 다시 확인해 주세요.";
    case "order_removal_has_downstream_artifacts":
      return "이미 확정·수행·청구에 연결된 오더는 후보 삭제로 제거할 수 없습니다.";
    case "order_set_empty_selection":
      return "하나 이상의 구성 항목을 선택해 주세요.";
    case "order_set_quantity_invalid":
      return "수량을 확인해 주세요.";
    case "order_set_range_input_required":
    case "order_set_range_input_invalid":
    case "order_set_range_no_match":
      return "가격 범위를 확인해 주세요.";
    case "order_set_price_unset":
      return "가격이 설정되지 않은 오더는 저장할 수 없습니다.";
    case "order_set_member_species_incompatible":
    case "clinical_master_dispensing_species_incompatible":
      return "환자 종에 맞지 않는 약이 포함되어 있습니다. 해당 약을 빼고 다시 저장해 주세요.";
    case "order_set_member_unavailable":
    case "order_set_composition_review_required":
    case "catalog_revision_requires_refresh":
    case "child_revision_requires_refresh":
      return "Order 세트 구성이 변경되어 다시 확인해 주세요.";
    case "if_match_required":
      return "오더 버전 확인이 필요합니다. 다시 불러온 뒤 저장해 주세요.";
    case "idempotency_conflict":
      return "같은 확정 요청의 내용이 달라 처리하지 않았습니다. 다시 확인해 주세요.";
    case "confirmation_in_progress":
      return "같은 확정 요청을 처리하고 있습니다. 잠시 후 다시 시도해 주세요.";
    case "master_revision_requires_refresh":
      return "Order 마스터가 변경되어 최신 내용을 다시 확인해 주세요.";
    case "confirmation_detail_inputs_incomplete":
      return "확정에 필요한 세부값을 모두 입력해 주세요.";
    default:
      return "오더 작업 상태를 저장하지 못했습니다.";
  }
}

function createChartOrderConfirmationIdempotencyKey() {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return `chart-confirm-${crypto.randomUUID()}`;
  }
  return `chart-confirm-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function createChartOrderPrebillingIdempotencyKey() {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return `chart-prebilling-${crypto.randomUUID()}`;
  }
  return `chart-prebilling-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function createChartOrderIntendedAssigneeIdempotencyKey() {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return `chart-assignee-${crypto.randomUUID()}`;
  }
  return `chart-assignee-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function createChartOrderActualDispenseIdempotencyKey() {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return `chart-actual-dispense-${crypto.randomUUID()}`;
  }
  return `chart-actual-dispense-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function hasSameChartOrderSelection(left: string[], right: string[]) {
  return (
    left.length === right.length &&
    left.every((orderId, index) => orderId === right[index])
  );
}

function isCatalogCandidateTargetingPatient(
  row: ChartOrderCatalogRow,
  patientSpecies: ChartBundle["patient"]["species"],
) {
  const normalizedSpecies =
    patientSpecies === "dog" || patientSpecies === "cat"
      ? patientSpecies
      : "other";

  return row.targetSpecies.includes(normalizedSpecies);
}

function buildChartOrderDraftRowFromCatalog({
  bundle,
  chartId,
  row,
  setSelectionIntent,
  setPreview,
  sortOrder,
}: {
  bundle: ChartBundle;
  chartId: string;
  row: ChartOrderCatalogRow;
  setSelectionIntent?: ChartOrderSetSelectionIntent;
  setPreview?: ChartOrderSetPreview;
  sortOrder: number;
}): ChartOrderDraftRow {
  const orderType = mapCatalogCategoryToOrderType(row);
  const now = new Date().toISOString();
  const order: EmrOrder = {
    id: createChartOrderDraftId(),
    workspaceId: bundle.encounter.workspaceId,
    encounterId: bundle.encounter.id,
    serviceItemId:
      row.rowType === "individual" ? undefined : row.sourcePresetId,
    workspaceCatalogItemId:
      row.rowType === "individual"
        ? (row.workspaceCatalogItemId ??
          row.appliedSnapshot.workspaceCatalogItemId)
        : undefined,
    sourceMasterRecordId: row.sourceMasterRecordId,
    sourceMasterRevision: row.sourceMasterRevision,
    workspaceCatalogRevision: row.workspaceCatalogRevision,
    categoryGroup: row.categoryGroup === "set" ? undefined : row.categoryGroup,
    appliedSnapshot: row.appliedSnapshot as Record<string, unknown>,
    originChartId: chartId,
    orderType,
    displayName: row.displayName,
    status: "requested",
    workStatus: "pending",
    priority: "normal",
    requestedByUserId: bundle.encounter.primaryVeterinarianId ?? "user-vet",
    requestedAt: now,
    instruction: getCatalogCandidateInstruction(row),
    sortOrder,
    createdAt: now,
    updatedAt: now,
  };
  const defaultDetailInputs = mergeChartOrderRuntimeDetailInputs({
    clinicalOrderType: row.clinicalOrderType ?? row.appliedSnapshot.clinicalOrderType,
    detailInputs: readCatalogDefaultDetailInputs(row),
    primaryVeterinarianId: bundle.encounter.primaryVeterinarianId,
  });
  const defaultTotalQuantity = defaultDetailInputs.totalQuantity;
  const quantityInput =
    row.rowType === "individual" &&
    row.appliedSnapshot.appliedAmountBasis === "unit_price" &&
    typeof defaultTotalQuantity === "number" &&
    Number.isFinite(defaultTotalQuantity) &&
    defaultTotalQuantity >= 0
      ? String(defaultTotalQuantity)
      : row.rowType === "individual" && row.appliedSnapshot.appliedAmountBasis === "unit_price"
        ? ""
        : "1"; // One fixed-price/set billing instance, not an invented clinical quantity.

  return {
    billingName: row.billingName,
    catalogSearchRow: row,
    committedBillingName: "",
    committedQuantityInput: "",
    detailInputs: defaultDetailInputs,
    detailSchemaVersion: row.detailSchemaVersion ?? 1,
    groupTitle: row.rowType === "set" ? "Order 세트" : "Workspace catalog",
    order,
    priority: "normal",
    quantityInput,
    setSelectionIntent,
    setPreview,
    unitPrice:
      row.rowType === "set"
        ? (setPreview?.pricing.finalTotalKrw ??
          row.appliedSnapshot.appliedPriceKrw)
        : row.appliedSnapshot.appliedPriceKrw,
  };
}

function readCatalogDefaultDetailInputs(
  row: { appliedSnapshot?: unknown },
): Record<string, unknown> {
  const snapshot = isRecordValue(row.appliedSnapshot)
    ? row.appliedSnapshot
    : {};
  return readPersistedOrderDefaults(snapshot).values ?? {};
}

function mergeChartOrderRuntimeDetailInputs({
  clinicalOrderType,
  detailInputs,
  primaryVeterinarianId,
}: {
  clinicalOrderType?: ClinicalOrderType;
  detailInputs: Record<string, unknown>;
  primaryVeterinarianId?: string;
}): Record<string, unknown> {
  const normalizedPrimaryVeterinarianId = primaryVeterinarianId?.trim();
  if (clinicalOrderType !== "consultation") {
    return detailInputs;
  }
  const nextDetailInputs = { ...detailInputs };
  if (!normalizedPrimaryVeterinarianId) {
    delete nextDetailInputs.responsibleClinicianId;
    return nextDetailInputs;
  }
  return {
    ...nextDetailInputs,
    responsibleClinicianId: normalizedPrimaryVeterinarianId,
  };
}

function isRecordValue(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function createChartOrderDraftId() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }

  return "10000000-0000-4000-8000-".concat(
    Math.random().toString(16).slice(2, 14).padEnd(12, "0"),
  );
}

type ChartOrderCatalogCategory =
  "all" | ChartOrderCatalogRow["categoryGroup"];
type ChartOrderCatalogStatus =
  "idle" | "loading" | "ready" | "denied" | "error";

const chartOrderCatalogCategories: ReadonlyArray<{
  label: string;
  value: ChartOrderCatalogCategory;
}> = [
  { label: "전체", value: "all" },
  { label: "진료", value: "consultation" },
  { label: "검사", value: "lab" },
  { label: "영상", value: "imaging" },
  { label: "조제", value: "medication" },
  { label: "처치", value: "treatment" },
  { label: "입원", value: "hospitalization" },
  { label: "기타", value: "misc" },
  { label: "세트", value: "set" },
];

function getChartOrderCatalogCategoryLabel(
  category: ChartOrderCatalogCategory,
) {
  return (
    chartOrderCatalogCategories.find((item) => item.value === category)
      ?.label ?? "전체"
  );
}

function ChartOrderCatalogDialog({
  initialQuery = "",
  onReturnFocus,
  bundle,
  candidates,
  existingIndex,
  open,
  status,
  onApply,
  onEditExisting,
  onOpenChange,
  onRetry,
}: {
  initialQuery?: string;
  onReturnFocus?: () => HTMLElement | false;
  bundle: ChartBundle;
  candidates: ChartOrderCatalogRow[];
  /** Orders already in this chart. They stay selectable: picking one again asks first. */
  existingIndex: ChartOrderExistingIndex;
  open: boolean;
  status: ChartOrderCatalogStatus;
  /** The rows picked in this session only; the dialog always opens empty. */
  onApply: (rows: ChartOrderCatalogRow[]) => void;
  /** "기존 오더 수정하기" for a repeated dispensing order. The caller closes this dialog. */
  onEditExisting?: (entry: ChartOrderExistingIndexEntry) => void;
  onOpenChange: (open: boolean) => void;
  onRetry: () => void;
}) {
  const [activeCandidateIndex, setActiveCandidateIndex] = useState(0);
  const [category, setCategory] = useState<ChartOrderCatalogCategory>("all");
  const [query, setQuery] = useState(initialQuery);
  const [searchOpen, setSearchOpen] = useState(Boolean(initialQuery));
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setQuery(initialQuery);
      setSearchOpen(Boolean(initialQuery));
    }
  }
  const [selectedRows, setSelectedRows] = useState<
    ChartOrderCatalogRow[]
  >([]);
  const [duplicatePrompt, setDuplicatePrompt] = useState<{
    row: ChartOrderCatalogRow;
    entries: readonly ChartOrderExistingIndexEntry[];
  } | null>(null);
  const firstCategoryRef = useRef<HTMLButtonElement>(null);
  const candidateScrollRef = useRef<HTMLDivElement>(null);
  const searchButtonRef = useRef<HTMLButtonElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );
  const patientCandidates = useMemo(
    () =>
      candidates.filter((row) =>
        isCatalogCandidateTargetingPatient(row, bundle.patient.species),
      ),
    [bundle.patient.species, candidates],
  );
  const categoryCounts = useMemo(() => {
    const counts = new Map<ChartOrderCatalogCategory, number>(
      chartOrderCatalogCategories.map((item) => [item.value, 0]),
    );
    counts.set("all", patientCandidates.length);
    patientCandidates.forEach((row) => {
      counts.set(row.categoryGroup, (counts.get(row.categoryGroup) ?? 0) + 1);
    });

    return counts;
  }, [patientCandidates]);
  const categoryCandidates = useMemo(
    () =>
      category === "all"
        ? patientCandidates
        : patientCandidates.filter((row) => row.categoryGroup === category),
    [category, patientCandidates],
  );
  const normalizedQuery = query.trim().toLowerCase();
  const visibleCandidates = useMemo(
    () =>
      categoryCandidates.filter((row) => {
        if (!normalizedQuery) return true;

        return [
          row.displayName,
          row.billingName,
          row.appliedSnapshot.appliedStandardOrderName ?? "",
          row.sourcePresetId,
          row.categoryGroup,
        ].some((value) => value.toLowerCase().includes(normalizedQuery));
      }),
    [categoryCandidates, normalizedQuery],
  );
  const selectedSourceKeys = useMemo(
    () => new Set(selectedRows.map(getChartCatalogSourceKey)),
    [selectedRows],
  );
  // The catalog can contain hundreds of rows; keep rendering bounded inside the dialog.
  // eslint-disable-next-line react-hooks/incompatible-library
  const candidateVirtualizer = useVirtualizer({
    count: visibleCandidates.length,
    estimateSize: () => 42,
    getScrollElement: () => candidateScrollRef.current,
    overscan: 6,
  });
  const categoryLabel = getChartOrderCatalogCategoryLabel(category);
  const liveStatusText =
    status === "loading"
      ? "오더를 불러오는 중입니다."
      : status === "denied"
        ? "오더 검색 권한이 없습니다."
        : status === "error"
          ? "오더를 불러오지 못했습니다."
          : `${categoryLabel} 오더 ${visibleCandidates.length}개, 선택한 오더 ${selectedRows.length}개`;

  useEffect(() => {
    if (searchOpen) searchInputRef.current?.focus();
  }, [searchOpen]);

  useEffect(() => {
    if (!open || status !== "ready") return;
    const frame = requestAnimationFrame(() => candidateVirtualizer.measure());
    return () => cancelAnimationFrame(frame);
  }, [candidateVirtualizer, open, status, visibleCandidates.length]);

  const resetDialogState = () => {
    setActiveCandidateIndex(0);
    setCategory("all");
    setQuery("");
    setSearchOpen(false);
    setSelectedRows([]);
    setDuplicatePrompt(null);
  };
  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) resetDialogState();
    onOpenChange(nextOpen);
  };
  const closeSearch = () => {
    setActiveCandidateIndex(0);
    setQuery("");
    setSearchOpen(false);
    requestAnimationFrame(() => searchButtonRef.current?.focus());
  };
  const selectCategory = (nextCategory: ChartOrderCatalogCategory) => {
    setActiveCandidateIndex(0);
    setCategory(nextCategory);
    setQuery("");
    setSearchOpen(false);
    candidateVirtualizer.scrollToOffset(0);
  };
  const toggleSelectedRow = (row: ChartOrderCatalogRow) => {
    const sourceKey = getChartCatalogSourceKey(row);
    if (selectedSourceKeys.has(sourceKey)) {
      setSelectedRows((currentRows) =>
        currentRows.filter(
          (currentRow) => getChartCatalogSourceKey(currentRow) !== sourceKey,
        ),
      );
      return;
    }
    const entries = existingIndex.get(sourceKey);
    if (entries?.length) {
      setDuplicatePrompt({ row, entries });
      return;
    }
    setSelectedRows((currentRows) => [...currentRows, row]);
  };
  const duplicateEditTarget =
    duplicatePrompt &&
    onEditExisting &&
    duplicatePrompt.row.rowType === "individual" &&
    (duplicatePrompt.row.clinicalOrderType ??
      duplicatePrompt.row.appliedSnapshot.clinicalOrderType) === "dispensing"
      ? pickChartOrderEditTarget(duplicatePrompt.entries)
      : undefined;
  const handleSearchKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      closeSearch();
      return;
    }
    if (
      event.key !== "ArrowDown" &&
      event.key !== "ArrowUp" &&
      event.key !== "Enter"
    )
      return;
    if (!visibleCandidates.length) return;

    event.preventDefault();
    if (event.key === "Enter") {
      toggleSelectedRow(visibleCandidates[activeCandidateIndex]);
      return;
    }
    const nextIndex =
      event.key === "ArrowDown"
        ? Math.min(activeCandidateIndex + 1, visibleCandidates.length - 1)
        : Math.max(activeCandidateIndex - 1, 0);
    setActiveCandidateIndex(nextIndex);
    candidateVirtualizer.scrollToIndex(nextIndex, { align: "auto" });
  };
  const handleSelectionDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    setSelectedRows((currentRows) => {
      const oldIndex = currentRows.findIndex(
        (row) => getChartCatalogSourceKey(row) === active.id,
      );
      const newIndex = currentRows.findIndex(
        (row) => getChartCatalogSourceKey(row) === over.id,
      );
      if (oldIndex < 0 || newIndex < 0) return currentRows;

      return arrayMove(currentRows, oldIndex, newIndex);
    });
  };
  const moveSelectedRow = (sourceKey: string, direction: -1 | 1) => {
    setSelectedRows((currentRows) => {
      const oldIndex = currentRows.findIndex(
        (row) => getChartCatalogSourceKey(row) === sourceKey,
      );
      const newIndex = oldIndex + direction;
      if (oldIndex < 0 || newIndex < 0 || newIndex >= currentRows.length)
        return currentRows;
      return arrayMove(currentRows, oldIndex, newIndex);
    });
  };
  const confirmSelection = () => {
    onApply(selectedRows);
    resetDialogState();
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <EmrDialogShell
        variant="wide-form"
        title="상세 오더"
        closeAriaLabel="상세 오더 닫기"
        className={orderCatalogDialogStyles.dialog}
        bodyClassName={orderCatalogDialogStyles.body}
        headerClassName={orderCatalogDialogStyles.header}
        footerClassName={orderCatalogDialogStyles.footer}
        initialFocus={() => initialQuery ? searchInputRef.current : firstCategoryRef.current}
        finalFocus={onReturnFocus}
        footerMeta={
          <strong aria-live="polite">
            선택한 오더 {selectedRows.length}개
          </strong>
        }
        secondaryAction={
          <Button
            onClick={() => handleOpenChange(false)}
            type="button"
            variant="outline"
          >
            취소
          </Button>
        }
        primaryAction={
          <Button
            disabled={status !== "ready"}
            onClick={confirmSelection}
            type="button"
          >
            선택 완료
          </Button>
        }
      >
        <ClassificationExplorerColumn
          label="오더 분류"
          header={<ClassificationExplorerHeading label="오더 분류" />}
        >
          <ClassificationExplorerChoiceList
            ariaLabel="오더 카테고리"
            value={category}
            onValueChange={selectCategory}
            firstItemRef={firstCategoryRef}
            controls="chart-order-catalog-results"
            disabled={status === "loading" || status === "idle"}
            options={chartOrderCatalogCategories.map((item) => ({ ...item, count: categoryCounts.get(item.value) ?? 0, countLoading: status === "loading" || status === "idle" }))}
          />
        </ClassificationExplorerColumn>

        <ClassificationExplorerColumn
          className={orderCatalogDialogStyles.candidateColumn}
          label={`${categoryLabel} 오더`}
          scroll={false}
          header={
            <ClassificationExplorerSearchHeader
              buttonRef={searchButtonRef}
              count={categoryCounts.get(category) ?? 0}
              countLoading={status === "loading" || status === "idle"}
              countSuffix="개"
              disabled={status !== "ready"}
              inputProps={{
                "aria-activedescendant": visibleCandidates[activeCandidateIndex]
                  ? `chart-order-catalog-option-${getChartCatalogSourceKey(
                      visibleCandidates[activeCandidateIndex],
                    )}`
                  : undefined,
                "aria-controls": "chart-order-catalog-list",
                "aria-expanded": true,
                role: "combobox",
              }}
              inputRef={searchInputRef}
              label={`${categoryLabel} 오더`}
              placeholder={`${categoryLabel} 오더에서 오더명, 청구명 검색`}
              query={query}
              searchOpen={searchOpen}
              onCloseSearch={closeSearch}
              onKeyDown={handleSearchKeyDown}
              onOpenSearch={() => setSearchOpen(true)}
              openSearchAriaLabel={`${categoryLabel} 오더 검색 열기`}
              onQueryChange={(value) => {
                setActiveCandidateIndex(0);
                setQuery(value);
                candidateVirtualizer.scrollToOffset(0);
              }}
            />
          }
        >
          <ScrollArea
            className={orderCatalogDialogStyles.candidateBody}
            data-testid="chart-order-catalog-scroll"
            viewportRef={candidateScrollRef}
          >
            {status === "loading" || status === "idle" ? (
              <ClassificationExplorerLoadingState
                label="오더"
                message="오더를 불러오는 중입니다"
              />
            ) : status === "error" || status === "denied" ? (
              <div className={orderCatalogDialogStyles.feedback}>
                <EmrInlineAlert
                  action={
                    status === "error" ? (
                      <Button onClick={onRetry} size="sm" type="button">
                        다시 시도
                      </Button>
                    ) : undefined
                  }
                  severity={status === "error" ? "error" : "warning"}
                  title={
                    status === "error"
                      ? "오더를 불러오지 못했습니다"
                      : "오더 검색 권한이 없습니다"
                  }
                >
                  {status === "error"
                    ? "잠시 후 다시 시도해 주세요."
                    : "워크스페이스 관리자에게 권한을 확인해 주세요."}
                </EmrInlineAlert>
              </div>
            ) : visibleCandidates.length ? (
              <div
                aria-label={`${categoryLabel} 오더 검색 결과`}
                aria-multiselectable="true"
                className={orderCatalogDialogStyles.candidateList}
                id="chart-order-catalog-list"
                role="listbox"
                style={{ height: `${candidateVirtualizer.getTotalSize()}px` }}
              >
                {candidateVirtualizer.getVirtualItems().map((virtualRow) => {
                  const row = visibleCandidates[virtualRow.index];
                  const sourceKey = getChartCatalogSourceKey(row);
                  const present = existingIndex.has(sourceKey);
                  const selected = selectedSourceKeys.has(sourceKey);
                  return (
                    <ClassificationExplorerOption
                      aria-label={`${row.displayName}${
                        present ? " 이미 추가됨," : ""
                      } ${selected ? "선택 해제" : "선택"}`}
                      className={orderCatalogDialogStyles.candidateOption}
                      data-active={
                        virtualRow.index === activeCandidateIndex && searchOpen
                          ? "true"
                          : undefined
                      }
                      data-testid={`chart-order-catalog-candidate-${row.sourcePresetId}`}
                      data-present={present ? "true" : undefined}
                      id={`chart-order-catalog-option-${sourceKey}`}
                      key={sourceKey}
                      label={row.displayName}
                      onClick={() => toggleSelectedRow(row)}
                      onMouseEnter={() =>
                        setActiveCandidateIndex(virtualRow.index)
                      }
                      selected={selected}
                      selectedIndicator={selected}
                      style={{
                        transform: `translateY(${virtualRow.start}px)`,
                      }}
                      variant="result"
                      trailing={
                        <>
                          {present ? (
                            <span
                              className={orderCatalogDialogStyles.candidatePresent}
                              data-testid={`chart-order-catalog-present-${row.sourcePresetId}`}
                            >
                              추가됨
                            </span>
                          ) : null}
                          <span
                            className={orderCatalogDialogStyles.candidatePrice}
                          >
                            {getCatalogCandidatePriceLabel(row)}
                          </span>
                        </>
                      }
                    />
                  );
                })}
              </div>
            ) : (
              <EmrEmptyState
                kind={query ? "no-search-results" : "no-data"}
                surface="content"
                priority="supporting"
                title="조건에 맞는 오더가 없습니다"
                description="검색어를 지우거나 다른 분류를 선택해 주세요."
                className={orderCatalogDialogStyles.emptyState}
                primaryAction={
                  query ? (
                    <Button onClick={closeSearch} size="sm" type="button">
                      검색 초기화
                    </Button>
                  ) : undefined
                }
              />
            )}
          </ScrollArea>
        </ClassificationExplorerColumn>

        <ClassificationExplorerColumn
          className={orderCatalogDialogStyles.selectedColumn}
          label="선택한 오더"
          tone="muted"
          header={
            <ClassificationExplorerReviewHeading
              count={selectedRows.length}
              label="선택한 오더"
              onClear={() => setSelectedRows([])}
            />
          }
        >
          {selectedRows.length ? (
            <DndContext
              collisionDetection={closestCenter}
              onDragEnd={handleSelectionDragEnd}
              sensors={sensors}
            >
              <SortableContext
                items={selectedRows.map(getChartCatalogSourceKey)}
                strategy={verticalListSortingStrategy}
              >
                <ClassificationExplorerList
                  ariaLabel="선택한 오더 순서"
                  selected
                >
                  {selectedRows.map((row) => {
                    const sourceKey = getChartCatalogSourceKey(row);
                    return (
                      <div
                        data-testid={`chart-order-catalog-selection-${row.sourcePresetId}`}
                        key={sourceKey}
                      >
                        <ClassificationExplorerSortableRow
                          id={sourceKey}
                          label={row.displayName}
                          onMove={(direction) =>
                            moveSelectedRow(sourceKey, direction)
                          }
                          onRemove={() => toggleSelectedRow(row)}
                          removeAriaLabel={`${row.displayName} 선택 해제`}
                          trailing={
                            <span
                              className={orderCatalogDialogStyles.selectedMeta}
                            >
                              {getChartOrderCatalogCategoryLabel(
                                row.categoryGroup,
                              )}{" "}
                              · {getCatalogCandidatePriceLabel(row)}
                            </span>
                          }
                        />
                      </div>
                    );
                  })}
                </ClassificationExplorerList>
              </SortableContext>
            </DndContext>
          ) : (
            <EmrEmptyState
              kind="no-data"
              surface="content"
              size="md"
              priority="supporting"
              title="선택한 오더가 없습니다"
              className={orderCatalogDialogStyles.emptyState}
            />
          )}
        </ClassificationExplorerColumn>

        <span aria-live="polite" className="sr-only">
          {liveStatusText}
        </span>
        {duplicatePrompt ? <ChartOrderDuplicateDialog
          open
          title={duplicatePrompt?.row.rowType === "set" ? "이미 추가된 세트입니다" : "이미 추가된 오더입니다"}
          description={
            duplicatePrompt ? (
              <>
                ‘{duplicatePrompt.row.displayName}’
                {duplicatePrompt.row.rowType === "set" ? " 세트가" : " 오더가"} 이 차트에
                이미 있습니다. 다른 시간대에 한 번 더 내리려면 ‘한 번 더 추가’를 눌러 주세요.
                {duplicateEditTarget && selectedRows.length
                  ? ` 기존 오더를 수정하면 이번에 선택한 오더 ${selectedRows.length}개는 추가되지 않습니다.`
                  : null}
              </>
            ) : null
          }
          entries={duplicatePrompt ? [...duplicatePrompt.entries] : []}
          editExisting={
            duplicateEditTarget && onEditExisting
              ? {
                  onClick: () => {
                    const target = duplicateEditTarget;
                    resetDialogState();
                    onOpenChange(false);
                    onEditExisting(target);
                  },
                }
              : undefined
          }
          onAddAgain={() => {
            const row = duplicatePrompt?.row;
            setDuplicatePrompt(null);
            if (row) setSelectedRows((currentRows) => [...currentRows, row]);
          }}
          onCancel={() => setDuplicatePrompt(null)}
        /> : null}
      </EmrDialogShell>
    </Dialog>
  );
}
/** Most set names already end in "세트", so the word is added only when it is missing. */
function getChartOrderSetToastName(displayName: string) {
  const name = displayName.trim();
  return name.endsWith("세트") ? name : `${name} 세트`;
}

/** Names one set, and counts them when several were picked together. */
function getChartOrderSetsToastName(sets: ReadonlyArray<{ displayName: string }>) {
  return sets.length === 1 ? getChartOrderSetToastName(sets[0].displayName) : `세트 ${sets.length}개`;
}

type ChartOrderSetConfiguration = ChartOrderSetConfigurationEntry & {
  row: ChartOrderCatalogRow;
};

function getChartOrderSetPreviewErrorMessage(
  result: Extract<ChartOrderSetPreviewRouteResponse, { ok: false }>,
) {
  if (
    result.denialReason === "permission_missing" ||
    result.denialReason === "workspace_membership_missing"
  )
    return "오더 수정 권한이 없어 Order 세트를 확인하지 못했습니다.";
  if (result.denialReason === "unauthenticated")
    return "로그인 후 Order 세트를 확인해 주세요.";
  if (result.error === "order_set_range_input_required")
    return "가격 범위 값을 입력해 주세요.";
  if (result.error === "order_set_range_no_match")
    return "입력한 범위에 맞는 가격 구간이 없습니다.";
  if (result.error === "order_set_empty_selection")
    return "Order 세트에 선택된 구성 항목이 없습니다.";
  if (result.error === "preview_failed" || result.error === "db_read_failed")
    return "잠시 후 다시 시도해 주세요.";
  return getChartOrderPersistenceErrorMessage(result.error);
}

const applyEncounterOrderDrafts = applyPersistedOrderDrafts;
const applyEncounterOrderActions = applyPersistedOrderActions;

const OrderArea = memo(function OrderArea({
  actorKey,
  actorHeaders,
  bundle,
  chartCompleted,
  chartId,
  draftWriteDisabled: inheritedDraftWriteDisabled,
  collapseContentId,
  collapsed,
  loading,
  maximizeContext,
  focusOrderId,
  onCollapsedChange,
  onFocusOrderHandled,
  onNavigateToBilling,
  onNavigateToInstruction,
  onOrderCountChange,
  onUnconfirmedOrderCountChange,
  orderGroups,
  writeDisabled: inheritedWriteDisabled,
}: {
  actorKey: string;
  actorHeaders?: Record<string, string>;
  bundle: ChartBundle;
  /** A completed chart's orders are read-only for the vet-side actions (draft 4.1). */
  chartCompleted: boolean;
  chartId?: string;
  draftWriteDisabled: boolean;
  collapseContentId: string;
  collapsed: boolean;
  /** An order to reveal and highlight once, e.g. after "오더 차트로 이동" from a work screen. */
  focusOrderId?: string | null;
  loading: boolean;
  maximizeContext: ChartPanelMaximizeContext;
  onCollapsedChange: (collapsed: boolean) => void;
  onFocusOrderHandled?: () => void;
  onNavigateToBilling?: (invoiceId?: string, orderIds?: string[]) => void;
  onNavigateToInstruction?: (target: ChartInstructionTarget) => void;
  onOrderCountChange?: (count: number) => void;
  onUnconfirmedOrderCountChange?: (count: number) => void;
  orderGroups: ChartOrderGroup[];
  writeDisabled: boolean;
}) {
  const [maximized, setMaximized] = useState(false);
  const [orderDraftReadError, setOrderDraftReadError] = useState(false);
  const [initialOrderReadCompleted, setInitialOrderReadCompleted] = useState(false);
  const writeDisabled = inheritedWriteDisabled || !chartId || orderDraftReadError;
  const draftWriteDisabled = inheritedDraftWriteDisabled || orderDraftReadError;
  const orderRequestDisabled = writeDisabled || chartCompleted;
  const mutationChartId = chartId;
  const immediateInstructionReview = useTaskInstructionReview(bundle.encounter.workspaceId, [], undefined, "order", mutationChartId ?? bundle.encounter.id);
  const inOrderScope = useCallback(
    (row: ChartOrderDraftRow) =>
      Boolean(mutationChartId) &&
      (row.runtimeRow?.originChartId ?? row.order.originChartId ?? null) ===
        mutationChartId,
    [mutationChartId],
  );
  const orderFallbackRows = useMemo(
    () => getChartOrderDraftRows(orderGroups),
    [orderGroups],
  );
  const applyPersistedOrderDrafts: typeof applyEncounterOrderDrafts =
    useCallback(
      (rows, snapshots, workspaceId, options) => {
        const rowIds = new Set(rows.map((row) => row.order.id));
        const fallbackRows = [
          ...rows,
          ...orderFallbackRows.filter((row) => !rowIds.has(row.order.id)),
        ];
        return applyEncounterOrderDrafts(
          fallbackRows,
          snapshots,
          workspaceId,
          options,
        ).filter(inOrderScope);
      },
      [inOrderScope, orderFallbackRows],
    );
  const applyPersistedOrderActions: typeof applyEncounterOrderActions = useCallback((...args) => applyEncounterOrderActions(...args).filter(inOrderScope), [inOrderScope]);
  const [orderFilter, setOrderFilter] = useState<OrderFilter>("all");
  const initialDraftRows = useMemo(
    () => orderFallbackRows.filter(inOrderScope),
    [inOrderScope, orderFallbackRows],
  );
  const orderDraftSession = useChartOrderDraftSession(initialDraftRows);
  const {
    committedRows,
    setCommittedRows,
    draftRows,
    draftRowsRef,
    setDraftRows,
    orderDraftSaveState,
    orderNoticeVersion,
    setOrderDraftSaveState,
    orderDraftEtag,
    orderDraftEtagRef,
    setOrderDraftEtag,
    orderDraftReloadKey,
    setOrderDraftReloadKey,
    draftTouchedRef,
    draftEditVersionRef,
    draftSaveDelayMsRef,
    orderDraftFailedAutoSaveVersionRef,
    orderDraftConflictRef,
    orderDraftSaveInFlightRef,
    orderDraftSavePromiseRef,
    autoSaveDraftRef,
    inFlightDraftOrderIdsRef,
    pendingAddedOrderIdsRef,
    pendingRemovedRootOrderIdsRef,
    pendingRemovedRootOrderIds,
    setPendingRemovedRootOrderIds,
    markDraftTouched,
  } = orderDraftSession;
  const [selectedOrderIds, setSelectedOrderIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [orderActionDialogStage, setOrderActionDialogStage] =
    useState<OrderActionDialogType | null>(null);
  const [orderActionDialogOpen, setOrderActionDialogOpen] = useState(false);
  const orderActionDialog = orderActionDialogOpen ? orderActionDialogStage : null;
  const setOrderActionDialog = (stage: OrderActionDialogType | null) => {
    if (stage) setOrderActionDialogStage(stage);
    setOrderActionDialogOpen(stage !== null);
  };
  const orderConfirmationTriggerRef = useRef<HTMLElement | null>(null);
  const orderConfirmationFallbackRef = useRef<HTMLElement | null>(null);
  const orderConfirmationFinalFocus = () => {
    const trigger = orderConfirmationTriggerRef.current;
    const target = trigger?.isConnected ? trigger : orderConfirmationFallbackRef.current;
    orderConfirmationTriggerRef.current = null;
    orderConfirmationFallbackRef.current = null;
    return target?.isConnected ? target : null;
  };
  const [confirmationOrderIds, setConfirmationOrderIds] = useState<Set<string> | null>(null);
  const [confirmationSource, setConfirmationSource] = useState<
    "row" | "selection" | null
  >(null);
  const [deleteOrderIds, setDeleteOrderIds] = useState<string[]>([]);
  const [selectedBillingOrderIds, setSelectedBillingOrderIds] = useState<string[]>([]);
  const [billingRequesting, setBillingRequesting] = useState(false);
  const [billingUnfinishedAcknowledged, setBillingUnfinishedAcknowledged] = useState(false);
  const billingRequestPendingRef = useRef(false);
  const selectedBillingEtagRef = useRef<string | null>(null);
  const billingRequestAttemptRef = useRef<{ fingerprint: string; expectedEtag: string; idempotencyKey: string } | null>(null);
  const billingRequestScopeRef = useRef(0);
  useEffect(() => {
    const generation = ++billingRequestScopeRef.current;
    return () => { billingRequestScopeRef.current = generation + 1; };
  }, [bundle.encounter.workspaceId, bundle.encounter.id]);

  const [bulkOrderMutation, setBulkOrderMutation] = useState<ChartOrderBulkMutationDraft | null>(null);
  const [detailOrderId, setDetailOrderId] = useState<string | null>(null);
  const [historyOrderId, setHistoryOrderId] = useState<string | null>(null);
  const [orderExecution, setOrderExecution] =
    useState<ChartOrderExecutionReadModel>();
  const workScreenQueuesByTaskId = useMemo(() => new Map(
    orderExecution?.queues
      .filter(queue => getChartWorkScreenQueueType(queue.queueType))
      .map(queue => [queue.taskId, queue]),
  ), [orderExecution]);
  const [canCancelDispensingTreatmentOrders, setCanCancelDispensingTreatmentOrders] = useState(false);
  const [billingSummary, setBillingSummary] =
    useState<ChartOrderBillingSummary>();
  const billingSummaryRef = useRef<ChartOrderBillingSummary | undefined>(
    undefined,
  );
  const billingSummaryRequestSequenceRef = useRef(0);
  const [, setBillingSummaryFreshness] =
    useState<ChartOrderBillingSummaryFreshness>("loading");
  const [billingDrawerOpen, setBillingDrawerOpen] = useState(false);
  const [, setBillingSummaryError] = useState<string>();
  const [billingRequestError, setBillingRequestError] = useState<string>();
  const [prebillingSavingOrderIds, setPrebillingSavingOrderIds] = useState<
    Set<string>
  >(() => new Set());
  const prebillingSavingOrderIdsRef = useRef<Set<string>>(new Set());
  const [actualDispenseSavingOrderIds, setActualDispenseSavingOrderIds] =
    useState<Set<string>>(() => new Set());
  const actualDispenseSavingOrderIdsRef = useRef<Set<string>>(new Set());
  const actualDispensePendingOrderIdsRef = useRef<Set<string>>(new Set());
  const [intendedAssigneeOptionsByOrderId, setIntendedAssigneeOptionsByOrderId] =
    useState<Record<string, FulfillmentEligibleAssignee[]>>({});
  const [intendedAssigneeLoadingOrderIds, setIntendedAssigneeLoadingOrderIds] =
    useState<Set<string>>(() => new Set());
  const intendedAssigneeLoadingOrderIdsRef = useRef<Set<string>>(new Set());
  const [intendedAssigneeSavingOrderIds, setIntendedAssigneeSavingOrderIds] =
    useState<Set<string>>(() => new Set());
  const intendedAssigneeSavingOrderIdsRef = useRef<Set<string>>(new Set());
  const [draftInstruction, setDraftInstruction] = useState<{ orderId: string; text: string } | null>(null);
  const [instructionWorkItemId, setInstructionWorkItemId] = useState<string | null>(null);
  const openInstructionNavigation = useCallback((target: ChartInstructionTarget) => {
    onNavigateToInstruction?.(target);
  }, [onNavigateToInstruction]);
  const [confirmedEditId, setConfirmedEditId] = useState<string | null>(null);
  const [orderMutationDraft, setOrderMutationDraft] =
    useState<ChartOrderMutationDraft | null>(null);
  const [catalogDialogOpen, setCatalogDialogOpen] = useState(false);
  const [catalogInitialQuery, setCatalogInitialQuery] = useState("");
  const [quickAddRequested, setQuickAddOpen] = useState(false);
  const quickAddOpen = quickAddRequested && draftRows.length > 0 && !writeDisabled;
  const [quickAddQuery, setQuickAddQuery] = useState("");
  /** One category at a time, like the detailed order dialog. */
  const [quickAddCategory, setQuickAddCategory] = useState<ChartOrderCatalogRow["categoryGroup"]>();
  const [quickAddActiveIndex, setQuickAddActiveIndex] = useState(-1);
  const [quickAddedSourceKey, setQuickAddedSourceKey] = useState<string>();
  /** An order was added since the entry field was opened, so the hint asks for the next one. */
  const [quickAddContinuing, setQuickAddContinuing] = useState(false);
  const [quickAddHighlightedKey, setQuickAddHighlightedKey] = useState<string>();
  const quickAddResultsRef = useRef<HTMLDivElement>(null);
  const quickAddInputRef = useRef<HTMLInputElement>(null);
  const quickAddTriggerRef = useRef<HTMLButtonElement>(null);
  const [quickAddReturn, setQuickAddReturn] = useState(false);
  const quickAddPendingSourceKeysRef = useRef(new Set<string>());
  const quickAddOrderIds = useMemo(() => draftRows.map((row) => row.order.id), [draftRows]);
  const quickAddListId = useId();
  const quickAddCategoryLabel = quickAddCategory ? getChartOrderCatalogCategoryLabel(quickAddCategory) : undefined;
  /** Why the add button is off, shown beside it. */
  const quickAddDisabledReason = orderDraftSaveState === "conflict"
    ? "다른 기기의 변경과 충돌했습니다. 위 안내에서 서버 값을 다시 불러온 뒤 추가해 주세요."
    : orderDraftReadError
      ? "오더 정보를 불러오지 못했습니다. 위 안내에서 다시 불러온 뒤 추가해 주세요."
      : orderDraftSaveState === "loading"
        ? "오더를 불러오는 중입니다."
        : writeDisabled || draftWriteDisabled
          ? chartCompleted ? "완료된 차트에는 오더를 추가할 수 없습니다." : "현재 상태에서는 오더를 추가할 수 없습니다."
          : undefined;
  const setPreviewRequestSequenceRef = useRef(0);
  useEffect(() => () => { setPreviewRequestSequenceRef.current += 1; }, []);
  const catalogRequestSequenceRef = useRef(0);
  useEffect(() => () => { catalogRequestSequenceRef.current += 1; }, []);
  const catalogCacheKey = JSON.stringify([actorKey, bundle.encounter.workspaceId]);
  const prefetchedCatalogScopeRef = useRef<string | undefined>(undefined);
  const [catalogRows, setCatalogRows] = useState<ChartOrderCatalogRow[]>(
    () => getFreshChartOrderCatalog(catalogCacheKey) ?? [],
  );
  const [catalogSearchStatus, setCatalogSearchStatus] =
    useState<ChartOrderCatalogStatus>(() =>
      getFreshChartOrderCatalog(catalogCacheKey) ? "ready" : "idle",
    );
  const [catalogRefreshing, setCatalogRefreshing] = useState(false);
  const [catalogRefreshError, setCatalogRefreshError] = useState(false);
  // A retry keeps its notice in place until the answer arrives, so nothing else moves under the pointer.
  const [catalogRetrying, setCatalogRetrying] = useState(false);
  const catalogRefreshingRef = useRef(false);
  const catalogActorScope = JSON.stringify(actorHeaders ?? {});
  const catalogActorScopeRef = useRef(catalogActorScope);
  useLayoutEffect(() => {
    if (catalogActorScopeRef.current === catalogActorScope) return;
    catalogActorScopeRef.current = catalogActorScope;
    catalogRequestSequenceRef.current += 1;
    catalogRefreshingRef.current = false;
    setCatalogRows([]);
    setCatalogSearchStatus("idle");
    setCatalogRefreshing(false);
    setCatalogRefreshError(false);
    setQuickAddOpen(false);
    setQuickAddReturn(false);
    setCatalogDialogOpen(false);
  }, [catalogActorScope]);

  // Every set picked together stays here until the dialog adds them all at once.
  const [setConfigurations, setSetConfigurations] = useState<ChartOrderSetConfiguration[]>([]);
  const [setConfigurationOpen, setSetConfigurationOpen] = useState(false);
  const [setConfigurationApplying, setSetConfigurationApplying] = useState(false);
  const [unavailableAction, setUnavailableAction] = useState<{
    action: ChartUnavailableAction;
    targetName?: string;
  } | null>(null);
  const [orderSortState, setOrderSortState] =
    useState<ChartOrderSortState>(null);
  const pendingConfirmationRef = useRef<{
    actualRecords: ChartActualRecords;
    expectedEtag: string;
    idempotencyKey: string;
    orderIds: string[];
  } | null>(null);
  const orderLoading = loading || orderDraftSaveState === "loading";
  usePageReadiness(!initialOrderReadCompleted || orderLoading, `${actorKey}:${bundle.encounter.workspaceId}:${bundle.encounter.id}:${chartId}`);
  const pendingRemovalOrderIds = useMemo(
    () =>
      new Set(
        draftRows
          .filter(
            (row) => isChartOrderDraftRowInRootIds(row, pendingRemovedRootOrderIds),
          )
          .map((row) => row.order.id),
      ),
    [draftRows, pendingRemovedRootOrderIds],
  );
  const topLevelOrderRows = useMemo(
    () => draftRows.filter(isChartOrderTopLevelRow),
    [draftRows],
  );
  // Confirmation time of each order = when its first work request was created.
  const firstRequestedAtByOrderId = useMemo(() => {
    const times = new Map<string, string>();
    (orderExecution?.tasks ?? []).forEach((task) => {
      const current = times.get(task.orderId);
      if (!current || task.createdAt < current) times.set(task.orderId, task.createdAt);
    });
    return times;
  }, [orderExecution?.tasks]);
  // Orders already in this chart, for the "추가됨" mark and the repeat confirmation.
  const existingOrderIndex = useMemo(
    () => buildChartOrderExistingIndex(draftRows, { firstRequestedAtByOrderId }),
    [draftRows, firstRequestedAtByOrderId],
  );
  const [quickDuplicatePrompt, setQuickDuplicatePrompt] = useState<{
    row: ChartOrderCatalogRow;
    entries: readonly ChartOrderExistingIndexEntry[];
  } | null>(null);
  const orderRootId = useCallback(
    (row: ChartOrderDraftRow) =>
      row.runtimeRow?.parentOrderId ?? row.order.id,
    [],
  );
  const orderCountByType = useMemo(
    () =>
      draftRows.reduce<Record<ClinicalOrderType, Set<string>>>(
        (counts, row) => {
          counts[getChartOrderClinicalType(row)].add(orderRootId(row));
          return counts;
        },
        {
          clinical_lab: new Set(),
          consultation: new Set(),
          dispensing: new Set(),
          external_lab: new Set(),
          hospitalization: new Set(),
          imaging: new Set(),
          other: new Set(),
          system_exam: new Set(),
          treatment: new Set(),
        },
      ),
    [draftRows, orderRootId],
  );
  const orderTabItems = chartOrderTabs.map((tab) => ({
    ...tab,
    count:
      tab.value === "all"
        ? topLevelOrderRows.length
        : orderCountByType[tab.value].size,
  }));
  const orderSortLabel = orderSortState
    ? `정렬: ${chartOrderSortLabels[orderSortState.key]} ${orderSortState.direction === "asc" ? "오름차순" : "내림차순"}`
    : "정렬: 기본순";
  const pendingRemovalRowsVisible =
    orderDraftSaveState === "error" || orderDraftSaveState === "conflict";
  // The table rebuilds its column and row models when these identities
  // change. Keep them stable across unrelated renders.
  const visibleOrderRows = useMemo(() => {
    const filteredRootIds =
      orderFilter === "all" ? null : orderCountByType[orderFilter];
    return draftRows.filter(
      (row) =>
        (!filteredRootIds || filteredRootIds.has(orderRootId(row))) &&
        (pendingRemovalRowsVisible || !pendingRemovalOrderIds.has(row.order.id)),
    );
  }, [
    draftRows,
    orderCountByType,
    orderFilter,
    orderRootId,
    pendingRemovalOrderIds,
    pendingRemovalRowsVisible,
  ]);
  // Sets start expanded; only sets the user collapsed in this session are hidden.
  const [setExpansionOverrides, setSetExpansionOverrides] = useState<
    Record<string, boolean>
  >({});
  const [setChildMotionByParentId, setSetChildMotionByParentId] = useState<
    Record<string, ChartOrderSetChildMotion>
  >({});
  const setChildMotionTimersRef = useRef(new Map<string, number>());
  useEffect(() => {
    const timers = setChildMotionTimersRef.current;
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, []);
  const visibleSetParentRows = useMemo(
    () => visibleOrderRows.filter((row) => row.runtimeRow?.rowType === "set"),
    [visibleOrderRows],
  );
  const collapsedSetOrderIds = useMemo(
    () =>
      new Set(
        visibleSetParentRows
          .filter((row) => setExpansionOverrides[row.order.id] === false)
          .map((row) => row.order.id),
      ),
    [setExpansionOverrides, visibleSetParentRows],
  );
  // Child rows fade in after expanding and fade out before collapsing hides them.
  const toggleSetExpanded = (orderId: string) => {
    const expanded = collapsedSetOrderIds.has(orderId);
    const setOverride = () =>
      setSetExpansionOverrides((current) => ({ ...current, [orderId]: expanded }));
    const setMotion = (motion: ChartOrderSetChildMotion | null) =>
      setSetChildMotionByParentId((current) => {
        const next = { ...current };
        if (motion) next[orderId] = motion;
        else delete next[orderId];
        return next;
      });
    window.clearTimeout(setChildMotionTimersRef.current.get(orderId));
    setChildMotionTimersRef.current.delete(orderId);
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setMotion(null);
      setOverride();
      return;
    }
    if (expanded) setOverride();
    setMotion(expanded ? "enter" : "exit");
    const timer = window.setTimeout(() => {
      setChildMotionTimersRef.current.delete(orderId);
      if (!expanded) setOverride();
      setMotion(null);
    }, expanded ? CHART_ORDER_SET_CHILD_ENTER_MS : CHART_ORDER_SET_CHILD_EXIT_MS);
    setChildMotionTimersRef.current.set(orderId, timer);
  };
  const quickAddedRow = draftRows.find((row) => getChartDraftRowCatalogSourceKey(row) === quickAddedSourceKey);
  const quickAddedHidden = quickAddedRow && !visibleOrderRows.includes(quickAddedRow);
  // A work screen sends the user here for one order: show it, then highlight it briefly.
  const [navigationHighlightOrderId, setNavigationHighlightOrderId] = useState<string>();
  const [handledFocusOrderId, setHandledFocusOrderId] = useState<string | null>(null);
  if (!focusOrderId && handledFocusOrderId !== null) setHandledFocusOrderId(null);
  if (focusOrderId && initialOrderReadCompleted && handledFocusOrderId !== focusOrderId) {
    setHandledFocusOrderId(focusOrderId);
    const row = draftRows.find((candidate) => candidate.order.id === focusOrderId);
    if (row) {
      if (!visibleOrderRows.includes(row)) setOrderFilter("all");
      const parentOrderId = row.runtimeRow?.rowType === "set_child" ? row.runtimeRow.parentOrderId : undefined;
      if (parentOrderId && setExpansionOverrides[parentOrderId] === false) {
        setSetExpansionOverrides((current) => ({ ...current, [parentOrderId]: true }));
      }
      setNavigationHighlightOrderId(row.order.id);
    }
  }
  useEffect(() => {
    if (handledFocusOrderId) onFocusOrderHandled?.();
  }, [handledFocusOrderId, onFocusOrderHandled]);
  /** Shows one order in the table (clearing a hiding filter, opening its set) and highlights it briefly. */
  const revealOrderRow = (orderId: string) => {
    const row = draftRowsRef.current.find((candidate) => candidate.order.id === orderId);
    if (!row) return;
    if (!visibleOrderRows.includes(row)) setOrderFilter("all");
    const parentOrderId = row.runtimeRow?.rowType === "set_child" ? row.runtimeRow.parentOrderId : undefined;
    if (parentOrderId && setExpansionOverrides[parentOrderId] === false) {
      setSetExpansionOverrides((current) => ({ ...current, [parentOrderId]: true }));
    }
    setNavigationHighlightOrderId(row.order.id);
  };
  /** "기존 오더 수정하기": a confirmed order opens its edit dialog; a draft is edited in the table. */
  const openExistingOrderEdit = (entry: ChartOrderExistingIndexEntry) => {
    const row = draftRowsRef.current.find((candidate) => candidate.order.id === entry.orderId);
    if (!row) return;
    if (
      isChartOrderConfirmedRow(row) &&
      !chartCompleted &&
      supportsConfirmedOrderEdit(getChartOrderClinicalType(row))
    ) {
      setConfirmedEditId(row.order.id);
      return;
    }
    revealOrderRow(row.order.id);
  };
  useEffect(() => {
    if (navigationHighlightOrderId && collapsed) onCollapsedChange(false);
  }, [collapsed, navigationHighlightOrderId, onCollapsedChange]);
  useEffect(() => {
    if (!navigationHighlightOrderId) return;
    const frame = window.requestAnimationFrame(() => {
      document.querySelector<HTMLElement>(`[data-testid="chart-order-row-${CSS.escape(navigationHighlightOrderId)}"]`)
        ?.scrollIntoView({ block: "center", inline: "nearest", behavior: "auto" });
    });
    const timer = window.setTimeout(() => setNavigationHighlightOrderId(undefined), ORDER_NAVIGATION_HIGHLIGHT_MS);
    return () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(timer);
    };
  }, [navigationHighlightOrderId]);
  /** `rows` is what the list shows. `matchCount` ignores the category, so an empty category can say what it hides. */
  const quickAddSearch = useMemo(() => {
    const query = quickAddQuery.trim().toLocaleLowerCase();
    if ((!query && !quickAddCategory) || catalogSearchStatus !== "ready") return { rows: [], matchCount: 0 };
    const rank = (row: ChartOrderCatalogRow) => {
      const name = row.displayName.toLocaleLowerCase();
      return name === query ? 0 : name.startsWith(query) ? 1 : 2;
    };
    const matches = catalogRows.filter((row) =>
      isCatalogCandidateTargetingPatient(row, bundle.patient.species) &&
      (!query || [row.displayName, row.billingName].some((name) => name.toLocaleLowerCase().includes(query))),
    );
    // A category alone lists that category in catalog order.
    if (query) matches.sort((left, right) => rank(left) - rank(right));
    return {
      rows: quickAddCategory ? matches.filter((row) => row.categoryGroup === quickAddCategory) : matches,
      matchCount: matches.length,
    };
  }, [bundle.patient.species, catalogRows, catalogSearchStatus, quickAddCategory, quickAddQuery]);
  const quickAddCandidates = quickAddSearch.rows;
  // Orders already in the chart stay selectable: picking one asks before adding it again.
  const quickAddEligibleIndexes = quickAddCandidates.map((_row, index) => index);
  const quickAddActive = quickAddEligibleIndexes.includes(quickAddActiveIndex)
    ? quickAddActiveIndex : (quickAddEligibleIndexes[0] ?? -1);
  useEffect(() => {
    quickAddPendingSourceKeysRef.current.clear();
  }, [draftRows]);
  useEffect(() => {
    if (quickAddOpen) quickAddInputRef.current?.focus({ preventScroll: true });
  }, [quickAddOpen]);
  useEffect(() => {
    const results = quickAddResultsRef.current;
    const active = document.getElementById(`${quickAddListId}-${quickAddActive}`);
    if (!quickAddOpen || !results || !active) return;
    const revealActive = () => {
      const viewport = results.getBoundingClientRect();
      const option = active.getBoundingClientRect();
      // Popover opening scales visual pixels; scrollTop uses layout pixels.
      const scaleY = viewport.height / results.offsetHeight || 1;
      if (option.top < viewport.top) results.scrollTop -= (viewport.top - option.top) / scaleY;
      else if (option.bottom > viewport.bottom) results.scrollTop += (option.bottom - viewport.bottom) / scaleY;
    };
    revealActive();
    const observer = new ResizeObserver(revealActive);
    observer.observe(results);
    return () => observer.disconnect();
  }, [quickAddActive, quickAddListId, quickAddOpen, quickAddQuery]);
  useEffect(() => {
    if (!quickAddHighlightedKey) return;
    const timer = window.setTimeout(() => setQuickAddHighlightedKey(undefined), 1500);
    return () => window.clearTimeout(timer);
  }, [quickAddHighlightedKey]);
  const selectedAmount = draftRows.reduce((sum, row) => {
    if (!selectedOrderIds.has(row.order.id)) return sum;

    return sum + getChartOrderScopedChargeAmount(row);
  }, 0);
  const localBillingSummary = useMemo<ChartOrderBillingSummary>(() => {
    const activeRows = draftRows.filter(
      (row) => row.order.status !== "cancelled",
    );
    const activeTopLevelRows = activeRows.filter(isChartOrderTopLevelRow);
    const confirmedRows = activeRows.filter(isChartOrderConfirmedRow);
    const confirmedTopLevelRows = activeTopLevelRows.filter(
      isChartOrderConfirmedRow,
    );
    const draftOnlyRows = activeRows.filter(
      (row) => !isChartOrderConfirmedRow(row),
    );
    const draftTopLevelRows = activeTopLevelRows.filter(
      (row) => !isChartOrderConfirmedRow(row),
    );
    const confirmedAmount = confirmedRows.reduce(
      (sum, row) => sum + getChartOrderScopedChargeAmount(row),
      0,
    );
    const draftAmount = draftOnlyRows.reduce(
      (sum, row) => sum + getChartOrderScopedChargeAmount(row),
      0,
    );
    const billableRows = activeRows.filter(
      (row) => getChartOrderDraftBillableAmount(row) > 0,
    );
    const discount = billableRows.reduce(
      (sum, row) => sum + Math.max(0, -getChartOrderAdjustmentAmount(row)),
      0,
    );
    const surcharge = billableRows.reduce(
      (sum, row) => sum + Math.max(0, getChartOrderAdjustmentAmount(row)),
      0,
    );
    const requestableRows = confirmedRows.filter(
      (row) =>
        row.billingCandidateStatus === "candidate_created" &&
        getChartOrderScopedChargeAmount(row) > 0,
    );
    const requestableRootIds = new Set(
      requestableRows.map((row) => orderRootId(row)),
    );
    const requestedRows = confirmedTopLevelRows.filter(
      (row) => row.billingCandidateStatus === "invoice_linked",
    );
    const gross = confirmedAmount + draftAmount + discount - surcharge;
    return {
      workspaceId: bundle.encounter.workspaceId,
      encounterId: bundle.encounter.id,
      etag: '"local-summary"',
      generatedAt: new Date(0).toISOString(),
      currency: "KRW",
      context: null,
      invoiceId: null,
      orderCounts: {
        total: activeTopLevelRows.length,
        confirmed: confirmedTopLevelRows.length,
        draft: draftTopLevelRows.length,
        recheck: activeTopLevelRows.filter(
          (row) => row.order.status === "re_requested",
        ).length,
        requested: requestedRows.length,
        requestable: requestableRootIds.size,
        cancelled: draftRows.filter(
          (row) =>
            row.order.status === "cancelled" && isChartOrderTopLevelRow(row),
        ).length,
      },
      amounts: {
        gross,
        confirmed: confirmedAmount,
        draft: draftAmount,
        discount,
        surcharge,
        tax: 0,
        paid: 0,
        outstanding: 0,
        estimatedTotal: confirmedAmount + draftAmount,
        requestableTotal: requestableRows.reduce(
          (sum, row) => sum + getChartOrderScopedChargeAmount(row),
          0,
        ),
      },
      requestableOrderIds: requestableRows.map((row) => row.order.id),
      unfinishedOrders: [],
    };
  }, [bundle.encounter.id, bundle.encounter.workspaceId, draftRows, orderRootId]);
  useEffect(() => {
    onOrderCountChange?.(localBillingSummary.orderCounts.total);
  }, [localBillingSummary.orderCounts.total, onOrderCountChange]);
  const selectedOrderRows = draftRows.filter(({ order }) =>
    selectedOrderIds.has(order.id),
  );
  const confirmationTargetOrderIds = confirmationOrderIds ?? selectedOrderIds;
  const confirmationSelectedOrderRows = draftRows.filter(
    (row) => isChartOrderTopLevelRow(row) && confirmationTargetOrderIds.has(row.order.id),
  );
  const confirmationReviewRows = confirmationSelectedOrderRows.map((row) => {
    const members = draftRows.filter(candidate => orderRootId(candidate) === row.order.id);
    const persistedChildren = members.filter(candidate =>
      candidate.runtimeRow?.rowType === "set_child" && isChartOrderSetChildIncluded(candidate),
    );
    return {
      row,
      amount: members.reduce((sum, member) => sum + getChartOrderScopedChargeAmount(member), 0),
      setChildNames: row.runtimeRow?.rowType === "set" || row.catalogSearchRow?.rowType === "set" || row.setPreview
        ? row.runtimeRow
          ? persistedChildren.map(child => child.order.displayName)
          : (row.setPreview?.items ?? []).filter(item => item.selected).map(getChartOrderSetPreviewItemDisplayName)
        : [],
    };
  });
  const confirmationReviewAmount = confirmationReviewRows.reduce(
    (sum, item) => sum + item.amount,
    0,
  );
  const [chartActualDrafts, setChartActualDrafts] = useState<Record<string, ChartActualDraft>>({});
  const getChartActualRowsForSelection = (orderIds: Set<string>): ChartActualConfirmationRow[] =>
    draftRows.flatMap(row => {
      const type = getChartOrderClinicalType(row);
      const selected = orderIds.has(row.order.id) || (row.runtimeRow?.parentOrderId && orderIds.has(row.runtimeRow.parentOrderId));
      const destination = row.runtimeRow ? row.runtimeRow.destinationModule : getChartOrderCanonicalDefaults(row.order).destinationModule;
      return selected && row.runtimeRow?.rowType !== "set" && !isChartOrderConfirmedRow(row) && !destination && isChartActualType(type) && !isDeferredChartPlan(type, row.detailSchemaVersion)
        ? [{ orderId: row.order.id, name: row.order.displayName, type, findingSummary: typeof row.detailInputs.findingSummary === "string" ? row.detailInputs.findingSummary : undefined }] : [];
    });
  const chartActualRows = getChartActualRowsForSelection(confirmationTargetOrderIds);
  const chartActualRecords = buildChartActualRecords(chartActualRows, chartActualDrafts);
  const deletedDraftOrderCount = committedRows.filter(
    (row) =>
      !isChartOrderConfirmedRow(row) &&
      (pendingRemovedRootOrderIds.has(row.order.id) ||
        draftRows.every((draftRow) => draftRow.order.id !== row.order.id)),
  ).length;
  const changedDraftOrderCount =
    draftRows.filter((row) => {
      if (isChartOrderConfirmedRow(row)) return false;
      const committedRow = committedRows.find(
        ({ order }) => order.id === row.order.id,
      );

      return committedRow ? isChartOrderDraftRowDirty(row) : true;
    }).length + deletedDraftOrderCount;
  const { draftSaveInvalidOrderIds, confirmationInvalidOrderIds } = useMemo(() => {
    const draftSaveInvalidOrderIds = new Set<string>();
    const confirmationInvalidOrderIds = new Set<string>();
    for (const row of draftRows) {
      if (pendingRemovalOrderIds.has(row.order.id)) continue;
      if (getDraftQuantity(row.quantityInput) === null) {
        draftSaveInvalidOrderIds.add(row.order.id);
        confirmationInvalidOrderIds.add(row.order.id);
      }
      if (
        isChartOrderConfirmedRow(row) ||
        row.runtimeRow?.rowType === "set" ||
        !isChartOrderSetChildIncluded(row)
      ) {
        continue;
      }
      const partialValidation = validateClinicalOrderDetailInputs({
        clinicalOrderType: getChartOrderClinicalType(row),
        detailInputs: row.detailInputs,
        requireComplete: false,
        schemaVersion: row.detailSchemaVersion,
      });
      if (!partialValidation.valid) {
        draftSaveInvalidOrderIds.add(row.order.id);
        confirmationInvalidOrderIds.add(row.order.id);
      }
      const confirmationValidation = validateClinicalOrderDetailInputs({
        clinicalOrderType: getChartOrderClinicalType(row),
        detailInputs: row.detailInputs,
        requireComplete: true,
        schemaVersion: row.detailSchemaVersion,
      });
      if (!confirmationValidation.valid) {
        confirmationInvalidOrderIds.add(row.order.id);
        if (row.runtimeRow?.parentOrderId) {
          confirmationInvalidOrderIds.add(row.runtimeRow.parentOrderId);
        }
      }
      if (!isChartOrderActualDispenseConfirmationValid(row)) {
        confirmationInvalidOrderIds.add(row.order.id);
        if (row.runtimeRow?.parentOrderId) {
          confirmationInvalidOrderIds.add(row.runtimeRow.parentOrderId);
        }
      }
    }
    return { draftSaveInvalidOrderIds, confirmationInvalidOrderIds };
  }, [draftRows, pendingRemovalOrderIds]);
  const orderConfirmationCounts = topLevelOrderRows.reduce(
    (counts, row) => {
      counts[
        getChartOrderConfirmationState(row, confirmationInvalidOrderIds)
      ] += 1;
      return counts;
    },
    { confirmed: 0, invalid: 0, ready: 0 },
  );
  // Unknown counts (orders still loading or failed to load) report 0.
  const unconfirmedOrderCount =
    !initialOrderReadCompleted || orderDraftReadError || orderDraftSaveState === "loading"
      ? 0
      : orderConfirmationCounts.ready + orderConfirmationCounts.invalid;
  useEffect(() => {
    onUnconfirmedOrderCountChange?.(unconfirmedOrderCount);
  }, [onUnconfirmedOrderCountChange, unconfirmedOrderCount]);
  const hasDraftChanges = changedDraftOrderCount > 0;
  const canUpdateOrders =
    hasDraftChanges &&
    draftSaveInvalidOrderIds.size === 0 &&
    orderDraftSaveState !== "conflict";
  const deleteTargetRows = draftRows.filter(({ order }) =>
    deleteOrderIds.includes(order.id),
  );
  const detailOrderRow = draftRows.find(
    ({ order }) => order.id === detailOrderId,
  );
  const historyOrderRow = draftRows.find(
    ({ order }) => order.id === historyOrderId,
  );
  const mutationOrderRow = draftRows.find(
    ({ order }) => order.id === orderMutationDraft?.orderId,
  );
  const [orderTableDensity, setOrderTableDensity] =
    useState<EmrTableDensity>("standard");
  const { toolbarRef: orderToolbarRef, compact: compactToolbarActions } =
    useToolbarOverflow<HTMLDivElement>(
      [orderSortState?.key, orderTableDensity, ...orderTabItems.map((tab) => tab.count)].join("|"),
    );
  const handleOrderSort = (key: ChartOrderSortKey) => {
    setOrderSortState((current) => {
      if (current?.key !== key) return { direction: "asc", key };
      if (current.direction === "asc") return { direction: "desc", key };

      return null;
    });
  };
  const updateDraftRow = (
    orderId: string,
    nextFields: Partial<
      Pick<ChartOrderDraftRow, "billingName" | "quantityInput">
    >,
  ) => {
    if (writeDisabled || draftWriteDisabled) return;
    markDraftTouched();
    setDraftRows((currentRows) => {
      const target = currentRows.find((row) => row.order.id === orderId);
      const nextRows = currentRows.map((row) =>
        row.order.id === orderId
          ? {
              ...row,
              ...nextFields,
            }
          : row,
      );
      if (
        target?.runtimeRow?.rowType !== "set_child" ||
        nextFields.quantityInput === undefined
      ) {
        return nextRows;
      }

      const quantity = getDraftQuantity(nextFields.quantityInput);
      if (quantity === null || !target.runtimeRow.parentOrderId) {
        return nextRows;
      }
      return nextRows.map((row) => {
        if (row.order.id !== target.runtimeRow?.parentOrderId) return row;
        const currentIntent =
          row.setSelectionIntent ??
          getChartOrderSetSelectionIntentForDraftRow(row);
        if (!currentIntent) return row;
        return {
          ...row,
          setSelectionIntent: {
            ...currentIntent,
            items: currentIntent.items.map((item) =>
              item.revisionItemId === target.runtimeRow?.sourceSetRevisionItemId
                ? { ...item, quantity }
                : item,
            ),
          },
        };
      });
    });
  };
  const updateDraftDetailInput = (
    orderId: string,
    fieldKey: string,
    value: unknown | undefined,
  ) => {
    if (writeDisabled || draftWriteDisabled) return;
    markDraftTouched();
    setDraftRows((currentRows) =>
      currentRows.map((row) => {
        if (row.order.id !== orderId || isChartOrderConfirmedRow(row)) {
          return row;
        }
        const detailInputs = { ...row.detailInputs };
        if (value === undefined || value === "") {
          delete detailInputs[fieldKey];
        } else {
          detailInputs[fieldKey] = value;
        }
        if (getChartOrderClinicalType(row) === "dispensing") {
          const updated = updateDispensingPrescriptionWithUnits(row.detailInputs, fieldKey, value, getChartOrderAuthority(row));
          if (!updated.ok) { toast.error(updated.message, { id: `${orderId}:unit-conversion` }); return row; }
          return { ...row, detailInputs: updated.inputs };
        }
        return { ...row, detailInputs };
      }),
    );
  };
  const updateDraftPriority = (
    orderId: string,
    priority: ClinicalOrderPriority,
  ) => {
    if (writeDisabled || draftWriteDisabled) return;
    markDraftTouched("discrete");
    setDraftRows((currentRows) =>
      currentRows.map((row) =>
        row.order.id === orderId && !isChartOrderConfirmedRow(row)
          ? {
              ...row,
              order: { ...row.order, priority },
              priority,
            }
          : row,
      ),
    );
  };
  const toggleSetChild = (orderId: string) => {
    if (writeDisabled || draftWriteDisabled) return;
    markDraftTouched("discrete");
    setDraftRows((currentRows) => {
      const child = currentRows.find((row) => row.order.id === orderId);
      const parentId = child?.runtimeRow?.parentOrderId;
      const revisionItemId = child?.runtimeRow?.sourceSetRevisionItemId;
      if (!child || !parentId || !revisionItemId) return currentRows;
      const included = isChartOrderSetChildIncluded(child);
      return currentRows.map((row) => {
        if (row.order.id === orderId) {
          return { ...row, setChildIncluded: !included };
        }
        if (row.order.id !== parentId || isChartOrderConfirmedRow(row)) {
          return row;
        }
        const currentIntent =
          row.setSelectionIntent ??
          getChartOrderSetSelectionIntentForDraftRow(row);
        if (!currentIntent) return row;
        return {
          ...row,
          setPreview: row.setPreview
            ? {
                ...row.setPreview,
                items: row.setPreview.items.map((item) =>
                  item.revisionItemId === revisionItemId
                    ? { ...item, selected: !included }
                    : item,
                ),
              }
            : row.setPreview,
          setSelectionIntent: {
            ...currentIntent,
            items: currentIntent.items.map((item) =>
              item.revisionItemId === revisionItemId
                ? { ...item, selected: !included }
                : item,
            ),
          },
        };
      });
    });
  };
  const loadCatalogRows = useCallback(async ({ reuse = false, force = false } = {}) => {
    if (catalogRefreshingRef.current) return;
    const cached = force ? null : getFreshChartOrderCatalog(catalogCacheKey);
    if (cached) {
      setCatalogRows(cached);
      setCatalogSearchStatus("ready");
      setCatalogRefreshError(false);
      return;
    }

    const sequence = ++catalogRequestSequenceRef.current;
    const keepRows = reuse && catalogSearchStatus === "ready";
    catalogRefreshingRef.current = true;
    setCatalogRefreshing(keepRows);
    setCatalogRefreshError(false);
    if (!keepRows) {
      setCatalogRows([]);
      setCatalogSearchStatus("loading");
    }
    const result = await loadCachedChartOrderCatalog({
      actorHeaders,
      cacheKey: catalogCacheKey,
      force,
      workspaceId: bundle.encounter.workspaceId,
    });
    if (sequence !== catalogRequestSequenceRef.current) return;
    catalogRefreshingRef.current = false;
    setCatalogRefreshing(false);
    if (!result.ok) {
      const denied = result.status === 401 || result.status === 403;
      if (keepRows && !denied) {
        setCatalogRefreshError(true);
      } else {
        setCatalogRows([]);
        setCatalogSearchStatus(denied ? "denied" : "error");
      }
      return;
    }
    setCatalogRows(result.rows);
    setCatalogSearchStatus("ready");
  }, [actorHeaders, bundle.encounter.workspaceId, catalogCacheKey, catalogSearchStatus]);
  useEffect(() => {
    if (writeDisabled || draftWriteDisabled || actorKey.startsWith("signed-out:") || prefetchedCatalogScopeRef.current === catalogCacheKey) return;
    const prefetch = window.setTimeout(() => {
      prefetchedCatalogScopeRef.current = catalogCacheKey;
      void loadCatalogRows();
    }, 0);
    return () => window.clearTimeout(prefetch);
  }, [actorKey, catalogCacheKey, draftWriteDisabled, loadCatalogRows, writeDisabled]);
  const openCatalogDialog = () => {
    if (writeDisabled || draftWriteDisabled) return;
    setCatalogInitialQuery("");
    setQuickAddReturn(false);
    setQuickAddOpen(false);
    if (collapsed) onCollapsedChange(false);
    setCatalogDialogOpen(true);
    void loadCatalogRows();
  };
  const openQuickAdd = () => {
    if (writeDisabled || draftWriteDisabled || !draftRowsRef.current.length || orderDraftSaveState === "loading" || orderDraftSaveState === "conflict") return;
    setQuickAddReturn(false);
    setQuickAddOpen(true);
    setQuickAddActiveIndex(-1);
    setQuickAddContinuing(false);
    void loadCatalogRows({ reuse: true, force: true });
  };
  const closeQuickAdd = (restoreFocus = false) => {
    setQuickAddReturn(false);
    setQuickAddOpen(false);
    if (restoreFocus) requestAnimationFrame(() => quickAddTriggerRef.current?.focus({ preventScroll: true }));
  };
  const returnToQuickAdd = () => {
    if (!quickAddReturn || setConfigurationOpen || catalogDialogOpen || writeDisabled || !draftRowsRef.current.length) return false;
    setQuickAddOpen(true);
    requestAnimationFrame(() => quickAddInputRef.current?.focus({ preventScroll: true }));
    return quickAddInputRef.current ?? false;
  };
  const retryCatalogRows = async (options?: { reuse?: boolean; force?: boolean }) => {
    setCatalogRetrying(true);
    try {
      await loadCatalogRows(options);
    } finally {
      setCatalogRetrying(false);
    }
  };
  const openDetailedOrderSearch = () => {
    if (writeDisabled || draftWriteDisabled) return;
    setQuickAddReturn(true);
    setCatalogInitialQuery(quickAddQuery);
    setQuickAddOpen(false);
    setCatalogDialogOpen(true);
    void loadCatalogRows();
  };
  /** Also makes every preview still on its way for this batch stale. */
  const resetSetConfiguration = () => {
    setPreviewRequestSequenceRef.current += 1;
    setSetConfigurationOpen(false);
    setSetConfigurationApplying(false);
  };
  /** Closing the dialog adds none of the picked sets. */
  const closeSetConfiguration = () => {
    resetSetConfiguration();
    // Cancel, the close button, Escape and an outside click all end here, so each one says nothing was added.
    toast.info(`${getChartOrderSetsToastName(setConfigurations)}를 추가하지 않았습니다`);
    if (quickAddReturn) setQuickAddOpen(true);
    quickAddPendingSourceKeysRef.current.clear();
  };
  const loadSetPreview = (
    row: ChartOrderCatalogRow,
    selectionIntent: ChartOrderSetSelectionIntent,
  ) =>
    loadChartOrderSetPreview({
      actorHeaders,
      encounterId: bundle.encounter.id,
      orderSetId: row.sourceSetId ?? row.sourcePresetId,
      revisionId: row.sourceSetRevisionId ?? "",
      selectionIntent,
      workspaceId: bundle.encounter.workspaceId,
    });
  const updateSetConfiguration = (
    key: string,
    change: Partial<ChartOrderSetConfiguration>,
  ) =>
    setSetConfigurations((current) =>
      current.map((entry) => (entry.key === key ? { ...entry, ...change } : entry)),
    );
  /** Loads the default composition of one picked set. The other sets keep what the user checked. */
  const requestSetPreview = async (
    { key, row }: Pick<ChartOrderSetConfiguration, "key" | "row">,
    rangeInput?: number,
  ) => {
    const batch = setPreviewRequestSequenceRef.current;
    updateSetConfiguration(key, { loading: true, error: undefined });
    const result = await loadSetPreview(
      row,
      rangeInput === undefined ? { items: [] } : { items: [], rangeInput },
    );
    if (batch !== setPreviewRequestSequenceRef.current) return;
    updateSetConfiguration(
      key,
      result.ok
        ? { loading: false, preview: result.preview, englishNames: result.itemEnglishNames }
        : { loading: false, error: getChartOrderSetPreviewErrorMessage(result) },
    );
  };
  const appendCatalogRowsToDraft = (rows: ChartOrderCatalogRow[]) => {
    if (!rows.length) return;
    const firstSortOrder = draftRowsRef.current.length + 1;
    const appendedRows = rows.map((row, index) =>
      buildChartOrderDraftRowFromCatalog({
        bundle,
        chartId: mutationChartId!,
        row,
        sortOrder: (firstSortOrder + index) * 10,
      }),
    );
    appendedRows.forEach((row) =>
      pendingAddedOrderIdsRef.current.add(row.order.id),
    );
    markDraftTouched("discrete");
    setDraftRows((currentRows) => [...currentRows, ...appendedRows]);
    toast.info(`선택한 Order ${appendedRows.length}개를 추가했어요 · 저장 중`);
  };
  /** Individual orders go in right away; all picked sets open together in one dialog. */
  const processCatalogSelection = (rows: ChartOrderCatalogRow[]) => {
    appendCatalogRowsToDraft(rows.filter((row) => row.rowType !== "set"));
    const setRows = rows.filter((row) => row.rowType === "set");
    if (!setRows.length) return;

    const batch = ++setPreviewRequestSequenceRef.current;
    const configurations = setRows.map((row, index): ChartOrderSetConfiguration => ({
      key: `${batch}-${index}`,
      row,
      displayName: row.displayName,
      isRangePrice: row.sourceSetAmountBasis === "range_price",
      rangeBasis: row.sourceSetRangeBasis,
      rangeInput: "",
      preview: null,
      loading: false,
    }));
    setSetConfigurations(configurations);
    setSetConfigurationApplying(false);
    setSetConfigurationOpen(true);
    setCatalogDialogOpen(false);
    if (collapsed) onCollapsedChange(false);
    configurations.forEach((entry) => {
      if (!entry.isRangePrice) void requestSetPreview(entry);
    });
  };
  const addQuickCandidate = (candidate: ChartOrderCatalogRow, { repeatConfirmed = false } = {}) => {
    if (writeDisabled || catalogRefreshingRef.current || catalogRefreshError || catalogSearchStatus !== "ready" || orderDraftSaveState === "loading" || orderDraftSaveState === "conflict") return;
    const key = getChartCatalogSourceKey(candidate);
    const present = draftRowsRef.current.some((row) => getChartDraftRowCatalogSourceKey(row) === key);
    // A second Enter before the first add reaches the table is not a repeat the user chose.
    if (quickAddPendingSourceKeysRef.current.has(key) && !present) return;
    if (!repeatConfirmed) {
      const entries = existingOrderIndex.get(key);
      if (entries?.length) {
        setQuickDuplicatePrompt({ row: candidate, entries });
        return;
      }
    }
    quickAddPendingSourceKeysRef.current.add(key);
    if (candidate.rowType === "set") {
      setQuickAddReturn(true);
      setQuickAddOpen(false);
    } else {
      setQuickAddQuery("");
      setQuickAddActiveIndex(-1);
      setQuickAddedSourceKey(key);
      setQuickAddContinuing(true);
      setQuickAddHighlightedKey(key);
    }
    processCatalogSelection([candidate]);
  };
  const chooseQuickAddCategory = (category: ChartOrderCatalogRow["categoryGroup"] | undefined) => {
    setQuickAddCategory(category);
    setQuickAddActiveIndex(-1);
    if (quickAddResultsRef.current) quickAddResultsRef.current.scrollTop = 0;
  };
  const handleQuickAddKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing || event.keyCode === 229) return;
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      closeQuickAdd(true);
    } else if (event.key === "Enter") {
      event.preventDefault();
      if (quickAddActive >= 0) addQuickCandidate(quickAddCandidates[quickAddActive]);
    } else if (event.key === "Backspace" && !quickAddQuery && quickAddCategory) {
      event.preventDefault();
      chooseQuickAddCategory(undefined);
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!quickAddEligibleIndexes.length) return;
      const current = quickAddEligibleIndexes.indexOf(quickAddActive);
      const offset = event.key === "ArrowDown" ? 1 : -1;
      setQuickAddActiveIndex(quickAddEligibleIndexes[(current + offset + quickAddEligibleIndexes.length) % quickAddEligibleIndexes.length]);
    }
  };
  /** Adds exactly what was picked this time. Repeats were confirmed in the dialog; each becomes a new order. */
  const applyCatalogSelection = (rows: ChartOrderCatalogRow[]) => {
    if (writeDisabled || draftWriteDisabled) return;
    if (rows.length) processCatalogSelection(rows);
  };
  /** Checked set items that repeat an order in the chart, or an item of another set picked with it. */
  const findSetMemberDuplicates = (
    selections: ChartOrderSetConfigurationSelection[],
  ) => {
    const picked = selections.flatMap((selection) => {
      const configuration = setConfigurations.find(({ key }) => key === selection.key);
      return configuration
        ? [{ ...selection, configuration, setSourceKey: getChartCatalogSourceKey(configuration.row) }]
        : [];
    });
    return findChartOrderSetBatchDuplicates(
      buildChartOrderExistingIndex(draftRowsRef.current, { firstRequestedAtByOrderId }),
      picked.map(({ configuration, selectedCatalogItemIds, setSourceKey }) => ({
        setSourceKey,
        setName: configuration.displayName,
        items: (configuration.preview?.items ?? [])
          .filter((item) => selectedCatalogItemIds.includes(item.workspaceCatalogItemId))
          .map((item) => ({
            catalogItemId: item.workspaceCatalogItemId,
            name: getChartOrderSetPreviewItemName(item),
          })),
      })),
    );
  };
  /** Adds every chosen set in one step, or none of them when the server refuses one. */
  const applySetConfigurations = async (
    selections: ChartOrderSetConfigurationSelection[],
  ) => {
    if (writeDisabled || setConfigurationApplying) return;
    const picked = selections.flatMap(({ key, intent }) => {
      const configuration = setConfigurations.find((entry) => entry.key === key);
      return configuration ? [{ key, intent, row: configuration.row }] : [];
    });
    if (!picked.length) return;
    const batch = setPreviewRequestSequenceRef.current;
    setSetConfigurationApplying(true);
    // An earlier error stays until the answer: removing it now would move the dialog under a second click.
    const results = await Promise.all(
      picked.map(async (entry) => ({
        ...entry,
        result: await loadSetPreview(entry.row, entry.intent),
      })),
    );
    if (batch !== setPreviewRequestSequenceRef.current) return;

    const appendedRows = results.flatMap(({ intent, result, row }, index) =>
      result.ok
        ? [
            buildChartOrderDraftRowFromCatalog({
              bundle,
              chartId: mutationChartId!,
              row,
              setPreview: result.preview,
              setSelectionIntent: intent,
              sortOrder: (draftRowsRef.current.length + 1 + index) * 10,
            }),
          ]
        : [],
    );
    if (appendedRows.length < results.length) {
      setSetConfigurationApplying(false);
      results.forEach(({ key, result }) => {
        updateSetConfiguration(key, { error: result.ok ? undefined : getChartOrderSetPreviewErrorMessage(result) });
      });
      return;
    }
    appendedRows.forEach((row) => pendingAddedOrderIdsRef.current.add(row.order.id));
    markDraftTouched("discrete");
    setDraftRows((currentRows) => [...currentRows, ...appendedRows]);
    toast.info(`${getChartOrderSetsToastName(picked.map(({ row }) => row))}를 추가했어요 · 저장 중`);
    if (quickAddReturn) {
      const sourceKey = getChartCatalogSourceKey(picked[0].row);
      setQuickAddQuery("");
      setQuickAddedSourceKey(sourceKey);
      setQuickAddContinuing(true);
      setQuickAddHighlightedKey(sourceKey);
      setQuickAddOpen(true);
    }
    resetSetConfiguration();
  };
  const resetDraftRows = () => {
    if (writeDisabled) return;
    draftTouchedRef.current = false;
    draftSaveDelayMsRef.current = chartOrderContinuousSaveDelayMs;
    orderDraftFailedAutoSaveVersionRef.current = null;
    pendingAddedOrderIdsRef.current.clear();
    inFlightDraftOrderIdsRef.current.clear();
    pendingRemovedRootOrderIdsRef.current.clear();
    setPendingRemovedRootOrderIds(new Set());
    setDraftRows(committedRows);
    setSelectedOrderIds((current) => {
      const next = new Set(current);
      const committedOrderIds = new Set(
        committedRows.map(({ order }) => order.id),
      );

      next.forEach((orderId) => {
        if (!committedOrderIds.has(orderId)) {
          next.delete(orderId);
        }
      });

      return next;
    });
  };
  useEffect(() => {
    let cancelled = false;

    async function loadPersistedOrderDrafts() {
      draftTouchedRef.current = false;
      draftEditVersionRef.current = 0;
      draftSaveDelayMsRef.current = chartOrderContinuousSaveDelayMs;
      orderDraftFailedAutoSaveVersionRef.current = null;
      orderDraftConflictRef.current = false;
      pendingAddedOrderIdsRef.current.clear();
      inFlightDraftOrderIdsRef.current.clear();
      pendingRemovedRootOrderIdsRef.current.clear();
      setPendingRemovedRootOrderIds(new Set());
      setOrderDraftSaveState("loading");
      setOrderDraftReadError(false);

      // Every read depends only on the encounter, so one round trip covers all five.
      const orderReadRequest = {
        actorHeaders,
        encounterId: bundle.encounter.id,
        workspaceId: bundle.encounter.workspaceId,
      };
      const [
        result,
        actionResult,
        lifecycleResult,
        executionResult,
        billingCandidateResult,
      ] = await Promise.all([
        loadChartOrderDraft(orderReadRequest),
        loadChartOrderActions(orderReadRequest),
        loadChartOrderLifecycles(orderReadRequest),
        loadChartOrderExecution(orderReadRequest),
        loadChartBillingCandidates(orderReadRequest),
      ]);

      if (cancelled) return;

      if (result.ok) {
        orderDraftEtagRef.current = result.etag;
        setOrderDraftEtag(result.etag);
        let nextRows = applyPersistedOrderDrafts(
          initialDraftRows,
          result.rows ?? [],
          bundle.encounter.workspaceId,
        );

        if (actionResult.ok) {
          if (!result.etag && actionResult.etag) {
            orderDraftEtagRef.current = actionResult.etag;
            setOrderDraftEtag(actionResult.etag);
          }
          nextRows = applyPersistedOrderActions(
            nextRows,
            actionResult.rows ?? [],
            bundle.encounter.workspaceId,
            actionResult.orderActions,
          );
        }

        if (lifecycleResult.ok) {
          nextRows = applyPersistedOrderLifecycles(
            nextRows,
            lifecycleResult.lifecycles,
          );
        }

        if (executionResult.ok) {
          setOrderExecution(executionResult.execution);
          nextRows = applyOrderExecutionTasks(
            nextRows,
            executionResult.execution.tasks,
          );
          nextRows = applyBillingCandidatesToOrderRows(
            nextRows,
            executionResult.execution.billingCandidates,
          );
        }
        if (!cancelled) {
          setCanCancelDispensingTreatmentOrders(executionResult.ok && executionResult.canCancelDispensingTreatmentOrders === true);
        }

        if (billingCandidateResult.ok) {
          nextRows = applyBillingCandidatesToOrderRows(
            nextRows,
            billingCandidateResult.candidates,
          );
        }

        if (cancelled) return;

        setCommittedRows(nextRows);
        if (!draftTouchedRef.current) {
          setDraftRows(nextRows);
        }
        setOrderDraftSaveState("idle");
        return;
      }

      setOrderDraftReadError(true);
      setOrderDraftSaveState("error");
    }

    void loadPersistedOrderDrafts().finally(() => { if (!cancelled) setInitialOrderReadCompleted(true); });

    return () => {
      cancelled = true;
    };
  }, [
    actorHeaders,
    bundle.encounter.id,
    bundle.encounter.workspaceId,
    initialDraftRows,
    orderDraftReloadKey,
    setDraftRows,
    applyPersistedOrderDrafts,
    applyPersistedOrderActions,
    setOrderDraftSaveState,
    draftEditVersionRef,
    draftSaveDelayMsRef,
    draftTouchedRef,
    inFlightDraftOrderIdsRef,
    orderDraftConflictRef,
    orderDraftEtagRef,
    orderDraftFailedAutoSaveVersionRef,
    pendingAddedOrderIdsRef,
    pendingRemovedRootOrderIdsRef,
    setCommittedRows,
    setOrderDraftEtag,
    setPendingRemovedRootOrderIds,
  ]);
  const acceptAuthoritativeBillingSummary = useCallback(
    (summary: ChartOrderBillingSummary) => {
      if (
        summary.workspaceId !== bundle.encounter.workspaceId ||
        summary.encounterId !== bundle.encounter.id
      ) {
        return false;
      }
      billingSummaryRequestSequenceRef.current += 1;
      billingSummaryRef.current = summary;
      setBillingSummary(summary);
      setBillingSummaryFreshness("fresh");
      setBillingSummaryError(undefined);
      return true;
    },
    [bundle.encounter.id, bundle.encounter.workspaceId],
  );
  const refreshBillingSummary = useCallback(async () => {
    const requestSequence = billingSummaryRequestSequenceRef.current + 1;
    billingSummaryRequestSequenceRef.current = requestSequence;
    setBillingSummaryFreshness(
      billingSummaryRef.current ? "refreshing" : "loading",
    );
    setBillingSummaryError(undefined);
    const result = await loadChartOrderBillingSummaryRoute({
      actorHeaders,
      encounterId: bundle.encounter.id,
      workspaceId: bundle.encounter.workspaceId,
    });
    if (billingSummaryRequestSequenceRef.current !== requestSequence) {
      return false;
    }
    if (result.ok) {
      return acceptAuthoritativeBillingSummary(result.summary);
    }
    setBillingSummaryFreshness(billingSummaryRef.current ? "stale" : "error");
    setBillingSummaryError(
      result.denialReason === "permission_missing"
        ? "금액 정보를 확인할 권한이 없습니다."
        : "최신 금액을 불러오지 못했습니다. 다시 확인해 주세요.",
    );
    return false;
  }, [
    acceptAuthoritativeBillingSummary,
    actorHeaders,
    bundle.encounter.id,
    bundle.encounter.workspaceId,
  ]);
  // Completion and reopen change the requestable orders, and the database sends
  // no billing broadcast for either, so re-read the summary.
  const chartCompletedRef = useRef(chartCompleted);
  useEffect(() => {
    if (chartCompletedRef.current === chartCompleted) return;
    chartCompletedRef.current = chartCompleted;
    void refreshBillingSummary();
  }, [chartCompleted, refreshBillingSummary]);
  useChartBillingSummaryRealtime({
    currentEtag: billingSummary?.etag,
    encounterId: bundle.encounter.id,
    hasUnsavedEdits: hasDraftChanges,
    mutationInFlight:
      orderDraftSaveState === "saving" ||
      Boolean(orderMutationDraft?.saving),
    onInvalidated: refreshBillingSummary,
    workspaceId: bundle.encounter.workspaceId,
  });
  useEffect(() => {
    // Mutation/Realtime invalidations still supersede older automatic reads
    // through the existing request sequence; only startup/focus reads share.
    const refreshAutomatically = coalescePendingRefresh(refreshBillingSummary);
    void refreshAutomatically();
    const unsubscribe = subscribeVisibleRefresh({
      onRefresh: () => {
        if (
          draftTouchedRef.current ||
          orderDraftSaveInFlightRef.current ||
          orderDraftSavePromiseRef.current
        ) {
          return;
        }
        void refreshAutomatically();
      },
    });
    return () => {
      unsubscribe();
      billingSummaryRequestSequenceRef.current += 1;
    };
  }, [
    refreshBillingSummary,
    draftTouchedRef,
    orderDraftSaveInFlightRef,
    orderDraftSavePromiseRef,
  ]);
  const savePrebillingOverride = async (
    orderId: string,
    override: ChartOrderPrebillingOverridePatch,
  ) => {
    if (writeDisabled || prebillingSavingOrderIdsRef.current.has(orderId)) {
      return;
    }
    const row = draftRowsRef.current.find(
      (candidate) => candidate.order.id === orderId,
    );
    if (!row || !isChartOrderPrebillingEditable(row)) {
      toast.error("청구 전 수정이 가능한 확정 오더가 아닙니다.");
      return;
    }

    prebillingSavingOrderIdsRef.current.add(orderId);
    setPrebillingSavingOrderIds(
      new Set(prebillingSavingOrderIdsRef.current),
    );
    const result = await saveChartOrderPrebillingOverrideRoute({
      actorHeaders,
      encounterId: bundle.encounter.id,
      expectedVersion: getChartOrderPrebillingVersion(row),
      idempotencyKey: createChartOrderPrebillingIdempotencyKey(),
      orderId,
      override,
      workspaceId: bundle.encounter.workspaceId,
    });
    prebillingSavingOrderIdsRef.current.delete(orderId);
    setPrebillingSavingOrderIds(
      new Set(prebillingSavingOrderIdsRef.current),
    );

    if (!result.ok) {
      const message =
        result.error === "revision_conflict"
          ? "다른 사용자가 청구 전 값을 변경했습니다. 최신 값을 다시 불러옵니다."
          : result.error === "adjustment_reason_required"
            ? "할인·할증 사유를 먼저 선택해 주세요."
            : result.error === "adjustment_reason_not_allowed"
              ? "병원 정책에 등록된 할인·할증 사유만 사용할 수 있습니다."
              : result.error === "negative_charge"
                ? "청구금액은 0원보다 작을 수 없습니다."
                : result.error === "billing_candidate_unavailable" ||
                    result.error === "order_unavailable"
                  ? "이미 청구됐거나 검토 보류된 오더는 수정할 수 없습니다."
                  : result.denialReason === "permission_missing"
                    ? "청구 전 값을 수정할 권한이 없습니다."
                    : "청구 전 값을 저장하지 못했습니다.";
      toast.error(message);
      if (result.error === "revision_conflict") {
        setOrderDraftReloadKey((key) => key + 1);
        void refreshBillingSummary();
      }
      return;
    }

    setCommittedRows((currentRows) =>
      applyChartOrderPrebillingOverride(currentRows, result.override),
    );
    setDraftRows((currentRows) =>
      applyChartOrderPrebillingOverride(currentRows, result.override),
    );
    setBillingSummaryFreshness("stale");
    void refreshBillingSummary();
    toast.success("청구 전 값을 저장했습니다.");
  };
  const handleConfirmedOrderSaved = (context: ConfirmedOrderContext, saved: { clinicalChanged: boolean; billingChange?: string | null }) => {
              const previousRow = committedRows.find(item => item.order.id === context.orderId);
              const notice = getConfirmedOrderSaveNotice({
                clinicalChanged: saved.clinicalChanged, pendingFinancial: Boolean(context.pendingFinancial),
                previousTaskStatus: previousRow?.executionTask?.status,
                previousStatusLabel: previousRow ? getChartOrderStatusLabel(previousRow) : null,
                assigneeName: previousRow?.executionTask?.assignedToDisplayName,
                billingChange: saved.billingChange,
              });
              const update = (rows: ChartOrderDraftRow[]) => rows.map(item => item.order.id === context.orderId ? applyConfirmedOrderSavedTaskStatus({
                ...item, detailInputs: context.detailInputs,
                ...(context.financial ? { billingName: context.financial.billingName, committedBillingName: context.financial.billingName,
                  quantityInput: String(context.financial.billingQuantity), committedQuantityInput: String(context.financial.billingQuantity), unitPrice: context.financial.unitPriceKrw } : {}),
                runtimeRow: item.runtimeRow ? { ...item.runtimeRow, detailInputs: context.detailInputs, calculationOutputs: context.calculationOutputs,
                  ...(context.financial ? { preBillingOverride: { ...item.runtimeRow.preBillingOverride, ...context.financial }, billingReflectionEnabled: context.financial.billingReflectionEnabled } : {}) } : item.runtimeRow,
              }, { taskStatus: context.taskStatus, clinicalChanged: saved.clinicalChanged }) : item);
              setDraftRows(update); setCommittedRows(update); setConfirmedEditId(null); setSelectedOrderIds(new Set());
              void refreshOrderExecution(); void refreshBillingSummary();
              toast.success(notice.title, notice.description ? { description: notice.description } : undefined);

  };
  const refreshOrderExecution = async () => {
    const result = await loadChartOrderExecution({
      actorHeaders,
      encounterId: bundle.encounter.id,
      workspaceId: bundle.encounter.workspaceId,
    });
    setCanCancelDispensingTreatmentOrders(result.ok && result.canCancelDispensingTreatmentOrders === true);
    if (!result.ok) return;
    setOrderExecution(result.execution);
    setCommittedRows((currentRows) =>
      applyOrderExecutionTasks(currentRows, result.execution.tasks),
    );
    setDraftRows((currentRows) =>
      applyBillingCandidatesToOrderRows(
        applyOrderExecutionTasks(currentRows, result.execution.tasks),
        result.execution.billingCandidates,
      ),
    );
  };
  const commitDraftRows = (options?: { silent?: boolean }): Promise<boolean> =>
    createChartOrderDraftSaveExecutor({
    session: orderDraftSession,
    writeDisabled,
    draftWriteDisabled,
    orderDraftReadError,
    mutationChartId,
    actorHeaders,
    bundle,
    saveChartOrderDraftRoute,
    createChartOrderDraftId,
    setSelectedOrderIds,
    applyPersistedOrderDrafts,
    acceptAuthoritativeBillingSummary,
    refreshBillingSummary,
    getChartOrderPersistenceErrorMessage,
    toast,
  })(options);
  useEffect(() => {
    autoSaveDraftRef.current = () => commitDraftRows({ silent: true });
  });
  const orderSwitchBlockedRef = useRef(false);
  useLayoutEffect(() => {
    orderSwitchBlockedRef.current = Boolean(orderMutationDraft?.saving) || orderDraftSaveState === "saving" && !orderDraftSavePromiseRef.current;
  }, [
    orderMutationDraft?.saving,
    orderDraftSaveState,
    orderDraftSavePromiseRef,
  ]);
  useEffect(() => {
    const flush = async () => {
      if (orderSwitchBlockedRef.current || prebillingSavingOrderIdsRef.current.size || actualDispenseSavingOrderIdsRef.current.size || intendedAssigneeSavingOrderIdsRef.current.size) {
        toast.error("처방 작업이 끝난 뒤 차트를 전환해 주세요."); return false;
      }
      const pending = orderDraftSavePromiseRef.current;
      if (pending && !await pending) return false;
      return !draftTouchedRef.current || await autoSaveDraftRef.current();
    };
    const beforeUnload = (event: BeforeUnloadEvent) => {
      if (!draftTouchedRef.current && !orderDraftSaveInFlightRef.current) return;
      event.preventDefault(); event.returnValue = "";
    };
    useChartStore.setState({ flushOrderEdits: flush });
    window.addEventListener("beforeunload", beforeUnload);
    return () => {
      if (useChartStore.getState().flushOrderEdits === flush) useChartStore.setState({ flushOrderEdits: undefined });
      window.removeEventListener("beforeunload", beforeUnload);
    };
  }, [
    autoSaveDraftRef,
    draftTouchedRef,
    orderDraftSaveInFlightRef,
    orderDraftSavePromiseRef,
  ]);
  const loadIntendedAssignees = async (orderId: string) => {
    const row = draftRowsRef.current.find(
      (candidate) => candidate.order.id === orderId,
    );
    if (
      !row?.runtimeRow ||
      isChartOrderConfirmedRow(row) ||
      intendedAssigneeLoadingOrderIdsRef.current.has(orderId) ||
      Object.prototype.hasOwnProperty.call(
        intendedAssigneeOptionsByOrderId,
        orderId,
      )
    ) {
      return;
    }
    intendedAssigneeLoadingOrderIdsRef.current.add(orderId);
    setIntendedAssigneeLoadingOrderIds(
      new Set(intendedAssigneeLoadingOrderIdsRef.current),
    );
    const result = await loadChartOrderIntendedAssigneesRoute({
      actorHeaders,
      orderId,
      workspaceId: bundle.encounter.workspaceId,
    });
    intendedAssigneeLoadingOrderIdsRef.current.delete(orderId);
    setIntendedAssigneeLoadingOrderIds(
      new Set(intendedAssigneeLoadingOrderIdsRef.current),
    );
    if (!result.ok) {
      if (result.denialReason === "instruction_ack_required") immediateInstructionReview.requireReview();
      toast.error(
        result.denialReason === "permission_missing"
          ? "담당자를 지정할 권한이 없습니다."
          : result.error === "order_unavailable"
            ? "현재 오더에는 담당자를 지정할 수 없습니다."
            : "선택 가능한 담당자를 불러오지 못했습니다.",
      );
      return;
    }
    setIntendedAssigneeOptionsByOrderId((current) => ({
      ...current,
      [orderId]: result.assignees,
    }));
  };
  const saveIntendedAssignee = async (
    orderId: string,
    intendedAssigneeUserId: string | null,
  ) => {
    if (
      writeDisabled ||
      intendedAssigneeSavingOrderIdsRef.current.has(orderId)
    ) {
      return;
    }
    const pendingSave = orderDraftSavePromiseRef.current;
    if (pendingSave && !(await pendingSave)) return;
    if (draftTouchedRef.current && !(await commitDraftRows({ silent: true }))) {
      toast.error("오더를 먼저 저장한 뒤 담당자를 지정해 주세요.");
      return;
    }
    const row = draftRowsRef.current.find(
      (candidate) => candidate.order.id === orderId,
    );
    if (!row?.runtimeRow || isChartOrderConfirmedRow(row)) {
      toast.error("확정 전 저장된 오더에만 담당자를 지정할 수 있습니다.");
      return;
    }
    intendedAssigneeSavingOrderIdsRef.current.add(orderId);
    setIntendedAssigneeSavingOrderIds(
      new Set(intendedAssigneeSavingOrderIdsRef.current),
    );
    const result = await saveChartOrderIntendedAssigneeRoute({
      actorHeaders,
      expectedOrderUpdatedAt: row.runtimeRow.updatedAt,
      idempotencyKey: createChartOrderIntendedAssigneeIdempotencyKey(),
      intendedAssigneeUserId,
      orderId,
      workspaceId: bundle.encounter.workspaceId,
    });
    if (!result.ok) {
      intendedAssigneeSavingOrderIdsRef.current.delete(orderId);
      setIntendedAssigneeSavingOrderIds(
        new Set(intendedAssigneeSavingOrderIdsRef.current),
      );
      const conflict = result.error === "revision_conflict";
      if (conflict) {
        orderDraftConflictRef.current = true;
        setOrderDraftSaveState("conflict");
      }
      toast.error(
        conflict
          ? "다른 사용자가 오더를 변경했습니다. 서버 값을 다시 불러와 주세요."
          : result.error === "assignee_ineligible"
            ? "대상 부서에서 이 업무를 맡을 수 있는 사용자만 지정할 수 있습니다."
            : result.denialReason === "permission_missing"
              ? "담당자를 지정할 권한이 없습니다."
              : result.error === "order_unavailable"
                ? "확정됐거나 청구에 연결된 오더에는 예정 담당자를 바꿀 수 없습니다."
                : "담당자를 저장하지 못했습니다.",
      );
      return;
    }

    const readback = await loadChartOrderDraft({
      actorHeaders,
      encounterId: bundle.encounter.id,
      workspaceId: bundle.encounter.workspaceId,
    });
    intendedAssigneeSavingOrderIdsRef.current.delete(orderId);
    setIntendedAssigneeSavingOrderIds(
      new Set(intendedAssigneeSavingOrderIdsRef.current),
    );
    if (!readback.ok || !readback.etag) {
      setCommittedRows((current) =>
        applyChartOrderIntendedAssignee(current, result.state),
      );
      setDraftRows((current) =>
        applyChartOrderIntendedAssignee(current, result.state),
      );
      orderDraftConflictRef.current = true;
      setOrderDraftSaveState("conflict");
      toast.error(
        "담당자는 저장됐지만 최신 오더 버전을 확인하지 못했습니다. 서버 값을 다시 불러와 주세요.",
      );
      return;
    }
    const hasAuthoritativeAssignee = readback.rows?.some(
      (runtimeRow) =>
        runtimeRow.orderId === orderId &&
        runtimeRow.intendedAssigneeUserId ===
          result.state.intendedAssigneeUserId,
    );
    const reconcile = (currentRows: ChartOrderDraftRow[]) => {
      const refreshedRows = applyPersistedOrderDrafts(
        currentRows,
        readback.rows ?? [],
        bundle.encounter.workspaceId,
        { preserveMissingRows: true },
      );
      return hasAuthoritativeAssignee
        ? refreshedRows
        : applyChartOrderIntendedAssignee(refreshedRows, result.state);
    };
    setCommittedRows(reconcile);
    setDraftRows(reconcile);
    orderDraftEtagRef.current = readback.etag;
    setOrderDraftEtag(readback.etag);
    orderDraftConflictRef.current = false;
    setOrderDraftSaveState("saved");
    toast.success(
      intendedAssigneeUserId ? "예정 담당자를 저장했습니다." : "예정 담당자를 해제했습니다.",
    );
  };
  const saveActualDispense = async (
    orderId: string,
    actualQuantity: number,
    mode: ChartOrderDispenseSaveMode,
    legacyReason?: string | null,
  ) => {
    if (
      writeDisabled ||
      actualDispensePendingOrderIdsRef.current.has(orderId)
    ) {
      return;
    }
    actualDispensePendingOrderIdsRef.current.add(orderId);
    try {
    const pendingSave = orderDraftSavePromiseRef.current;
    if (pendingSave && !(await pendingSave)) return;
    if (draftTouchedRef.current && !(await commitDraftRows({ silent: true }))) {
      toast.error("오더를 먼저 저장한 뒤 실 조제량을 조정해 주세요.");
      return;
    }
    const row = draftRowsRef.current.find(
      (candidate) => candidate.order.id === orderId,
    );
    if (
      !row?.runtimeRow ||
      isChartOrderConfirmedRow(row) ||
      row.runtimeRow.calculationOutputs.calculationStatus !== "ready" ||
      row.runtimeRow.calculationOutputs.dispenseApplicability !== true
    ) {
      toast.error("계산이 완료된 확정 전 오더에서만 실 조제량을 조정할 수 있습니다.");
      return;
    }

    actualDispenseSavingOrderIdsRef.current.add(orderId);
    setActualDispenseSavingOrderIds(
      new Set(actualDispenseSavingOrderIdsRef.current),
    );
    const result = await saveChartOrderActualDispenseRoute({
      actorHeaders,
      actualQuantity,
      expectedOrderUpdatedAt: row.runtimeRow.updatedAt,
      idempotencyKey: createChartOrderActualDispenseIdempotencyKey(),
      orderId,
      mode,
      legacyReason,
      workspaceId: bundle.encounter.workspaceId,
    });
    if (!result.ok) {
      actualDispenseSavingOrderIdsRef.current.delete(orderId);
      setActualDispenseSavingOrderIds(
        new Set(actualDispenseSavingOrderIdsRef.current),
      );
      const conflict = result.error === "revision_conflict";
      if (conflict) {
        orderDraftConflictRef.current = true;
        setOrderDraftSaveState("conflict");
      }
      toast.error(
        conflict
          ? "다른 사용자가 오더를 변경했습니다. 서버 값을 다시 불러와 주세요."
          : result.error === "actual_dispense_calculation_unavailable"
                  ? "실 조제량 계산 입력이 완전하지 않습니다. 오더 세부값을 확인해 주세요."
                  : result.denialReason === "permission_missing"
                    ? "이 오더의 실 조제량을 조정할 권한이 없습니다."
                    : result.error === "order_unavailable"
                      ? "확정되었거나 취소된 오더는 표에서 실 조제량을 바꿀 수 없습니다."
                      : "실 조제량을 저장하지 못했습니다.",
      );
      return;
    }

    const readback = await loadChartOrderDraft({
      actorHeaders,
      encounterId: bundle.encounter.id,
      workspaceId: bundle.encounter.workspaceId,
    });
    actualDispenseSavingOrderIdsRef.current.delete(orderId);
    setActualDispenseSavingOrderIds(
      new Set(actualDispenseSavingOrderIdsRef.current),
    );
    if (!readback.ok || !readback.etag) {
      setCommittedRows((current) =>
        applyChartOrderActualDispense(current, result.state),
      );
      setDraftRows((current) =>
        applyChartOrderActualDispense(current, result.state),
      );
      orderDraftConflictRef.current = true;
      setOrderDraftSaveState("conflict");
      toast.error(
        "실 조제량은 저장됐지만 최신 오더 버전을 확인하지 못했습니다. 서버 값을 다시 불러와 주세요.",
      );
      return;
    }
    const hasAuthoritativeValue = readback.rows?.some(
      (runtimeRow) =>
        runtimeRow.orderId === orderId &&
        runtimeRow.calculationOutputs.actualDispenseQuantity ===
          result.state.actualDispenseQuantity &&
        runtimeRow.updatedAt === result.state.updatedAt,
    );
    const reconcile = (currentRows: ChartOrderDraftRow[]) => {
      const refreshedRows = applyPersistedOrderDrafts(
        currentRows,
        readback.rows ?? [],
        bundle.encounter.workspaceId,
        { preserveMissingRows: true },
      );
      return hasAuthoritativeValue
        ? refreshedRows
        : applyChartOrderActualDispense(refreshedRows, result.state);
    };
    setCommittedRows(reconcile);
    setDraftRows(reconcile);
    orderDraftEtagRef.current = readback.etag;
    setOrderDraftEtag(readback.etag);
    orderDraftConflictRef.current = false;
    setOrderDraftSaveState("saved");
    toast.success(
      result.state.actualDispenseSource === "manual_override"
        ? "실 조제량을 저장했습니다."
        : "실 조제량을 자동 계산값으로 되돌렸습니다.",
    );
    } finally {
      actualDispensePendingOrderIdsRef.current.delete(orderId);
    }
  };
  useEffect(() => {
    if (
      writeDisabled ||
      !canUpdateOrders ||
      !orderDraftEtag ||
      orderDraftSaveState === "loading" ||
      orderDraftSaveState === "saving" ||
      orderDraftSaveInFlightRef.current ||
      orderDraftFailedAutoSaveVersionRef.current ===
        draftEditVersionRef.current ||
      !draftTouchedRef.current
    )
      return;

    const timer = window.setTimeout(() => {
      if (
        !draftTouchedRef.current ||
        orderDraftSaveInFlightRef.current ||
        orderDraftFailedAutoSaveVersionRef.current ===
          draftEditVersionRef.current
      )
        return;
      void autoSaveDraftRef.current();
    }, draftSaveDelayMsRef.current);
    return () => window.clearTimeout(timer);
  }, [
    canUpdateOrders,
    draftRows,
    orderDraftEtag,
    orderDraftSaveState,
    writeDisabled,
    autoSaveDraftRef,
    draftEditVersionRef,
    draftSaveDelayMsRef,
    draftTouchedRef,
    orderDraftFailedAutoSaveVersionRef,
    orderDraftSaveInFlightRef,
  ]);
  const recoverPersistedConfirmation = async (orderIds: string[]) => {
    const readback = await loadChartOrderActions({
      actorHeaders,
      encounterId: bundle.encounter.id,
      workspaceId: bundle.encounter.workspaceId,
    });

    return matchesPersistedConfirmationResult({ orderIds, result: readback })
      ? readback
      : null;
  };
  const commitOrderConfirmation = async () => {
    if (
      writeDisabled ||
      pendingRemovedRootOrderIdsRef.current.size > 0 ||
      orderDraftSaveState === "conflict"
    ) {
      if (orderDraftSaveState === "conflict") {
        toast.error("오더 draft 충돌을 해결한 뒤 확정해 주세요.");
      }
      return;
    }
    const invalidSelectedOrder = Array.from(confirmationTargetOrderIds).find((orderId) =>
      confirmationInvalidOrderIds.has(orderId),
    );
    if (invalidSelectedOrder) {
      toast.error("확정에 필요한 수량과 세부값을 모두 입력해 주세요.");
      setOrderActionDialog(null);
      setConfirmationOrderIds(null);
      setConfirmationSource(null);
      return;
    }
    if (
      confirmationSelectedOrderRows.some(
        (row) => getChartOrderSelectionCohort(row) !== "draft",
      )
    ) {
      toast.error("확정 전 후보만 확정할 수 있습니다.");
      setOrderActionDialog(null);
      setConfirmationOrderIds(null);
      setConfirmationSource(null);
      return;
    }
    const pendingDraftSave = orderDraftSavePromiseRef.current;
    if (pendingDraftSave && !(await pendingDraftSave)) {
      if (orderDraftConflictRef.current) {
        toast.error("오더 draft 충돌을 해결한 뒤 확정해 주세요.");
        return;
      }
    }

    const applyConfirmedResult = async (
      result: Extract<ChartOrderActionRouteResponse, { ok: true }>,
      confirmedRootOrderIds: string[],
      allowSummaryRecovery = false,
    ) => {
      const summaryAccepted = result.billingSummary
        ? acceptAuthoritativeBillingSummary(result.billingSummary)
        : allowSummaryRecovery
          ? await refreshBillingSummary()
          : false;
      if (!summaryAccepted) {
        setOrderDraftSaveState("error");
        toast.error("확정 결과의 최신 금액을 확인하지 못했습니다.");
        return false;
      }
      // The atomic command can return rows captured before its final revision
      // update. Refresh only these confirmed roots/children, never other local
      // drafts. A failed read must not turn a successful command into a retry.
      let confirmedRows = result.rows ?? [];
      const readback = await loadChartOrderActions({
        actorHeaders,
        encounterId: bundle.encounter.id,
        workspaceId: bundle.encounter.workspaceId,
      });
      if (readback.ok) {
        confirmedRows = reconcileChartOrderConfirmationRows({
          commandRows: confirmedRows,
          readbackRows: readback.rows ?? [],
          confirmedRootOrderIds,
          encounterId: bundle.encounter.id,
          workspaceId: bundle.encounter.workspaceId,
        });
      }
      const applyResult = (currentRows: ChartOrderDraftRow[]) =>
        applyBillingCandidatesToOrderRows(
          applyPersistedOrderActions(
            currentRows,
            confirmedRows,
            bundle.encounter.workspaceId,
            result.orderActions,
          ),
          result.billingCandidates ?? [],
        );
      setCommittedRows(applyResult);
      setDraftRows(applyResult);
      if (result.etag) {
        orderDraftEtagRef.current = result.etag;
        setOrderDraftEtag(result.etag);
      }
      pendingConfirmationRef.current = null;
      if (confirmationSource === "selection") {
        setSelectedOrderIds(new Set());
      }
      setConfirmationOrderIds(null);
      setConfirmationSource(null);
      setOrderActionDialog(null);
      setOrderDraftSaveState("saved");
      void refreshOrderExecution();
      toast.success("Order 확정 상태를 저장했습니다.");
      return true;
    };

    const selectedRootOrderIds = Array.from(confirmationTargetOrderIds).sort();
    const pendingConfirmation = pendingConfirmationRef.current;
    if (
      pendingConfirmation &&
      !draftTouchedRef.current &&
      orderDraftEtagRef.current === pendingConfirmation.expectedEtag &&
      hasSameChartOrderSelection(
        selectedRootOrderIds,
        pendingConfirmation.orderIds,
      )
    ) {
      setOrderDraftSaveState("saving");
      let retryResult = await saveChartOrderActionRoute({
          chartId: mutationChartId,
        action: "confirm",
        actorHeaders,
        encounterId: bundle.encounter.id,
        expectedEtag: pendingConfirmation.expectedEtag,
        idempotencyKey: pendingConfirmation.idempotencyKey,
        actualRecords: pendingConfirmation.actualRecords,
        orderIds: pendingConfirmation.orderIds,
        workspaceId: bundle.encounter.workspaceId,
      });
      let recoveredConfirmation = false;
      if (!retryResult.ok && retryResult.status >= 500) {
        const recovered = await recoverPersistedConfirmation(
          pendingConfirmation.orderIds,
        );
        if (recovered) {
          retryResult = recovered;
          recoveredConfirmation = true;
        }
      }
      if (retryResult.ok) {
        await applyConfirmedResult(
          retryResult,
          pendingConfirmation.orderIds,
          recoveredConfirmation,
        );
        return;
      }
      const { conflict, retainPendingConfirmation } =
        classifyChartOrderSaveFailure(retryResult);
      if (conflict) void refreshBillingSummary();
      if (!retainPendingConfirmation) pendingConfirmationRef.current = null;
      setOrderDraftSaveState(conflict ? "conflict" : "error");
      if (retryResult.denialReason === "instruction_ack_required") immediateInstructionReview.requireReview();
      toast.error(
        getChartOrderPersistenceErrorMessage(
          retryResult.denialReason ?? retryResult.error,
        ),
      );
      return;
    }
    pendingConfirmationRef.current = null;

    const preparedDraft = prepareChartOrderDraftRowsForPersistence(
      draftRowsRef.current,
      createChartOrderDraftId,
    );
    const attemptedDraftEditVersion = draftEditVersionRef.current;
    const nextConfirmationOrderIds = remapChartOrderIdSet(
      confirmationTargetOrderIds,
      preparedDraft.orderIdMap,
    );
    if (preparedDraft.orderIdMap.size > 0) {
      setDraftRows(preparedDraft.rows);
      setSelectedOrderIds((current) =>
        remapChartOrderIdSet(current, preparedDraft.orderIdMap),
      );
      setConfirmationOrderIds(nextConfirmationOrderIds);
    }
    const orderIds = Array.from(nextConfirmationOrderIds);

    const expectedDraftEtag = orderDraftEtagRef.current;
    if (!expectedDraftEtag) {
      setOrderDraftSaveState("error");
      toast.error("오더 버전을 먼저 불러와 주세요.");
      return;
    }

    orderDraftSaveInFlightRef.current = true;
    setOrderDraftSaveState("saving");
    let actionExpectedEtag = expectedDraftEtag;
    let actionOrderIds = orderIds.filter((orderId) =>
      preparedDraft.rows.some(
        (row) => row.order.id === orderId && isChartOrderTopLevelRow(row),
      ),
    );

    if (draftTouchedRef.current) {
      const draftResult = await saveChartOrderDraftRoute({
          chartId: mutationChartId,
        actorHeaders,
        encounterId: bundle.encounter.id,
        expectedEtag: expectedDraftEtag,
        primaryVeterinarianId: bundle.encounter.primaryVeterinarianId,
        rows: preparedDraft.rows,
        workspaceId: bundle.encounter.workspaceId,
      });
      let effectiveDraftResult = draftResult;
      let recoveredDraftSave = false;
      if (
        !draftResult.ok &&
        draftResult.status >= 500 &&
        draftResult.error === "db_write_failed"
      ) {
        const readback = await loadChartOrderDraft({
          actorHeaders,
          encounterId: bundle.encounter.id,
          workspaceId: bundle.encounter.workspaceId,
        });
        if (
          readback.ok &&
          readback.etag &&
          matchesPersistedConfirmationDraft({
            desiredRows: preparedDraft.rows,
            orderIds,
            persistedRows: readback.rows ?? [],
          })
        ) {
          effectiveDraftResult = readback;
          recoveredDraftSave = true;
        }
      }

      if (!effectiveDraftResult.ok) {
        orderDraftSaveInFlightRef.current = false;
        const { conflict } = classifyChartOrderSaveFailure(effectiveDraftResult);
        if (conflict) void refreshBillingSummary();
        orderDraftConflictRef.current = conflict;
        setOrderDraftSaveState(conflict ? "conflict" : "error");
        orderDraftFailedAutoSaveVersionRef.current = attemptedDraftEditVersion;
        toast.error(
          conflict
            ? "다른 기기의 변경과 충돌했습니다. 충돌을 해결한 뒤 확정해 주세요."
            : effectiveDraftResult.denialReason === "permission_missing"
              ? "오더 수정 권한이 없어 저장하지 못했습니다."
              : getChartOrderPersistenceErrorMessage(
                  effectiveDraftResult.denialReason ??
                    effectiveDraftResult.error,
                ),
        );
        return;
      }

      const draftSummaryAccepted = effectiveDraftResult.billingSummary
        ? acceptAuthoritativeBillingSummary(effectiveDraftResult.billingSummary)
        : recoveredDraftSave
          ? await refreshBillingSummary()
          : false;
      if (!draftSummaryAccepted) {
        orderDraftSaveInFlightRef.current = false;
        setOrderDraftSaveState("error");
        toast.error("저장 결과의 최신 금액을 확인하지 못했습니다.");
        return;
      }

      const savedDraftRows = applyPersistedOrderDrafts(
        preparedDraft.rows,
        effectiveDraftResult.rows ?? [],
        bundle.encounter.workspaceId,
        { preserveMissingRows: true },
      );
      const persistedOrderIds = new Set(
        (effectiveDraftResult.rows ?? [])
          .filter((row) => row.rowType !== "set_child")
          .map((row) => row.orderId),
      );
      actionOrderIds = orderIds.filter((orderId) =>
        persistedOrderIds.has(orderId),
      );

      if (actionOrderIds.length !== orderIds.length) {
        orderDraftSaveInFlightRef.current = false;
        setOrderDraftSaveState("error");
        setCommittedRows(savedDraftRows);
        setDraftRows(savedDraftRows);
        setConfirmationOrderIds(new Set(actionOrderIds));
        toast.error("선택한 오더를 서버 draft에 저장하지 못했습니다.");
        return;
      }

      draftTouchedRef.current = false;
      orderDraftFailedAutoSaveVersionRef.current = null;
      setCommittedRows(savedDraftRows);
      setDraftRows(savedDraftRows);
      if (effectiveDraftResult.etag) {
        actionExpectedEtag = effectiveDraftResult.etag;
        orderDraftEtagRef.current = effectiveDraftResult.etag;
        setOrderDraftEtag(effectiveDraftResult.etag);
      }
      orderDraftConflictRef.current = false;
    }

    if (actionOrderIds.length !== orderIds.length) {
      orderDraftSaveInFlightRef.current = false;
      setOrderDraftSaveState("error");
      setConfirmationOrderIds(new Set(actionOrderIds));
      toast.error("선택한 오더를 서버 draft에서 확인하지 못했습니다.");
      return;
    }
    const idempotencyKey = createChartOrderConfirmationIdempotencyKey();
    if (!chartActualRecords) {
      orderDraftSaveInFlightRef.current = false;
      setOrderDraftSaveState("error");
      toast.error("실제 수행 시각·본인 확인·결과를 입력해 주세요.");
      return;
    }
    const immediateOrderIds = chartActualRows.map(row => preparedDraft.orderIdMap.get(row.orderId) ?? row.orderId);
    if (!(await immediateInstructionReview.check(immediateOrderIds))) {
      orderDraftSaveInFlightRef.current = false;
      setOrderDraftSaveState("saved");
      return;
    }
    pendingConfirmationRef.current = {
      actualRecords: chartActualRecords,
      expectedEtag: actionExpectedEtag,
      idempotencyKey,
      orderIds: [...actionOrderIds].sort(),
    };
    let result = await saveChartOrderActionRoute({
          chartId: mutationChartId,
      action: "confirm",
      actorHeaders,
      encounterId: bundle.encounter.id,
      expectedEtag: actionExpectedEtag,
      idempotencyKey,
      orderIds: pendingConfirmationRef.current.orderIds,
      actualRecords: pendingConfirmationRef.current.actualRecords,
      workspaceId: bundle.encounter.workspaceId,
    });
    let recoveredConfirmation = false;

    if (!result.ok && result.status >= 500) {
      const recovered = await recoverPersistedConfirmation(
        pendingConfirmationRef.current.orderIds,
      );
      if (recovered) {
        result = recovered;
        recoveredConfirmation = true;
      }
    }

    if (!result.ok) {
      const { conflict, retainPendingConfirmation } =
        classifyChartOrderSaveFailure(result);
      if (conflict) void refreshBillingSummary();
      if (!retainPendingConfirmation) pendingConfirmationRef.current = null;
      orderDraftSaveInFlightRef.current = false;
      setOrderDraftSaveState(conflict ? "conflict" : "error");
      if (result.denialReason === "instruction_ack_required") immediateInstructionReview.requireReview();
      toast.error(
        result.denialReason === "permission_missing"
          ? "오더 작업 권한이 없어 저장하지 못했습니다."
          : getChartOrderPersistenceErrorMessage(
              result.denialReason ?? result.error,
            ),
      );
      return;
    }
    orderDraftSaveInFlightRef.current = false;
    await applyConfirmedResult(
      result,
      pendingConfirmationRef.current.orderIds,
      recoveredConfirmation,
    );
  };
  const requestDraftRootRemoval = (orderIds: string[]) => {
    if (writeDisabled || orderIds.length === 0) return;
    const requestedRootIds = draftRowsRef.current
      .filter(
        (row) =>
          orderIds.includes(row.order.id) &&
          isChartOrderTopLevelRow(row) &&
          !isChartOrderConfirmedRow(row) &&
          !pendingRemovedRootOrderIdsRef.current.has(row.order.id),
      )
      .map((row) => row.order.id);
    if (requestedRootIds.length === 0) return;
    setDeleteOrderIds(requestedRootIds);
  };
  const confirmDeleteOrder = () => {
    if (writeDisabled || deleteOrderIds.length === 0) return;
    const orderIds = [...deleteOrderIds];
    const rootIds = new Set(orderIds);
    const persistedRootIds = new Set(
      draftRowsRef.current
        .filter(
          (row) =>
            rootIds.has(row.order.id) &&
            isChartOrderTopLevelRow(row) &&
            !isChartOrderConfirmedRow(row) &&
            (committedRows.some(
              (committedRow) => committedRow.order.id === row.order.id,
            ) ||
              inFlightDraftOrderIdsRef.current.has(row.order.id)),
        )
        .map((row) => row.order.id),
    );
    const localOnlyRootIds = new Set(
      orderIds.filter((orderId) => !persistedRootIds.has(orderId)),
    );
    const removableIds = new Set(
      draftRowsRef.current
        .filter(
          (row) =>
            !isChartOrderConfirmedRow(row) &&
            isChartOrderDraftRowInRootIds(row, rootIds),
        )
        .map((row) => row.order.id),
    );
    if (removableIds.size === 0) {
      setDeleteOrderIds([]);
      return;
    }
    const nextRows = draftRowsRef.current.filter(
      (row) => !isChartOrderDraftRowInRootIds(row, localOnlyRootIds),
    );
    draftRowsRef.current = nextRows;
    setDraftRows(nextRows);
    removableIds.forEach((orderId) =>
      pendingAddedOrderIdsRef.current.delete(orderId),
    );
    persistedRootIds.forEach((orderId) =>
      pendingRemovedRootOrderIdsRef.current.add(orderId),
    );
    setPendingRemovedRootOrderIds(
      new Set(pendingRemovedRootOrderIdsRef.current),
    );
    const nextRowById = new Map(nextRows.map((row) => [row.order.id, row]));
    const hasRemainingChanges =
      pendingRemovedRootOrderIdsRef.current.size > 0 ||
      nextRows.some((row) => {
        if (isChartOrderConfirmedRow(row)) return false;
        const committedRow = committedRows.find(
          (candidate) => candidate.order.id === row.order.id,
        );
        return committedRow ? isChartOrderDraftRowDirty(row) : true;
      }) ||
      committedRows.some(
        (row) =>
          !isChartOrderConfirmedRow(row) && !nextRowById.has(row.order.id),
      );
    if (hasRemainingChanges) {
      markDraftTouched("discrete");
    } else {
      draftTouchedRef.current = false;
      orderDraftFailedAutoSaveVersionRef.current = null;
      setOrderDraftSaveState("saved");
    }
    setSelectedOrderIds((current) => {
      const next = new Set(current);
      removableIds.forEach((orderId) => next.delete(orderId));
      return next;
    });
    setDeleteOrderIds([]);
  };
  const confirmSingleOrder = (orderId: string, trigger: HTMLElement) => {
    const row = draftRows.find((candidate) => candidate.order.id === orderId);
    if (
      !row ||
      !isChartOrderTopLevelRow(row) ||
      isChartOrderConfirmedRow(row) ||
      pendingRemovedRootOrderIdsRef.current.has(orderId)
    ) {
      return;
    }
    orderConfirmationTriggerRef.current = trigger;
    orderConfirmationFallbackRef.current = document.querySelector(
      `[data-testid="chart-order-row-${CSS.escape(orderId)}"] [role="checkbox"]`,
    );
    const orderIds = new Set([orderId]);
    setConfirmationOrderIds(orderIds);
    setConfirmationSource("row");
    setChartActualDrafts({});
    setOrderActionDialog(getChartActualRowsForSelection(orderIds).length ? "actual" : "confirm");
  };
  const confirmSelectedOrders = (trigger: HTMLElement) => {
    const draftOrderIds = selectedOrderRows
      .filter((row) => !isChartOrderConfirmedRow(row))
      .map((row) => row.order.id);
    if (draftOrderIds.length === 0) {
      return;
    }
    orderConfirmationTriggerRef.current = trigger;
    orderConfirmationFallbackRef.current = document.querySelector(
      `[data-testid="chart-order-row-${CSS.escape(draftOrderIds[0])}"] [role="checkbox"]`,
    );
    const orderIds = new Set(draftOrderIds);
    setConfirmationOrderIds(orderIds);
    setConfirmationSource("selection");
    setChartActualDrafts({});
    setOrderActionDialog(getChartActualRowsForSelection(orderIds).length ? "actual" : "confirm");
  };
  const openSelectedBilling = (orderIds: string[]) => {
    if (orderRequestDisabled) return;
    const requestableOrderIds = new Set(localBillingSummary.requestableOrderIds);
    const eligibleOrderIds = orderIds.filter((orderId) =>
      requestableOrderIds.has(orderId),
    );
    if (eligibleOrderIds.length === 0) {
      toast.info("선택한 확정 오더 중 수납 청구 가능한 오더가 없습니다.");
      return;
    }
    if (billingRequestPendingRef.current) return;
    selectedBillingEtagRef.current = billingSummaryRef.current?.etag ?? null;
    billingRequestAttemptRef.current = null;
    setBillingRequestError(undefined);
    setBillingUnfinishedAcknowledged(false);
    setSelectedBillingOrderIds(eligibleOrderIds);
  };
  const openBulkOrderMutation = (
    action: Extract<ChartOrderExecutionMutationAction, "priority_change" | "re_request">,
    orderIds: string[],
  ) => {
    const confirmedOrderIds = draftRowsRef.current
      .filter(
        (row) =>
          orderIds.includes(row.order.id) && isChartOrderConfirmedRow(row),
      )
      .map((row) => row.order.id);
    if (confirmedOrderIds.length === 0) return;
    setBulkOrderMutation({
      action,
      orderIds: confirmedOrderIds,
      saving: false,
    });
  };
  const commitBulkOrderMutation = async () => {
    const draft = bulkOrderMutation;
    if (!draft || draft.saving) return;
    const rowsById = new Map(
      draftRowsRef.current.map((row) => [row.order.id, row]),
    );
    const targetRows = draft.orderIds
      .map((orderId) => rowsById.get(orderId))
      .filter((row): row is ChartOrderDraftRow => Boolean(row));
    if (targetRows.length === 0) {
      setBulkOrderMutation(null);
      return;
    }

    if (draft.action === "re_request") {
      const immediateIds = draftRowsRef.current.filter(row =>
        (draft.orderIds.includes(row.order.id) || (row.runtimeRow?.parentOrderId && draft.orderIds.includes(row.runtimeRow.parentOrderId))) &&
        row.runtimeRow?.rowType !== "set" && !row.runtimeRow?.destinationModule &&
        isChartActualType(getChartOrderClinicalType(row)) && !isDeferredChartPlan(getChartOrderClinicalType(row), row.detailSchemaVersion)
      ).map(row => row.order.id);
      if (!(await immediateInstructionReview.check(immediateIds))) return;
    }
    setBulkOrderMutation({ ...draft, error: undefined, saving: true });
    let nextRows = draftRowsRef.current;
    const succeededOrderIds: string[] = [];
    const failedOrderIds: string[] = [];
    for (const row of targetRows) {
      let changes: Record<string, unknown>;
      if (draft.action === "re_request" && row.runtimeRow?.rowType === "set") {
        changes = {};
      } else if (draft.action === "re_request") {
        const validation = validateClinicalOrderDetailInputs({
          clinicalOrderType: getChartOrderClinicalType(row),
          detailInputs: row.detailInputs,
          requireComplete: true,
          schemaVersion: row.detailSchemaVersion,
        });
        if (!validation.valid) {
          failedOrderIds.push(row.order.id);
          continue;
        }
        const outputs = row.runtimeRow?.calculationOutputs ?? {};
        const dispensing = getChartOrderClinicalType(row) === "dispensing";
        const manual = outputs.actualDispenseSource === "manual_override";
        const actualDispenseQuantity = dispensing ? getDispenseRequestCourseQuantity(outputs) : outputs.actualDispenseQuantity;
        changes = {
          detailInputs: validation.normalized,
          detailSchemaVersion: row.detailSchemaVersion,
          priority: row.priority,
          ...(dispensing ? { actualDispenseMode: manual ? "manual" : "automatic" } : {}),
          ...((!dispensing || manual) && typeof actualDispenseQuantity === "number"
            ? { actualDispenseQuantity }
            : {}),
        };
      } else {
        changes = { priority: "urgent" };
      }

      const result = await saveChartOrderExecutionMutationRoute({
        action: draft.action,
        actorHeaders,
        chartId: mutationChartId,
        changes,
        expectedRevisionNo: row.runtimeRow?.revisionNo ?? 0,
        idempotencyKey: `chart-bulk-mutation-${createChartOrderDraftId()}`,
        orderId: row.order.id,
        reason:
          draft.action === "re_request"
            ? "선택 CAB에서 일괄 재요청"
            : "선택 CAB에서 긴급 처리",
        workspaceId: bundle.encounter.workspaceId,
      });
      if (!result.ok || !acceptAuthoritativeBillingSummary(result.billingSummary)) {
        if (!result.ok && result.denialReason === "instruction_ack_required") immediateInstructionReview.requireReview();
        failedOrderIds.push(row.order.id);
        continue;
      }

      const payload = result.mutation.order;
      const nextDetailInputs =
        payload.detailInputs &&
        typeof payload.detailInputs === "object" &&
        !Array.isArray(payload.detailInputs)
          ? (payload.detailInputs as Record<string, unknown>)
          : row.detailInputs;
      const nextCalculationOutputs =
        payload.calculationOutputs &&
        typeof payload.calculationOutputs === "object" &&
        !Array.isArray(payload.calculationOutputs)
          ? (payload.calculationOutputs as Record<string, unknown>)
          : row.runtimeRow?.calculationOutputs;
      const nextPriority =
        payload.priority === "urgent"
          ? "urgent"
          : payload.priority === "normal"
            ? "normal"
            : draft.action === "priority_change"
              ? "urgent"
              : row.priority;
      const nextStatus: EmrOrderStatus =
        payload.orderStatus === "cancelled" ? "cancelled" : "confirmed";
      nextRows = nextRows.map((currentRow) =>
        currentRow.order.id !== row.order.id
          ? currentRow
          : {
              ...currentRow,
              detailInputs: nextDetailInputs,
              order: {
                ...currentRow.order,
                priority: nextPriority,
                status: nextStatus,
                updatedAt: new Date().toISOString(),
              },
              priority: nextPriority,
              runtimeRow: currentRow.runtimeRow
                ? {
                    ...currentRow.runtimeRow,
                    calculationOutputs:
                      nextCalculationOutputs ??
                      currentRow.runtimeRow.calculationOutputs,
                    detailInputs: nextDetailInputs,
                    priority: nextPriority,
                    revisionNo: result.mutation.revisionNo,
                    status: nextStatus,
                    updatedAt: new Date().toISOString(),
                  }
                : currentRow.runtimeRow,
            },
      );
      succeededOrderIds.push(row.order.id);
    }

    draftRowsRef.current = nextRows;
    setCommittedRows(nextRows);
    setDraftRows(nextRows);
    setSelectedOrderIds(new Set(failedOrderIds));
    setBulkOrderMutation(null);
    void refreshOrderExecution();
    if (failedOrderIds.length > 0) {
      toast.warning(
        `${succeededOrderIds.length}개 오더 처리 완료, ${failedOrderIds.length}개 오더 처리에 실패했습니다.`,
      );
    } else {
      toast.success(
        draft.action === "re_request"
          ? `${succeededOrderIds.length}개 오더 재요청 완료`
          : `${succeededOrderIds.length}개 오더를 긴급으로 변경했습니다.`,
      );
    }
  };
  const blockedCancellationOrderIds = useMemo(() => {
    const blocked = new Set<string>();
    if (canCancelDispensingTreatmentOrders) return blocked;
    for (const row of draftRows) {
      const type = getChartOrderClinicalType(row);
      const destination = row.runtimeRow?.destinationModule;
      if (type === "dispensing" || type === "treatment" || destination === "dispensing" || destination === "treatment") {
        blocked.add(row.order.id);
        if (row.runtimeRow?.parentOrderId) blocked.add(row.runtimeRow.parentOrderId);
      }
    }
    return blocked;
  }, [canCancelDispensingTreatmentOrders, draftRows]);
  const openOrderMutation = (
    orderId: string,
    action: ChartOrderExecutionMutationAction | "edit",
  ) => {
    if (chartCompleted) return;
    if (action === "edit") { setConfirmedEditId(orderId); return; }
    const row = draftRows.find((candidate) => candidate.order.id === orderId);
    if (!row || !isChartOrderConfirmedRow(row)) return;
    if (action === "cancel" && blockedCancellationOrderIds.has(orderId)) return;
    const outputs = row.runtimeRow?.calculationOutputs ?? {};
    const currentActual = getChartOrderClinicalType(row) === "dispensing" ? getDispenseRequestCourseQuantity(outputs) : outputs.actualDispenseQuantity;
    const manual = getChartOrderClinicalType(row) === "dispensing" ? outputs.actualDispenseSource === "manual_override" : Boolean(getChartOrderAuthority(row)?.preparationPolicy);
    setOrderMutationDraft({
      action,
      actualDispenseMode: manual ? "manual" : "automatic",
      actualDispenseInput: action === "re_request" && manual && typeof currentActual === "number" ? String(currentActual) : "",
      detailInputs: { ...row.detailInputs },
      orderId,
      priority: row.priority,
      reason: "",
      saving: false,
    });
  };
  const commitOrderMutation = async () => {
    const draft = orderMutationDraft;
    const row = mutationOrderRow;
    if (!draft || !row || draft.saving) return;
    if (draft.action === "cancel" && blockedCancellationOrderIds.has(draft.orderId)) return;
    if (draft.reason.trim().length < 3) {
      setOrderMutationDraft({
        ...draft,
        error: "사유를 3자 이상 입력해 주세요.",
      });
      return;
    }

    let changes: Record<string, unknown> = {};
    if ((draft.action === "amend" || draft.action === "re_request") && row.runtimeRow?.rowType !== "set") {
      const validation = validateClinicalOrderDetailInputs({
        clinicalOrderType: getChartOrderClinicalType(row),
        detailInputs: draft.detailInputs,
        requireComplete: true,
        schemaVersion: row.detailSchemaVersion,
      });
      if (!validation.valid) {
        setOrderMutationDraft({
          ...draft,
          error: "필수 세부값과 입력 형식을 확인해 주세요.",
        });
        return;
      }
      changes = {
        detailInputs: validation.normalized,
        detailSchemaVersion: row.detailSchemaVersion,
        ...(draft.action === "re_request"
          ? {
              priority: draft.priority,
              ...(getChartOrderClinicalType(row) === "dispensing" ? { actualDispenseMode: draft.actualDispenseMode } : {}),
              ...(draft.actualDispenseMode === "manual" && draft.actualDispenseInput.trim()
                ? {
                    actualDispenseQuantity: Number(
                      draft.actualDispenseInput,
                    ),
                  }
                : {}),
            }
          : {}),
      };
      if (
        draft.action === "re_request" &&
        draft.actualDispenseMode === "manual" &&
        (!draft.actualDispenseInput.trim() || !Number.isFinite(changes.actualDispenseQuantity) ||
          Number(changes.actualDispenseQuantity) <= 0)
      ) {
        setOrderMutationDraft({
          ...draft,
          error: "재확정 실 조제량은 0보다 큰 숫자여야 합니다.",
        });
        return;
      }
    } else if (draft.action === "priority_change") {
      changes = { priority: draft.priority };
    }

    if (draft.action === "re_request") {
      const immediateIds = draftRowsRef.current.filter(candidate =>
        (candidate.order.id === row.order.id || candidate.runtimeRow?.parentOrderId === row.order.id) &&
        candidate.runtimeRow?.rowType !== "set" && !candidate.runtimeRow?.destinationModule &&
        isChartActualType(getChartOrderClinicalType(candidate)) && !isDeferredChartPlan(getChartOrderClinicalType(candidate), candidate.detailSchemaVersion)
      ).map(candidate => candidate.order.id);
      if (!(await immediateInstructionReview.check(immediateIds))) return;
    }
    setOrderMutationDraft({ ...draft, error: undefined, saving: true });
    const result = await saveChartOrderExecutionMutationRoute({
          chartId: mutationChartId,
      action: draft.action,
      actorHeaders,
      changes,
      expectedRevisionNo: row.runtimeRow?.revisionNo ?? 0,
      idempotencyKey: `chart-mutation-${createChartOrderDraftId()}`,
      orderId: row.order.id,
      reason: draft.reason.trim(),
      workspaceId: bundle.encounter.workspaceId,
    });
    if (!result.ok) {
      if (result.denialReason === "instruction_ack_required") immediateInstructionReview.requireReview();
      if (result.denialReason === "revision_conflict") {
        setBillingSummaryFreshness("stale");
        setBillingSummaryError(
          "다른 사용자가 오더를 변경했습니다. 최신 금액을 다시 확인해 주세요.",
        );
        void refreshBillingSummary();
      }
      const error =
        result.denialReason === "instruction_ack_required"
          ? "최신 지시사항을 확인한 뒤 다시 요청해 주세요."
          : result.denialReason === "amendment_requires_pending"
          ? "진행을 시작한 오더는 현재 요청에서 수정할 수 없습니다. 수정 후 재요청을 사용해 주세요."
          : result.denialReason === "revision_conflict"
            ? "다른 사용자가 먼저 변경했습니다. 최신 이력을 불러온 뒤 다시 시도해 주세요."
            : result.denialReason === "re_request_transition_invalid"
              ? "현재 Task 상태에서는 재요청할 수 없습니다. 진행 또는 완료 상태를 확인해 주세요."
              : result.denialReason === "actual_dispense_reconfirmation_required"
                ? "변경된 처방값으로 실 조제량을 다시 확인해 주세요."
                : result.denialReason === "actual_dispense_reconfirmation_invalid"
                  ? "재확정 실 조제량과 계산 입력을 확인해 주세요."
                  : result.denialReason === "actual_dispense_out_of_policy"
                    ? "재확정 실 조제량이 마스터의 계량 단위 또는 허용 범위를 벗어났습니다."
                    : result.denialReason === "actual_dispense_override_disabled"
                      ? "이 오더는 수동 실 조제량 조정을 허용하지 않습니다."
                      : result.denialReason === "billing_quantity_calculation_incomplete"
                        ? "변경된 처방값으로 청구 수량을 계산할 수 없습니다."
              : result.denialReason === "billing_review_required"
                ? "연결된 청구서의 검토 보류를 먼저 정정하거나 반전해 주세요."
                : result.denialReason === "billing_reversal_required"
                  ? "청구서에 연결된 오더는 차트에서 취소할 수 없습니다. 수납에서 정정·반전해 주세요."
              : result.denialReason === "billing_candidate_locked"
                ? "이미 결제 처리 중인 수납 후보는 여기서 정정할 수 없습니다."
                : result.denialReason === "permission_missing"
                  ? "이 변경을 수행할 권한이 없습니다."
                  : result.denialReason === "signed_chart_read_only"
                    ? completedChartReadOnlyMessage
                  : "변경을 저장하지 못했습니다. 상태와 연결을 확인해 주세요.";
      setOrderMutationDraft({ ...draft, error, saving: false });
      return;
    }

    if (!acceptAuthoritativeBillingSummary(result.billingSummary)) {
      setOrderMutationDraft({
        ...draft,
        error: "변경 결과의 최신 금액 범위를 확인하지 못했습니다.",
        saving: false,
      });
      return;
    }

    const payload = result.mutation.order;
    const nextDetailInputs =
      payload.detailInputs &&
      typeof payload.detailInputs === "object" &&
      !Array.isArray(payload.detailInputs)
        ? (payload.detailInputs as Record<string, unknown>)
        : draft.detailInputs;
    const nextCalculationOutputs =
      payload.calculationOutputs &&
      typeof payload.calculationOutputs === "object" &&
      !Array.isArray(payload.calculationOutputs)
        ? (payload.calculationOutputs as Record<string, unknown>)
        : row.runtimeRow?.calculationOutputs;
    const nextPriority =
      payload.priority === "urgent"
        ? "urgent"
        : payload.priority === "normal"
          ? "normal"
          : draft.priority;
    const nextStatus: EmrOrderStatus =
      payload.orderStatus === "cancelled" ? "cancelled" : "confirmed";
    const applyMutation = (rows: ChartOrderDraftRow[]) =>
      rows.map((currentRow) => {
        if (currentRow.order.id !== row.order.id) return currentRow;
        return {
          ...currentRow,
          detailInputs: nextDetailInputs,
          order: {
            ...currentRow.order,
            priority: nextPriority,
            status: nextStatus,
            updatedAt: new Date().toISOString(),
          },
          priority: nextPriority,
          runtimeRow: currentRow.runtimeRow
            ? {
                ...currentRow.runtimeRow,
                calculationOutputs:
                  nextCalculationOutputs ??
                  currentRow.runtimeRow.calculationOutputs,
                detailInputs: nextDetailInputs,
                orderConfirmationStatus:
                  payload.confirmationStatus === "cancelled"
                    ? "cancelled"
                    : currentRow.runtimeRow.orderConfirmationStatus,
                priority: nextPriority,
                revisionNo: result.mutation.revisionNo,
                status: nextStatus,
                updatedAt: new Date().toISOString(),
              }
            : currentRow.runtimeRow,
        };
      });
    setCommittedRows(applyMutation);
    setDraftRows(applyMutation);
    setSelectedOrderIds(new Set());
    setOrderMutationDraft(null);
    void refreshOrderExecution();
    toast.success(`${chartOrderMutationLabels[draft.action]}을 기록했습니다.`);
  };
  const draftStatusText = getChartOrderDraftStatusText({
    orderLoading, orderDraftSaveState, orderDraftReadError, hasDraftChanges,
    changedDraftOrderCount, invalidDraftOrderCount: draftSaveInvalidOrderIds.size,
  });
  const hasAuthoritativeBillingSummary = orderDraftSaveState !== "loading";
  const billingAmountDisplayState: ChartOrderBillingAmountDisplayState =
    hasDraftChanges && draftSaveInvalidOrderIds.size > 0
      ? "invalid"
      : orderDraftSaveState === "error" || orderDraftSaveState === "conflict"
        ? "save_error"
        : hasDraftChanges
          ? "preview"
          : "authoritative";
  const effectiveBillingSummary = localBillingSummary;
  const billingError = billingRequestError;
  const canRequestBilling =
    Boolean(onNavigateToBilling) && !orderRequestDisabled && !billingRequesting && orderDraftSaveState !== "loading";
  const orderFooterAccessibilitySummary = [
    `선택 오더 ${selectedOrderIds.size}건`,
    `선택 오더 합계 ${selectedAmount.toLocaleString()}원`,
    draftStatusText,
  ]
    .filter(Boolean)
    .join(" · ");
  const openEncounterBilling = () => {
    if (localBillingSummary.requestableOrderIds.length) {
      openSelectedBilling(localBillingSummary.requestableOrderIds);
    } else {
      onNavigateToBilling?.(billingSummaryRef.current?.invoiceId ?? undefined);
    }
  };
  const selectedUnfinishedOrders = (billingSummary?.unfinishedOrders ?? []).filter(item => selectedBillingOrderIds.includes(item.orderId));
  const commitSelectedBilling = async () => {
    if (billingRequestPendingRef.current || orderRequestDisabled || !selectedBillingOrderIds.length) return;
    const generation = billingRequestScopeRef.current;
    const orderIds = [...selectedBillingOrderIds].sort();
    const fingerprint = JSON.stringify({ orderIds, acknowledgeUnfinished: billingUnfinishedAcknowledged });
    billingRequestPendingRef.current = true; setBillingRequesting(true); setBillingRequestError(undefined);
    try {
      if (!selectedBillingEtagRef.current) {
        await refreshBillingSummary();
        if (generation !== billingRequestScopeRef.current) return;
        selectedBillingEtagRef.current = billingSummaryRef.current?.etag ?? null;
        setBillingRequestError("최신 금액을 확인한 뒤 다시 수납 청구해 주세요.");
        setOrderDraftReloadKey(key => key + 1);
        return;
      }
      if (billingRequestAttemptRef.current?.fingerprint !== fingerprint) {
        billingRequestAttemptRef.current = { fingerprint, expectedEtag: selectedBillingEtagRef.current, idempotencyKey: crypto.randomUUID() };
      }
      const result = await requestChartOrderBillingRoute({ actorHeaders, workspaceId: bundle.encounter.workspaceId,
        encounterId: bundle.encounter.id, orderIds, expectedEtag: billingRequestAttemptRef.current.expectedEtag,
        idempotencyKey: billingRequestAttemptRef.current.idempotencyKey, acknowledgeUnfinished: billingUnfinishedAcknowledged });
      if (generation !== billingRequestScopeRef.current) return;
      if (!result.ok) {
        const messages: Record<string, string> = {
          revision_conflict: "오더나 금액이 변경되었습니다. 최신 내용을 확인한 뒤 다시 요청해 주세요.",
          unfinished_ack_required: "아직 완료되지 않은 오더를 확인해 주세요.",
          billing_selection_unavailable: "선택한 오더의 청구 상태가 바뀌었습니다. 오더를 다시 선택해 주세요.",
          billing_authority_incomplete: "선택한 오더의 청구 정보가 부족합니다.",
          returned_work_blocks_billing: "반려된 오더를 확인한 뒤 요청해 주세요.",
        };
        setBillingRequestError(result.denialReason === "permission_missing" ? "수납 요청 권한이 없습니다." : messages[result.error ?? ""] ?? "수납 요청에 실패했습니다. 다시 시도해 주세요.");
        if (["revision_conflict", "unfinished_ack_required", "billing_selection_unavailable"].includes(result.error ?? "")) {
          billingRequestAttemptRef.current = null;
          await refreshBillingSummary();
          if (generation !== billingRequestScopeRef.current) return;
          selectedBillingEtagRef.current = billingSummaryRef.current?.etag ?? null;
          setOrderDraftReloadKey(key => key + 1);
        }
        return;
      }
      acceptAuthoritativeBillingSummary(result.summary);
      billingRequestAttemptRef.current = null;
      setSelectedBillingOrderIds([]); setSelectedOrderIds(new Set()); setOrderDraftReloadKey(key => key + 1);
      onNavigateToBilling?.(result.summary.invoiceId ?? undefined);
    } finally {
      billingRequestPendingRef.current = false;
      if (generation === billingRequestScopeRef.current) setBillingRequesting(false);
    }
  };
  useEffect(() => {
    if (!billingDrawerOpen) return;
    const closeOnEscape = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") setBillingDrawerOpen(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [billingDrawerOpen]);
  const panelActions = (
    <>
      <Button
      type="button"
      variant="ghost"
      size="icon-xs"
      className="size-7 rounded-lg text-[var(--clair-color-atomic-neutral-900)] hover:!text-[var(--clair-color-atomic-neutral-900)] aria-expanded:!text-[var(--clair-color-atomic-neutral-900)] disabled:opacity-100 [&_svg]:!size-4"
      aria-label="오더 추가"
      disabled={writeDisabled || draftWriteDisabled}
      onClick={openCatalogDialog}
    >
      <CdsActionsPlusIcon />
    </Button>
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            className="size-7 rounded-lg text-[var(--clair-color-atomic-neutral-900)] hover:!text-[var(--clair-color-atomic-neutral-900)] aria-expanded:!text-[var(--clair-color-atomic-neutral-900)] [&_svg]:!size-4"
            aria-label="Plan/Order 작업"
            onClick={() => {
              if (collapsed) onCollapsedChange(false);
            }}
          >
            <CdsFilesMoreHorizontalIcon />
          </Button>
        }
      />
      <DropdownMenuContent align="end" className="w-48">
        <DropdownMenuItem
          className="cursor-pointer"
          onClick={() => setUnavailableAction({ action: "order-print" })}
        >
          Order 출력 · 준비 중
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          className="cursor-pointer"
          disabled={writeDisabled || !hasDraftChanges}
          onClick={resetDraftRows}
        >
          변경 취소
        </DropdownMenuItem>
        <DropdownMenuItem
          className="cursor-pointer"
          disabled={writeDisabled || !canUpdateOrders}
          onClick={() => void commitDraftRows()}
        >
          Order 업데이트
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
    </>
  );
  // With no orders there is no amount to break down, so 금액 상세 is off and its column stays closed.
  const amountDetailOpen = billingDrawerOpen && draftRows.length > 0;
  const escapeMaximized = () => {
    // 금액 상세 closes first; the next Escape leaves 크게 보기.
    if (!amountDetailOpen) return false;
    setBillingDrawerOpen(false);
    return true;
  };
  return (
    <ChartPanelMaximize maximized={maximized} onEscape={escapeMaximized} onMaximizedChange={setMaximized} title="Plan/Order">
    <div className={maximized ? "flex min-h-0 flex-1 flex-col" : "contents"}>
    {maximized ? (
      <ChartPanelMaximizedHeader
        title="Plan/Order"
        context={maximizeContext}
        actions={panelActions}
        onMinimize={() => setMaximized(false)}
      />
    ) : null}
    <div className={maximized ? chartPanelMaximizedBodyClassName : "contents"}>
    <section
      data-slot="chart-workspace-panel"
      data-collapsed={collapsed ? "true" : "false"}
      className={cn(
        chartWorkspacePanelClassName,
        "group/chart-collapsible-panel relative",
        // 크게 보기 keeps 금액 상세 beside the table instead of over it.
        maximized && amountDetailOpen && "pr-[calc(var(--emr-chart-order-amount-detail-width)+1px)]",
      )}
    >
      {maximized ? null : (
      <div
        className={cn(
          "flex h-[38px] min-h-[38px] shrink-0 items-center justify-between gap-3 pl-2.5 pr-3",
          collapsed ? "py-0" : "pt-2 pb-0.5",
        )}
      >
        <h2 className="truncate text-sm font-semibold leading-5 text-foreground">
          Plan/Order
        </h2>
        <ChartPanelActionGroup>
          <ChartPanelCollapseButton
            collapsed={collapsed}
            contentId={collapseContentId}
            label="Plan/Order"
            onCollapse={() => onCollapsedChange(!collapsed)}
            panelId="order"
          />
          <ChartPanelMaximizeButton
            panelLabel="Plan/Order"
            onClick={() => {
              if (collapsed) onCollapsedChange(false);
              setMaximized(true);
            }}
          />
          {panelActions}
        </ChartPanelActionGroup>
      </div>
      )}
      <div
        id={collapseContentId}
        aria-hidden={collapsed || undefined}
        inert={collapsed ? true : undefined}
        className={collapsed ? "hidden" : "contents"}
      >
        <div ref={orderToolbarRef} className="flex h-11 min-h-11 shrink-0 items-center justify-between gap-3 overflow-x-auto border-b border-[var(--emr-border-default)] pl-2.5 pr-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <ToggleGroup
            className="flex min-w-max shrink-0 items-center gap-1 rounded-lg bg-[var(--clair-color-atomic-black-alpha-4)] p-[3px]"
            value={[orderFilter]}
            deselectable={false}
            onValueChange={([next]) => { if (next !== undefined) setOrderFilter(next as OrderFilter); }}
            aria-label="처방/오더 분류"
          >
            {orderTabItems.map((tab) => (
              <Toggle
                key={tab.value}
                value={tab.value}
                aria-label={`${tab.label} ${tab.count}`}
                className={cn(
                  "inline-flex min-h-6 min-w-12 items-center justify-center gap-1 rounded-md px-1.5 py-0.5 text-xs leading-4 font-medium tracking-[0.3px] text-[var(--clair-color-atomic-neutral-600)] transition-[background-color,color,box-shadow]",
                  orderFilter === tab.value &&
                    "bg-[var(--clair-color-atomic-common-100)] text-[var(--clair-color-atomic-neutral-800)] shadow-[var(--clair-shadow-sm)]",
                )}
              >
                {tab.label === "전체오더" ? "전체" : tab.label}
                <Badge
                  aria-hidden="true"
                  size="count"
                  variant="secondary"
                  className={cn(
                    "bg-[var(--clair-color-atomic-black-alpha-4)] font-medium tabular-nums text-[var(--clair-color-atomic-neutral-700)]",
                    orderFilter === tab.value &&
                      "font-semibold text-[var(--clair-color-atomic-neutral-900)]",
                  )}
                >
                  {tab.count}
                </Badge>
              </Toggle>
            ))}
          </ToggleGroup>
          <div
            data-slot="chart-order-toolbar-actions"
            className="flex shrink-0 items-center gap-2"
          >
            <Tooltip disabled={!compactToolbarActions}>
              <TooltipTrigger render={<span className="inline-flex shrink-0" />}>
                <Button
                  type="button"
                  variant="outline"
                  size={compactToolbarActions ? "icon-sm" : "sm"}
                  className={cn(
                    "rounded-lg bg-card",
                    !compactToolbarActions && "px-2",
                  )}
                  aria-label="검색"
                  title="준비 중"
                  disabled
                >
                  <CdsActionsSearchIcon
                    data-icon={compactToolbarActions ? undefined : "inline-start"}
                    aria-hidden="true"
                  />
                  {!compactToolbarActions && "검색"}
                </Button>
              </TooltipTrigger>
              <TooltipContent side="bottom">검색 (준비 중)</TooltipContent>
            </Tooltip>
            <Tooltip disabled={!compactToolbarActions}>
              <TooltipTrigger render={<span className="inline-flex shrink-0" />}>
                <Button
                  type="button"
                  variant="outline"
                  size={compactToolbarActions ? "icon-sm" : "sm"}
                  className={cn(
                    "rounded-lg bg-card",
                    !compactToolbarActions && "px-2",
                  )}
                  aria-label="필터"
                  title="준비 중"
                  disabled
                >
                  <CdsActionsListFilterIcon
                    data-icon={compactToolbarActions ? undefined : "inline-start"}
                    aria-hidden="true"
                  />
                  {!compactToolbarActions && "필터"}
                </Button>
              </TooltipTrigger>
              <TooltipContent side="bottom">필터 (준비 중)</TooltipContent>
            </Tooltip>
            <DropdownMenu>
              <Tooltip disabled={!compactToolbarActions}>
                <TooltipTrigger
                  render={<DropdownMenuTrigger render={
                    <Button
                      type="button"
                      variant="outline"
                      size={compactToolbarActions ? "icon-sm" : "sm"}
                      className={cn(
                        "rounded-lg bg-card",
                        !compactToolbarActions && "px-2",
                      )}
                      aria-label={
                        orderSortState
                          ? `정렬, ${chartOrderSortLabels[orderSortState.key]} ${orderSortState.direction === "asc" ? "오름차순" : "내림차순"}`
                          : "정렬, 기본순"
                      }
                      data-testid="chart-order-sort"
                    />
                  } />}
                >
                  <CdsUtilitiesSortIcon
                    data-icon={compactToolbarActions ? undefined : "inline-start"}
                    aria-hidden="true"
                  />
                  {!compactToolbarActions &&
                    (orderSortState ? chartOrderSortLabels[orderSortState.key] : "정렬")}
                </TooltipTrigger>
                <TooltipContent side="bottom">{orderSortLabel}</TooltipContent>
              </Tooltip>
              <DropdownMenuContent align="end" sideOffset={6} className="w-max min-w-40">
                <DropdownMenuGroup>
                  <DropdownMenuLabel className="px-2">Order 정렬</DropdownMenuLabel>
                  <DropdownMenuRadioGroup
                    value={orderSortState?.key ?? "default"}
                    onValueChange={(next) =>
                      setOrderSortState(
                        next === "default"
                          ? null
                          : { direction: orderSortState?.direction ?? "asc", key: next as ChartOrderSortKey },
                      )
                    }
                  >
                    <DropdownMenuRadioItem value="default" closeOnClick className="min-h-8 gap-3 pl-2">
                      기본순
                    </DropdownMenuRadioItem>
                    {(Object.keys(chartOrderSortLabels) as ChartOrderSortKey[]).map((key) => (
                      <DropdownMenuRadioItem key={key} value={key} className="min-h-8 gap-3 pl-2">
                        {chartOrderSortLabels[key]}
                      </DropdownMenuRadioItem>
                    ))}
                  </DropdownMenuRadioGroup>
                </DropdownMenuGroup>
                {orderSortState ? (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuGroup>
                      <DropdownMenuRadioGroup
                        value={orderSortState.direction}
                        onValueChange={(next) =>
                          setOrderSortState({ direction: next as "asc" | "desc", key: orderSortState.key })
                        }
                      >
                        <DropdownMenuRadioItem value="asc" closeOnClick className="min-h-8 gap-3 pl-2">
                          오름차순
                        </DropdownMenuRadioItem>
                        <DropdownMenuRadioItem value="desc" closeOnClick className="min-h-8 gap-3 pl-2">
                          내림차순
                        </DropdownMenuRadioItem>
                      </DropdownMenuRadioGroup>
                    </DropdownMenuGroup>
                  </>
                ) : null}
              </DropdownMenuContent>
            </DropdownMenu>
            <EmrTableDensitySelector
              className="h-[var(--clair-control-height-sm)] min-h-[var(--clair-control-height-sm)] px-2 py-0 text-xs"
              value={orderTableDensity}
              onValueChange={setOrderTableDensity}
              iconOnly={compactToolbarActions}
            />
            {chartId && <div className="h-5 w-px bg-[var(--emr-border-subtle)]" />}
            {chartId && <OverallInstructionsEditor workspaceId={bundle.encounter.workspaceId} chartId={chartId} disabled={writeDisabled || draftWriteDisabled} defaultScope={orderFilter === "all" ? "overall" : orderFilter} />}
            <div className="h-5 w-px bg-[var(--emr-border-subtle)]" />
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="rounded-lg bg-card px-2"
              disabled={writeDisabled || draftWriteDisabled}
              onClick={openCatalogDialog}
            >
              <CdsActionsPlusIcon data-icon="inline-start" aria-hidden="true" />
              상세 오더
            </Button>
          </div>
        </div>
        {unavailableAction ? (
          <ChartUnavailableAlert
            action={unavailableAction.action}
            targetName={unavailableAction.targetName}
            className="mx-3 mt-2 w-auto shrink-0"
            onDismiss={() => setUnavailableAction(null)}
          />
        ) : null}
        {orderDraftSaveState === "error" ? (
          <ChartNotice
            severity="error"
            key={`error-${orderNoticeVersion}`}
            title={orderDraftReadError ? "오더 정보를 불러오지 못했습니다" : "오더 정보를 반영하지 못했습니다"}
            className="mx-3 mt-2 w-auto shrink-0 emr-text-metadata"
            action={
              <Button
                size="sm"
                variant="outline"
                onClick={() => orderDraftReadError ? setOrderDraftReloadKey((key) => key + 1) : void commitDraftRows()}
              >
                {orderDraftReadError ? "다시 불러오기" : "다시 저장"}
              </Button>
            }
            testId="chart-order-state-error"
          >
            {orderDraftReadError ? "오더 정보를 다시 불러온 뒤 편집해 주세요." : "현재 표의 내용은 유지됩니다. 변경사항을 다시 저장해 주세요."}
          </ChartNotice>
        ) : null}
        {orderDraftSaveState === "conflict" ? (
          <ChartNotice
            severity="error"
            key={`conflict-${orderNoticeVersion}`}
            title="다른 기기의 오더 변경과 충돌했습니다"
            className="mx-3 mt-2 w-auto shrink-0 emr-text-metadata"
            action={
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="w-fit"
                onClick={() => {
                  draftTouchedRef.current = false;
                  draftEditVersionRef.current = 0;
                  orderDraftFailedAutoSaveVersionRef.current = null;
                  orderDraftConflictRef.current = false;
                  setOrderDraftSaveState("loading");
                  setOrderDraftReloadKey((current) => current + 1);
                }}
              >
                서버 값 다시 불러오기
              </Button>
            }
            testId="chart-order-draft-conflict"
          >
            현재 편집값은 덮어쓰지 않았습니다. 서버 값을 다시 불러오기
            전에는 확정과 수납 후보 생성을 진행할 수 없습니다.
          </ChartNotice>
        ) : null}
        {quickAddedHidden ? (
          <ChartNotice key={quickAddedSourceKey} severity="info" title="다른 분류에 오더를 추가했습니다." action={<Button size="sm" variant="ghost" onClick={() => setOrderFilter("all")}>전체에서 보기</Button>} />
        ) : null}
        <div className="min-h-0 flex-1 overflow-hidden bg-[var(--emr-surface-panel)]">
          <ChartOrderTable
            blockedCancellationOrderIds={blockedCancellationOrderIds}
            chartCompleted={chartCompleted}
            detailOpen={detailOrderId !== null}
            highlightedOrderId={navigationHighlightOrderId ??
              (quickAddedSourceKey === quickAddHighlightedKey ? quickAddedRow?.order.id : undefined)}
            quickAddOpen={quickAddOpen}
            quickAddSessionActive={(quickAddRequested || quickAddReturn) && !writeDisabled}
            quickAddOrderIds={quickAddOrderIds}
            quickAdd={
              <Popover
                open={quickAddOpen}
                onOpenChange={(open, details) => {
                  if (!open && details.reason === "trigger-press") return;
                  if (open) {
                    if (!quickAddOpen) openQuickAdd();
                  } else closeQuickAdd();
                }}
              >
                <PopoverTrigger nativeButton={false} role="presentation" tabIndex={-1} render={<div className="relative w-full" />}>
                  {quickAddOpen ? (
                    <>
                      <Input
                        ref={quickAddInputRef}
                        role="combobox"
                        aria-label="오더 검색"
                        aria-autocomplete="list"
                        aria-expanded={quickAddOpen}
                        aria-controls={quickAddCandidates.length ? quickAddListId : undefined}
                        aria-activedescendant={quickAddActive >= 0 ? `${quickAddListId}-${quickAddActive}` : undefined}
                        autoComplete="off"
                        placeholder={quickAddCategoryLabel ? `${quickAddCategoryLabel} 안에서 검색` : "오더명·청구명 검색"}
                        value={quickAddQuery}
                        className="bg-[var(--emr-surface-panel)] pl-8 pr-9"
                        // The chosen category sits inside the field, so the text starts after it.
                        style={quickAddCategoryLabel ? { paddingLeft: "calc(var(--chart-order-add-chip-width, 48px) + 38px)" } : undefined}
                        onKeyDownCapture={(event) => { if (event.key === "Escape") handleQuickAddKeyDown(event); }}
                        onKeyDown={handleQuickAddKeyDown}
                        onChange={({ target: { value } }) => {
                          setQuickAddQuery(value);
                          setQuickAddActiveIndex(-1);
                        }}
                      />
                      <CdsActionsSearchIcon aria-hidden="true" className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-[var(--emr-text-tertiary)]" />
                      {quickAddCategoryLabel ? (
                        <span
                          ref={(node) => { node?.parentElement?.style.setProperty("--chart-order-add-chip-width", `${node.offsetWidth}px`); }}
                          className="absolute left-8 top-1/2 inline-flex -translate-y-1/2"
                        >
                          <Badge variant="secondary" size="sm" className="gap-0.5 pr-0.5">
                            {quickAddCategoryLabel}
                            <button
                              type="button"
                              tabIndex={-1}
                              aria-label={`${quickAddCategoryLabel} 분류 빼기`}
                              className="inline-flex size-4 items-center justify-center rounded-sm text-[var(--emr-text-tertiary)] hover:bg-[var(--emr-state-hover)]"
                              onMouseDown={(event) => event.preventDefault()}
                              onClick={(event) => { event.stopPropagation(); chooseQuickAddCategory(undefined); }}
                            >
                              <CdsActionsXIcon aria-hidden="true" />
                            </button>
                          </Badge>
                        </span>
                      ) : null}
                      <EmrIconButton
                        aria-label="오더 검색 닫기"
                        iconSize="md"
                        className="absolute right-1 top-1/2 size-[var(--clair-control-height-sm)] -translate-y-1/2"
                        onClick={(event) => { event.stopPropagation(); closeQuickAdd(true); }}
                      >
                        <CdsActionsXIcon />
                      </EmrIconButton>
                    </>
                  ) : (
                    <div className={cn("flex min-w-0 items-center gap-2 rounded-md bg-[var(--emr-surface-panel)]", quickAddDisabledReason && "pr-2")}>
                      <Button
                        ref={quickAddTriggerRef}
                        className="shrink-0"
                        disabled={quickAddDisabledReason !== undefined}
                        size="sm"
                        variant="outline"
                      >
                        <CdsActionsPlusIcon aria-hidden="true" className="size-4" />
                        오더 추가
                      </Button>
                      {quickAddDisabledReason ? (
                        <span data-testid="chart-order-quick-add-reason" className="min-w-0 truncate emr-text-metadata text-[var(--emr-text-tertiary)]">{quickAddDisabledReason}</span>
                      ) : null}
                    </div>
                  )}
                </PopoverTrigger>
                <EmrPopoverShell
                  width="anchor"
                  align="start"
                  // The chart panel is short, so results open upwards. The full-screen view has room below.
                  side={maximized ? "bottom" : "top"}
                  sideOffset={maximized ? 14 : 8}
                  initialFocus={false}
                  finalFocus={false}
                  className="max-h-[var(--available-height)]"
                  aria-label="오더 추가"
                  bodyClassName="flex min-h-0 flex-col gap-0 overflow-hidden p-0"
                  footer={
                    <div className="flex items-center gap-3 emr-text-metadata text-[var(--emr-text-tertiary)]">
                      <span>↑↓ 이동</span><span>Enter 추가</span><span>Esc 닫기</span>
                    </div>
                  }
                >
                  {catalogRefreshing && !catalogRetrying ? <div role="status" className="flex items-center gap-1 px-3 py-2 text-xs text-[var(--emr-text-tertiary)]"><CdsAlertsLoaderIcon className="size-3 animate-spin motion-reduce:animate-none" />최신 목록 확인 중</div> : null}
                  {catalogRefreshError || (catalogRetrying && catalogRefreshing) ? (
                    <EmrInlineAlert className="m-3 mb-0" severity="warning" title="최신 목록을 확인하지 못했습니다." action={<Button size="xs" variant="outline" pending={catalogRetrying} onClick={() => void retryCatalogRows({ reuse: true, force: true })}>다시 시도</Button>}>
                      다시 확인한 뒤 오더를 추가해 주세요.
                    </EmrInlineAlert>
                  ) : null}
                  {(catalogSearchStatus === "loading" && !catalogRetrying) || catalogSearchStatus === "idle" ? (
                    <div role="status" className="flex items-center gap-1.5 p-3 emr-text-metadata text-[var(--emr-text-tertiary)]"><CdsAlertsLoaderIcon className="size-3 animate-spin motion-reduce:animate-none" />오더 목록을 불러오는 중입니다.</div>
                  ) : catalogSearchStatus !== "ready" ? (
                    <EmrInlineAlert
                      className="m-3"
                      severity={catalogSearchStatus === "denied" ? "warning" : "error"}
                      title={catalogSearchStatus === "denied" ? "오더 검색 권한이 없습니다." : "오더 목록을 불러오지 못했습니다."}
                      action={catalogSearchStatus === "denied" ? undefined : <Button size="sm" variant="outline" pending={catalogRetrying} onClick={() => void retryCatalogRows()}>다시 시도</Button>}
                    >
                      {catalogSearchStatus === "denied" ? "워크스페이스 관리자에게 권한을 확인해 주세요." : "잠시 후 다시 시도해 주세요."}
                    </EmrInlineAlert>
                  ) : (
                    <>
                      <div className="flex items-center justify-between gap-2 px-3 py-2">
                        <div role="group" aria-label="오더 분류" className="flex min-w-0 flex-wrap items-center gap-1">
                          {chartOrderCatalogCategories.map(({ label, value }) => value === "all" ? null : (
                            <button
                              key={value}
                              type="button"
                              aria-pressed={value === quickAddCategory}
                              className="inline-flex cursor-pointer rounded-[var(--radius-chip)] outline-none focus-visible:ring-2 focus-visible:ring-ring/50 aria-[pressed=false]:hover:bg-[var(--emr-state-hover)]"
                              onMouseDown={(event) => event.preventDefault()}
                              onClick={() => chooseQuickAddCategory(value === quickAddCategory ? undefined : value)}
                            >
                              <Badge variant={value === quickAddCategory ? "default" : "outline"} size="sm">{label}</Badge>
                            </button>
                          ))}
                        </div>
                        <Button type="button" size="xs" variant="ghost" className="shrink-0" onClick={openDetailedOrderSearch}>
                          <CdsActionsPlusIcon data-icon="inline-start" aria-hidden="true" />상세 오더
                        </Button>
                      </div>
                      {!quickAddQuery.trim() && !quickAddCategoryLabel ? (
                        <p className="px-3 pb-3 emr-text-metadata text-[var(--emr-text-tertiary)]">
                          {quickAddContinuing ? "이어서 추가할 오더명 또는 청구명을 입력해 주세요." : "오더명 또는 청구명을 입력해 주세요."} 분류를 누르면 그 분류 안에서만 찾습니다.
                        </p>
                      ) : (
                        <>
                          <div className="flex items-center gap-1.5 border-t border-[var(--emr-border-default)] px-3 pb-1 pt-2 text-xs">
                            <strong>{quickAddQuery.trim() ? "검색 결과" : `${quickAddCategoryLabel} 오더`}</strong>
                            <span className="text-[var(--emr-text-tertiary)]">{quickAddCandidates.length}건</span>
                          </div>
                          {quickAddCandidates.length ? (
                            <div
                              ref={quickAddResultsRef}
                              id={quickAddListId}
                              role="listbox"
                              aria-label="오더 검색 결과"
                              // Five 36px rows in the chart panel, eight in the full-screen view; more scroll.
                              className={cn("min-h-0 overflow-y-auto overscroll-contain p-1", maximized ? "max-h-[296px]" : "max-h-[188px]")}
                            >
                              {quickAddCandidates.map((candidate, index) => {
                                const sourceKey = getChartCatalogSourceKey(candidate);
                                const present = existingOrderIndex.has(sourceKey);
                                return (
                                  <ClassificationExplorerOption
                                    key={sourceKey}
                                    id={`${quickAddListId}-${index}`}
                                    disabled={catalogRefreshing || catalogRefreshError}
                                    aria-disabled={catalogRefreshing || catalogRefreshError}
                                    tabIndex={-1}
                                    selected={quickAddActive === index}
                                    className="h-9 min-h-9 px-2 text-xs"
                                    label={
                                      <span className="flex min-w-0 items-center gap-2">
                                        <Badge variant="outline" size="sm">{getChartOrderCatalogCategoryLabel(candidate.categoryGroup)}</Badge>
                                        <span className="truncate">{candidate.displayName}</span>
                                        {candidate.billingName && candidate.billingName !== candidate.displayName ? (
                                          <span className="truncate font-normal text-[var(--emr-text-tertiary)]">{candidate.billingName}</span>
                                        ) : null}
                                        {present ? <Badge variant="secondary" size="sm">추가됨</Badge> : null}
                                      </span>
                                    }
                                    trailing={
                                      <span className="tabular-nums">
                                        {candidate.rowType === "set" ? "구성 확인" : candidate.appliedSnapshot.appliedPriceKrw === null ? "가격 확인 필요" : getCatalogCandidatePriceLabel(candidate)}
                                      </span>
                                    }
                                    onMouseDown={(event) => event.preventDefault()}
                                    onClick={() => addQuickCandidate(candidate)}
                                    onPointerMove={() => setQuickAddActiveIndex(index)}
                                  />
                                );
                              })}
                            </div>
                          ) : (
                            <div className="flex justify-center px-3 pb-3 pt-1">
                              {quickAddCategoryLabel && quickAddQuery.trim() && quickAddSearch.matchCount > 0 ? (
                                <EmrEmptyState
                                  kind="no-filter-results"
                                  surface="widget"
                                  icon={false}
                                  reserveActionSpace={false}
                                  size="sm"
                                  title={`${quickAddCategoryLabel} 분류에는 결과가 없습니다`}
                                  description={`분류를 빼면 ${quickAddSearch.matchCount}건이 있습니다.`}
                                  primaryAction={
                                    <Button type="button" variant="outline" size="xs" className="bg-card" onMouseDown={(event) => event.preventDefault()} onClick={() => chooseQuickAddCategory(undefined)}>
                                      분류 빼고 보기
                                    </Button>
                                  }
                                />
                              ) : quickAddQuery.trim() ? (
                                <EmrEmptyState kind="no-search-results" surface="widget" icon={false} reserveActionSpace={false} size="sm" title="검색 결과가 없습니다" description="다른 이름이나 청구명으로 검색하거나 상세 오더에서 찾아 주세요." />
                              ) : (
                                <EmrEmptyState kind="no-filter-results" surface="widget" icon={false} reserveActionSpace={false} size="sm" title={`${quickAddCategoryLabel} 분류에는 오더가 없습니다`} description="다른 분류를 고르거나 상세 오더에서 찾아 주세요." />
                              )}
                            </div>
                          )}
                        </>
                      )}
                    </>
                  )}
                </EmrPopoverShell>
              </Popover>
            }
            selectionActionsHidden={
              orderActionDialog !== null ||
              historyOrderId !== null ||
              detailOrderId !== null ||
              bulkOrderMutation !== null ||
              selectedBillingOrderIds.length > 0
            }
            actualDispenseSavingOrderIds={actualDispenseSavingOrderIds}
            confirmationDisabled={
              orderDraftSaveState === "conflict" ||
              pendingRemovedRootOrderIds.size > 0
            }
            density={orderTableDensity}
            executionTasks={orderExecution?.tasks ?? []}
            workScreenQueuesByTaskId={workScreenQueuesByTaskId}
            onOpenInstructionNavigation={onNavigateToInstruction ? openInstructionNavigation : undefined}
            instructionOrderIds={new Set((orderExecution?.queues ?? []).filter((queue) => ["dispensing", "treatment"].includes(queue.queueType)).flatMap((queue) => {
              const row = draftRows.find((row) => row.order.id === queue.orderId);
              return [queue.orderId, ...(row?.runtimeRow?.parentOrderId ? [row.runtimeRow.parentOrderId] : [])];
            }))}
            onEditDraftInstruction={(orderId) => {
              const row = draftRows.find((row) => row.order.id === orderId);
              if (row && !isChartOrderConfirmedRow(row)) setDraftInstruction({ orderId, text: row.order.instruction ?? "" });
            }}
            onOpenInstruction={(orderId) => {
              const queue = orderExecution?.queues.find((queue) => ["dispensing", "treatment"].includes(queue.queueType) && (queue.orderId === orderId || draftRows.some((row) => row.order.id === queue.orderId && row.runtimeRow?.parentOrderId === orderId)));
              if (queue) setInstructionWorkItemId(queue.workItemId);
            }}
            hasAnyRows={draftRows.length > 0}
            intendedAssigneeLoadingOrderIds={
              intendedAssigneeLoadingOrderIds
            }
            intendedAssigneeOptionsByOrderId={
              intendedAssigneeOptionsByOrderId
            }
            intendedAssigneeSavingOrderIds={intendedAssigneeSavingOrderIds}
            invalidOrderIds={confirmationInvalidOrderIds}
            loading={orderLoading}
            maximized={maximized}
            onAddOrder={openCatalogDialog}
            onConfirmOrder={confirmSingleOrder}
            onConfirmSelected={confirmSelectedOrders}
            onDeleteOrder={(orderId) => requestDraftRootRemoval([orderId])}
            onDeleteSelected={requestDraftRootRemoval}
            onOpenBulkMutation={openBulkOrderMutation}
            onRequestBilling={openSelectedBilling}
            onFlushDraft={() => {
              if (canUpdateOrders) void autoSaveDraftRef.current();
            }}
            onOpenDetail={setDetailOrderId}
            onOpenHistory={setHistoryOrderId}
            onOpenMutation={openOrderMutation}
            onLoadIntendedAssignees={(orderId) =>
              void loadIntendedAssignees(orderId)
            }
            onSaveIntendedAssignee={(orderId, intendedAssigneeUserId) =>
              void saveIntendedAssignee(orderId, intendedAssigneeUserId)
            }
            onSaveActualDispense={(orderId, actualQuantity, mode, legacyReason) =>
              void saveActualDispense(orderId, actualQuantity, mode, legacyReason)
            }
            onSavePrebillingOverride={(orderId, override) =>
              void savePrebillingOverride(orderId, override)
            }
            onSelectionChange={setSelectedOrderIds}
            onSort={handleOrderSort}
            onToggleSetChild={toggleSetChild}
            onToggleSetExpanded={toggleSetExpanded}
            collapsedSetOrderIds={collapsedSetOrderIds}
            setChildMotionByParentId={setChildMotionByParentId}
            onUpdateBillingName={(orderId, billingName) =>
              updateDraftRow(orderId, { billingName })
            }
            onUpdateDetailInput={updateDraftDetailInput}
            onUpdatePriority={updateDraftPriority}
            onUpdateQuantity={(orderId, quantityInput) =>
              updateDraftRow(orderId, { quantityInput })
            }
            prebillingSavingOrderIds={prebillingSavingOrderIds}
            rows={visibleOrderRows}
            pendingRemovalOrderIds={pendingRemovalOrderIds}
            selectedOrderIds={selectedOrderIds}
            sortState={orderSortState}
            writeDisabled={orderRequestDisabled}
            draftWriteDisabled={draftWriteDisabled}
          />
        </div>
        <ChartOrderDetailSheet
          workspaceId={bundle.encounter.workspaceId}
          onBeforeProfileSelect={() => commitDraftRows({ silent: true })}
          onProfileSelected={() => setOrderDraftReloadKey(key => key + 1)}
          medicationOrders={draftRows.filter(row => getChartOrderClinicalType(row) === "dispensing" && row.order.status !== "cancelled")
            .map(row => ({ id: row.order.id, name: row.order.displayName }))}
          onFlushDraft={() => {
            if (canUpdateOrders) void autoSaveDraftRef.current();
          }}
          onOpenChange={(open) => {
            if (!open) {
              if (canUpdateOrders) void autoSaveDraftRef.current();
              setDetailOrderId(null);
            }
          }}
          onUpdateDetailInput={updateDraftDetailInput}
          onUpdatePriority={updateDraftPriority}
          open={detailOrderId !== null}
          row={detailOrderRow}
          writeDisabled={writeDisabled || draftWriteDisabled}
        />
        <ChartOrderHistorySheet
          workspaceId={bundle.encounter.workspaceId}
          onExecutionSaved={async () => { await refreshOrderExecution(); }}
          execution={orderExecution}
          onOpenChange={(open) => !open && setHistoryOrderId(null)}
          open={historyOrderId !== null}
          row={historyOrderRow}
        />
        <Dialog open={draftInstruction !== null} onOpenChange={(open) => { if (!open) setDraftInstruction(null); }}>
          <EmrDialogShell title="공통 지시"
            secondaryAction={<Button variant="outline" onClick={() => setDraftInstruction(null)}>취소</Button>}
            primaryAction={<Button onClick={() => {
              if (!draftInstruction) return;
              setDraftRows((rows) => rows.map((row) => row.order.id === draftInstruction.orderId && !isChartOrderConfirmedRow(row)
                ? { ...row, order: { ...row.order, instruction: draftInstruction.text } } : row));
              setDraftInstruction(null);
            }}>적용</Button>}>
            <Textarea aria-label="공통 지시" maxLength={5000} value={draftInstruction?.text ?? ""}
              onChange={(event) => setDraftInstruction((draft) => draft ? { ...draft, text: event.target.value } : draft)} />
          </EmrDialogShell>
        </Dialog>
        {instructionWorkItemId ? <ChartInstructionDialog key={instructionWorkItemId}
          workspaceId={bundle.encounter.workspaceId} workItemId={instructionWorkItemId}
          onClose={() => setInstructionWorkItemId(null)} onChanged={() => { void refreshOrderExecution(); }} /> : null}
        {confirmedEditId && mutationChartId && (() => {
          const row = draftRows.find(row => row.order.id === confirmedEditId);
          if (!row) return null;
          const clinicalType = getChartOrderClinicalType(row);
          if (!supportsConfirmedOrderEdit(clinicalType)) return null;
          const dispensing = clinicalType === "dispensing";
          const dispensingAuthority = dispensing ? getChartOrderAuthority(row) : null;
          const contract = getClinicalOrderFieldSchema(clinicalType, row.detailSchemaVersion);
          // Keep the saved values in the edit payload. These fields have no input in this dialog.
          const editableFields = contract?.fields.filter(field => !dispensing ||
            !["totalQuantity", "taperSchedule", "extraLabelSpeciesConfirmed", "extraLabelSpeciesReason"].includes(field.key)) ?? [];
          const isDispenseMemo = (field: ClinicalOrderFieldDefinition) =>
            dispensing && (field.key === "compoundNote" || field.key === "guardianNote");
          const dispenseUnit = dispensing ? editableFields.find(field => field.key === "totalQuantityUnit") : undefined;
          const dispenseMemos = editableFields.filter(isDispenseMemo);
          const clinicalFields = editableFields.filter(field => field !== dispenseUnit && !isDispenseMemo(field));
          return <ConfirmedOrderEditDialog key={`${mutationChartId}:${confirmedEditId}`} workspaceId={bundle.encounter.workspaceId}
            chartId={mutationChartId} orderId={confirmedEditId} clinicalType={clinicalType}
            dispensingAuthority={dispensingAuthority} name={row.order.displayName}
            fieldLabels={Object.fromEntries(contract?.fields.map(field => [field.key, field.label]) ?? [])} onClose={() => setConfirmedEditId(null)}
            renderClinical={(inputs, change, disabled) => {
              const renderField = (definition: ClinicalOrderFieldDefinition) => (
                <label key={definition.key} className={cn("grid gap-1.5 text-sm", dispensing && "content-start")}>
                  <span>{definition.label}</span>
                  <ChartOrderFieldControl definition={definition} disabled={disabled} orderName={row.order.displayName}
                    medicationOrders={draftRows.filter(item => getChartOrderClinicalType(item) === "dispensing").map(item => ({ id: item.order.id, name: item.order.displayName }))}
                    unitOptions={getChartOrderSelectableUnits(row, definition, inputs)} value={inputs[definition.key]}
                    onChange={value => {
                      if (dispensing) {
                        const updated = updateDispensingPrescriptionWithUnits(inputs, definition.key, value, dispensingAuthority);
                        if (updated.ok) change(updated.inputs); else toast.error(updated.message);
                      } else { const next = { ...inputs }; if (value === undefined || value === "") delete next[definition.key]; else next[definition.key] = value; change(next); }
                    }} />
                </label>
              );
              return {
                fields: clinicalFields.map(renderField),
                dispenseUnit: dispenseUnit && renderField(dispenseUnit),
                dispenseMemos: dispenseMemos.map(renderField),
              };
            }}
            onSaved={handleConfirmedOrderSaved} />;
        })()}
        <ChartOrderMutationDialog
          medicationOrders={draftRows.filter(row => getChartOrderClinicalType(row) === "dispensing" && row.order.status !== "cancelled")
            .map(row => ({ id: row.order.id, name: row.order.displayName }))}
          draft={orderMutationDraft}
          onChange={setOrderMutationDraft}
          onConfirm={() => void commitOrderMutation()}
          onOpenChange={(open) => !open && setOrderMutationDraft(null)}
          row={mutationOrderRow}
          submitDisabled={orderMutationDraft?.action === "cancel" && blockedCancellationOrderIds.has(orderMutationDraft.orderId)}
        />
        <ChartOrderCatalogDialog
          initialQuery={catalogInitialQuery}
          onReturnFocus={quickAddReturn ? returnToQuickAdd : undefined}
          bundle={bundle}
          candidates={catalogRows}
          existingIndex={existingOrderIndex}
          open={catalogDialogOpen}
          status={catalogSearchStatus}
          onApply={applyCatalogSelection}
          onEditExisting={(entry) => {
            setQuickAddReturn(false);
            openExistingOrderEdit(entry);
          }}
          onOpenChange={setCatalogDialogOpen}
          onRetry={() => void loadCatalogRows()}
        />
        <ChartOrderSetConfigurationDialog
          onReturnFocus={quickAddReturn ? returnToQuickAdd : undefined}
          applying={setConfigurationApplying}
          entries={setConfigurations}
          findMemberDuplicates={findSetMemberDuplicates}
          open={setConfigurationOpen}
          onApply={(selections) => void applySetConfigurations(selections)}
          onOpenChange={(open) => {
            if (!open) closeSetConfiguration();
          }}
          onPreview={(key, rangeInput) => {
            const configuration = setConfigurations.find((entry) => entry.key === key);
            if (configuration) void requestSetPreview(configuration, rangeInput);
          }}
          onRangeInputChange={(key, rangeInput) => updateSetConfiguration(key, { rangeInput })}
        />
        <ChartOrderDuplicateDialog
          open={quickDuplicatePrompt !== null}
          title={quickDuplicatePrompt?.row.rowType === "set" ? "이미 추가된 세트입니다" : "이미 추가된 오더입니다"}
          description={quickDuplicatePrompt
            ? `‘${quickDuplicatePrompt.row.displayName}’${quickDuplicatePrompt.row.rowType === "set" ? " 세트가" : " 오더가"} 이 차트에 이미 있습니다. 다른 시간대에 한 번 더 내리려면 ‘한 번 더 추가’를 눌러 주세요.`
            : ""}
          entries={quickDuplicatePrompt ? [...quickDuplicatePrompt.entries] : []}
          finalFocus={() => quickAddInputRef.current ?? false}
          editExisting={(() => {
            const row = quickDuplicatePrompt?.row;
            if (!row || row.rowType !== "individual" || (row.clinicalOrderType ?? row.appliedSnapshot.clinicalOrderType) !== "dispensing") return undefined;
            const target = pickChartOrderEditTarget(quickDuplicatePrompt.entries);
            return target ? {
              onClick: () => {
                setQuickDuplicatePrompt(null);
                closeQuickAdd();
                openExistingOrderEdit(target);
              },
            } : undefined;
          })()}
          onAddAgain={() => {
            const row = quickDuplicatePrompt?.row;
            setQuickDuplicatePrompt(null);
            if (!row) return;
            addQuickCandidate(row, { repeatConfirmed: true });
            // The dialog took focus from quick-add; continue entry like any other add.
            if (row.rowType !== "set") setQuickAddOpen(true);
          }}
          onCancel={() => {
            setQuickDuplicatePrompt(null);
            setQuickAddOpen(true);
          }}
        />
        <ChartOrderFinanceFooter
          accessibilitySummary={orderFooterAccessibilitySummary}
          canRequestBilling={canRequestBilling}
          confirmationCounts={orderConfirmationCounts}
          detailsDisabled={draftRows.length === 0}
          drawerOpen={amountDetailOpen}
          displayState={billingAmountDisplayState}
          error={billingError}
          freshness="fresh"
          hasAuthoritativeSummary={hasAuthoritativeBillingSummary}
          requesting={billingRequesting}
          saveStatusText={draftStatusText}
          summary={effectiveBillingSummary}
          onOpenDetails={() => {
            setBillingDrawerOpen((open) => !open);
            setBillingRequestError(undefined);
          }}
          onRequestBilling={openEncounterBilling}
        />
        <ChartOrderBillingDetailAside
          canRequestBilling={canRequestBilling}
          displayState={billingAmountDisplayState}
          error={billingError}
          freshness="fresh"
          hasAuthoritativeSummary={hasAuthoritativeBillingSummary}
          open={amountDetailOpen}
          requesting={billingRequesting}
          summary={effectiveBillingSummary}
          onClose={() => setBillingDrawerOpen(false)}
          onRetry={() => setOrderDraftReloadKey((key) => key + 1)}
          onRequestBilling={openEncounterBilling}
        />
        <Dialog open={selectedBillingOrderIds.length > 0} onOpenChange={open => { if (!open && !billingRequestPendingRef.current) setSelectedBillingOrderIds([]); }}>
          {selectedBillingOrderIds.length > 0 ? (
            <EmrDialogShell variant="form" title="선택 오더 수납 청구" description="선택한 확정 오더만 수납 청구합니다." showCloseButton={!billingRequesting}
              secondaryAction={<Button variant="outline" disabled={billingRequesting} onClick={() => setSelectedBillingOrderIds([])}>취소</Button>}
              primaryAction={<Button pending={billingRequesting} disabled={orderRequestDisabled || billingRequesting || (selectedUnfinishedOrders.length > 0 && !billingUnfinishedAcknowledged)} onClick={() => void commitSelectedBilling()}>{billingRequesting ? "요청 중" : "수납 청구"}</Button>}>
              <p className="rounded-md border bg-muted p-3 text-sm">
                {selectedBillingOrderIds.length}개 확정 오더 · {draftRows.filter(row => selectedBillingOrderIds.includes(row.order.id)).reduce((sum, row) => sum + getChartOrderScopedChargeAmount(row), 0).toLocaleString()}원
              </p>
              {selectedUnfinishedOrders.length > 0 && <label className="mt-3 flex items-start gap-2 text-sm">
                <Checkbox checked={billingUnfinishedAcknowledged} disabled={billingRequesting} onCheckedChange={checked => setBillingUnfinishedAcknowledged(checked === true)} />
                <span>작업 미완료 {selectedUnfinishedOrders.length}건을 확인했으며 수납을 요청합니다.</span>
              </label>}
              {billingRequestError && <p role="alert" className="mt-3 text-sm text-destructive">{billingRequestError}</p>}
            </EmrDialogShell>
          ) : null}
        </Dialog>
        <Dialog
          open={bulkOrderMutation !== null}
          onOpenChange={(open) => {
            if (!open && !bulkOrderMutation?.saving) setBulkOrderMutation(null);
          }}
        >
          {bulkOrderMutation ? (
            <EmrConfirmDialogContent
              title={
                bulkOrderMutation.action === "re_request"
                  ? "선택 오더를 재요청하시겠습니까?"
                  : "선택 오더를 긴급으로 변경하시겠습니까?"
              }
              description={
                bulkOrderMutation.action === "re_request"
                  ? bulkOrderMutation.orderIds.length + "개 확정 오더를 업무 큐에 다시 요청합니다."
                  : bulkOrderMutation.orderIds.length + "개 확정 오더를 긴급 처리하고 좌측 업무 대기열 최상단에 표시합니다."
              }
              cancelLabel="취소"
              confirmLabel={
                bulkOrderMutation.action === "re_request" ? "재요청" : "긴급"
              }
              confirmDisabled={writeDisabled || bulkOrderMutation.saving}
              onCancel={() => setBulkOrderMutation(null)}
              onConfirm={() => void commitBulkOrderMutation()}
            />
          ) : null}
        </Dialog>
        <Dialog
          open={orderActionDialogOpen}
          onOpenChange={(open) => {
            if (!open && orderDraftSaveState !== "saving") {
              setOrderActionDialog(null);
              setConfirmationOrderIds(null);
              setConfirmationSource(null);
            }
          }}
        >
          {orderActionDialogStage === "actual" ? (
            <EmrConfirmDialogContent
              title="실제 수행 기록 입력"
              finalFocus={orderConfirmationFinalFocus}
              description={
                <ChartActualConfirmation rows={chartActualRows} drafts={chartActualDrafts}
                  disabled={writeDisabled || orderDraftSaveState === "saving"}
                  onChange={(id, value) => setChartActualDrafts(current => ({ ...current, [id]: value }))} />
              }
              cancelLabel="취소"
              confirmLabel="오더 확인"
              confirmDisabled={chartActualRecords === null || writeDisabled || orderDraftSaveState === "saving"}
              onCancel={() => {
                setOrderActionDialog(null);
                setConfirmationOrderIds(null);
                setConfirmationSource(null);
              }}
              onConfirm={() => setOrderActionDialog("confirm")}
            />
          ) : orderActionDialogStage === "confirm" ? (
            <DialogContent className="grid max-h-[calc(100dvh-2rem)] grid-rows-[auto_minmax(0,1fr)_auto] gap-0 overflow-hidden bg-[var(--emr-surface-panel)] p-0 sm:max-w-[560px]" finalFocus={orderConfirmationFinalFocus} showCloseButton={false}>
              <DialogHeader className="relative px-6 pb-3 pt-6">
                <DialogTitle className="emr-text-dialog-title pr-10 font-semibold text-[var(--emr-text-primary)]">
                  오더 {confirmationReviewRows.length}건을 확정하시겠습니까?
                </DialogTitle>
                <DialogDescription className="sr-only">선택한 오더와 금액을 확인해 주세요.</DialogDescription>
                <Button type="button" variant="ghost" size="icon-sm"
                  className="absolute right-[var(--emr-dialog-close-offset)] top-[var(--emr-dialog-close-offset)] size-8 text-[var(--emr-text-secondary)] hover:bg-[var(--emr-state-hover)]"
                  aria-label="확인 다이얼로그 닫기" disabled={orderDraftSaveState === "saving"}
                  onClick={() => {
                    setOrderActionDialog(null);
                    setConfirmationOrderIds(null);
                    setConfirmationSource(null);
                  }}>
                  <CdsActionsXIcon className="size-4" />
                </Button>
              </DialogHeader>
              <div className="min-h-0 overflow-y-auto px-6 pb-5">
                <div className="flex justify-between text-xs text-[var(--emr-text-tertiary)]">
                  <span>확정할 오더 {confirmationReviewRows.length}건</span><span>금액</span>
                </div>
                <ul className="mt-2">
                  {confirmationReviewRows.map(({ row, amount, setChildNames }) => (
                    <li key={row.order.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 border-t border-[var(--emr-border-default)] py-3.5">
                      <div className="flex min-w-0 flex-wrap items-baseline gap-2">
                        <Badge variant="outline" size="sm" className="rounded-[var(--emr-radius-control)] bg-[var(--emr-surface-muted)] text-[var(--emr-text-secondary)]">
                          {row.runtimeRow?.rowType === "set" || row.catalogSearchRow?.rowType === "set"
                            ? "Order 세트"
                            : CLINICAL_ORDER_FIELD_SCHEMAS[getChartOrderClinicalType(row)].label}
                        </Badge>
                        <span className="min-w-0 font-semibold [overflow-wrap:anywhere]">
                          {row.order.displayName}
                          {row.order.status === "re_requested" ? (
                            <span className="ml-2 rounded-[var(--emr-radius-control)] bg-[var(--emr-surface-muted)] px-1.5 py-0.5 text-xs font-medium text-[var(--emr-text-secondary)]">재요청</span>
                          ) : null}
                        </span>
                        {setChildNames.length ? (
                          <details className="w-full text-xs text-[var(--emr-text-secondary)]">
                            <summary className="w-fit cursor-pointer">구성 {setChildNames.length}항목 보기</summary>
                            <ul className="mt-1 list-disc pl-4">
                              {setChildNames.map((name, index) => <li key={`${index}-${name}`} className="[overflow-wrap:anywhere]">{name}</li>)}
                            </ul>
                          </details>
                        ) : null}
                      </div>
                      <span className="whitespace-nowrap tabular-nums">{amount.toLocaleString("ko-KR")}원</span>
                    </li>
                  ))}
                </ul>
                <div className="flex items-center justify-between gap-3 border-t border-[var(--emr-border-default)] pt-4">
                  <span className="text-[var(--emr-text-secondary)]">선택 오더 합계</span>
                  <strong className="whitespace-nowrap text-lg tabular-nums">{confirmationReviewAmount.toLocaleString("ko-KR")}원</strong>
                </div>
              </div>
              <DialogFooter className="-mx-0 -mb-0 flex-row items-center justify-end rounded-none border-t bg-[var(--emr-surface-panel)] px-6 py-4">
                <Button variant="outline" disabled={orderDraftSaveState === "saving"} onClick={() => {
                  setOrderActionDialog(null);
                  setConfirmationOrderIds(null);
                  setConfirmationSource(null);
                }}>취소</Button>
                <Button disabled={confirmationReviewRows.length === 0 || chartActualRecords === null || writeDisabled || pendingRemovedRootOrderIds.size > 0 || orderDraftSaveState === "conflict"}
                  pending={orderDraftSaveState === "saving"}
                  onClick={() => void commitOrderConfirmation()}>
                  {orderDraftSaveState === "saving" ? "확정 중" : `${confirmationReviewRows.length}건 확정`}
                </Button>
              </DialogFooter>
            </DialogContent>
          ) : null}
        </Dialog>
        <TaskInstructionReview controller={immediateInstructionReview} />
        <Dialog
          open={deleteOrderIds.length > 0}
          onOpenChange={(open) => !open && setDeleteOrderIds([])}
        >
          {deleteTargetRows.length > 0 ? (
            <EmrConfirmDialogContent
              title="오더를 삭제하시겠습니까?"
              description={
                "선택한 " +
                deleteTargetRows.length +
                "개 오더가 현재 Plan에서 제거됩니다."
              }
              cancelLabel="취소"
              confirmLabel="삭제"
              confirmButtonVariant="destructive"
              closeAriaLabel="오더 삭제 확인 닫기"
              confirmDisabled={writeDisabled}
              onCancel={() => setDeleteOrderIds([])}
              onConfirm={confirmDeleteOrder}
            />
          ) : null}
        </Dialog>
      </div>
    </section>
    </div>
    </div>
    </ChartPanelMaximize>
  );
}, areOrderAreaPropsEqual);

/** The 크게 보기 top-row text is rebuilt on every chart render; compare it by value so the panel stays memoized. */
function areOrderAreaPropsEqual<Props extends { maximizeContext: ChartPanelMaximizeContext }>(
  previous: Props,
  next: Props,
) {
  const keys = Object.keys(next) as (keyof Props)[];
  if (keys.length !== Object.keys(previous).length) return false;
  return keys.every((key) =>
    key === "maximizeContext"
      ? isSameChartPanelMaximizeContext(previous.maximizeContext, next.maximizeContext)
      : Object.is(previous[key], next[key]),
  );
}

function ChartPreflightLine({
  emphasis = false,
  label,
  value,
}: {
  emphasis?: boolean;
  label: string;
  value: string;
}) {
  return (
    <div className="flex min-h-7 items-center justify-between gap-3 emr-text-metadata">
      <span className="text-[var(--emr-text-tertiary)]">{label}</span>
      <span
        className={cn("text-right font-medium", emphasis && "text-primary")}
      >
        {value}
      </span>
    </div>
  );
}

function ChartPreflightField({
  children,
  icon,
  label,
}: {
  children: ReactNode;
  icon: ReactNode;
  label: string;
}) {
  return (
    <div className="grid min-h-9 min-w-0 grid-cols-[minmax(0,1fr)_minmax(0,2fr)] items-center gap-x-2 sm:gap-x-3 [&>*]:min-w-0">
      <label className="emr-control-text flex h-9 min-w-0 items-center gap-2 font-medium text-muted-foreground">
        <span className="flex size-4 shrink-0 items-center justify-center text-[var(--emr-text-tertiary)] [&_svg]:size-4">
          {icon}
        </span>
        <span className="truncate">{label}</span>
      </label>
      {children}
    </div>
  );
}

function ChartReadonlyField({ value }: { value: string }) {
  return (
    <div className="emr-control-text flex h-9 w-full items-center rounded-[var(--emr-radius-control)] border border-input bg-card px-3 text-left text-foreground">
      <span className="w-full truncate text-left font-medium">{value}</span>
    </div>
  );
}

const callRoomPreferenceStoragePrefix = "clair.chart.callRoomPreference.v1";

function getCallRoomPreferenceStorageKey({
  actorUserId,
  workspaceId,
}: {
  actorUserId?: string;
  workspaceId?: string;
}) {
  if (!actorUserId || !workspaceId) return null;
  return `${callRoomPreferenceStoragePrefix}:${workspaceId}:${actorUserId}`;
}

function readCallRoomPreference({
  actorUserId,
  roomIds,
  workspaceId,
}: {
  actorUserId?: string;
  roomIds: Set<string>;
  workspaceId?: string;
}) {
  if (typeof window === "undefined") return "";
  const key = getCallRoomPreferenceStorageKey({ actorUserId, workspaceId });
  if (!key) return "";

  const storedRoomId = window.localStorage.getItem(key);
  return storedRoomId && roomIds.has(storedRoomId) ? storedRoomId : "";
}

function writeCallRoomPreference({
  actorUserId,
  roomId,
  shouldSave,
  workspaceId,
}: {
  actorUserId?: string;
  roomId: string;
  shouldSave: boolean;
  workspaceId?: string;
}) {
  if (typeof window === "undefined") return;
  const key = getCallRoomPreferenceStorageKey({ actorUserId, workspaceId });
  if (!key) return;

  if (shouldSave) {
    window.localStorage.setItem(key, roomId);
    return;
  }

  window.localStorage.removeItem(key);
}

function EmptyChartState({
  onOpenQueue,
  onRefresh,
  permissionDenied = false,
  queueEmpty = false,
  readError = false,
  refreshing = false,
  selectedDate,
}: {
  onOpenQueue?: () => void;
  onRefresh?: () => void | Promise<void>;
  permissionDenied?: boolean;
  queueEmpty?: boolean;
  readError?: boolean;
  refreshing?: boolean;
  selectedDate: string;
}) {
  const kind = permissionDenied
    ? "no-permission"
    : readError
      ? "read-error"
      : queueEmpty
        ? "upstream-pending"
        : "no-scope-result";
  const title = permissionDenied
    ? "진료 차트 조회 권한이 없습니다"
    : readError
      ? "진료 업무를 불러오지 못했습니다"
      : queueEmpty
        ? "진료 업무가 없습니다"
        : "환자를 선택해 주세요";
  const description = permissionDenied
    ? "현재 계정의 병원·역할 권한을 확인해 주세요."
    : readError
      ? "연결 상태를 확인한 뒤 다시 시도해 주세요."
      : queueEmpty
        ? `${formatCompactKoreanOperatingDateLabel(selectedDate)}에 표시할 진료 업무가 없습니다.`
        : "대기열에서 환자를 선택하면 차트가 표시됩니다.";
  const canRefresh =
    (queueEmpty || readError || permissionDenied) && Boolean(onRefresh);
  const canOpenQueue = Boolean(onOpenQueue) && !readError && !permissionDenied;
  const hasTwoActions = canRefresh && canOpenQueue;
  const refreshAction = canRefresh ? (
    <Button
      size="default"
      variant="outline"
      className="rounded-full border-[var(--emr-border-default)] bg-[var(--clair-color-atomic-white-alpha-8)] text-[var(--clair-color-atomic-neutral-900)] shadow-[var(--clair-shadow-xs)] hover:bg-[var(--clair-color-atomic-white-alpha-8)] hover:text-[var(--clair-color-atomic-neutral-900)]"
      disabled={refreshing}
      onClick={() => void onRefresh?.()}
    >
      <CdsActionsRefreshCcwIcon data-icon="inline-start" aria-hidden="true" />
      {readError || permissionDenied ? "다시 시도" : "새로고침"}
    </Button>
  ) : undefined;
  const openQueueAction = canOpenQueue ? (
    <Button
      type="button"
      size="default"
      variant={hasTwoActions ? "default" : "outline"}
      className={cn(
        "hidden rounded-full md:inline-flex",
        hasTwoActions
          ? "bg-[var(--clair-color-atomic-neutral-900)] text-[var(--clair-color-atomic-common-100)] shadow-[var(--clair-shadow-xs)] hover:bg-[var(--clair-color-atomic-neutral-900)] hover:text-[var(--clair-color-atomic-common-100)]"
          : "border-[var(--emr-border-default)] bg-[var(--clair-color-atomic-white-alpha-8)] text-[var(--clair-color-atomic-neutral-900)] shadow-[var(--clair-shadow-xs)] hover:bg-[var(--clair-color-atomic-white-alpha-8)] hover:text-[var(--clair-color-atomic-neutral-900)]",
      )}
      onClick={onOpenQueue}
    >
      진료 대기열 열기
    </Button>
  ) : undefined;

  return (
    <div className="flex h-full items-center justify-center px-6 py-10">
      <EmrEmptyState
        kind={kind}
        priority="supporting"
        surface="content"
        title={title}
        description={description}
        primaryAction={hasTwoActions ? openQueueAction : undefined}
        secondaryAction={
          hasTwoActions ? refreshAction : (openQueueAction ?? refreshAction)
        }
        size="xl"
        testId="chart-content-empty-state"
      />
    </div>
  );
}

function ChartContentLoadingState({
  fullHeight = false,
}: {
  fullHeight?: boolean;
}) {
  return (
    <div
      aria-live="polite"
      className={cn(
        "flex min-h-0 min-w-0 items-center justify-center px-6 py-10",
        fullHeight ? "h-full" : "flex-1",
      )}
      data-slot="chart-loading-viewport"
    >
      <EmrEmptyState
        icon={
          <CdsAlertsLoaderIcon
            className="size-6 motion-safe:animate-spin motion-reduce:animate-none"
            aria-hidden="true"
          />
        }
        kind="upstream-pending"
        reserveActionSpace={false}
        role="status"
        size="md"
        surface="content"
        testId="chart-content-loading-state"
        title="차트를 불러오는 중입니다"
      />
    </div>
  );
}

function ChartPanelPendingState({
  className,
  description,
  title,
}: {
  className?: string;
  description?: string;
  title: string;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      data-slot="chart-panel-skeleton"
      data-loading-label={title}
      className={cn("grid min-w-0 flex-1 gap-2", className)}
    >
      <span className="sr-only">
        {title}
        {description ? `. ${description}` : ""}
      </span>
      <div aria-hidden="true" className="flex min-w-0 items-center gap-2">
        <Skeleton className="h-3 w-20 shrink-0 motion-reduce:animate-none" />
        <Skeleton className="h-3 min-w-16 max-w-72 flex-1 motion-reduce:animate-none" />
      </div>
    </div>
  );
}

export function ChartContent({
  onNavigateWorkspaceSurface,
  workspaceId,
}: ShellComponentProps) {
  const documentLayout = useWorkspaceDocumentLayout();
  useScenarioEncounterSync(workspaceId);

  const searchParams = useSearchParams();
  const orderChartId = searchParams.get("orderChart") === "1" ? searchParams.get("chartId") : null;
  const focusOrderId = searchParams.get("focusOrderId");
  // The highlight runs once; drop the request so a reload or tab return does not repeat it.
  const handleFocusOrderHandled = useCallback(() => {
    const url = new URL(window.location.href);
    if (!url.searchParams.has("focusOrderId")) return;
    url.searchParams.delete("focusOrderId");
    window.history.replaceState(null, "", `${url.pathname}${url.search}`);
  }, []);
  const selectedEncounterId = useChartStore(
    (state) => state.selectedEncounterId,
  );
  const historyViewEncounterId = useChartStore(
    (state) => state.historyViewEncounterId,
  );
  const historyViewChartId = useChartStore(
    (state) => state.historyViewChartId,
  );
  const chartHistoryError = useChartStore((state) => state.chartHistoryError);
  const chartHistoryRecords = useChartStore(
    (state) => state.chartHistoryRecords,
  );
  const chartHistoryRefreshNonce = useChartStore(
    (state) => state.chartHistoryRefreshNonce,
  );
  const chartHistoryScope = useChartStore((state) => state.chartHistoryScope);
  const chartHistoryStatus = useChartStore((state) => state.chartHistoryStatus);
  const pendingConsultationCallEncounterId = useChartStore(
    (state) => state.pendingConsultationCallEncounterId,
  );
  const selectEncounter = useChartStore((state) => state.selectEncounter);
  const selectHistoryEncounter = useChartStore(
    (state) => state.selectHistoryEncounter,
  );
  const selectHistoryChart = useChartStore(
    (state) => state.selectHistoryChart,
  );
  const requestChartHistoryRefresh = useChartStore(
    (state) => state.requestChartHistoryRefresh,
  );
  const setChartHistoryState = useChartStore(
    (state) => state.setChartHistoryState,
  );
  const clearPendingConsultationCall = useChartStore(
    (state) => state.clearPendingConsultationCall,
  );
  const {
    error: liveQueueError,
    queueScopeMatches,
    records: liveQueueRecords,
    selectedDate,
    status: liveQueueStatus,
  } = useScopedChartLiveQueue(workspaceId);
  const updateLiveQueueRecord = useChartStore(
    (state) => state.updateLiveQueueRecord,
  );
  // A live session must never resolve a sample alias to a real order writer.
  const allowMockFallback =
    isLegacySalesDemoWorkspace(workspaceId) &&
    getAuthRuntimeMode().authProvider === "mock";
  const {
    contentAsideOpen,
    modulePanelOpen,
    moduleRefreshActions,
    setContentAsideOpen,
    setModulePanelOpen,
    setSelectedQueueItem,
  } = useLayoutStore();
  const [collapsedClinicalPanels, setCollapsedClinicalPanels] = useState<
    Set<ChartCollapsiblePanelId>
  >(() => new Set());
  const [orderPanelCollapsed, setOrderPanelCollapsedState] = useState(false);
  const setClinicalPanelCollapsed = useCallback(
    (panelId: ChartCollapsiblePanelId, collapsed: boolean) => {
      setCollapsedClinicalPanels((current) => {
        const next = new Set(current);
        if (collapsed) next.add(panelId);
        else next.delete(panelId);
        return next;
      });

      window.requestAnimationFrame(() => {
        const targetAttribute = collapsed
          ? "data-chart-panel-expand"
          : "data-chart-panel-collapse";
        document
          .querySelector<HTMLElement>(`[${targetAttribute}="${panelId}"]`)
          ?.focus();
      });
    },
    [],
  );
  const setOrderPanelCollapsed = useCallback((collapsed: boolean) => {
    setOrderPanelCollapsedState(collapsed);

    window.requestAnimationFrame(() => {
      const targetAttribute = collapsed
        ? "data-chart-panel-expand"
        : "data-chart-panel-collapse";
      document
        .querySelector<HTMLElement>(`[${targetAttribute}="order"]`)
        ?.focus();
    });
  }, []);
  const {
    hydrated: authHydrated,
    session: authSession,
    hydrate: hydrateAuthSession,
  } = useAuthClient();
  const chartWorkspaceRef = useRef<HTMLDivElement | null>(null);
  const resizingPointerIdRef = useRef<number | null>(null);
  const scopedEncounterId =
    (queueScopeMatches || allowMockFallback) &&
    (!orderChartId || searchParams.get("encounterId") === selectedEncounterId)
      ? selectedEncounterId
      : "";
  const liveQueueBundle = useMemo(
    () => getLiveQueueBundle(scopedEncounterId, liveQueueRecords),
    [liveQueueRecords, scopedEncounterId],
  );
  // Keep queue-backed props stable for order-count-only updates. The handoff
  // fallback still resolves on each render because it is stored outside React.
  const activeBundle =
    liveQueueBundle ??
    getSelectedBundle(scopedEncounterId, liveQueueRecords, { allowMockFallback: allowMockFallback && !orderChartId });
  const chartHistoryScopeMatches = Boolean(
    activeBundle &&
    chartHistoryScope?.workspaceId === workspaceId &&
    chartHistoryScope.patientId === activeBundle.patient.id,
  );
  const scopedChartHistoryRecords = useMemo(
    () => (chartHistoryScopeMatches ? chartHistoryRecords : []),
    [chartHistoryRecords, chartHistoryScopeMatches],
  );
  const bundle = useMemo(
    () => getDisplayedChartBundle({
      activeBundle,
      historyRecords: scopedChartHistoryRecords,
      historyViewEncounterId: orderChartId ? "" : historyViewEncounterId,
    }),
    [activeBundle, historyViewEncounterId, orderChartId, scopedChartHistoryRecords],
  );
  const isHistoricalView = Boolean(
    bundle && activeBundle && bundle.encounter.id !== activeBundle.encounter.id,
  );
  const historicalHistoryRecord = isHistoricalView
    ? scopedChartHistoryRecords.find(
        (record) => record.encounter.id === bundle?.encounter.id,
      )
    : undefined;
  const isHistoricalActiveConsultation = Boolean(
    isHistoricalView &&
      (bundle?.encounter.status === "in_consultation" ||
        bundle?.encounter.status === "ordered") &&
      (historicalHistoryRecord?.queueEntry?.status === "in_progress" ||
        historicalHistoryRecord?.queueEntry?.status === "called"),
  );
  const { openGuardianProfile, openPatientProfile } =
    useChartPatientGuardianProfileActions({
      patient: bundle?.patient,
      primaryGuardian: bundle?.primaryGuardian,
    });
  const selectedLiveQueueRecord = liveQueueRecords.find(
    (record) => record.encounter.id === selectedEncounterId,
  );
  const historicalQueueRecord =
    historicalHistoryRecord?.queueEntry && activeBundle
      ? {
          encounter: historicalHistoryRecord.encounter,
          patient: activeBundle.patient,
          primaryGuardian: historicalHistoryRecord.primaryGuardian,
          queueEntry: historicalHistoryRecord.queueEntry,
          veterinarianName: historicalHistoryRecord.veterinarianName,
        }
      : undefined;
  const activeEncounterId = bundle?.encounter.id;
  const activeWorkspaceId = bundle?.encounter.workspaceId;
  const actorHeaders = useMemo(
    () => getDemoActorHeader(authSession),
    [authSession],
  );
  const soapInsertionVitals = usePatientLatestVitalItems({
    actorHeaders,
    encounterId: activeEncounterId,
    workspaceId,
  });
  const {
    reload: reloadConsultationRooms,
    rooms: consultationCallRooms,
    status: consultationRoomsStatus,
  } = useWorkspaceConsultationRooms({ session: authSession, workspaceId });
  const diagnosisCatalogActorKey = authSession?.id ?? "signed-out";
  const [copyReadback, setCopyReadback] = useState(0);
  const [soapReloadKey, setSoapReloadKey] = useState(0);
  const [chartListRetryKey, setChartListRetryKey] = useState(0);
  const [persistedSoapState, setPersistedSoapState] = useState<{
    encounterId?: string;
    chartId?: string;
    soapNote?: SoapNote | null;
    status: "idle" | "loading" | "error";
  }>({ status: "idle" });
  const shouldPrepareInitialChart = !orderChartId && !isHistoricalView &&
    (bundle?.encounter.status === "in_consultation" || bundle?.encounter.status === "ordered");
  const encounterCharts = useEncounterCharts({ workspaceId: activeWorkspaceId, encounterId: activeEncounterId,
    actorKey: authSession?.id ?? "signed-out", actorHeaders, enabled: authHydrated,
    prepareInitialChart: shouldPrepareInitialChart,
    requestedChartId: orderChartId || historyViewChartId || searchParams.get("chartId"),
    requireRequestedChart: Boolean(orderChartId) });
  const activeChartId = encounterCharts.selectedChartId;
  const reloadEncounterCharts = encounterCharts.reload;
  useEffect(() => {
    const readAppliedChart = (event: Event) => {
      const result = (event as CustomEvent).detail;
      if (result.workspaceId !== activeWorkspaceId || result.encounterId !== activeEncounterId) return;
      requestChartHistoryRefresh();
      void reloadEncounterCharts();
      if (result.chartId !== activeChartId) return;
      setPersistedSoapState((current) => ({ ...current, status: "loading" }));
      setCopyReadback((n) => n + 1);
      setSoapReloadKey((n) => n + 1);
    };
    window.addEventListener(copiedEvent, readAppliedChart);
    return () => window.removeEventListener(copiedEvent, readAppliedChart);
  }, [activeWorkspaceId, activeEncounterId, activeChartId, requestChartHistoryRefresh, reloadEncounterCharts]);
  const selectedChart = encounterCharts.charts.find((chart) => chart.id === activeChartId);
  const effectiveLatestSoap = persistedSoapState.encounterId === activeEncounterId
    && persistedSoapState.chartId === activeChartId && persistedSoapState.soapNote
      ? persistedSoapState.soapNote : selectedChart;
  const chartSigned = effectiveLatestSoap?.status === "signed" || effectiveLatestSoap?.status === "amended";
  const activeChartInProgress = effectiveLatestSoap?.status === "draft" || effectiveLatestSoap?.status === "autosaved";
  const [chartTopPercent, setChartTopPercent] = useState(
    CHART_TOP_DEFAULT_PERCENT,
  );
  const [chartWorkspaceHeight, setChartWorkspaceHeight] = useState(0);
  const observeChartWorkspace = useCallback((node: HTMLDivElement | null) => {
    chartWorkspaceRef.current = node;
    if (!node) return;
    const observer = new ResizeObserver(() => {
      setChartWorkspaceHeight(node.clientHeight);
      const available = Math.max(CHART_TOP_MIN_PX + CHART_ORDER_MIN_PX,
        node.clientHeight - CHART_RESIZER_HEIGHT_PX - CHART_WORKSPACE_BOTTOM_PADDING_PX);
      setChartTopPercent((current) => clampNumber(current,
        CHART_TOP_MIN_PX / available * 100,
        (available - CHART_ORDER_MIN_PX) / available * 100));
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  const chartAvailableHeight = Math.max(
    CHART_TOP_MIN_PX + CHART_ORDER_MIN_PX,
    chartWorkspaceHeight - CHART_RESIZER_HEIGHT_PX - CHART_WORKSPACE_BOTTOM_PADDING_PX,
  );
  const chartSplitMin = CHART_TOP_MIN_PX / chartAvailableHeight * 100;
  const chartSplitMax = (chartAvailableHeight - CHART_ORDER_MIN_PX) / chartAvailableHeight * 100;
  const [isChartResizing, setIsChartResizing] = useState(false);
  const [chartSigning, setChartSigning] = useState(false);
  const [chartReopenDraft, setChartReopenDraft] = useState<{ chartId: string; reason: string } | null>(null);
  const [chartReopening, setChartReopening] = useState(false);
  const [chartRevisionDialogOpen, setChartRevisionDialogOpen] = useState(false);
  const [chartRevisionsReloadKey, setChartRevisionsReloadKey] = useState(0);
  const [chartRevisionsState, setChartRevisionsState] = useState<{
    key: string;
    revisions: ChartRevision[];
    reopenAccess: { chartUpdate: boolean; administersCharts: boolean };
  } | null>(null);
  const chartRevisionsKey = activeWorkspaceId && activeEncounterId && activeChartId
    ? `${encounterCharts.scope}:${activeChartId}` : "";
  const activeChartRevisions = chartRevisionsState?.key === chartRevisionsKey ? chartRevisionsState : null;
  // A save on a later day than the chart's creation day keeps a revision (draft 4.3).
  // While the loaded revisions lack one for the day of the last save, each save reads them again.
  const activeChartCreatedDate = getOperatingDateFromIso(effectiveLatestSoap?.createdAt);
  const activeChartSavedDate = getOperatingDateFromIso(effectiveLatestSoap?.updatedAt);
  const awaitsLateEditRevision = activeChartInProgress && Boolean(activeChartRevisions) &&
    Boolean(activeChartCreatedDate && activeChartSavedDate && activeChartSavedDate > activeChartCreatedDate) &&
    !activeChartRevisions?.revisions.some((revision) => getOperatingDateFromIso(revision.createdAt) === activeChartSavedDate);
  const chartRevisionsFreshness = `${chartSigned ? "completed" : "open"}:${awaitsLateEditRevision ? effectiveLatestSoap?.updatedAt ?? "" : ""}`;
  const actorUserId = authSession
    ? authSession.role === "supabase" ? authSession.userId : getDemoActorUserId(authSession)
    : null;
  // A display rule only; public.clair_reopen_encounter_chart decides (draft 4.2).
  // The reopen RPC requires a called visit.
  const canReopenActiveChart = chartSigned &&
    (bundle?.encounter.status === "in_consultation" || bundle?.encounter.status === "ordered") &&
    Boolean(activeChartRevisions?.reopenAccess.chartUpdate) && (
    Boolean(activeChartRevisions?.reopenAccess.administersCharts) ||
    (Boolean(actorUserId) && (actorUserId === effectiveLatestSoap?.authorUserId ||
      actorUserId === bundle?.encounter.primaryVeterinarianId))
  );
  useEffect(() => {
    if (!authHydrated || !chartRevisionsKey || !activeWorkspaceId || !activeEncounterId || !activeChartId) return;
    const controller = new AbortController();
    void loadChartRevisionsRequest(activeWorkspaceId, { encounterId: activeEncounterId, chartId: activeChartId },
      actorHeaders, controller.signal).then((result) => {
      if (controller.signal.aborted || !result.ok) return;
      setChartRevisionsState({ key: chartRevisionsKey, revisions: result.revisions, reopenAccess: result.reopenAccess });
    });
    return () => controller.abort();
  }, [activeChartId, activeEncounterId, activeWorkspaceId, actorHeaders, authHydrated, chartRevisionsFreshness, chartRevisionsKey, chartRevisionsReloadKey]);
  const [unconfirmedOrderNotice, setUnconfirmedOrderNotice] = useState<{
    chartId: string;
    count: number;
    open: boolean;
  } | null>(null);
  const closeUnconfirmedOrderNotice = () =>
    setUnconfirmedOrderNotice((current) => current && { ...current, open: false });
  const [callDialogOpen, setCallDialogOpen] = useState(false);
  const [selectedCallRoomId, setSelectedCallRoomId] = useState("");
  const [saveCallRoomPreference, setSaveCallRoomPreference] = useState(false);
  const [preferredCallRoomId, setPreferredCallRoomId] = useState("");
  const [returnToWaitingDialogOpen, setReturnToWaitingDialogOpen] =
    useState(false);
  const [cancelEncounterDialogOpen, setCancelEncounterDialogOpen] =
    useState(false);
  const [cancelEncounterReason, setCancelEncounterReason] = useState("");
  const [consultationFlowState, setConsultationFlowState] = useState<{
    action?: "call" | "start" | "return_to_waiting";
    status: "idle" | "saving" | "error";
    denialReason?: string;
  }>({ status: "idle" });
  const [encounterCancelState, setEncounterCancelState] = useState<{
    status: "idle" | "saving" | "error";
    message?: string;
  }>({ status: "idle" });
  const [diagnosisContext, setDiagnosisContext] = useState<{
    chartId?: string;
    version?: string;
    assessments: EditableDiagnosis[];
  }>({ assessments: [] });
  const [currentChartOrderCountState, setCurrentChartOrderCountState] =
    useState<{ chartId?: string; count: number }>({ count: 0 });
  const [diagnosisPersistenceState, setDiagnosisPersistenceState] = useState<{
    encounterId?: string;
    status: "idle" | "loading" | "saving" | "saved" | "error";
  }>({ status: "idle" });
  const [diagnosisCatalogState, setDiagnosisCatalogState] = useState<{
    workspaceId?: string;
    page: AssessmentClassificationCatalogPage;
    status: AssessmentClassificationCatalogStatus;
    error?: string;
  }>({
    page: {
      catalog: [],
      systems: [],
      diseaseGroups: [],
      nextCursor: null,
    },
    status: "loading",
  });

  const chartDiagnosisRows =
    diagnosisContext.chartId === activeChartId
      ? diagnosisContext.assessments
      : [];
  const setChartDiagnosisRows: Dispatch<SetStateAction<EditableDiagnosis[]>> = (
    nextRows,
  ) => {
    setDiagnosisContext((current) => {
      if (current.chartId !== activeChartId) return current;
      const rows =
        typeof nextRows === "function"
          ? (
              nextRows as (
                currentRows: EditableDiagnosis[],
              ) => EditableDiagnosis[]
            )(current.assessments)
          : nextRows;

      return {
        ...current,
        assessments: rows,
      };
    });
  };
  const bundleEncounterId = bundle?.encounter.id;
  const orderGroups = useMemo(
    () => (bundleEncounterId ? getChartOrderGroups(bundleEncounterId) : []),
    [bundleEncounterId],
  );
  const currentChartOrderCount =
    currentChartOrderCountState.chartId === activeChartId
      ? currentChartOrderCountState.count
      : 0;
  const handleCurrentChartOrderCountChange = useCallback(
    (count: number) => {
      setCurrentChartOrderCountState((current) =>
        current.chartId === activeChartId && current.count === count
          ? current
          : { chartId: activeChartId, count },
      );
    },
    [activeChartId],
  );
  // Read after flushEditors() resolves, so a ref avoids a stale render closure.
  const currentChartUnconfirmedOrderCountRef = useRef<{ chartId?: string; count: number }>({ count: 0 });
  const handleCurrentChartUnconfirmedOrderCountChange = useCallback(
    (count: number) => {
      currentChartUnconfirmedOrderCountRef.current = { chartId: activeChartId, count };
    },
    [activeChartId],
  );
  const effectiveQueueEntry = isHistoricalView
    ? historicalHistoryRecord?.queueEntry
    : selectedLiveQueueRecord?.queueEntry;
  const isHistoricalWaitingCall = Boolean(
    isHistoricalView &&
      bundle?.encounter.status === "waiting" &&
      effectiveQueueEntry?.status === "waiting",
  );
  const isHistoricalReadOnlyView =
    isHistoricalView &&
    !isHistoricalWaitingCall &&
    !isHistoricalActiveConsultation;
  const soapLoading =
    Boolean(activeEncounterId && activeWorkspaceId) &&
    !allowMockFallback &&
    (!authHydrated ||
      encounterCharts.status === "loading" ||
      (Boolean(activeChartId) && (persistedSoapState.encounterId !== activeEncounterId ||
      persistedSoapState.chartId !== activeChartId || persistedSoapState.status === "loading")));
  const diagnosisLoading =
    Boolean(activeEncounterId && activeWorkspaceId) &&
    !allowMockFallback &&
    (!authHydrated ||
      diagnosisPersistenceState.encounterId !== activeEncounterId ||
      (Boolean(activeChartId) && diagnosisContext.chartId !== activeChartId) ||
      diagnosisPersistenceState.status === "loading");
  const detailLoading = soapLoading || diagnosisLoading;
  usePageReadiness(
    (!bundle && (liveQueueStatus === "idle" || liveQueueStatus === "loading")) || detailLoading
      || (Boolean(bundle) && encounterCharts.status === "loading")
      || encounterCharts.initialChartPreparationStatus === "saving",
    `${workspaceId}:${authSession?.id}:${selectedDate}:${activeEncounterId}:${activeChartId}`,
  );
  const detailHydrationPending = detailLoading;
  const chartReadOnly = isHistoricalReadOnlyView
    || (bundle?.encounter.status !== "in_consultation" && bundle?.encounter.status !== "ordered");
  const chartWriteDisabled = detailHydrationPending || chartReadOnly || encounterCharts.status !== "ready"
    || encounterCharts.initialChartPreparationStatus === "saving"
    || (Boolean(activeChartId) && (persistedSoapState.status === "error" || persistedSoapState.status === "loading"));
  const orderLoading = detailHydrationPending;
  const setClampedChartTopPercent = (nextPercent: number) => {
    const min = chartSplitMin;
    const max = chartSplitMax;

    setChartTopPercent(clampNumber(nextPercent, min, max));
  };
  const resizeChartWorkspace = (clientY: number) => {
    const workspace = chartWorkspaceRef.current;

    if (!workspace) return;

    const rect = workspace.getBoundingClientRect();
    const availableHeight =
      Math.max(CHART_TOP_MIN_PX + CHART_ORDER_MIN_PX,
        workspace.clientHeight - CHART_RESIZER_HEIGHT_PX - CHART_WORKSPACE_BOTTOM_PADDING_PX);

    if (availableHeight <= 0) return;

    const topHeight = clientY - rect.top + workspace.scrollTop;

    setClampedChartTopPercent((topHeight / availableHeight) * 100);
  };
  const handleChartResizePointerDown = (
    event: PointerEvent<HTMLButtonElement>,
  ) => {
    event.preventDefault();
    resizingPointerIdRef.current = event.pointerId;
    event.currentTarget.setPointerCapture(event.pointerId);
    setIsChartResizing(true);
    resizeChartWorkspace(event.clientY);
  };
  const handleChartResizePointerMove = (
    event: PointerEvent<HTMLButtonElement>,
  ) => {
    if (!isChartResizing || resizingPointerIdRef.current !== event.pointerId)
      return;

    if (event.buttons !== 1) {
      resizingPointerIdRef.current = null;
      setIsChartResizing(false);
      return;
    }

    resizeChartWorkspace(event.clientY);
  };
  const stopChartResize = (event: PointerEvent<HTMLButtonElement>) => {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }

    if (
      resizingPointerIdRef.current !== null &&
      resizingPointerIdRef.current !== event.pointerId
    )
      return;

    resizingPointerIdRef.current = null;
    setIsChartResizing(false);
  };
  const handleChartResizeKeyDown = (
    event: KeyboardEvent<HTMLButtonElement>,
  ) => {
    if (event.key === "ArrowUp") {
      event.preventDefault();
      setClampedChartTopPercent(chartTopPercent - CHART_RESIZER_STEP_PERCENT);
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      setClampedChartTopPercent(chartTopPercent + CHART_RESIZER_STEP_PERCENT);
    } else if (event.key === "Home") {
      event.preventDefault();
      setClampedChartTopPercent(0);
    } else if (event.key === "End") {
      event.preventDefault();
      setClampedChartTopPercent(100);
    }
  };
  const signActiveChart = async (chartId: string) => {
    closeUnconfirmedOrderNotice();
    if (!activeEncounterId || !activeWorkspaceId) return;
    const chartsScope = encounterCharts.scope;
    const latest = useChartStore.getState().encounterCharts.find((chart) => chart.id === chartId);
    if (!latest) return;
    setChartSigning(true);
    try {
      const result = await encounterChartsRequest(activeWorkspaceId, "PATCH", {
        encounterId: activeEncounterId, chartId, expectedUpdatedAt: latest.updatedAt,
      }, actorHeaders);
      if (!result.ok || !result.chart) {
        const reason = !result.ok ? result.denialReason : undefined;
        if (reason === "soap_note_conflict") void encounterCharts.reload();
        toast.error(chartLifecycleError(reason));
        return;
      }
      const signedChart = result.chart;
      useChartStore.getState().updateEncounterChart(chartsScope, signedChart);
      setPersistedSoapState((current) => current.chartId === signedChart.id ? {
        ...current, soapNote: signedChart,
      } : current);
      requestChartHistoryRefresh();
      // The last completed chart finishes the visit; hosted sends no realtime event.
      void useLayoutStore.getState().moduleRefreshActions.treatment?.onRefresh?.();
      toast.success("차트 작성을 완료했습니다.");
    } finally {
      setChartSigning(false);
    }
  };
  const handleChartCompleteClick = async () => {
    if (chartSigning || chartWriteDisabled || !activeChartId || !activeChartInProgress
      || !activeEncounterId || !activeWorkspaceId) return;
    const chartId = activeChartId;
    setChartSigning(true);
    let flushed = false;
    try {
      flushed = await useChartStore.getState().flushEditors();
    } finally {
      setChartSigning(false);
    }
    if (!flushed) {
      toast.error("저장 오류를 해결한 뒤 차트를 완료해 주세요.");
      return;
    }
    if (useChartStore.getState().selectedChartId !== chartId) return;
    const counts = currentChartUnconfirmedOrderCountRef.current;
    const unconfirmedOrderCount = counts.chartId === chartId ? counts.count : 0;
    if (unconfirmedOrderCount > 0) {
      setUnconfirmedOrderNotice({ chartId, count: unconfirmedOrderCount, open: true });
      return;
    }
    await signActiveChart(chartId);
  };
  const openChartReopenDialog = () => {
    if (activeChartId) setChartReopenDraft({ chartId: activeChartId, reason: "" });
  };
  const handleChartReopenConfirm = async () => {
    if (!chartReopenDraft || chartReopening || !activeEncounterId || !activeWorkspaceId) return;
    const { chartId, reason } = chartReopenDraft;
    const chartsScope = encounterCharts.scope;
    const latest = useChartStore.getState().encounterCharts.find((chart) => chart.id === chartId);
    if (!latest || !reason.trim()) return;
    setChartReopening(true);
    try {
      const result = await reopenEncounterChartRequest(activeWorkspaceId, {
        encounterId: activeEncounterId, chartId, expectedUpdatedAt: latest.updatedAt, reason: reason.trim(),
      }, actorHeaders);
      if (!result.ok || !result.chart) {
        const denial = !result.ok ? result.denialReason : undefined;
        if (denial === "soap_note_conflict" || denial === "stale_status" || denial === "chart_unavailable") void encounterCharts.reload();
        if (denial && denial !== "reopen_reason_required") setChartReopenDraft(null);
        toast.error(chartLifecycleError(denial));
        return;
      }
      const reopenedChart = result.chart;
      useChartStore.getState().updateEncounterChart(chartsScope, reopenedChart);
      setPersistedSoapState((current) => current.chartId === reopenedChart.id ? {
        ...current, soapNote: reopenedChart,
      } : current);
      setChartReopenDraft(null);
      setChartRevisionsReloadKey((key) => key + 1);
      requestChartHistoryRefresh();
      // An in-progress chart opens the visit again; hosted sends no realtime event.
      void useLayoutStore.getState().moduleRefreshActions.treatment?.onRefresh?.();
      toast.success("차트를 진행중으로 되돌렸습니다.");
    } finally {
      setChartReopening(false);
    }
  };
  const handleConsultationFlowMutation = async (
    action: "call" | "start" | "return_to_waiting",
  ) => {
    if (consultationFlowState.status === "saving") return;
    if (detailHydrationPending) return;
    if (isHistoricalReadOnlyView) {
      toast.error("과거 차트는 읽기 전용으로 열려 있습니다.");
      return;
    }
    const consultationFlowRecord = isHistoricalView
      ? historicalQueueRecord
      : selectedLiveQueueRecord;
    if (!activeEncounterId || !activeWorkspaceId || !consultationFlowRecord) {
      toast.error("진료 대기열에서 환자를 먼저 선택해 주세요.");
      return;
    }
    if (action === "call" && !selectedCallRoomId) {
      toast.error("진료실을 선택해 주세요.");
      return;
    }

    setConsultationFlowState({ action, status: "saving" });
    const result = await mutateConsultationFlowRoute({
      action,
      actorHeaders,
      encounterId: activeEncounterId,
      roomId: action === "call" ? selectedCallRoomId : undefined,
      workspaceId: activeWorkspaceId,
    });

    if (!result.ok) {
      setConsultationFlowState({ action, status: "error", denialReason: result.denialReason });
      toast.error(
        result.denialReason === "permission_missing"
          ? "진료 흐름 변경 권한이 없어 저장하지 못했습니다."
          : action === "return_to_waiting" && getReturnToWaitingBlockedMessage(result.denialReason)
            ? getReturnToWaitingBlockedMessage(result.denialReason)
          : action === "call"
            ? "호출과 진료 시작 상태를 저장하지 못했습니다."
            : action === "return_to_waiting"
              ? "대기 상태로 변경하지 못했습니다."
              : "진료 시작 상태를 저장하지 못했습니다.",
      );
      return;
    }

    if (selectedLiveQueueRecord) {
      updateLiveQueueRecord({
        ...selectedLiveQueueRecord,
        encounter: result.flow.encounter,
        queueEntry: result.flow.queueEntry,
      });
    }
    if (result.flow.chart) encounterCharts.acceptPreparedChart(result.flow.chart);
    saveChartLiveEncounterHandoff({
      encounter: result.flow.encounter,
      patient: consultationFlowRecord.patient,
      primaryGuardian: consultationFlowRecord.primaryGuardian,
      veterinarianName: consultationFlowRecord.veterinarianName,
    });
    const preparedChart = result.flow.chart;
    if (isHistoricalView) {
      setChartHistoryState({
        records: scopedChartHistoryRecords.map((record) =>
          record.encounter.id === result.flow.encounter.id
            ? {
                ...record,
                chart: preparedChart ?? record.chart,
                encounter: result.flow.encounter,
                queueEntry: result.flow.queueEntry,
              }
            : record,
        ),
        status: "ready",
      });
      if (preparedChart) {
        await selectHistoryChart(
          result.flow.encounter.id,
          preparedChart.id,
          () => {
            const url = new URL(window.location.href);
            url.searchParams.delete("orderChart");
            url.searchParams.set("historyEncounterId", result.flow.encounter.id);
            url.searchParams.set("chartId", preparedChart.id);
            window.history.replaceState(
              window.history.state,
              "",
              `${url.pathname}${url.search}`,
            );
          },
        );
      }
    }
    if (action === "call") {
      writeCallRoomPreference({
        actorUserId: authSession?.id,
        roomId: selectedCallRoomId,
        shouldSave: saveCallRoomPreference,
        workspaceId: activeWorkspaceId,
      });
      setPreferredCallRoomId(saveCallRoomPreference ? selectedCallRoomId : "");
    }
    setConsultationFlowState({ action, status: "idle" });
    setCallDialogOpen(false);
    setReturnToWaitingDialogOpen(false);
    setSelectedCallRoomId("");
    setSaveCallRoomPreference(false);
    requestChartHistoryRefresh();
    toast.success(
      action === "call"
        ? "환자를 호출하고 진료를 시작했습니다."
        : action === "return_to_waiting"
          ? "대기 상태로 변경했습니다."
          : "진료를 시작했습니다.",
    );
  };
  const handleCancelEncounterConfirm = async () => {
    if (encounterCancelState.status === "saving") return;
    if (detailHydrationPending) return;
    if (isHistoricalReadOnlyView) {
      toast.error("과거 차트는 읽기 전용으로 열려 있습니다.");
      return;
    }
    const cancellationRecord = isHistoricalView
      ? historicalQueueRecord
      : selectedLiveQueueRecord;
    if (!activeEncounterId || !activeWorkspaceId || !cancellationRecord) {
      toast.error("진료 대기열에서 환자를 먼저 선택해 주세요.");
      return;
    }

    const reason = cancelEncounterReason.trim();
    if (!reason) {
      setEncounterCancelState({
        status: "error",
        message: "진료 취소 사유를 입력해 주세요.",
      });
      return;
    }

    setEncounterCancelState({ status: "saving" });
    const result = await cancelEncounterRoute({
      actorHeaders,
      cancelReason: reason,
      encounterId: activeEncounterId,
      workspaceId: activeWorkspaceId,
    });

    if (!result.ok) {
      setEncounterCancelState({
        status: "error",
        message:
          result.fieldErrors?.cancelReason ??
          (result.denialReason === "permission_missing"
            ? "진료 취소 권한이 없어 저장하지 못했습니다."
            : result.denialReason === "encounter_has_confirmed_orders"
              ? "확정된 오더가 있어 접수를 취소할 수 없습니다."
              : result.denialReason === "encounter_has_invoices"
                ? "수납 건이 있어 접수를 취소할 수 없습니다."
                : "진료 취소 상태를 저장하지 못했습니다."),
      });
      return;
    }

    if (selectedLiveQueueRecord) {
      updateLiveQueueRecord({
        ...selectedLiveQueueRecord,
        encounter: result.cancellation.encounter,
        queueEntry: result.cancellation.queueEntry,
      });
    }
    if (isHistoricalView) {
      setChartHistoryState({
        records: scopedChartHistoryRecords.map((record) =>
          record.encounter.id === result.cancellation.encounter.id
            ? {
                ...record,
                encounter: result.cancellation.encounter,
                queueEntry: result.cancellation.queueEntry,
              }
            : record,
        ),
        status: "ready",
      });
    }
    setEncounterCancelState({ status: "idle" });
    setCancelEncounterDialogOpen(false);
    setCancelEncounterReason("");
    requestChartHistoryRefresh();
    toast.success("진료를 취소했습니다.");
  };
  const handleDiagnosisRowsChange = async (nextRows: EditableDiagnosis[]) => {
    if (useChartStore.getState().diagnosisSaving || detailHydrationPending || chartSigned || !activeChartId) return;
    if (isHistoricalReadOnlyView) {
      toast.error("과거 차트는 읽기 전용으로 열려 있습니다.");
      return;
    }
    if (!activeEncounterId || !activeWorkspaceId) {
      toast.error("진료 차트를 먼저 선택해 주세요.");
      return;
    }

    useChartStore.setState({ diagnosisSaving: true });
    try {
    setDiagnosisPersistenceState({
      encounterId: activeEncounterId,
      status: "saving",
    });

    if (useChartStore.getState().flushActiveChart && !await useChartStore.getState().flushActiveChart!()) {
      setDiagnosisPersistenceState({ encounterId: activeEncounterId, status: "error" });
      toast.error("SOAP 저장 오류를 해결한 뒤 진단을 저장해 주세요."); return;
    }
    const result = await saveChartDiagnosesRoute({
      actorHeaders,
      diagnoses: nextRows,
      encounterId: activeEncounterId,
      chartId: activeChartId,
      expectedVersion: diagnosisContext.version,
      workspaceId: activeWorkspaceId,
    });

    if (useChartStore.getState().selectedChartId !== activeChartId || useChartStore.getState().encounterChartsScope !== encounterCharts.scope) return;
    if (!result.ok) {
      setDiagnosisPersistenceState({
        encounterId: activeEncounterId,
        status: "error",
      });
      toast.error(
        result.denialReason === "permission_missing"
          ? "진단명 저장 권한이 없어 저장하지 못했습니다."
          : result.denialReason === "diagnoses_conflict" ? "다른 곳에서 진단이 변경되었습니다. 차트를 다시 열어 최신 진단을 확인해 주세요."
          : result.denialReason === "signed_chart_read_only" ? completedChartReadOnlyMessage : "진단명을 저장하지 못했습니다.",
      );
      return;
    }

    setDiagnosisContext({
      chartId: activeChartId,
      version: result.version,
      assessments: (result.assessments ?? []).map((diagnosis, index) =>
        toEditableDiagnosis(diagnosis, index),
      ),
    });
    if (result.chart) {
      useChartStore.getState().updateEncounterChart(encounterCharts.scope, result.chart);
      setPersistedSoapState({ encounterId: activeEncounterId, chartId: activeChartId, soapNote: result.chart, status: "idle" });
    }
    setDiagnosisPersistenceState({
      encounterId: activeEncounterId,
      status: "saved",
    });
    requestChartHistoryRefresh();
    } finally { useChartStore.setState({ diagnosisSaving: false }); }
  };
  const handleReturnToQueue = useCallback(() => {
    setSelectedQueueItem("treatment", "");
    selectEncounter("");

    const href = buildWorkspaceSurfaceRoute({
      moduleId: "treatment",
      removeParams: [
        "chartId",
        "encounterId",
        "historyEncounterId",
        "patientId",
        "scenario",
      ],
      search: searchParams,
      workspaceId,
    });

    onNavigateWorkspaceSurface?.(href, "treatment");
  }, [
    onNavigateWorkspaceSurface,
    searchParams,
    selectEncounter,
    setSelectedQueueItem,
    workspaceId,
  ]);

  useEffect(() => {
    hydrateAuthSession();
  }, [hydrateAuthSession]);

  useEffect(() => {
    const patientId = activeBundle?.patient.id;
    if (allowMockFallback || !authHydrated || !patientId) return;

    const controller = new AbortController();

    async function loadHistory() {
      setChartHistoryState({
        records: [],
        scope: { patientId: patientId!, workspaceId },
        status: "loading",
        totalCount: 0,
      });

      let result: Awaited<ReturnType<typeof loadCompleteChartPatientHistory>>;
      try {
        result = await loadCompleteChartPatientHistory({
          actorHeaders,
          patientId: patientId!,
          signal: controller.signal,
          workspaceId,
        });
      } catch {
        if (controller.signal.aborted) return;
        result = { ok: false, status: 500, error: "db_read_failed" };
      }
      if (controller.signal.aborted) return;

      if (!result.ok) {
        setChartHistoryState({
          error: result.denialReason ?? result.error ?? "db_read_failed",
          records: [],
          scope: { patientId: patientId!, workspaceId },
          status: "error",
          totalCount: 0,
        });
        return;
      }

      setChartHistoryState({
        records: result.items,
        scope: { patientId: patientId!, workspaceId },
        status: "ready",
        totalCount: result.totalCount,
      });
    }

    void loadHistory();
    return () => {
      controller.abort();
      // A store-backed spinner must not survive leaving the chart mid-request.
      const history = useChartStore.getState();
      if (
        history.chartHistoryStatus === "loading" &&
        history.chartHistoryScope?.patientId === patientId &&
        history.chartHistoryScope.workspaceId === workspaceId
      ) {
        setChartHistoryState({ records: [], status: "idle", totalCount: 0 });
      }
    };
  }, [
    activeBundle?.patient.id,
    actorHeaders,
    allowMockFallback,
    authHydrated,
    authSession?.id,
    chartHistoryRefreshNonce,
    selectedEncounterId,
    setChartHistoryState,
    workspaceId,
  ]);

  useEffect(() => {
    const currentUrl = new URL(window.location.href);
    const requestedEncounterId =
      currentUrl.searchParams.get("historyEncounterId");
    const requestedChartId = currentUrl.searchParams.get("chartId");
    if (
      !requestedEncounterId ||
      !requestedChartId ||
      !chartHistoryScopeMatches ||
      chartHistoryStatus !== "ready" ||
      encounterCharts.status !== "ready" ||
      detailHydrationPending
    ) {
      return;
    }

    const requestedRecord = scopedChartHistoryRecords.find(
      (record) =>
        record.encounter.id === requestedEncounterId &&
        record.chart?.id === requestedChartId,
    );
    if (!requestedRecord) {
      const url = currentUrl;
      url.searchParams.delete("historyEncounterId");
      url.searchParams.delete("chartId");
      window.history.replaceState(
        window.history.state,
        "",
        `${url.pathname}${url.search}`,
      );
      return;
    }
    if (
      historyViewEncounterId === requestedEncounterId &&
      historyViewChartId === requestedChartId
    ) {
      return;
    }

    void selectHistoryChart(requestedEncounterId, requestedChartId);
  }, [
    chartHistoryScopeMatches,
    chartHistoryStatus,
    detailHydrationPending,
    encounterCharts.status,
    historyViewChartId,
    historyViewEncounterId,
    scopedChartHistoryRecords,
    searchParams,
    selectHistoryChart,
  ]);

  useEffect(() => {
    if (
      !historyViewEncounterId ||
      !chartHistoryScopeMatches ||
      chartHistoryStatus !== "ready"
    ) {
      return;
    }

    if (
      !scopedChartHistoryRecords.some(
        (record) => record.encounter.id === historyViewEncounterId,
      )
    ) {
      selectHistoryEncounter("");
    }
  }, [
    chartHistoryScopeMatches,
    chartHistoryStatus,
    historyViewEncounterId,
    scopedChartHistoryRecords,
    selectHistoryEncounter,
  ]);

  const handleOpenCallDialog = async () => {
    setPreferredCallRoomId("");
    setSaveCallRoomPreference(false);
    setSelectedCallRoomId("");
    setCallDialogOpen(true);

    const rooms = await reloadConsultationRooms();
    if (!rooms) return;
    const roomIds = new Set(rooms.map((room) => room.id));
    const storedRoomId = readCallRoomPreference({
      actorUserId: authSession?.id,
      roomIds,
      workspaceId: activeWorkspaceId,
    });

    setPreferredCallRoomId(storedRoomId);
    setSaveCallRoomPreference(Boolean(storedRoomId));
    setSelectedCallRoomId(storedRoomId);
  };

  useEffect(() => {
    if (
      !pendingConsultationCallEncounterId ||
      pendingConsultationCallEncounterId !== activeEncounterId ||
      !bundle?.encounter.status
    ) {
      return;
    }

    if (
      bundle.encounter.status !== "waiting" ||
      effectiveQueueEntry?.status !== "waiting"
    ) {
      clearPendingConsultationCall();
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setPreferredCallRoomId("");
      setSaveCallRoomPreference(false);
      setSelectedCallRoomId("");
      setCallDialogOpen(true);
      clearPendingConsultationCall();

      const rooms = await reloadConsultationRooms();
      if (cancelled || !rooms) return;
      const roomIds = new Set(rooms.map((room) => room.id));
      const storedRoomId = readCallRoomPreference({
        actorUserId: authSession?.id,
        roomIds,
        workspaceId: activeWorkspaceId,
      });

      setPreferredCallRoomId(storedRoomId);
      setSaveCallRoomPreference(Boolean(storedRoomId));
      setSelectedCallRoomId(storedRoomId);
    }, 0);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    activeEncounterId,
    activeWorkspaceId,
    authSession?.id,
    reloadConsultationRooms,
    bundle?.encounter.status,
    clearPendingConsultationCall,
    effectiveQueueEntry?.status,
    pendingConsultationCallEncounterId,
  ]);

  useEffect(() => {
    if (!authHydrated || !activeEncounterId || !activeWorkspaceId || !activeChartId) return;
    let cancelled = false;
    void loadChartSoapNote({ actorHeaders, encounterId: activeEncounterId, chartId: activeChartId, workspaceId: activeWorkspaceId }).then((result) => {
      if (cancelled) return;
      setPersistedSoapState({ encounterId: activeEncounterId, chartId: activeChartId,
        soapNote: result.ok ? result.soapNote : null, status: result.ok ? "idle" : "error" });
      if (result.ok && result.soapNote) useChartStore.getState().updateEncounterChart(encounterCharts.scope, result.soapNote);
    });
    return () => { cancelled = true; };
  }, [activeChartId, activeEncounterId, activeWorkspaceId, actorHeaders, authHydrated, encounterCharts.scope, soapReloadKey]);

  useEffect(() => {
    if (!authHydrated || !activeWorkspaceId) return;

    const workspaceId = activeWorkspaceId;
    const cachedPage = getCachedDiagnosisCatalogPage({
      actorKey: diagnosisCatalogActorKey,
      workspaceId,
    });

    let cancelled = false;

    async function loadClassificationCatalog() {
      setDiagnosisCatalogState({
        page: cachedPage ?? {
          catalog: [],
          systems: [],
          diseaseGroups: [],
          nextCursor: null,
        },
        status: cachedPage ? "ready" : "loading",
        workspaceId,
      });

      const result = await loadDiagnosisCatalogPage({
        actorKey: diagnosisCatalogActorKey,
        actorHeaders,
        force: true,
        workspaceId,
      });

      if (cancelled) return;

      if (result.ok) {
        setDiagnosisCatalogState({
          page: result.page,
          status: "ready",
          workspaceId,
        });
        return;
      }

      if (cachedPage && result.catalogStatus !== "permission") {
        setDiagnosisCatalogState({
          page: cachedPage,
          error: result.error,
          status: "ready",
          workspaceId,
        });
        return;
      }

      setDiagnosisCatalogState({
        page: {
          catalog: [],
          systems: [],
          diseaseGroups: [],
          nextCursor: null,
        },
        error: result.error,
        status: result.catalogStatus,
        workspaceId,
      });
    }

    void loadClassificationCatalog();

    return () => {
      cancelled = true;
    };
  }, [activeWorkspaceId, actorHeaders, authHydrated, diagnosisCatalogActorKey]);

  const searchDiagnosisCatalogPage = useCallback(
    (query: DiagnosisCatalogClientQuery, signal: AbortSignal) => {
      if (!activeWorkspaceId) {
        return Promise.resolve({
          ok: false as const,
          status: 400,
          catalogStatus: "error" as const,
          error: "workspace_missing",
        });
      }
      return loadDiagnosisCatalogPage({
        ...query,
        actorHeaders,
        actorKey: diagnosisCatalogActorKey,
        force: true,
        signal,
        workspaceId: activeWorkspaceId,
      });
    },
    [activeWorkspaceId, actorHeaders, diagnosisCatalogActorKey],
  );

  useEffect(() => {
    if (!authHydrated || !activeEncounterId || !activeWorkspaceId) return;

    let cancelled = false;

    async function loadPersistedDiagnoses() {
      setDiagnosisPersistenceState({
        encounterId: activeEncounterId!,
        status: "loading",
      });

      const result = await loadChartDiagnoses({
        actorHeaders,
        encounterId: activeEncounterId!,
        chartId: activeChartId || undefined,
        workspaceId: activeWorkspaceId!,
      });

      if (cancelled) return;

      if (result.ok) {
        setDiagnosisContext({
          chartId: activeChartId,
          version: result.version,
          assessments: (result.assessments ?? []).map((diagnosis, index) =>
            toEditableDiagnosis(diagnosis, index),
          ),
        });
        setDiagnosisPersistenceState({
          encounterId: activeEncounterId,
          status: "idle",
        });
        return;
      }

      setDiagnosisPersistenceState({
        encounterId: activeEncounterId,
        status: "error",
      });
    }

    void loadPersistedDiagnoses();

    return () => {
      cancelled = true;
    };
  }, [activeChartId, activeEncounterId, activeWorkspaceId, actorHeaders, authHydrated, copyReadback]);

  useEffect(() => {
    if (!isChartResizing) return;

    const stopResize = () => {
      resizingPointerIdRef.current = null;
      setIsChartResizing(false);
    };
    const stopPointerResize = (event: globalThis.PointerEvent) => {
      if (
        resizingPointerIdRef.current !== null &&
        resizingPointerIdRef.current !== event.pointerId
      )
        return;

      stopResize();
    };

    window.addEventListener("pointerup", stopPointerResize);
    window.addEventListener("pointercancel", stopPointerResize);
    window.addEventListener("blur", stopResize);

    return () => {
      window.removeEventListener("pointerup", stopPointerResize);
      window.removeEventListener("pointercancel", stopPointerResize);
      window.removeEventListener("blur", stopResize);
    };
  }, [isChartResizing]);

  const navigateToBilling = useCallback(
    (invoiceId?: string, orderIds?: string[]) => {
      if (!activeEncounterId) return;
      const href = buildWorkspaceSurfaceRoute({
        moduleId: "billing",
        params: {
          encounterId: activeEncounterId,
          ...(invoiceId ? { invoiceId } : {}),
          ...(orderIds?.length ? { orderIds: orderIds.join(",") } : {}),
        },
        removeParams: ["orderId", "taskId", "historyEncounterId"],
        search: searchParams,
        workspaceId,
      });
      onNavigateWorkspaceSurface?.(href, "billing");
    },
    [activeEncounterId, onNavigateWorkspaceSurface, searchParams, workspaceId],
  );
  const navigateToInstruction = useCallback(({ date, queueType, workItemId }: ChartInstructionTarget) => {
    const modulePanel = searchParams.get("modulePanel");
    if (queueType === "lab" || queueType === "imaging") {
      // The lab and imaging screens select a live work item by its prefixed result/study id.
      const href = buildWorkspaceSurfaceRoute({
        moduleId: queueType,
        params: {
          date,
          ...(queueType === "lab"
            ? { labResultId: `live-lab-${workItemId}` }
            : { imagingStudyId: `live-imaging-${workItemId}` }),
          modulePanel,
        },
        workspaceId,
      });
      onNavigateWorkspaceSurface?.(href, queueType, { tab: "new" });
      return;
    }
    const href = buildWorkspaceSurfaceRoute({
      moduleId: "dispensing",
      params: {
        date,
        workItemId,
        focusWorkItemId: workItemId,
        modulePanel,
      },
      workspaceId,
    });
    onNavigateWorkspaceSurface?.(href, "dispensing", { tab: "new" });
  }, [onNavigateWorkspaceSurface, searchParams, workspaceId]);

  if (!bundle) {
    const refreshAction = moduleRefreshActions.treatment;
    const queueEmpty =
      liveQueueStatus === "ready" && liveQueueRecords.length === 0;

    if (liveQueueStatus === "idle" || liveQueueStatus === "loading") {
      return <ChartContentLoadingState fullHeight />;
    }
    if (orderChartId && liveQueueStatus === "ready") {
      return (
        <div className="p-3">
          <ChartNotice severity="error" title="오더 차트를 열지 못했습니다"
            action={<Button size="sm" variant="outline" onClick={() => void refreshAction?.onRefresh()}>다시 시도</Button>}
          />
        </div>
      );
    }

    return (
      <EmptyChartState
        onOpenQueue={
          liveQueueStatus === "ready" && !modulePanelOpen
            ? () => setModulePanelOpen(true)
            : undefined
        }
        permissionDenied={
          liveQueueStatus === "error" && liveQueueError === "permission_missing"
        }
        queueEmpty={queueEmpty}
        readError={liveQueueStatus === "error"}
        refreshing={refreshAction?.isRefreshing ?? false}
        selectedDate={selectedDate}
        onRefresh={refreshAction?.onRefresh}
      />
    );
  }

  const currentBundle = bundle;
  const selectedCallRoom = consultationCallRooms.find(
    (room) => room.id === selectedCallRoomId,
  );
  const chartCompletionStatusText =
    !effectiveLatestSoap && effectiveQueueEntry?.status === "waiting"
      ? "호출 대기"
      : getChartProgressLabel(effectiveLatestSoap);
  const canCompleteCurrentChart = canCompleteChartFromWorkflow(
    currentBundle.encounter,
    effectiveQueueEntry,
  );
  const primaryAction =
    !isHistoricalReadOnlyView &&
    currentBundle.encounter.status === "waiting" &&
    effectiveQueueEntry?.status === "waiting"
      ? "call"
      : !isHistoricalReadOnlyView && canCompleteCurrentChart
        ? "complete"
        : null;
  const canUseConsultationSecondaryActions =
    !isHistoricalReadOnlyView &&
    (currentBundle.encounter.status === "in_consultation" ||
      effectiveQueueEntry?.status === "in_progress" ||
      effectiveQueueEntry?.status === "called");
  const hasChartWorkContent =
    hasSavedSoapContent(effectiveLatestSoap) ||
    chartDiagnosisRows.length > 0 ||
    currentChartOrderCount > 0;
  const primaryActionBusy =
    detailHydrationPending || isHistoricalReadOnlyView ||
    encounterCharts.initialChartPreparationStatus === "saving" ||
    consultationFlowState.status === "saving" ||
    chartSigning ||
    encounterCancelState.status === "saving";
  const chartStartLocked =
    currentBundle.encounter.status === "waiting" &&
    effectiveQueueEntry?.status === "waiting";
  const returnToWaitingBlockedMessage =
    consultationFlowState.action === "return_to_waiting"
      ? getReturnToWaitingBlockedMessage(consultationFlowState.denialReason)
      : undefined;
  const callDialogTitle = `${currentBundle.patient.name}/${currentBundle.primaryGuardian?.name ?? "보호자 미지정"}을 호출하시겠습니까?`;
  const diagnosisSaveStatusText = diagnosisLoading
    ? "불러오는 중"
    : diagnosisPersistenceState.encounterId === activeEncounterId
      ? diagnosisPersistenceState.status === "saving"
        ? "저장 중"
        : diagnosisPersistenceState.status === "saved"
          ? "저장됨"
          : diagnosisPersistenceState.status === "error"
            ? "저장 실패"
            : "저장 대기"
      : "저장 대기";

  const chartCheckedInAt =
    effectiveLatestSoap?.clinicalAt ?? currentBundle.encounter.checkedInAt ?? currentBundle.encounter.createdAt;
  const chartDate = getShortDateTime(chartCheckedInAt).split(" ")[0] ?? "-";
  const liveHistoryRows =
    !allowMockFallback &&
    chartHistoryScopeMatches &&
    chartHistoryStatus === "ready"
      ? scopedChartHistoryRecords
      : undefined;
  const soapRecordSources: ChartSoapRecordSource[] =
    !allowMockFallback && chartHistoryScopeMatches && chartHistoryStatus === "ready"
      ? scopedChartHistoryRecords.flatMap((record) => {
          const chart = record.chart;
          if (
            record.encounter.id === currentBundle.encounter.id ||
            !chart?.id ||
            record.encounter.patientId !== currentBundle.patient.id ||
            record.encounter.workspaceId !== workspaceId
          ) return [];
          const sourceLabel = `${getShortDateTime(chart.clinicalAt ?? chart.createdAt)} · 이전 SOAP`;
          return [{
            id: `history-${chart.id}`,
            label: "이전 진료 SOAP",
            sourceLabel,
            load: async () => {
              const result = await loadChartSoapNote({
                actorHeaders,
                encounterId: record.encounter.id,
                chartId: chart.id,
                workspaceId,
              });
              if (!result.ok || !result.soapNote || result.soapNote.encounterId !== record.encounter.id ||
                result.soapNote.id !== chart.id) {
                throw new Error("history_soap_unavailable");
              }
              const fields = [
                ["subjective", "S · 주관적"],
                ["objective", "O · 객관적"],
                ["assessment", "A · 평가"],
                ["plan", "P · 계획"],
              ] as const;
              const scalarItems = fields.flatMap(([field, label]) => {
                const value = result.soapNote?.[field]?.trim();
                if (!value) return [];
                const excerpt = value.length > 2000
                  ? `${value.slice(0, 2000)}\n[원문 일부만 삽입했습니다. 전체 내용은 원본 진료 기록에서 확인해 주세요.]`
                  : value;
                return [{ id: `${chart.id}-${field}`, label, sourceLabel, text: excerpt }];
              });
              const freeformText = getFreeformSoapDocumentText(result.soapNote.blockDocument);
              const freeformExcerpt = freeformText.length > 2000
                ? `${freeformText.slice(0, 2000)}\n[원문 일부만 삽입했습니다. 전체 내용은 원본 진료 기록에서 확인해 주세요.]`
                : freeformText;
              return [
                ...scalarItems,
                ...(freeformExcerpt.trim()
                  ? [{ id: `${chart.id}-freeform`, label: "자유 서술", sourceLabel, text: freeformExcerpt }]
                  : []),
              ];
            },
          }];
        })
      : [];
  const soapRecordInsertionItems: ChartSoapRecordInsertionItem[] = [
    ...(soapInsertionVitals.status === "ready" &&
    soapInsertionVitals.vital?.encounterId === currentBundle.encounter.id
      ? [{
          id: "current-vitals",
          label: "현재 활력징후",
          sourceLabel: `${getShortDateTime(soapInsertionVitals.vital.measuredAt)} · 해당 진료 측정`,
          text: soapInsertionVitals.items
            .filter((item) => item.value !== "—" && item.value !== "-")
            .map((item) => `${item.label}: ${item.value}`)
            .join("\n"),
        }]
      : []),
  ].filter((item) => item.text.length > 0);
  // 크게 보기의 참고 기록 칸: the patient's earlier charts whose S/O has text, newest first.
  const soapReferenceCharts: ChartSoapReferenceChart[] =
    !allowMockFallback && chartHistoryScopeMatches && chartHistoryStatus === "ready"
      ? scopedChartHistoryRecords.flatMap((record) => {
          const chart = record.chart;
          if (
            record.encounter.id === currentBundle.encounter.id ||
            !chart?.id ||
            record.encounter.patientId !== currentBundle.patient.id ||
            record.encounter.workspaceId !== workspaceId ||
            // A past chart on screen only refers to visits before it.
            (record.encounter.checkedInAt ?? record.encounter.createdAt) > (currentBundle.encounter.checkedInAt ?? currentBundle.encounter.createdAt)
          ) return [];
          const groups = getChartSoapReferenceGroups(chart);
          if (groups.length === 0) return [];
          const diagnosisNames = record.diagnoses.map((diagnosis) => diagnosis.diagnosisText.trim()).filter(Boolean);
          return [{
            chartId: chart.id,
            encounterId: record.encounter.id,
            clinicalAt: chart.clinicalAt ?? chart.createdAt,
            detail: diagnosisNames.length
              ? `${diagnosisNames[0]}${diagnosisNames.length > 1 ? ` 외 ${diagnosisNames.length - 1}` : ""}`
              : undefined,
            groups,
          }];
        }).sort((a, b) => b.clinicalAt.localeCompare(a.clinicalAt))
      : [];
  const baseChartHistoryRows = getChartHistoryRowsForBundle(
    currentBundle,
    liveHistoryRows,
  );
  const chartHistoryRows =
    encounterCharts.scope ===
      `${workspaceId}:${authSession?.id ?? "signed-out"}:${currentBundle.encounter.id}` &&
    encounterCharts.status === "ready"
      ? mergeCurrentEncounterChartsIntoHistory({
          bundle: currentBundle,
          charts: encounterCharts.charts,
          historyRows: baseChartHistoryRows,
        })
      : baseChartHistoryRows;
  const chartHistoryEncounterCount = new Set(
    chartHistoryRows.map((row) => row.encounter.id),
  ).size;
  const chartVisitLabel = chartHistoryEncounterCount > 1 ? "재진" : "초진";
  const chartDoctorName = effectiveLatestSoap ? effectiveLatestSoap.authorDisplayName ?? getChartStaffName(effectiveLatestSoap.authorUserId) ?? (effectiveLatestSoap.authorUserId ? "작성자 이름 미확인" : "작성자 미기록") : getChartBundleVeterinarianName(currentBundle);
  // 크게 보기 covers the chart header, so its top row repeats whose chart is open.
  const panelMaximizeContext: ChartPanelMaximizeContext = {
    patientName: currentBundle.patient.name,
    patientMeta: [
      currentBundle.patient.breed ?? getSpeciesLabel(currentBundle.patient),
      getPatientSexLabel(currentBundle.patient),
      getPatientDisplayAge(currentBundle.patient),
    ].join(" · "),
    chartDate,
    visitLabel: chartVisitLabel,
    doctorName: chartDoctorName,
  };
  const visibleHistoryStatus = allowMockFallback
    ? ("ready" as const)
    : chartHistoryScopeMatches
      ? chartHistoryStatus
      : ("loading" as const);
  const handleSelectHistoryEncounter = (encounterId: string) => {
    selectHistoryEncounter(
      encounterId === selectedEncounterId ? "" : encounterId,
    );
  };
  // "해당 차트로 이동하기" of the reference column opens the chart the same way a History row does.
  const openSoapReferenceChart = (referenceEncounterId: string, referenceChartId: string) => {
    void selectHistoryChart(referenceEncounterId, referenceChartId, () => {
      const url = new URL(window.location.href);
      url.searchParams.delete("orderChart");
      url.searchParams.set("historyEncounterId", referenceEncounterId);
      url.searchParams.set("chartId", referenceChartId);
      window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}`);
    });
  };

  return (
    <div
      data-slot="chart-content"
      data-chart-start-locked={chartStartLocked || undefined}
      className={cn(
        "flex h-full min-h-0 flex-col",
        chartStartLocked
          ? "bg-[var(--emr-surface-panel)]"
          : "bg-[var(--emr-surface-workspace)]",
      )}
    >
      {!chartStartLocked ? (
        <>
          <WorkspaceDocumentToolbar>
            <div className={documentLayout ? "-mx-4" : undefined}>
          <ChartActionBar
            chartDate={chartDate}
            doctorName={chartDoctorName}
            doctorAction={activeChartRevisions?.revisions.length ? (
              <Button size="xs" variant="outline" onClick={() => setChartRevisionDialogOpen(true)}>
                수정 이력
                <Badge variant="secondary" className="h-4 min-w-4 rounded-full px-1 emr-text-micro">
                  {activeChartRevisions.revisions.length}
                </Badge>
              </Button>
            ) : undefined}
            encounterId={currentBundle.encounter.id}
            operatingDate={getOperatingDateFromIso(chartCheckedInAt) ?? selectedDate}
            workspaceId={workspaceId}
            historyAction={
              <span className="inline-flex items-center gap-1">
                <ChartSearchEntry
                  patientName={currentBundle.patient.name}
                  workspaceId={workspaceId}
                  encounterId={currentBundle.encounter.id}
                  patientId={currentBundle.patient.id}
                  chartId={activeChartId}
                  editable={!chartWriteDisabled && !chartSigned}
                />
                <span className="inline-flex [&_button]:!size-6 [&_button]:!rounded-[var(--clair-radius-atomic-6)] [&_button]:!shadow-[var(--clair-shadow-xs)] [&_svg]:!size-3.5">
                  <EmrInstructionHistoryToggle
                    ariaLabelPrefix="차트 이력"
                    controls={documentLayout?.historyControlsId ?? "chart-content-aside"}
                    disabled={detailHydrationPending}
                    expanded={documentLayout?.historyVisible ?? contentAsideOpen}
                    tooltipLabel="과거 이력 보기"
                    onClick={documentLayout?.toggleHistory ?? (() => setContentAsideOpen(!contentAsideOpen))}
                  />
                </span>
              </span>
            }
            visitLabel={chartVisitLabel}
            widthAction={<WorkspaceDocumentWidthToggle />}
            pendingIndicator={
              isHistoricalReadOnlyView ? (
                <span className="flex items-center gap-2">
                  <span
                    className="whitespace-nowrap text-[13px] font-medium leading-[18px] text-[var(--emr-text-secondary)]"
                    data-testid="chart-historical-readonly-badge"
                  >
                    과거 차트 · 읽기 전용
                  </span>
                </span>
              ) : null
            }
            completionAction={
              primaryAction === "call" ? (
                <Button
                  size="sm"
                  disabled={primaryActionBusy}
                  onClick={handleOpenCallDialog}
                >
                  호출하기
                </Button>
              ) : primaryAction === "complete" ? (
                <ButtonGroup aria-label="차트 작성 완료 보조 액션">
                  {canReopenActiveChart ? (
                    <Button
                      size="sm"
                      className="rounded-l-lg"
                      disabled={primaryActionBusy || chartReopening}
                      onClick={openChartReopenDialog}
                    >
                      진행중으로 되돌리기
                    </Button>
                  ) : (
                    <Button
                      aria-label="차트 작성 완료"
                      size="sm"
                      className="rounded-l-lg"
                      disabled={primaryActionBusy || !activeChartInProgress}
                      onClick={() => void handleChartCompleteClick()}
                    >
                      <CdsActionsCheckCircleIcon
                        data-icon="inline-start"
                        aria-hidden="true"
                      />
                      차트 작성 완료
                    </Button>
                  )}
                  {canUseConsultationSecondaryActions ? (
                    <>
                      <ButtonGroupSeparator />
                      <DropdownMenu>
                        <DropdownMenuTrigger
                          render={
                            <Button
                              aria-label="진료 보조 액션 열기"
                              size="icon-sm"
                              className="rounded-r-lg"
                              disabled={primaryActionBusy}
                            />
                          }
                        >
                          <CdsNavigationChevronDownIcon className="size-3" aria-hidden="true" />
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-40">
                          <DropdownMenuItem
                            className="cursor-pointer"
                            onClick={() => {
                              if (hasChartWorkContent) {
                                // A refusal shown in the dialog belongs to its last opening.
                                setConsultationFlowState((current) =>
                                  current.status === "error" && current.action === "return_to_waiting" ? { status: "idle" } : current);
                                setReturnToWaitingDialogOpen(true);
                                return;
                              }
                              void handleConsultationFlowMutation(
                                "return_to_waiting",
                              );
                            }}
                          >
                            대기로 변경
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            className="cursor-pointer text-[var(--emr-status-danger-text)]"
                            onClick={() => {
                              setCancelEncounterReason("");
                              setEncounterCancelState({ status: "idle" });
                              setCancelEncounterDialogOpen(true);
                            }}
                          >
                            진료 취소
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </>
                  ) : null}
                </ButtonGroup>
              ) : canReopenActiveChart ? (
                <Button
                  size="sm"
                  disabled={detailHydrationPending || chartReopening}
                  onClick={openChartReopenDialog}
                >
                  진행중으로 되돌리기
                </Button>
              ) : null
            }
          />
            </div>
          </WorkspaceDocumentToolbar>
          <span className="sr-only" data-testid="chart-completion-status">
            {chartCompletionStatusText}
          </span>
          <span className="sr-only" data-testid="chart-soap-status">
            {getSoapStatusText(effectiveLatestSoap)}
          </span>
        </>
      ) : null}
      <Dialog
        open={callDialogOpen}
        onOpenChange={(open) => {
          setCallDialogOpen(open);
          if (!open) {
            setSelectedCallRoomId("");
            setSaveCallRoomPreference(false);
          }
        }}
      >
        <EmrDialogShell
          variant="form"
          title={callDialogTitle}
          description="진료실을 선택해 환자를 호출하면 즉시 진료가 시작됩니다."
          primaryAction={
            <Button pending={consultationFlowState.status === "saving" &&
              consultationFlowState.action === "call"}
              size="sm"
              disabled={
                consultationFlowState.status === "saving" ||
                detailHydrationPending ||
                consultationRoomsStatus !== "ready" ||
                !selectedCallRoomId
              }
              onClick={() => void handleConsultationFlowMutation("call")}
            >
              {consultationFlowState.status === "saving" &&
              consultationFlowState.action === "call"
                ? "호출 중"
                : "호출하기"}
            </Button>
          }
          secondaryAction={
            <Button
              size="sm"
              variant="outline"
              disabled={consultationFlowState.status === "saving"}
              onClick={() => setCallDialogOpen(false)}
            >
              취소
            </Button>
          }
        >
          <div className="grid gap-2 emr-text-dense text-foreground">
            <ChartPreflightField
              icon={<UsersIcon aria-hidden="true" />}
              label="환자 / 보호자"
            >
              <ChartReadonlyField
                value={`${currentBundle.patient.name} / ${currentBundle.primaryGuardian?.name ?? "보호자 미지정"}`}
              />
            </ChartPreflightField>
            <ChartPreflightField
              icon={<ClockIcon aria-hidden="true" />}
              label="접수 시각"
            >
              <ChartReadonlyField
                value={getShortDateTime(
                  currentBundle.encounter.checkedInAt ??
                    currentBundle.encounter.createdAt,
                )}
              />
            </ChartPreflightField>
            <ChartPreflightField
              icon={<StethoscopeIcon aria-hidden="true" />}
              label="담당 수의사"
            >
              <ChartReadonlyField
                value={getChartBundleVeterinarianName(currentBundle)}
              />
            </ChartPreflightField>
            <ChartPreflightField
              icon={<BuildingIcon aria-hidden="true" />}
              label="진료실"
            >
              <Select
                value={selectedCallRoomId}
                onValueChange={(value) => {
                  const nextRoomId = value ?? "";
                  setSelectedCallRoomId(nextRoomId);
                  if (
                    preferredCallRoomId &&
                    nextRoomId === preferredCallRoomId
                  ) {
                    setSaveCallRoomPreference(true);
                  }
                }}
                disabled={
                  consultationFlowState.status === "saving" ||
                  detailHydrationPending ||
                  consultationRoomsStatus !== "ready" ||
                  consultationCallRooms.length === 0
                }
              >
                <SelectTrigger
                  aria-label="호출 진료실"
                  className="h-9 w-full bg-card"
                >
                  <span className="flex flex-1 truncate text-left">
                    {selectedCallRoom?.name ?? "진료실 선택"}
                  </span>
                </SelectTrigger>
                <SelectContent>
                  {consultationCallRooms.map((room) => (
                    <SelectItem key={room.id} value={room.id}>
                      {room.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </ChartPreflightField>
            {consultationRoomsStatus !== "ready" ||
            consultationCallRooms.length === 0 ? (
              <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,2fr)] items-center gap-x-2 emr-text-metadata sm:gap-x-3 [&>*]:min-w-0">
                <span aria-hidden="true" />
                <div className="flex min-h-7 items-center justify-between gap-2 text-[var(--emr-text-secondary)]">
                  <span role="status">
                    {consultationRoomsStatus === "loading"
                      ? "진료실 목록을 불러오는 중입니다."
                      : consultationRoomsStatus === "ready"
                        ? "사용 가능한 진료실이 없습니다. 병원 관리에서 진료 공간을 추가해 주세요."
                        : "진료실 목록을 불러오지 못했습니다."}
                  </span>
                  {consultationRoomsStatus === "error" ||
                  consultationRoomsStatus === "denied" ? (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => void reloadConsultationRooms()}
                    >
                      다시 시도
                    </Button>
                  ) : null}
                </div>
              </div>
            ) : null}
            <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,2fr)] items-start gap-x-2 emr-text-metadata sm:gap-x-3 [&>*]:min-w-0">
              <span aria-hidden="true" />
              <label className="flex min-h-7 items-center gap-2 text-[var(--emr-text-secondary)]">
                <EmrTableCheckbox
                  aria-label="이 진료실을 내 기본 진료실로 저장"
                  checked={saveCallRoomPreference}
                  disabled={
                    consultationFlowState.status === "saving" ||
                    detailHydrationPending ||
                    consultationRoomsStatus !== "ready" ||
                    !selectedCallRoomId
                  }
                  onCheckedChange={(checked) =>
                    setSaveCallRoomPreference(Boolean(checked))
                  }
                />
                <span>이 진료실을 내 기본 진료실로 저장</span>
              </label>
            </div>
          </div>
          {consultationFlowState.status === "error" &&
          consultationFlowState.action === "call" ? (
            <EmrInlineAlert
              severity="error"
              title="호출과 진료 시작 상태가 저장되지 않았습니다"
              className="mt-3 emr-text-metadata"
              action={
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => void handleConsultationFlowMutation("call")}
                >
                  다시 시도
                </Button>
              }
            >
              호출과 진료 시작 상태를 저장하지 못했습니다. 잠시 후 다시 시도해 주세요.
            </EmrInlineAlert>
          ) : null}
        </EmrDialogShell>
      </Dialog>
      <Dialog
        open={returnToWaitingDialogOpen}
        onOpenChange={setReturnToWaitingDialogOpen}
      >
        <EmrDialogShell
          variant="confirm"
          title="대기로 변경하시겠습니까?"
          description="작성된 차트, 진단명, 오더가 있습니다. 대기로 변경하면 진료 시작 전 상태로 돌아갑니다."
          primaryAction={
            <Button pending={consultationFlowState.status === "saving" &&
              consultationFlowState.action === "return_to_waiting"}
              size="sm"
              disabled={
                consultationFlowState.status === "saving" ||
                detailHydrationPending ||
                (consultationFlowState.status === "error" && Boolean(returnToWaitingBlockedMessage))
              }
              onClick={() =>
                void handleConsultationFlowMutation("return_to_waiting")
              }
            >
              {consultationFlowState.status === "saving" &&
              consultationFlowState.action === "return_to_waiting"
                ? "변경 중"
                : "대기로 변경"}
            </Button>
          }
          secondaryAction={
            <Button
              size="sm"
              variant="outline"
              disabled={consultationFlowState.status === "saving"}
              onClick={() => setReturnToWaitingDialogOpen(false)}
            >
              계속 진료
            </Button>
          }
        >
          {encounterCharts.charts.some((chart) => chart.status === "draft" || chart.status === "autosaved") ? (
            <EmrInlineAlert severity="warning" title="미완료 차트가 있습니다">
              {encounterCharts.charts.filter((chart) => chart.status === "draft" || chart.status === "autosaved").map((chart) => (
                <Button key={chart.id} size="xs" variant="outline" onClick={() => { setReturnToWaitingDialogOpen(false); void useChartStore.getState().selectChart(chart.id); }}>
                  {getShortDateTime(chart.clinicalAt ?? chart.createdAt)} 차트 열기
                </Button>
              ))}
            </EmrInlineAlert>
          ) : null}
          <div className="grid gap-1 rounded-[var(--emr-radius-control)] border border-[var(--emr-border-default)] bg-[var(--emr-surface-muted)] p-3 emr-text-dense text-foreground">
            <ChartPreflightLine
              label="환자 / 보호자"
              value={`${currentBundle.patient.name} / ${currentBundle.primaryGuardian?.name ?? "보호자 미지정"}`}
            />
            <ChartPreflightLine
              label="차트번호"
              value={currentBundle.encounter.encounterNo}
            />
            <ChartPreflightLine
              label="작성물"
              value={`${hasSavedSoapContent(effectiveLatestSoap) ? "SOAP 있음" : "SOAP 없음"} · 진단 ${chartDiagnosisRows.length}건 · 오더 ${currentChartOrderCount}건`}
            />
          </div>
          {consultationFlowState.status === "error" &&
          consultationFlowState.action === "return_to_waiting" ? (
            <EmrInlineAlert
              severity="error"
              title="대기 상태로 변경하지 못했습니다"
              className="mt-3 emr-text-metadata"
              action={
                returnToWaitingBlockedMessage ? undefined : (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      void handleConsultationFlowMutation("return_to_waiting")
                    }
                  >
                    다시 시도
                  </Button>
                )
              }
            >
              {returnToWaitingBlockedMessage ??
                "현재 진료 상태는 화면에 남아 있지만 대기 상태 변경은 저장되지 않았습니다. 권한 또는 서버 저장 상태를 확인한 뒤 다시 시도해 주세요."}
            </EmrInlineAlert>
          ) : null}
        </EmrDialogShell>
      </Dialog>
      <Dialog
        open={cancelEncounterDialogOpen}
        onOpenChange={(open) => {
          setCancelEncounterDialogOpen(open);
          if (!open) {
            setCancelEncounterReason("");
            setEncounterCancelState({ status: "idle" });
          }
        }}
      >
        <EmrDialogShell
          variant="form"
          title="진료 취소"
          description="진료 업무를 종료합니다. 복구하면 다시 대기 상태로 돌아갑니다."
          primaryAction={
            <Button pending={encounterCancelState.status === "saving"}
              size="sm"
              variant="destructive"
              disabled={
                encounterCancelState.status === "saving" ||
                detailHydrationPending ||
                !cancelEncounterReason.trim()
              }
              onClick={() => void handleCancelEncounterConfirm()}
            >
              {encounterCancelState.status === "saving"
                ? "취소 중"
                : "진료 취소"}
            </Button>
          }
          secondaryAction={
            <Button
              size="sm"
              variant="outline"
              disabled={encounterCancelState.status === "saving"}
              onClick={() => setCancelEncounterDialogOpen(false)}
            >
              닫기
            </Button>
          }
        >
          <div className="grid gap-2">
            <label
              className="emr-text-metadata font-medium text-foreground"
              htmlFor="chart-encounter-cancel-reason"
            >
              진료 취소 사유
            </label>
            <Textarea
              id="chart-encounter-cancel-reason"
              maxLength={500}
              value={cancelEncounterReason}
              onChange={(event) => {
                setCancelEncounterReason(event.target.value);
                if (encounterCancelState.status === "error") {
                  setEncounterCancelState({ status: "idle" });
                }
              }}
              placeholder="예: 보호자 요청으로 진료를 취소합니다."
            />
          </div>
          {encounterCancelState.status === "error" ? (
            <EmrInlineAlert
              severity="error"
              title="진료 취소가 저장되지 않았습니다"
              className="mt-3 emr-text-metadata"
            >
              {encounterCancelState.message ??
                "진료 취소 상태를 저장하지 못했습니다."}
            </EmrInlineAlert>
          ) : null}
        </EmrDialogShell>
      </Dialog>
      <Dialog
        open={Boolean(chartReopenDraft)}
        onOpenChange={(open) => {
          if (!open && !chartReopening) setChartReopenDraft(null);
        }}
      >
        <EmrDialogShell
          variant="form"
          title="차트를 진행중으로 되돌립니다"
          description="완료 당시의 내용은 수정 이력에 남습니다."
          primaryAction={
            <Button
              size="sm"
              disabled={chartReopening || !chartReopenDraft?.reason.trim()}
              onClick={() => void handleChartReopenConfirm()}
            >
              되돌리기
            </Button>
          }
          secondaryAction={
            <Button
              size="sm"
              variant="outline"
              disabled={chartReopening}
              onClick={() => setChartReopenDraft(null)}
            >
              닫기
            </Button>
          }
        >
          <div className="grid gap-2">
            <label
              className="emr-text-metadata font-medium text-foreground"
              htmlFor="chart-reopen-reason"
            >
              되돌리는 사유
            </label>
            <Textarea
              id="chart-reopen-reason"
              required
              maxLength={2000}
              value={chartReopenDraft?.reason ?? ""}
              onChange={(event) => {
                const reason = event.target.value;
                setChartReopenDraft((current) => current && { ...current, reason });
              }}
            />
          </div>
        </EmrDialogShell>
      </Dialog>
      <ChartRevisionHistoryDialog
        key={chartRevisionsKey}
        open={chartRevisionDialogOpen && Boolean(activeChartRevisions?.revisions.length)}
        onOpenChange={setChartRevisionDialogOpen}
        revisions={activeChartRevisions?.revisions ?? []}
      />
      <Dialog
        open={unconfirmedOrderNotice?.open ?? false}
        onOpenChange={(open) => {
          if (!open) closeUnconfirmedOrderNotice();
        }}
      >
        <EmrConfirmDialogContent
          title={`미확정 오더 ${unconfirmedOrderNotice?.count ?? 0}건이 남아 있습니다`}
          description="차트를 완료해도 미확정 오더는 그대로 남습니다."
          cancelLabel="계속 작성"
          confirmLabel="차트 작성 완료"
          confirmDisabled={chartSigning}
          onCancel={closeUnconfirmedOrderNotice}
          onConfirm={() => {
            if (unconfirmedOrderNotice?.open) void signActiveChart(unconfirmedOrderNotice.chartId);
          }}
        />
      </Dialog>
      {chartStartLocked ? (
        <div className="flex min-h-0 flex-1 flex-col bg-[var(--clair-color-atomic-common-100)] py-3">
          <ChartPreconsultationContextPanel
            key={currentBundle.encounter.id}
            actorHeaders={actorHeaders}
            encounterId={currentBundle.encounter.id}
            onOpenGuardianProfile={openGuardianProfile}
            onOpenPatientProfile={openPatientProfile}
            onRequestCall={handleOpenCallDialog}
            onReturnToQueue={handleReturnToQueue}
            primaryActionBusy={primaryActionBusy}
            workspaceId={activeWorkspaceId ?? workspaceId}
          />
        </div>
      ) : detailHydrationPending ? (
        <ChartContentLoadingState />
      ) : !activeChartId ? (
        <div className="flex min-h-0 flex-1 items-start p-3">
          {encounterCharts.status === "error" ? (
            <ChartNotice key={`${encounterCharts.scope}-list-${chartListRetryKey}`} severity="error" title={orderChartId ? "오더 차트를 열지 못했습니다" : "차트 목록을 불러오지 못했습니다"}
              action={<Button size="sm" variant="outline" onClick={() => { setChartListRetryKey((key) => key + 1); void encounterCharts.reload(); }}>다시 시도</Button>} />
          ) : shouldPrepareInitialChart && encounterCharts.initialChartPreparationStatus === "error" ? (
            <ChartNotice key={`${encounterCharts.scope}-prepare`} severity="error" title="진료 차트를 준비하지 못했습니다"
              action={<Button size="sm" variant="outline" onClick={() => void encounterCharts.ensureInitialChart()}>다시 시도</Button>}>
              다시 시도해 주세요. 계속 준비되지 않으면 관리자에게 문의해 주세요.
            </ChartNotice>
          ) : shouldPrepareInitialChart || encounterCharts.status !== "ready" ? (
            <div role="status" className="flex items-center gap-1 text-xs text-[var(--emr-text-tertiary)]">
              <CdsAlertsLoaderIcon className="size-3 animate-spin motion-reduce:animate-none" />
              진료 차트를 준비하는 중
            </div>
          ) : encounterCharts.charts.length === 0 ? (
            <ChartNotice key={`${encounterCharts.scope}-empty`} severity="info" title="이 접수에 작성된 차트가 없습니다" />
          ) : (
            <ChartNotice
              key={`${encounterCharts.scope}-selection-${chartListRetryKey}`}
              severity="error"
              title="차트를 열지 못했습니다"
              action={
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setChartListRetryKey((key) => key + 1);
                    void encounterCharts.reload();
                  }}
                >
                  다시 불러오기
                </Button>
              }
            >
              차트 목록을 다시 불러온 뒤 선택해 주세요.
            </ChartNotice>
          )}
        </div>
      ) : (
        <div
          ref={observeChartWorkspace}
          data-slot="chart-workspace"
          className={cn(
            "@container/chart-workspace grid min-h-0 flex-1 overflow-y-auto bg-[var(--emr-surface-workspace)] pb-2",
            !documentLayout && "px-4",
            isChartResizing && "select-none",
          )}
          style={{
            gridTemplateRows: orderPanelCollapsed
              ? `minmax(${CHART_TOP_MIN_PX}px, 1fr) 8px 38px`
              : `minmax(${CHART_TOP_MIN_PX}px, ${chartTopPercent}fr) ${CHART_RESIZER_HEIGHT_PX}px minmax(${CHART_ORDER_MIN_PX}px, ${100 - chartTopPercent}fr)`,
          }}
        >
          <ChartCollapsiblePanelGroup collapsedPanels={collapsedClinicalPanels}>
            <ChartCollapsiblePanel
              panelId="soap"
              label="S/O"
              contentId="chart-soap-panel-content"
              onCollapsedChange={(collapsed) =>
                setClinicalPanelCollapsed("soap", collapsed)
              }
            >
              <SoapPanel
                key={`chart-soap-${bundle.encounter.id}-${activeChartId}-${copyReadback}`}
                actorHeaders={actorHeaders}
                collapseContentId="chart-soap-panel-content"
                diagnoses={chartDiagnosisRows}
                diagnosisCatalogStatus={diagnosisCatalogState.status}
                diagnosisSystems={diagnosisCatalogState.page.systems}
                encounterId={bundle.encounter.id}
                chartId={activeChartId}
                loading={soapLoading}
                maximizeContext={panelMaximizeContext}
                readError={persistedSoapState.chartId === activeChartId && persistedSoapState.encounterId === activeEncounterId && persistedSoapState.status === "error"}
                onRetryRead={() => {
                  setPersistedSoapState((current) => ({ ...current, status: "loading" }));
                  setSoapReloadKey((key) => key + 1);
                }}
                onCollapse={() => setClinicalPanelCollapsed("soap", true)}
                onPersistedSoapNote={(soapNote) => {
                  useChartStore.getState().updateEncounterChart(encounterCharts.scope, soapNote);
                  setPersistedSoapState((current) => current.chartId === soapNote.id ? {
                    ...current, soapNote,
                  } : current);
                  requestChartHistoryRefresh();
                }}
                recordInsertionItems={soapRecordInsertionItems}
                recordSources={soapRecordSources}
                reference={{
                  patientId: currentBundle.patient.id,
                  charts: soapReferenceCharts,
                  chartsStatus: visibleHistoryStatus === "error" ? "error" : visibleHistoryStatus === "ready" ? "ready" : "loading",
                  firstVisit: chartVisitLabel === "초진",
                  vitalSettings: soapInsertionVitals.vitalSettings,
                  onRetryCharts: requestChartHistoryRefresh,
                  onOpenChart: openSoapReferenceChart,
                  onOpenLabResult: ({ date, orderId, workItemId }) => navigateToInstruction({ date, orderId, queueType: "lab", workItemId }),
                }}
                soapNote={effectiveLatestSoap}
                readOnly={chartReadOnly}
                writeDisabled={chartWriteDisabled || diagnosisPersistenceState.status === "saving"}
                workspaceId={bundle.encounter.workspaceId}
              />
            </ChartCollapsiblePanel>
            <ChartCollapsiblePanel
              panelId="assessment"
              label="Assessment"
              contentId="chart-assessment-panel-content"
              onCollapsedChange={(collapsed) =>
                setClinicalPanelCollapsed("assessment", collapsed)
              }
            >
              <AssessmentPanel
                key={`chart-assessment-${bundle.encounter.id}-${activeChartId}`}
                classificationCatalog={diagnosisCatalogState.page.catalog}
                classificationCatalogDiseaseGroups={
                  diagnosisCatalogState.page.diseaseGroups
                }
                classificationCatalogError={diagnosisCatalogState.error}
                classificationCatalogNextCursor={
                  diagnosisCatalogState.page.nextCursor
                }
                classificationCatalogStatus={diagnosisCatalogState.status}
                classificationCatalogSystems={
                  diagnosisCatalogState.page.systems
                }
                collapseContentId="chart-assessment-panel-content"
                diagnosisRows={chartDiagnosisRows}
                loading={diagnosisLoading}
                onCollapse={() => setClinicalPanelCollapsed("assessment", true)}
                onDiagnosisRowsChange={handleDiagnosisRowsChange}
                saveStatusText={diagnosisSaveStatusText}
                searchClassificationCatalog={searchDiagnosisCatalogPage}
                setDiagnosisRows={setChartDiagnosisRows}
                soapNote={effectiveLatestSoap}
                writeDisabled={chartWriteDisabled || !activeChartId || chartSigned}
              />
            </ChartCollapsiblePanel>
            <ChartCollapsiblePanel
              panelId="history"
              label="History"
              contentId="chart-history-panel-content"
              onCollapsedChange={(collapsed) =>
                setClinicalPanelCollapsed("history", collapsed)
              }
            >
              <ChartInlineHistoryPanel
                activeEncounterId={
                  activeBundle?.encounter.id ?? currentBundle.encounter.id
                }
                bundle={currentBundle}
                collapseContentId="chart-history-panel-content"
                historyError={chartHistoryError}
                historyRows={chartHistoryRows}
                historyStatus={visibleHistoryStatus}
                onCollapse={() => setClinicalPanelCollapsed("history", true)}
                onRetry={requestChartHistoryRefresh}
                onSelectEncounter={handleSelectHistoryEncounter}
              />
            </ChartCollapsiblePanel>
          </ChartCollapsiblePanelGroup>
          <button
            type="button"
            role="separator"
            aria-orientation="horizontal"
            aria-label="진료 기록과 처방/오더 영역 높이 조절"
            aria-valuemin={Math.round(chartSplitMin)}
            aria-valuemax={Math.round(chartSplitMax)}
            aria-valuenow={Math.round(chartTopPercent)}
            className={cn(
              "group relative flex cursor-row-resize items-center justify-center rounded-md opacity-0 outline-none transition-opacity hover:opacity-100 focus-visible:opacity-100",
              "focus-visible:ring-3 focus-visible:ring-ring/50",
              orderPanelCollapsed && "pointer-events-none invisible",
              isChartResizing && "bg-[var(--emr-state-hover)]",
            )}
            aria-hidden={orderPanelCollapsed || undefined}
            tabIndex={orderPanelCollapsed ? -1 : 0}
            onKeyDown={handleChartResizeKeyDown}
            onLostPointerCapture={stopChartResize}
            onPointerCancel={stopChartResize}
            onPointerDown={handleChartResizePointerDown}
            onPointerMove={handleChartResizePointerMove}
            onPointerUp={stopChartResize}
          >
            <span className="relative h-1 w-10 rounded-full bg-[var(--clair-color-atomic-neutral-300)] transition-colors group-hover:bg-[var(--emr-state-drag)]" />
          </button>
          <div className="min-h-0 min-w-0">
            <OrderArea
              key={`${authSession?.role ?? "signed-out"}:${authSession?.id ?? "signed-out"}:${bundle.encounter.workspaceId}:${bundle.encounter.id}:${activeChartId}:${copyReadback}`}
              actorKey={`${authSession?.role ?? "signed-out"}:${authSession?.id ?? "signed-out"}`}
              actorHeaders={actorHeaders}
              bundle={bundle}
              chartCompleted={chartSigned}
              chartId={activeChartId || undefined}
              collapseContentId="chart-order-panel-content"
              collapsed={orderPanelCollapsed}
              loading={orderLoading}
              maximizeContext={panelMaximizeContext}
              focusOrderId={focusOrderId}
              onCollapsedChange={setOrderPanelCollapsed}
              onFocusOrderHandled={handleFocusOrderHandled}
              onNavigateToBilling={navigateToBilling}
              onNavigateToInstruction={onNavigateWorkspaceSurface ? navigateToInstruction : undefined}
              onOrderCountChange={handleCurrentChartOrderCountChange}
              onUnconfirmedOrderCountChange={handleCurrentChartUnconfirmedOrderCountChange}
              orderGroups={orderGroups}
              draftWriteDisabled={chartWriteDisabled || chartSigned}
              writeDisabled={detailHydrationPending || isHistoricalReadOnlyView}
            />
          </div>
        </div>
      )}
    </div>
  );
}
