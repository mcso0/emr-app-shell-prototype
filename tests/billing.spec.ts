import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";

import { SESSION_WORKSPACES_STORAGE_KEY } from "../src/features/auth/workspace-session";
import {
  formatBillingShortDate,
  formatBillingShortDateTime,
} from "../src/features/billing/billing-date-format";
import { PREPARED_EMPTY_CLINIC_WORKSPACE_ID } from "../src/lib/emr-domain/demo-workspaces";

test.use({ viewport: { width: 1920, height: 1080 } });

const billingModuleSource = readFileSync("src/features/billing/module.tsx", "utf8");

test("billing maps every A3 frozen billing category to its display group", () => {
  const mappings = [
    ["consultation", "진료"],
    ["laboratory", "검사"],
    ["imaging", "영상"],
    ["dispensing", "조제"],
    ["treatment", "처치"],
    ["other", "기타"],
  ] as const;

  for (const [category, label] of mappings) {
    expect(billingModuleSource).toContain(
      `line.billingCategory === "${category}"`,
    );
    expect(billingModuleSource).toContain(`return "${label}"`);
  }
  expect(billingModuleSource).toContain('if (line.workspaceCatalogItemId) return "기타"');
});

async function grantCheongdamWorkspaceAccess(page: Page) {
  await page.addInitScript(
    ([storageKey, workspaceId]) => {
      window.localStorage.setItem(
        storageKey,
        JSON.stringify({
          currentWorkspaceId: workspaceId,
          workspaces: [
            {
              id: workspaceId,
              displayName: "VIP동물의료센터 청담점",
              representativeName: "김승욱",
              contactEmail: "owner@cheongdam.test",
              contactPhone: null,
              subscriptionStatus: "trialing",
              createdBySessionId: "playwright-default-session",
              createdAt: "2026-06-14T00:00:00.000Z",
            },
          ],
          memberships: [
            {
              id: "membership-cheongdam-playwright-admin",
              workspaceId,
              userSessionId: "playwright-default-session",
              displayName: "Playwright Admin",
              email: "admin@cheongdam.test",
              roles: ["hospital_admin"],
              status: "active",
              createdAt: "2026-06-14T00:00:00.000Z",
              activatedAt: "2026-06-14T00:00:00.000Z",
            },
          ],
          invitations: [],
          updatedAt: "2026-06-14T00:00:00.000Z",
        }),
      );
    },
    [SESSION_WORKSPACES_STORAGE_KEY, PREPARED_EMPTY_CLINIC_WORKSPACE_ID],
  );
}

test("billing no-work empty state hides history aside", async ({ page }) => {
  await grantCheongdamWorkspaceAccess(page);
  await page.route("**/billing/queue?*", route => route.fulfill({ json: { ok: true, rows: [] } }));

  await page.goto(
    `/w/${PREPARED_EMPTY_CLINIC_WORKSPACE_ID}/billing?modulePanel=open&aside=history&right=closed`
  );

  await expect(page.locator("#billing-content-aside")).toHaveCount(0);
  await expect(page.locator('section[data-surface="content"]')).toBeVisible();
  await expect(
    page
      .getByTestId("workspace-main-content")
      .getByRole("heading", { name: "수납 업무가 없습니다" }),
  ).toBeVisible();
});

test("billing renders live candidate rows from an encounter handoff", async ({ page }) => {
  await page.addInitScript(() => {
    window.sessionStorage.setItem(
      "clair-emr:chart-live-encounter-handoffs:v1",
      JSON.stringify({
        "encounter-live-billing": {
          encounter: {
            id: "encounter-live-billing",
            workspaceId: "clair-demo",
            patientId: "patient-live-bori",
            guardianId: "guardian-live-mina",
            primaryVeterinarianId: "user-vet-suji",
            encounterNo: "E-LIVE-BILL",
            receptionType: "walk_in",
            visitPurpose: "live billing candidate 검수",
            status: "ordered",
            checkedInAt: "2026-05-30T10:00:00.000Z",
            createdAt: "2026-05-30T10:00:00.000Z",
            updatedAt: "2026-05-30T10:10:00.000Z",
          },
          patient: {
            id: "patient-live-bori",
            patientNo: "P-LIVE-0001",
            workspaceId: "clair-demo",
            name: "보리",
            species: "dog",
            breed: "푸들",
            estimatedAgeText: "5세",
            sex: "female",
            neutered: true,
            handlingCautionLocked: true,
            status: "active",
            createdAt: "2026-05-30T09:00:00.000Z",
            updatedAt: "2026-05-30T09:00:00.000Z",
          },
          primaryGuardian: {
            id: "guardian-live-mina",
            workspaceId: "clair-demo",
            name: "김미나",
            mobilePhone: "010-0000-0000",
            createdAt: "2026-05-30T09:00:00.000Z",
            updatedAt: "2026-05-30T09:00:00.000Z",
          },
          updatedAt: "2026-05-30T10:10:00.000Z",
        },
      }),
    );
  });
  await page.route("**/api/workspaces/clair-demo/billing/invoice-candidates?encounterId=encounter-live-billing", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        ok: true,
        status: 200,
        candidates: [
          {
            billingCandidateId: "billcand-live-cbc",
            description: "Live CBC 검사",
            invoiceId: "invoice-live-billing",
            lineTotal: 35000,
            orderId: "order-live-cbc",
            quantity: 1,
            unitPrice: 35000,
          },
        ],
        enforcedBy: "billing-invoice-candidate-sync",
      }),
    });
  });

  await page.goto("/w/clair-demo/billing?encounterId=encounter-live-billing&modulePanel=open&right=closed&aside=closed");

  await expect(page.getByText("김미나 · 보리")).toBeVisible();
  await expect(page.getByText("LIVE-E-LIVE-BILL · 김미나")).toBeVisible();
  const billingTable = page.getByRole("table", { name: "청구 항목 테이블" });
  await expect(billingTable.locator("tbody tr", { hasText: "Live CBC 검사" })).toContainText("35,000원");
});

