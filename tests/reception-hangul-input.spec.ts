import { expect, test, type Page } from "@playwright/test";

const workspaceId = "workspace-clair-cheongdam";
const lookupPatients = [
  {
    patient: {
      id: "49151000-0000-4000-8000-000000000001",
      workspaceId,
      patientNo: "SYN-0001",
      name: "콩이",
      species: "dog",
      breed: "말티즈",
      sex: "female",
      neutered: true,
      handlingCautionLocked: false,
      status: "active",
      createdAt: "2026-07-14T00:00:00.000Z",
      updatedAt: "2026-07-14T00:00:00.000Z",
    },
    primaryGuardian: {
      id: "49150000-0000-4000-8000-000000000001",
      workspaceId,
      name: "합성 보호자",
      mobilePhone: "010-0000-0001",
      createdAt: "2026-07-14T00:00:00.000Z",
      updatedAt: "2026-07-14T00:00:00.000Z",
    },
    searchText: "합성 보호자 010-0000-0001 콩이",
  },
];

async function mockLookup(page: Page) {
  const queries: string[] = [];
  await page.route(`**/api/workspaces/${workspaceId}/reception/patient-guardian-lookup?**`, async (route) => {
    queries.push(new URL(route.request().url()).searchParams.get("query") ?? "");
    await route.fulfill({ json: { ok: true, patients: lookupPatients, enforcedBy: "reception-patient-guardian-lookup" } });
  });
  return queries;
}

/** Drives Chromium's real IME path; fill() and insertText alone never compose. */
async function createHangulIme(page: Page) {
  const client = await page.context().newCDPSession(page);
  const compose = async (steps: string[]) => {
    for (const text of steps) {
      await client.send("Input.imeSetComposition", { text, selectionStart: text.length, selectionEnd: text.length });
      await page.waitForTimeout(50);
    }
  };
  return {
    compose,
    async type(...syllables: string[][]) {
      for (const steps of syllables) {
        await compose(steps);
        await client.send("Input.insertText", { text: steps[steps.length - 1] });
      }
    },
  };
}

test("patient search keeps the first Hangul syllable whole and searches while composing", async ({ page }) => {
  const queries = await mockLookup(page);
  await page.goto(`/w/${workspaceId}/reception?modulePanel=open&drawer=reception-reservation-form%3Anew`);
  const drawer = page.getByTestId("reservation-create-drawer");
  const search = drawer.getByLabel("환자 검색");
  const ime = await createHangulIme(page);

  await search.click();
  await ime.compose(["ㅋ", "코", "콩"]);
  await expect(search).toHaveValue("콩");
  await expect.poll(() => queries.at(-1)).toBe("콩");
  await expect(page.getByRole("option", { name: /콩이/ })).toBeVisible();
  await ime.type(["콩"], ["ㅇ", "이"]);
  await expect(search).toHaveValue("콩이");

  await drawer.getByRole("button", { name: "환자 선택 초기화" }).click();
  await search.click();
  await ime.type(["ㅋ", "코", "콩"], ["ㅇ", "이"]);
  await expect(search).toHaveValue("콩이");
  await page.getByRole("option", { name: /콩이/ }).click();
  await expect(search).toHaveValue(/^콩이 · /);
});

test("existing guardian search keeps the first Hangul syllable whole", async ({ page }) => {
  await mockLookup(page);
  await page.goto(`/w/${workspaceId}/reception`);
  await page.getByRole("button", { name: "환자/보호자 등록", exact: true }).click();
  await page.getByRole("menuitem", { name: "기존 보호자에 환자 추가" }).click();
  const search = page.getByRole("dialog", { name: "기존 보호자에 신규 환자 등록" }).getByLabel("기존 보호자 검색");
  const ime = await createHangulIme(page);

  await search.click();
  await ime.type(["ㅎ", "하", "합"], ["ㅅ", "서", "성"]);
  await expect(search).toHaveValue("합성");
  await expect(page.getByRole("option", { name: /합성 보호자/ })).toBeVisible();
});
