import { expect, test, type Page } from "@playwright/test";

const workspaceId = "clair-demo";
const day = "2026-05-01";
const at = (time: string) => `${day}T${time}:00+09:00`;

function person(id: string, patientName: string, guardianName: string) {
  return {
    patient: {
      id: `patient-card-${id}`,
      workspaceId,
      patientNo: `P-CARD-${id}`,
      name: patientName,
      species: "dog",
      breed: "Maltese",
      sex: "female",
      handlingCautionLocked: false,
      status: "active",
      createdAt: at("08:00"),
      updatedAt: at("08:00"),
    },
    primaryGuardian: {
      id: `guardian-card-${id}`,
      workspaceId,
      name: guardianName,
      mobilePhone: "010-0000-0000",
      createdAt: at("08:00"),
      updatedAt: at("08:00"),
    },
  };
}

function appointmentRecord({
  end,
  guardianName,
  id,
  memo,
  patientName,
  start,
  status = "confirmed",
  veterinarianId = "user-vet-suji",
}: {
  end: string;
  guardianName: string;
  id: string;
  memo?: string;
  patientName: string;
  start: string;
  status?: string;
  veterinarianId?: string;
}) {
  return {
    ...person(id, patientName, guardianName),
    appointment: {
      id: `appointment-card-${id}`,
      workspaceId,
      patientId: `patient-card-${id}`,
      guardianId: `guardian-card-${id}`,
      assignedVeterinarianId: veterinarianId,
      scheduledStartAt: at(start),
      scheduledEndAt: at(end),
      visitPurpose: memo,
      status,
      createdByUserId: "user-desk-yuna",
      createdAt: at("08:00"),
      updatedAt: at("08:00"),
    },
  };
}

function walkInRecord({
  chartCompleted,
  durationMinutes,
  guardianName,
  id,
  patientName,
  purpose,
  start,
  status,
  veterinarianId = "user-vet-suji",
}: {
  chartCompleted?: boolean;
  durationMinutes: number;
  guardianName: string;
  id: string;
  patientName: string;
  purpose: string;
  start: string;
  status: string;
  veterinarianId?: string | null;
}) {
  return {
    ...person(id, patientName, guardianName),
    encounter: {
      id: `encounter-card-${id}`,
      workspaceId,
      patientId: `patient-card-${id}`,
      guardianId: `guardian-card-${id}`,
      primaryVeterinarianId: veterinarianId ?? undefined,
      encounterNo: `E-CARD-${id}`,
      receptionType: "walk_in",
      durationMinutes,
      chiefComplaint: purpose,
      visitPurpose: purpose,
      status,
      chartCompletedAt: chartCompleted ? at(start) : undefined,
      checkedInAt: at(start),
      createdAt: at(start),
      updatedAt: at(start),
    },
    queueEntry: {
      id: `queue-card-${id}`,
      workspaceId,
      encounterId: `encounter-card-${id}`,
      queueType: "consultation",
      status: status === "waiting" ? "waiting" : "in_progress",
      priority: "normal",
      sortOrder: 1,
      enteredAt: at(start),
    },
  };
}

const records = [
  appointmentRecord({
    id: "confirmed",
    patientName: "콩이",
    guardianName: "김하늘",
    memo: "구토 및 복부 불편",
    start: "17:00",
    end: "17:30",
  }),
  walkInRecord({
    id: "done",
    patientName: "라떼",
    guardianName: "한지우",
    purpose: "슬개골 수술 전 상담, 검사 결과 설명",
    start: "15:00",
    durationMinutes: 60,
    status: "in_consultation",
    chartCompleted: true,
  }),
  appointmentRecord({
    id: "noshow",
    patientName: "하루",
    guardianName: "강서윤",
    memo: "예방접종",
    start: "16:15",
    end: "16:45",
    status: "no_show",
  }),
  appointmentRecord({
    id: "short",
    patientName: "나비",
    guardianName: "오세아",
    memo: "실밥 제거",
    start: "16:00",
    end: "16:15",
  }),
  appointmentRecord({
    id: "pair-a",
    patientName: "단추",
    guardianName: "문가영",
    memo: "피부 가려움",
    start: "14:00",
    end: "14:30",
  }),
  walkInRecord({
    id: "pair-b",
    patientName: "크림",
    guardianName: "남지호",
    purpose: "구토",
    start: "14:00",
    durationMinutes: 30,
    status: "waiting",
  }),
  walkInRecord({
    id: "doyun",
    patientName: "구름",
    guardianName: "임도현",
    purpose: "설사",
    start: "14:00",
    durationMinutes: 45,
    status: "waiting",
    veterinarianId: "user-vet-doyun",
  }),
  appointmentRecord({
    id: "long-name",
    patientName: "아주아주긴이름을가진우리집강아지초코라떼마키아토",
    guardianName: "김수한무",
    memo: "건강검진",
    start: "18:00",
    end: "18:30",
  }),
  walkInRecord({
    id: "unassigned",
    patientName: "보리",
    guardianName: "최은영",
    purpose: "피부 재진",
    start: "15:30",
    durationMinutes: 30,
    status: "waiting",
    veterinarianId: null,
  }),
];