test("billing reconstructs a chart handoff from durable encounter and invoice data", async ({ page }) => {
  const invoice = {
    id: "invoice-live-deep-link",
    workspaceId: "clair-demo",
    encounterId: "encounter-live-deep-link",
    guardianId: "guardian-live-deep-link",
    invoiceNo: "INV-DEEP-001",
    status: "draft",
    subtotalAmount: 35000,
    discountAmount: 0,
    taxAmount: 0,
    totalAmount: 35000,
    createdAt: "2026-08-30T09:00:00.000Z",
  };
  await page.route("**/chart/order-billing-summary?encounterId=encounter-live-deep-link", async (route) => {
    await route.fulfill({
      contentType: "application/json",
      json: {
        ok: true,
        status: 200,
        summary: {
          workspaceId: "clair-demo",
          encounterId: "encounter-live-deep-link",
          etag: '"deep-link"',
          generatedAt: "2026-08-30T09:00:00.000Z",
          currency: "KRW",
          invoiceId: invoice.id,
          context: {
            encounter: { id: "encounter-live-deep-link", patientId: "patient-live-deep-link", guardianId: "guardian-live-deep-link", encounterNo: "E-DEEP-001", status: "ordered", createdAt: "2026-08-30T08:00:00.000Z", updatedAt: "2026-08-30T09:00:00.000Z" },
            patient: { id: "patient-live-deep-link", patientNo: "P-DEEP-001", name: "구름", species: "dog", breed: "수컷", sex: "male", status: "active", createdAt: "2026-08-30T08:00:00.000Z", updatedAt: "2026-08-30T09:00:00.000Z" },
            guardian: { id: "guardian-live-deep-link", name: "문지아", createdAt: "2026-08-30T08:00:00.000Z", updatedAt: "2026-08-30T09:00:00.000Z" },
          },
          orderCounts: { total: 1, confirmed: 1, draft: 0, recheck: 0, requested: 1, requestable: 0, cancelled: 0 },
          amounts: { gross: 35000, confirmed: 35000, draft: 0, discount: 0, surcharge: 0, tax: 0, paid: 0, outstanding: 35000, estimatedTotal: 35000, requestableTotal: 0 },
          requestableOrderIds: [],
          unfinishedOrders: [],
        },
      },
    });
  });
  await page.route("**/billing/invoice-candidates?encounterId=encounter-live-deep-link", async (route) => {
    await route.fulfill({ contentType: "application/json", json: { ok: true, status: 200, candidates: [{ billingCandidateId: "billcand-deep-1", description: "중간 정산 CBC", invoiceId: invoice.id, lineTotal: 35000, orderId: "order-deep-1", quantity: 1, unitPrice: 35000 }] } });
  });
  await page.route("**/billing/invoice-lines?invoiceId=invoice-live-deep-link", async (route) => {
    await route.fulfill({
      contentType: "application/json",
      json: { ok: true, status: 200, enforcedBy: "billing-invoice-line-persistence", invoice, lines: [{ id: "line-deep-1", invoiceId: invoice.id, orderId: "order-deep-1", description: "중간 정산 CBC", quantity: 1, unitPrice: 35000, lineTotal: 35000 }] },
    });
  });
  await page.route("**/billing/payment-status?invoiceId=invoice-live-deep-link", async (route) => {
    await route.fulfill({ contentType: "application/json", json: { ok: true, status: 200, enforcedBy: "billing-payment-status-persistence", invoice, payments: [] } });
  });

  await page.goto("/w/clair-demo/billing?encounterId=encounter-live-deep-link&invoiceId=invoice-live-deep-link&modulePanel=open&right=closed&aside=closed");
  await expect(page.getByText("문지아 · 구름")).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole("table", { name: "청구 항목 테이블" }).getByText("중간 정산 CBC")).toBeVisible();
});

