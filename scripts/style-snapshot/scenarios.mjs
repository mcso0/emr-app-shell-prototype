// Screens and states measured by `npm run styles:capture`.
// All data is synthetic mock data. Steps must only open surfaces: mock stores keep every change
// until the server restarts, so a step that saves something breaks the next capture.
// Add a scenario when a change touches a state that is not listed.

const chartQuery =
  "scenario=kong-vomit&patientId=patient-kong&encounterId=encounter-kong-260501&modulePanel=open&aside=history";

const open = (name) => async (page) => {
  await page.getByRole("button", { name, exact: true }).first().click();
};

const openMenu = (name) => async (page) => {
  await open(name)(page);
  await page.getByRole("menu").first().waitFor();
};

const openDialog = (name) => async (page) => {
  await open(name)(page);
  await page.getByRole("dialog").first().waitFor();
};

export const scenarios = [
  { id: "login", path: "/login", states: true },
  { id: "signup", path: "/signup", states: true },
  { id: "home", path: "/w/clair-demo/home?date=2026-05-01", states: true },
  {
    id: "reception",
    path: "/w/clair-demo/reception?modulePanel=open&date=2026-05-01",
    states: true,
  },
  {
    id: "reception-create-menu",
    path: "/w/clair-demo/reception?modulePanel=open&date=2026-05-01",
    steps: [openMenu("접수/예약 생성")],
    states: "popup",
  },
  {
    id: "reception-check-in-form",
    path: "/w/clair-demo/reception?modulePanel=open&date=2026-05-01",
    steps: [
      openMenu("접수/예약 생성"),
      (page) => page.getByRole("menuitem", { name: "접수하기" }).click(),
    ],
    states: true,
  },
  {
    id: "reception-queue-filter-menu",
    path: "/w/clair-demo/reception?modulePanel=open&date=2026-05-01",
    steps: [openMenu("필터")],
    states: "popup",
  },
  {
    id: "patient-registration-dialog",
    path: "/w/clair-demo/customer?modulePanel=open",
    steps: [
      openMenu("환자/보호자 등록"),
      (page) => page.getByRole("menuitem").first().click(),
      (page) => page.getByRole("dialog").first().waitFor(),
    ],
    states: "popup",
  },
  { id: "chart", path: `/w/clair-demo/treatment?${chartQuery}`, states: true },
  {
    id: "chart-order-dialog",
    path: `/w/clair-demo/treatment?${chartQuery}`,
    steps: [openDialog("Order 추가")],
    states: "popup",
  },
  {
    id: "chart-department-select",
    path: `/w/clair-demo/treatment?${chartQuery}`,
    steps: [
      (page) => page.getByRole("combobox", { name: "진단계통 필터" }).click(),
      (page) => page.getByRole("listbox").first().waitFor(),
    ],
    states: "popup",
  },
  {
    id: "chart-patient-profile",
    path: `/w/clair-demo/treatment?${chartQuery}`,
    steps: [openDialog("콩이 환자 프로필 열기")],
    states: "popup",
  },
  {
    id: "chart-patient-profile-billing",
    path: `/w/clair-demo/treatment?${chartQuery}`,
    steps: [
      openDialog("콩이 환자 프로필 열기"),
      (page) => page.getByRole("tab", { name: "수납", exact: true }).first().click(),
    ],
    states: true,
  },
  {
    id: "chart-date-picker",
    path: `/w/clair-demo/treatment?${chartQuery}`,
    steps: [openDialog("26.05.01(금) 날짜 선택")],
    states: "popup",
  },
  {
    id: "dispensing",
    path: "/w/clair-demo/dispensing?modulePanel=open&aside=closed&date=2026-05-01",
    states: true,
  },
  {
    id: "dispensing-selected",
    path: "/w/clair-demo/dispensing?modulePanel=open&aside=open&date=2026-05-01",
    steps: [
      (page) => page.getByText("Maropitant 16mg T").first().click(),
      (page) => page.getByRole("heading", { name: /조제|처치/ }).first().waitFor(),
    ],
    states: true,
  },
  { id: "lab", path: "/w/clair-demo/lab?modulePanel=open&date=2026-05-01", states: true },
  {
    id: "lab-density-menu",
    path: "/w/clair-demo/lab?modulePanel=open&date=2026-05-01",
    steps: [openMenu("테이블 보기 밀도: 기본 간격")],
    states: "popup",
  },
  {
    id: "imaging",
    path: "/w/clair-demo/imaging?modulePanel=open&date=2026-05-01",
    states: true,
  },
  {
    id: "billing",
    path: "/w/clair-demo/billing?modulePanel=open&aside=open",
    states: true,
  },
  { id: "customer", path: "/w/clair-demo/customer?modulePanel=open", states: true },
  {
    id: "customer-filter",
    path: "/w/clair-demo/customer?modulePanel=open",
    steps: [openDialog("동물 필터 설정")],
    states: "popup",
  },
  {
    id: "customer-row-menu",
    path: "/w/clair-demo/customer?modulePanel=open",
    steps: [openMenu("코코 행 작업")],
    states: "popup",
  },
  {
    id: "customer-columns-menu",
    path: "/w/clair-demo/customer?modulePanel=open",
    steps: [openMenu("동물 컬럼 표시 설정")],
    states: "popup",
  },
  {
    id: "global-search",
    path: "/w/clair-demo/customer?modulePanel=open",
    steps: [openDialog("전역 통합 검색 열기")],
    states: "popup",
  },
  {
    id: "workspace-switcher",
    path: "/w/clair-demo/customer?modulePanel=open",
    steps: [openDialog("clair-demo 워크스페이스 선택")],
    states: "popup",
  },
  { id: "orders", path: "/w/clair-demo/orders?modulePanel=open", states: true },
  {
    id: "orders-settings",
    path: "/w/clair-demo/orders?modulePanel=open&section=settings",
    states: true,
  },
  {
    id: "orders-settings-hours",
    path: "/w/clair-demo/orders?modulePanel=open&section=settings-hours",
    states: true,
  },
  { id: "inpatient", path: "/w/clair-demo/inpatient" },
  { id: "chart-search", path: "/review/chart-search", states: true },
  // Live examples of the shared components, including variants that the screens above do not show.
  { id: "button-gallery", path: "/button-gallery", states: true },
  { id: "component-gallery", path: "/design-system/components", states: true },
];