async function openCalendarWithCards(page: Page, selectedVeterinarianCount = 4) {
  await page.route("**/reception/calendar/day**", async (route) => {
    const date = new URL(route.request().url()).searchParams.get("date");
    await route.fulfill({
      status: 200,
      json: {
        ok: true,
        status: 200,
        workspaceId,
        date,
        records: date === day ? records : [],
        enforcedBy: "reception-calendar-read",
      },
    });
  });
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto(`/w/${workspaceId}/reception?modulePanel=open&right=closed`);
  await expect(
    page.getByTestId("appointment-card-appointment-card-confirmed"),
  ).toBeVisible();

  if (selectedVeterinarianCount < 10) {
    await page.getByTestId("reception-veterinarian-filter-trigger").click();
    const options = page.getByRole("menuitemcheckbox");
    for (let index = 9; index >= selectedVeterinarianCount; index -= 1) {
      await options.nth(index).click();
    }
    await page.keyboard.press("Escape");
  }
}

const card = (page: Page, id: string) =>
  page.getByTestId(
    id.startsWith("appointment-")
      ? `appointment-card-appointment-card-${id.slice("appointment-".length)}`
      : `walkin-card-encounter-card-${id.slice("walkin-".length)}`,
  );

test("cards keep one layout: type, patient and guardian, start time and status, purpose", async ({
  page,
}) => {
  await openCalendarWithCards(page);

  const confirmed = card(page, "appointment-confirmed");
  const badge = confirmed.getByTestId(
    "appointment-card-appointment-card-confirmed-badge",
  );
  const identity = confirmed.getByTestId(
    "appointment-purpose-appointment-card-confirmed",
  );
  const time = confirmed.getByTestId(
    "appointment-card-appointment-card-confirmed-time",
  );
  const purpose = confirmed.getByTestId(
    "appointment-card-appointment-card-confirmed-description",
  );

  await expect(badge).toHaveText("예약");
  await expect(identity).toHaveText("콩이 · 김하늘");
  await expect(time).toHaveText("17:00");
  await expect(purpose).toHaveText("구토 및 복부 불편");
  // A confirmed reservation shows only its time; the status would add noise.
  await expect(
    confirmed.getByTestId("appointment-status-appointment-card-confirmed"),
  ).toHaveCount(0);
  await expect(confirmed).toHaveAttribute("title", /17:00-17:30/);

  const boxes = await Promise.all(
    [badge, identity, time, purpose].map((part) => part.boundingBox()),
  );
  const [badgeBox, identityBox, timeBox, purposeBox] = boxes;
  if (!badgeBox || !identityBox || !timeBox || !purposeBox) {
    throw new Error("Expected every card part to be laid out");
  }
  expect(badgeBox.x).toBeLessThan(identityBox.x);
  expect(identityBox.x).toBeLessThan(timeBox.x);
  expect(purposeBox.y - (identityBox.y + identityBox.height)).toBeCloseTo(5, 0);

  const walkIn = card(page, "walkin-doyun");
  await expect(
    walkIn.getByTestId("walkin-card-encounter-card-doyun-badge"),
  ).toHaveText("외래");
  await expect(
    walkIn.getByTestId("walkin-card-encounter-card-doyun-time"),
  ).toHaveText("14:00");
  await expect(
    walkIn.getByTestId("walkin-status-encounter-card-doyun"),
  ).toBeVisible();
  await expect(
    walkIn.getByTestId("walkin-status-encounter-card-doyun"),
  ).toHaveText("진료대기");

  // A 15-minute visit keeps the first line only.
  const short = card(page, "appointment-short");
  await expect(short).toHaveText(/나비 · 오세아/);
  await expect(
    short.getByTestId("appointment-card-appointment-card-short-description"),
  ).toHaveCount(0);

  const unassigned = card(page, "walkin-unassigned");
  await expect(unassigned).toHaveText(/보리 · 최은영/);
  await expect(
    unassigned.getByTestId("walkin-status-encounter-card-unassigned"),
  ).toHaveText("진료대기");
});