test("billing maps encounter candidates into the current invoice table context", async ({
  page,
}) => {
  await page.route(
    "**/api/workspaces/clair-demo/billing/invoice-candidates?encounterId=encounter-kong-260501",
    async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          ok: true,
          status: 200,
          candidates: [
            {
              billingCandidateId: "billcand-den-348-imaging",
              description: "DEN-348 영상 후보",
              invoiceId: "19429600-0000-4000-8000-000000000001",
              lineTotal: 34100,
              orderId: "4dbd7089-0528-487d-9239-115ba121d8e0",
              quantity: 1,
              unitPrice: 34100,
            },
            {
              billingCandidateId: "billcand-den-348-dispensing",
              description: "DEN-348 조제 후보",
              invoiceId: "19429600-0000-4000-8000-000000000001",
              lineTotal: 34200,
              orderId: "e37d4568-4ccf-45af-9861-7de986b27ed9",
              quantity: 1,
              unitPrice: 34200,
            },
          ],
          enforcedBy: "billing-invoice-candidate-sync",
        }),
      });
    },
  );

  await page.goto(
    "/w/clair-demo/billing?scenario=kong-vomit&patientId=patient-kong&encounterId=encounter-kong-260501&invoiceId=invoice-kong-260501&modulePanel=open&aside=closed&right=closed",
  );

  const billingTable = page.getByRole("table", { name: "청구 항목 테이블" });
  await expect(
    billingTable.locator("tbody tr", { hasText: "DEN-348 영상 후보" }),
  ).toContainText("수납 후보");
  await expect(
    billingTable.locator("tbody tr", { hasText: "DEN-348 조제 후보" }),
  ).toContainText("34,200원");
});

test("billing workspace renders waiting invoice, checkout selection, editable lines, and payment actions", async ({
  page,
}) => {
  await page.goto(
    "/w/clair-demo/billing?modulePanel=open&right=open&aside=closed",
  );

  const sidePanel = page.locator("aside").first();
  await expect(
    sidePanel.getByRole("button", { name: "대기 2", exact: true }),
  ).toHaveCount(0);
  await expect(
    sidePanel.getByRole("button", { name: "26.05.01(금) 날짜 선택" }),
  ).toBeVisible();
  await expect(sidePanel.getByText("전체")).toBeVisible();
  await expect(
    sidePanel.getByTestId("billing-queue-group-수납대기-count"),
  ).toHaveText("3");
  await expect(
    sidePanel.getByTestId("billing-queue-group-미납-count"),
  ).toHaveText("0");
  await expect(
    sidePanel.getByTestId("billing-queue-group-완료-count"),
  ).toHaveText("1");
  const cocoQueueItem = sidePanel.getByTestId(
    "billing-queue-item-invoice-coco-260501",
  );
  await expect(cocoQueueItem).toContainText("코코");
  await expect(cocoQueueItem).toContainText("이지은");
  await expect(cocoQueueItem).toContainText("오더 5건 · 121,500원");
  await cocoQueueItem.click();
  await expect(page).toHaveURL(/invoiceId=invoice-coco-260501/);
  await expect(cocoQueueItem).toHaveClass(/group\/emr-side-panel-card/);
  await expect(cocoQueueItem).toHaveAttribute("data-selected", "true");
  const cocoQueueAction = cocoQueueItem.getByRole("button", {
    name: "이지은 INV-260501-0001 수납 작업",
  });
  await expect
    .poll(() =>
      cocoQueueAction.evaluate((button) => getComputedStyle(button).opacity),
    )
    .toBe("1");
  await cocoQueueItem.hover();
  await expect
    .poll(() =>
      cocoQueueAction.evaluate((button) => getComputedStyle(button).opacity),
    )
    .toBe("1");
  await expect(
    page.getByRole("heading", { name: "수납", exact: true }),
  ).toBeVisible();
  await expect(page.getByText("이지은").first()).toBeVisible();
  await expect(page.getByText("010-****-1188")).toBeVisible();
  const guardianContextBar = page.locator(
    '[aria-label="보호자 수납 컨텍스트 정보"]',
  );
  await expect(guardianContextBar).toContainText("보호자");
  await expect(guardianContextBar).toContainText("환자");
  await expect(guardianContextBar).toContainText("코코");
  await expect(guardianContextBar).toContainText("2건 · 185,500원");
  await expect(guardianContextBar).toContainText("2건 · 120,500원");
  await expect(guardianContextBar).toContainText("보호자 메모");
  await expect(guardianContextBar.locator("img")).toHaveCount(2);
  await expect(guardianContextBar).not.toContainText("INV-260501-0001");
  await expect(
    guardianContextBar.getByRole("button", { name: "수납 요약" }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "수납 요약 패널 접기", exact: true }).first(),
  ).toBeVisible();
  await expect(guardianContextBar).toContainText("문자보다 알림톡 선호");
  await expect(page.getByText("품종")).toHaveCount(0);
  await expect(page.getByText("성별")).toHaveCount(0);
  await expect(page.getByText("청구 확정")).toHaveCount(0);
  await expect(page.getByText("청구확정")).toHaveCount(0);
  await expect(page.getByText("INV-260501-0001").first()).toBeVisible();
  await expect(page.getByText("이지은 · 코코")).toBeVisible();
  const selectedCheckoutSection = page.locator("section.rounded-lg").filter({
    has: page.getByRole("heading", { name: "선택된 checkout 작업대" }),
  });
  await expect(selectedCheckoutSection).toBeVisible();
  await expect(selectedCheckoutSection.getByText("1건 · 5항목 · 수납 합산 121,500원")).toBeVisible();
  await expect(selectedCheckoutSection.getByText("차트 청구").first()).toBeVisible();
  await expect(selectedCheckoutSection.getByText("업무진행").first()).toBeVisible();
  await expect(selectedCheckoutSection.getByRole("button", { name: "수납 추가 항목" })).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "선택된 checkout 항목" }),
  ).toHaveCount(0);
  const billingTable = selectedCheckoutSection.getByRole("table", {
    name: "청구 항목 테이블",
  });
  await expect(billingTable.locator("th", { hasText: "항목" })).toBeVisible();
  await expect(billingTable.locator("th", { hasText: "수량" })).toBeVisible();
  const cbcRow = billingTable
    .locator("tbody tr", { hasText: "CBC 검사" })
    .first();
  await expect(cbcRow).toContainText("CBC 검사");
  await expect(cbcRow).toContainText("35,000원");
  await expect(
    page.getByRole("spinbutton", { name: "CBC 검사 수량" }),
  ).toHaveValue("1");
  await expect(page.getByText("121,500원").first()).toBeVisible();
  await expect(page.getByText("최종 결제금액")).toBeVisible();
  await expect(page.getByRole("button", { name: "카드" })).toBeVisible();
  await expect(page.getByRole("button", { name: "현금" })).toBeVisible();
  await expect(page.getByRole("button", { name: "계좌이체" })).toBeVisible();
  await expect(page.getByRole("button", { name: "간편결제" })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "할인 또는 할증 사유" })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "수납 메모" })).toBeVisible();

  await expect(page.getByRole("spinbutton", { name: "CBC 검사 수량" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "계좌이체" })).toBeDisabled();
  await expect(page.getByText("담당하기 후 수납 액션 가능")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "수납 진행", exact: true }),
  ).toBeDisabled();
  await page.getByRole("button", { name: "담당하기" }).click();
  await expect(cocoQueueItem).not.toContainText("미지정");
  await expect(page.getByRole("button", { name: "수납 상태 액션 열기" })).toBeVisible();
  await page.getByRole("spinbutton", { name: "CBC 검사 수량" }).fill("2");
  await expect(page.getByRole("spinbutton", { name: "CBC 검사 수량" })).toHaveValue("2");

  await page.getByRole("button", { name: "계좌이체" }).click();
  await expect(page.getByRole("button", { name: "계좌이체" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(
    page.getByRole("button", { name: "수납 진행", exact: true }),
  ).toBeEnabled();
  await page.getByRole("button", { name: "수납 상태 액션 열기" }).click();
  await page.getByRole("menuitem", { name: "담당 취소" }).click();
  await expect(cocoQueueItem).toContainText("미지정");
  await expect(page.getByRole("spinbutton", { name: "CBC 검사 수량" })).toHaveValue("2");
  await expect(page.getByRole("spinbutton", { name: "CBC 검사 수량" })).toBeDisabled();
  await expect(
    page.getByRole("button", { name: "수납 진행", exact: true }),
  ).toBeDisabled();
  await page.getByRole("button", { name: "담당하기" }).click();
  await expect(cocoQueueItem).not.toContainText("미지정");
  await page.getByRole("button", { name: "수납 진행" }).click();
  const issueDialog = page.getByRole("dialog", { name: "수납 진행 전 확인" });
  await expect(issueDialog).toBeVisible();
  await expect(issueDialog).toContainText("156,500원");
  await expect(issueDialog).toContainText("실제 PG, VAT, 영수증");
  await issueDialog.getByRole("button", { name: "수납 진행 저장" }).click();
  await expect(page.getByText("수납진행").first()).toBeVisible();
  await page.getByRole("button", { name: "수납 완료", exact: true }).click();
  const paidDialog = page.getByRole("dialog", { name: "수납 완료 전 확인" });
  await expect(paidDialog).toBeVisible();
  await expect(paidDialog).toContainText("계좌이체");
  await paidDialog.getByRole("button", { name: "수납 완료 저장" }).click();
  await expect(page.getByText("수납완료").first()).toBeVisible();
  await expect(page.getByText("처치 지시서")).toHaveCount(0);
});

test("billing context opens the selected guardian and patient profiles", async ({ page }) => {
  await page.goto("/w/clair-demo/billing?modulePanel=open&right=closed&aside=closed");
  await page.getByTestId("billing-queue-item-invoice-coco-260501").click();
  const contextBar = page.locator('[aria-label="보호자 수납 컨텍스트 정보"]');
  const guardianButton = contextBar.getByRole("button", { name: "이지은 보호자 프로필 열기" });
  await expect(guardianButton).toBeVisible();
  await guardianButton.hover();
  await expect(page.locator("[data-slot='chart-guardian-profile-preview']")).toBeVisible();
  await guardianButton.click();
  await expect(page.getByTestId("profile-side-panel")).toHaveAttribute("data-profile-kind", "guardian");
  await page.keyboard.press("Escape");

  const patientButton = contextBar.getByRole("button", { name: "코코 환자 프로필 열기" });
  await expect(patientButton).toBeVisible();
  await patientButton.click();
  await expect(page.getByTestId("profile-side-panel")).toHaveAttribute("data-profile-kind", "patient");
});

test("billing side panel switches between waiting and closed queues", async ({
  page,
}) => {
  await page.goto(
    "/w/clair-demo/billing?modulePanel=open&right=open&aside=closed",
  );

  const sidePanel = page.locator("aside").first();
  const dubuQueueItem = sidePanel.getByTestId("billing-queue-item-invoice-dubu-260501");
  await expect(dubuQueueItem).toContainText("오더 2건 · 28,000원");
  await expect(dubuQueueItem).not.toContainText("미납");
  await sidePanel.getByTestId("billing-queue-item-invoice-dubu-260501").click();
  await expect(page.getByText("E-260501-0002").first()).toBeVisible();

  const nabiQueueItem = sidePanel.getByTestId("billing-queue-item-invoice-nabi-260414");
  await expect(nabiQueueItem).toContainText("김도윤 요청");
  await expect(nabiQueueItem).not.toContainText("요청자 미지정");
  await nabiQueueItem.click();
  await expect(page.getByText("E-260414-0007").first()).toBeVisible();
  await expect(page.getByText("수납완료").first()).toBeVisible();
});

test("billing guardian ledger aside shows guardian history controls", async ({
  page,
}) => {
  await page.goto(
    "/w/clair-demo/billing?modulePanel=open&right=closed&aside=history",
  );

  const contentAside = page.locator("#billing-content-aside");
  await expect(contentAside.getByText("수납이력")).toBeVisible();
  await expect(
    contentAside.getByText("수납대기와 미납을 기본으로 보고"),
  ).toHaveCount(0);
  for (const label of ["1주", "2주", "1달", "3달", "6개월", "직접"]) {
    await expect(contentAside.getByRole("button", { name: label, exact: true })).toBeVisible();
  }
  for (const label of ["전체", "대기", "미납", "완료", "취소"]) {
    await expect(contentAside.getByRole("button", { name: label, exact: true })).toBeVisible();
  }
  await expect(
    contentAside.getByRole("button", { name: "전체", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(
    contentAside.getByRole("button", { name: "대기" }),
  ).toHaveAttribute("aria-pressed", "false");
  await expect(
    contentAside.getByRole("button", { name: "미납" }),
  ).toHaveAttribute("aria-pressed", "false");
  await expect(
    contentAside.getByRole("button", { name: "완료" }),
  ).toHaveAttribute("aria-pressed", "false");
  await expect(
    contentAside.getByRole("button", { name: "취소" }),
  ).toHaveAttribute("aria-pressed", "false");
  await expect(
    contentAside.getByTestId("billing-ledger-row-invoice-coco-260501"),
  ).toContainText("코코");
  await expect(
    contentAside.getByTestId("billing-ledger-row-invoice-coco-260501"),
  ).not.toContainText("INV-260501-0001");
  await expect(
    contentAside.getByTestId("billing-ledger-row-invoice-coco-260501"),
  ).not.toContainText("26.05.01 10:40");
  await expect(
    contentAside.getByTestId("billing-ledger-row-invoice-coco-260501"),
  ).toContainText("CBC 검사 외 4건");
  await expect(
    contentAside.getByTestId("billing-ledger-row-invoice-coco-260501"),
  ).toContainText("이수지");
  await expect(
    contentAside.getByTestId("billing-ledger-row-invoice-coco-260501"),
  ).toContainText("대기");
  await expect(
    contentAside.getByTestId("billing-ledger-row-invoice-coco-history-unpaid-260429"),
  ).toContainText("미납");
  await expect(
    contentAside.getByTestId("billing-ledger-row-invoice-coco-history-paid-260414"),
  ).toContainText("완료");
  await expect(
    contentAside.getByTestId("billing-ledger-row-invoice-coco-history-voided-260328"),
  ).toContainText("취소");
  await expect(
    contentAside.getByText("26.05.01").first(),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: "선택된 checkout 작업대" })).toBeVisible();
  await expect(page.getByText("선택 1건 · 중앙 checkout에 반영")).toBeVisible();
  await expect(page.getByText("타 보호자 청구서 포함")).toHaveCount(0);

  await page
    .locator("aside")
    .first()
    .getByTestId("billing-queue-item-invoice-dubu-260501")
    .click();
  await expect(contentAside.getByText("두부").first()).toBeVisible();
  await expect(contentAside.getByText("김도윤").first()).toBeVisible();
  await expect(contentAside.getByText("타 보호자 청구서 포함")).toBeVisible();
});

test("billing history search, date drafts, sorting and hidden selections preserve checkout", async ({ page }) => {
  await page.goto("/w/clair-demo/billing?modulePanel=open&right=open&aside=history");
  const aside = page.locator("#billing-content-aside");
  const paid = aside.getByTestId("billing-ledger-row-invoice-coco-history-paid-260414");
  await paid.getByRole("checkbox").check();
  await aside.getByRole("button", { name: "정렬: 최신순" }).click();
  await page.getByRole("menuitemradio", { name: "오래된순" }).click();
  await expect(aside.locator('[data-testid^="billing-ledger-row-"]').first()).toHaveAttribute("data-testid", "billing-ledger-row-invoice-coco-history-voided-260315");
  await aside.getByRole("button", { name: "검색", exact: true }).click();
  const search = aside.getByRole("searchbox", { name: "수납 이력 검색" });
  await search.fill("INV-260429-0042");
  await expect(aside.locator('[data-testid^="billing-ledger-row-"]')).toHaveCount(1);
  await expect(aside.getByText("조건에 가려진 선택 2건", { exact: false })).toBeVisible();
  await expect(page.getByText("합산 제외 1건")).toBeVisible();
  await search.fill("없는 청구서");
  await expect(aside.getByTestId("billing-history-empty-state")).toContainText("검색 결과가 없습니다");
  await search.press("Escape");
  await expect(paid.getByRole("checkbox")).toBeChecked();
  await aside.getByRole("button", { name: "직접", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "수납 이력 기간" });
  await dialog.getByLabel("시작일").fill("2026-04-30");
  await dialog.getByLabel("종료일").fill("2026-04-29");
  await expect(dialog.getByRole("button", { name: "적용" })).toBeDisabled();
  await dialog.getByLabel("시작일").fill("2026-04-29");
  await dialog.getByRole("button", { name: "적용" }).click();
  await expect(aside.locator('[data-testid^="billing-ledger-row-"]')).toHaveCount(1);
  await expect(aside.getByTestId("billing-ledger-row-invoice-coco-history-unpaid-260429")).toBeVisible();
  await aside.getByRole("button", { name: "직접", exact: true }).click();
  await dialog.getByRole("button", { name: "초기화", exact: true }).click();
  await dialog.getByRole("button", { name: "취소", exact: true }).click();
  await expect(aside.locator('[data-testid^="billing-ledger-row-"]')).toHaveCount(1);
  await aside.getByRole("button", { name: "조건 해제", exact: true }).click();
  await expect(paid.getByRole("checkbox")).toBeChecked();
  await expect(page.getByText("수납 합산 121,500원").first()).toBeVisible();
  await aside.getByRole("button", { name: "검색", exact: true }).click();
  await search.fill("코코");
  await page.getByTestId("billing-queue-item-invoice-dubu-260501").click();
  await expect(aside.getByRole("searchbox")).toHaveCount(0);
  await expect(aside.getByText("두부").first()).toBeVisible();
});

test("billing selected checkout renders one grouped invoice table", async ({
  page,
}) => {
  await page.goto(
    "/w/clair-demo/billing?modulePanel=open&right=open&aside=closed",
  );

  await expect(
    page.getByRole("heading", { name: "선택된 checkout 항목" }),
  ).toHaveCount(0);
  const checkoutSection = page.locator("section.rounded-lg").filter({
    has: page.getByRole("heading", { name: "선택된 checkout 작업대" }),
  });
  const tableRows = checkoutSection.locator("tbody tr");

  await expect(tableRows).toHaveCount(5);
  await expect(checkoutSection.getByText("코코").first()).toBeVisible();
  await expect(checkoutSection.getByText("그룹 합계").first()).toBeVisible();
  await expect(checkoutSection.getByRole("spinbutton", { name: "CBC 검사 수량" })).toHaveValue("1");
});

test("billing completed and cancelled ledger selections stay out of checkout totals and expose status changes", async ({
  page,
}) => {
  await page.goto(
    "/w/clair-demo/billing?modulePanel=open&right=open&aside=history",
  );

  const contentAside = page.locator("#billing-content-aside");
  const checkoutSection = page.locator("section.rounded-lg").filter({
    has: page.getByRole("heading", { name: "선택된 checkout 작업대" }),
  });

  await contentAside
    .getByTestId("billing-ledger-row-invoice-coco-history-paid-260414")
    .getByRole("checkbox")
    .click();

  await expect(checkoutSection.getByText("합산 제외 1건")).toBeVisible();
  await expect(checkoutSection.getByText("수납 합산 제외").first()).toBeVisible();
  await expect(
    checkoutSection.getByText("현재 수납 요약 금액에는 합산되지 않습니다."),
  ).toBeVisible();
  await expect(
    checkoutSection.getByText("수납 합산 121,500원").first(),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: "수납 요약" })).toBeVisible();
  await expect(page.getByText("최종 결제금액121,500원")).toBeVisible();

  await expect(checkoutSection.getByRole("button", { name: "취소" })).toBeDisabled();
  await expect(checkoutSection.getByText("수납 합산 제외")).toBeVisible();
});