test("finished and no-show cards are muted and a waiting card stays vivid", async ({
  page,
}) => {
  await openCalendarWithCards(page);

  const colors = (id: string) =>
    card(page, id).evaluate((element) => {
      const style = getComputedStyle(element);
      return {
        background: style.backgroundColor,
        border: style.borderColor,
        color: style.color,
        opacity: style.opacity,
        shadow: style.boxShadow,
      };
    });

  const waiting = await colors("walkin-pair-b");
  expect(waiting).toMatchObject({
    background: "rgb(235, 248, 255)",
    border: "rgb(99, 179, 237)",
    color: "rgb(42, 67, 101)",
  });
  expect(waiting.shadow).not.toBe("none");

  const done = card(page, "walkin-done");
  await expect(done).toHaveAttribute("data-state", "done");
  await expect(
    done.getByTestId("walkin-status-encounter-card-done"),
  ).toHaveText("완료");
  const doneColors = await colors("walkin-done");
  expect(doneColors).toMatchObject({
    color: "rgb(82, 82, 82)",
    opacity: "1",
    shadow: "none",
  });
  // Halfway between the veterinarian colour and grey: neither of the two.
  expect(doneColors.background).not.toBe(waiting.background);
  expect(doneColors.background).not.toBe("rgb(245, 245, 245)");
  expect(doneColors.border).not.toBe(waiting.border);

  const noShow = card(page, "appointment-noshow");
  await expect(noShow).toHaveAttribute("data-state", "off");
  await expect(
    noShow.getByTestId("appointment-status-appointment-card-noshow"),
  ).toHaveText("노쇼");
  await expect(
    noShow.getByTestId("appointment-card-appointment-card-noshow-badge"),
  ).toHaveText("예약");
  expect(await colors("appointment-noshow")).toMatchObject({
    background: "rgb(245, 245, 245)",
    border: "rgb(212, 212, 212)",
    color: "rgb(82, 82, 82)",
    opacity: "1",
    shadow: "none",
  });
  await expect(noShow.getByText("하루", { exact: true })).toHaveCSS(
    "text-decoration-line",
    "line-through",
  );
});

test("a long patient name is cut short before the guardian is lost", async ({
  page,
}) => {
  for (const selectedVeterinarianCount of [4, 10]) {
    await openCalendarWithCards(page, selectedVeterinarianCount);

    const identity = card(page, "appointment-long-name").getByTestId(
      "appointment-purpose-appointment-card-long-name",
    );
    const identityBox = await identity.boundingBox();
    const guardianBox = await identity
      .getByText("김수한무", { exact: true })
      .boundingBox();
    if (!identityBox || !guardianBox) throw new Error("Expected the name row");
    expect(guardianBox.width).toBeGreaterThanOrEqual(26);
    expect(guardianBox.x + guardianBox.width).toBeLessThanOrEqual(
      identityBox.x + identityBox.width + 1,
    );
    await expect(
      card(page, "appointment-long-name").getByTestId(
        "appointment-card-appointment-card-long-name-time",
      ),
    ).toBeVisible();
  }
});

test("narrow cards move the status and the time down and keep the guardian", async ({
  page,
}) => {
  await openCalendarWithCards(page, 10);

  // 180px lane: the type shrinks to one letter and the status moves to line 2.
  const walkIn = card(page, "walkin-doyun");
  const badge = walkIn.getByTestId("walkin-card-encounter-card-doyun-badge");
  await expect(badge).toHaveText("외", { useInnerText: true });
  await expect(badge).toHaveCSS("width", "18px");
  await expect(
    walkIn.getByTestId("walkin-purpose-encounter-card-doyun"),
  ).toHaveText("구름 · 임도현");
  await expect(
    walkIn.getByTestId("walkin-card-encounter-card-doyun-time"),
  ).toBeVisible();
  await expect(
    walkIn.getByTestId("walkin-status-encounter-card-doyun"),
  ).toBeHidden();
  await expect(walkIn).toHaveText(/설사\s*진료대기/, { useInnerText: true });

  // Two visits at the same time in a 180px lane: no room for the type or the
  // status, so the name, the purpose and the time each take a line.
  const pair = card(page, "walkin-pair-b");
  await expect(
    pair.getByTestId("walkin-card-encounter-card-pair-b-badge"),
  ).toBeHidden();
  await expect(
    pair.getByTestId("walkin-card-encounter-card-pair-b-time"),
  ).toBeHidden();
  await expect(pair).toHaveText(/크림\s*·\s*남지호\s*구토\s*14:00/, {
    useInnerText: true,
  });
  await expect(pair).toHaveAttribute("title", /진료대기/);
  const pairBox = await pair.boundingBox();
  const lastLineBox = await pair.getByText("14:00").last().boundingBox();
  if (!pairBox || !lastLineBox) throw new Error("Expected the time line");
  expect(lastLineBox.y + lastLineBox.height).toBeLessThanOrEqual(
    pairBox.y + pairBox.height,
  );
});

test("cards keep their lane header colour after another veterinarian is hidden", async ({
  page,
}) => {
  await openCalendarWithCards(page);

  const walkIn = card(page, "walkin-doyun");
  await expect(walkIn).toHaveCSS("border-color", "rgb(132, 223, 162)");

  await page.getByTestId("reception-veterinarian-filter-trigger").click();
  await page.getByRole("menuitemcheckbox").first().click();
  await page.keyboard.press("Escape");

  const firstHeader = page.getByTestId("veterinarian-lane-header").first();
  await expect(firstHeader).toHaveText(/김도윤/);
  await expect(firstHeader).toHaveCSS("background-color", "rgb(56, 155, 88)");
  await expect(walkIn).toHaveCSS("border-color", "rgb(132, 223, 162)");
  await expect(walkIn).toHaveCSS("background-color", "rgb(242, 253, 245)");
});