test("billing opens the kong-vomit invoice from query and explains completion state", async ({
  page,
}) => {
  await page.goto(
    "/w/clair-demo/billing?scenario=kong-vomit&patientId=patient-kong&encounterId=encounter-kong-260501&invoiceId=invoice-kong-260501&right=open",
  );

  await expect(page.getByText("INV-260501-0003").first()).toBeVisible();
  await expect(page.getByText("김하늘 · 콩이")).toBeVisible();
  await expect(page.getByRole("heading", { name: "수납 요약" })).toBeVisible();
  await expect(
    page.getByText("진료 / 검사 / 영상 / 조제 / 처치 항목", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText(/\d{1,3}(,\d{3})*원/).first()).toBeVisible();
  await expect(page.getByText("복부 초음파").first()).toBeVisible();
  await expect(page.getByText("Maropitant 16mg T").first()).toBeVisible();

  await page.getByRole("button", { name: "담당하기" }).click();
  await page.getByRole("button", { name: "수납 완료", exact: true }).click();
  const paidDialog = page.getByRole("dialog", { name: "수납 완료 전 확인" });
  await expect(paidDialog).toBeVisible();
  await expect(paidDialog).toContainText(/확인 금액\d{1,3}(,\d{3})*원/);
  await paidDialog.getByRole("button", { name: "수납 완료 저장" }).click();

  await expect(page.getByText("수납완료").first()).toBeVisible();
  await expect(
    page.locator("aside").first().getByTestId("billing-queue-item-invoice-kong-260501"),
  ).toContainText(/오더 \d+건 · \d{1,3}(,\d{3})*원/);
});

test("billing unpaid processing requires a reason", async ({ page }) => {
  await page.goto(
    "/w/clair-demo/billing?modulePanel=open&right=open&aside=closed",
  );

  await expect(page.getByRole("button", { name: "미납 처리" })).toBeDisabled();
  await page.getByRole("button", { name: "담당하기" }).click();
  await page.getByRole("button", { name: "미납 처리" }).click();
  const unpaidDialog = page.getByRole("dialog", { name: "미납 처리 전 확인" });
  await expect(unpaidDialog).toBeVisible();
  await expect(unpaidDialog.getByText("미납 처리는 사유를 입력해야 저장할 수 있습니다.")).toBeVisible();
  await expect(
    unpaidDialog.getByRole("button", { name: "미납 처리 저장" }),
  ).toBeDisabled();

  await unpaidDialog
    .getByRole("textbox", { name: "미납 처리 사유" })
    .fill("보호자 요청으로 다음 방문 시 결제");
  await expect(
    unpaidDialog.getByRole("button", { name: "미납 처리 저장" }),
  ).toBeEnabled();
  await unpaidDialog.getByRole("button", { name: "미납 처리 저장" }).click();
  await expect(page.getByText("미납").first()).toBeVisible();
});

test("billing financial confirmation failure shows persistent recovery action", async ({
  page, request,
}) => {
  const invoiceId = "invoice-coco-260501";
  const headers = { "x-clair-demo-session-user-id": "user-admin" };
  const assignmentUrl = `/api/workspaces/clair-demo/billing/assignment?invoiceId=${invoiceId}`;
  const before = await request.get(assignmentUrl, { headers });
  expect(before.ok()).toBe(true);
  const assignment = (await before.json()).assignment;
  if (!assignment.assignedToUserId) {
    const claim = await request.patch("/api/workspaces/clair-demo/billing/assignment", {
      headers, data: { invoiceId, action: "claim", expectedRevision: assignment.revision },
    });
    expect(claim.ok()).toBe(true);
  }
  const owned = await request.get(assignmentUrl, { headers });
  expect((await owned.json()).assignment.assignedToUserId).toBe("user-admin");
  let failedConfirmations = 0;
  await page.route(
    "**/api/workspaces/clair-demo/billing/invoice-lines",
    async (route) => {
      if (route.request().method() === "PATCH") {
        expect(route.request().postDataJSON().confirmBilling).toBe(true);
        failedConfirmations += 1;
        await route.fulfill({
          contentType: "application/json",
          status: 500,
          body: JSON.stringify({
            ok: false,
            error: "db_write_failed",
            status: 500,
          }),
        });
        return;
      }

      await route.continue();
    },
  );

  await page.goto(
    `/w/clair-demo/billing?invoiceId=${invoiceId}&modulePanel=open&right=open&aside=closed`,
  );

  await expect(page.getByRole("button", { name: "수납 상태 액션 열기" })).toBeVisible();
  await page.getByRole("button", { name: "수납 진행" }).click();
  const issueDialog = page.getByRole("dialog", { name: "수납 진행 전 확인" });
  await expect(issueDialog).toBeVisible();
  await issueDialog.getByRole("button", { name: "수납 진행 저장" }).click();

  await expect.poll(() => failedConfirmations).toBe(1);
  await expect(page.getByTestId("billing-financial-error-alert")).toContainText(
    "수납 진행이 저장되지 않았습니다",
  );
  await expect(
    page.getByRole("button", { name: "수납 진행 다시 시도" }),
  ).toBeVisible();
});

test("billing date and time labels use the Asia/Seoul operating clock", () => {
  expect(formatBillingShortDateTime("2026-11-14T04:06:00.000Z")).toBe("26.11.14 13:06");
  expect(formatBillingShortDateTime("2026-11-14T15:30:00.000Z")).toBe("26.11.15 00:30");
  expect(formatBillingShortDateTime("2026-04-14T12:10:00+09:00")).toBe("26.04.14 12:10");
  expect(formatBillingShortDateTime(undefined)).toBe("-");
  expect(formatBillingShortDate("2026-11-14T15:30:00.000Z")).toBe("26.11.15");
  expect(formatBillingShortDate("2026-11-14")).toBe("26.11.14");
  expect(formatBillingShortDate(undefined)).toBe("-");
});

test("billing reverse status change asks for a reason before sending", async ({
  page, request,
}) => {
  const invoiceId = "invoice-coco-history-paid-260414";
  const headers = { "x-clair-demo-session-user-id": "user-admin" };
  const assignmentUrl = `/api/workspaces/clair-demo/billing/assignment?invoiceId=${invoiceId}`;
  const before = await request.get(assignmentUrl, { headers });
  expect(before.ok()).toBe(true);
  const assignment = (await before.json()).assignment;
  if (!assignment.assignedToUserId) {
    const claim = await request.patch("/api/workspaces/clair-demo/billing/assignment", {
      headers, data: { invoiceId, action: "claim", expectedRevision: assignment.revision },
    });
    expect(claim.ok()).toBe(true);
  }
  const transitionBodies: Array<Record<string, unknown>> = [];
  await page.route(
    "**/api/workspaces/clair-demo/billing/guardian-checkout",
    async (route) => {
      if (route.request().method() === "PATCH") {
        transitionBodies.push(route.request().postDataJSON());
      }
      await route.continue();
    },
  );

  await page.goto(
    `/w/clair-demo/billing?invoiceId=${invoiceId}&modulePanel=open&right=open&aside=closed`,
  );

  const checkoutSection = page.getByTestId("billing-checkout-workspace");
  const voidButton = checkoutSection.getByRole("button", { name: "취소", exact: true });
  await expect(voidButton).toBeEnabled();
  await voidButton.click();

  const dialog = page.getByRole("dialog", { name: "수납 상태를 취소로 변경" });
  const reasonInput = dialog.getByRole("textbox", { name: "변경 사유" });
  const confirmButton = dialog.getByRole("button", { name: "취소로 변경" });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText("INV-260414-0027");
  await expect(dialog).toContainText("완료 → 취소");
  await expect(reasonInput).toBeFocused();
  await expect(confirmButton).toBeDisabled();
  expect(transitionBodies).toHaveLength(0);

  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(voidButton).toBeFocused();
  expect(transitionBodies).toHaveLength(0);

  await voidButton.click();
  await expect(reasonInput).toHaveValue("");
  await reasonInput.fill("  보호자 요청으로 결제 취소  ");
  await expect(confirmButton).toBeEnabled();
  await confirmButton.click();

  await expect.poll(() => transitionBodies.length).toBe(1);
  expect(transitionBodies[0]).toMatchObject({
    invoiceId,
    reason: "보호자 요청으로 결제 취소",
    target: "voided",
  });
  expect(transitionBodies[0]).not.toHaveProperty("paymentMethod");
  await expect(dialog).toBeHidden();
});
