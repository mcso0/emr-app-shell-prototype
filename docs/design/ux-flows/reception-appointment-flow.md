---
id: DESIGN-UX-RECEPTION-APPOINTMENT-FLOW
status: draft
area: design
doc_type: ux-flow
related_feature: PRODUCT-FEATURE-RECEPTION-APPOINTMENT
last_updated: 2026-11-30
---

# Reception / Appointment UX Flow

## Purpose

이 문서는 접수/예약 화면에서 데스크 직원이 현장 방문, 예약 내원, 하루 대기열을 운영하는 실제 화면 흐름을 정의한다. 제품 기준은 `docs/product/features/reception-appointment-spec.md`를 따른다.

## Screen Areas

### Reception Side Panel

- 데스크가 현재 처리할 진료대기 접수와 접수 전 예약을 빠르게 훑는 영역.
- 대기, 예약, 전체 같은 목록 유형을 전환한다.
- 기본 목록은 대기 중심이며, 예약 흐름은 calendar board가 주로 담당한다.
- 보호자명, 환자명, 전화번호, 방문 목적 검색을 지원한다.
- 활성 tab count는 진료대기 접수와 접수 전 예약만 포함한다.
- 진료중/진료 진행중 encounter는 활성 side queue에서 제거하고 calendar/detail에서 높은 수준의 상태만 유지한다.
- 취소와 노쇼는 접힌 `취소·노쇼` 예외 그룹에 표시한다. 수납 대기 건은 접수 화면이 아니라 수납 화면의 대기열에 표시한다.
- 보조 그룹은 활성 tab count에서 제외하지만 선택한 운영일의 검색과 상세 접근은 유지한다.
- 예약확정, 진료대기, 노쇼, 취소 상태를 구분한다.
- 담당 수의사 지정/미지정이 목록에서 드러나야 한다.
- 대기 시간이 길어질수록 neutral, yellow, orange, red 단계로 긴급도를 드러낸다.

### Calendar Board

- 하루 예약과 접수 운영 밀도를 시간 기준으로 보여준다.
- day view가 MVP의 기본 운영 화면이다.
- week/month view는 밀도와 개요 확인용이며, 세부 조작은 day view를 우선한다.
- 담당 수의사별 lane 또는 filter로 예약/대기 분포를 확인한다.
- 기본 선택은 오늘 출근일인 수의사 전체다.
- 수의사 선택 옵션은 스케줄 board의 표시 대상만 바꾼다.
- 좌측 진료 대기열/환자 카드 선택 여부는 스케줄 board를 필터링하거나 선택 상태와 연결하지 않는다.
- 각 schedule card는 상태색 배경 위에 담당 수의사 accent bar를 더해 수의사 배정을 빠르게 구분한다.
- 접수 후 schedule card는 `진료대기`, `진료중`, `진료 진행중`, `완료` 중 높은 수준의 진행 상태를 표시하고 진료/오더 상세는 노출하지 않는다.
- 동물 이름과 내원 목적을 보호자명/전화번호보다 높은 위계로 표시하고, 반복 목적은 작은 icon label을 병행한다.
- day view의 현재 시간 line에는 현재 시각 label을 함께 표시한다.
- 스케줄 운영 toolbar의 registration action은 `환자/보호자 등록`으로 단일화하고, 기존 환자 즉시 접수를 위한 primary `진료 접수`, `더보기`를 함께 배치한다.
- 빈 시간대는 클릭 또는 드래그로 접수 task 생성 진입점이 된다. Notion Calendar처럼 calendar grid에서 직접 시간대를 선택하지만, 설정 UI는 popover가 아니라 우측 Detail Drawer를 사용한다.
- 생성 시간은 15분 고정 슬롯만 허용한다: `HH:00`, `HH:15`, `HH:30`, `HH:45`.

### Detail Drawer

- 예약 또는 접수 항목을 선택했을 때 열리는 상세 확인 영역.
- 보호자/환자, 방문 목적, 예약/접수 시각, 담당 수의사, 상태, 메모를 확인한다.
- 상태에 따라 주요 액션을 하나만 강하게 노출한다.

### Registration Quality

- 향후 등록 진입점은 `docs/design/screens/reception/planning/unified-registration-entry.md`의 통합 등록 기획을 기준으로 단계적으로 검토한다.
- `환자/보호자 등록`은 등록 케이스 선택을 먼저 수행하고, 신규 보호자+환자 또는 기존 보호자+신규 환자 flow로 이어진다.
- 전역 command palette의 `환자/보호자 등록` action도 동일한 등록 dialog를 열어야 하며, reception 화면으로 단순 이동하는 것으로 대체하지 않는다.
- 신규 동물 등록의 품종은 종별 후보를 autocomplete로 추천하되 직접 입력도 허용한다.
- 보호자 검색 후보는 입력 필드 하단에 상시 노출하지 않고, 검색 field focus/typing 시 popover list로 보여준다.
- 신규 동물 등록의 종 선택은 일반 동물병원에서 다루는 소동물 범주를 포함하고, 성별은 미상/수컷/암컷/중성화 수컷/중성화 암컷을 구분한다.
- 보호자 등록에서는 개인정보 수집 동의 서명 완료가 필요하며, 마케팅 수신 동의는 선택이다.
- 신규 동물 등록은 보호자 기본 정보 또는 기존 보호자 연결만 다루며 개인정보 동의 section을 노출하지 않는다.
- 전자서명은 MVP에서 `태블릿 서명 요청`과 `서명 완료 처리` 상태로 시뮬레이션한다.
- 보호자 휴대전화가 기존 보호자와 같으면 신규 생성은 막고 기존 보호자 상세 또는 기존 보호자 연결로 유도한다.
- 동물 등록은 나이와 생년월일 계산, 믹스견/믹스묘 제안, 마이크로칩 중복 차단, 동일 보호자 아래 동일 동물명 경고를 제공한다.

### Reception Form Drawer

- 현장 접수 또는 예약 접수 처리 시 사용하는 입력 영역.
- 현재 존재하는 reference image는 `docs/design/assets/reference-screens/reception/reception-form-drawer.png`뿐이다.
- 필드 밀도와 footer action hierarchy는 이 reference를 참고하되, pixel-perfect 기준으로 보지 않는다.
- 전역 command palette의 `신규 진료 접수` action도 이 drawer를 사용한다. 현재 module을 떠나는 단순 navigation이 아니라, 같은 workspace shell 위에서 drawer workflow를 시작해야 한다.

## Primary Flow 1: 현장 접수

1. 데스크 직원이 접수/예약 화면에 진입한다.
2. 사이드 패널 검색에서 보호자 또는 환자를 찾는다.
3. 환자를 선택하면 현재 예약/접수 맥락이 화면 상단 또는 drawer에서 확인된다.
4. 데스크 직원이 `진료 접수` 액션을 선택하거나, day calendar의 빈 시간대를 클릭/드래그한다.
5. 캘린더에서 시작한 경우 우측 drawer에 접수일, 담당 수의사, 진료시작시간, 소요 시간이 미리 채워진다. `진료 접수` 버튼에서 시작한 경우 시간은 기본값으로 시작한다.
6. 데스크 직원이 보호자/동물을 선택하고 방문 목적, 진료과, 담당 수의사, 소요 시간, 접수/예약 메모를 입력한다.
7. 담당 수의사는 미지정으로 둘 수 있다.
8. 생성 액션을 누르면 encounter가 생성되고 진료대기 상태로 표시된다.
9. 생성된 접수 건을 자동 선택하고 우측 `접수 상세`에 즉시 표시한다. 성공 toast에는 별도 이동 action을 두지 않는다.
10. 사이드 패널과 대기열에서 새 현장 접수 row가 선택 상태로 확인된다.

## Primary Flow 1-A: 환자/보호자 등록 통합 경로

1. 데스크 직원이 접수/예약 toolbar 또는 전역 command palette에서 `환자/보호자 등록`을 선택한다.
2. `환자/보호자 모두 신규 등록` 또는 `기존 보호자에 신규 환자 등록` 중 하나를 선택한다.
3. 신규 보호자 branch는 보호자 정보와 개인정보 동의를 입력한 뒤 환자 정보 입력으로 이어진다.
4. 기존 보호자 branch는 보호자를 검색/선택한 뒤 환자 정보 입력으로 이어진다.
5. 등록 정보 확인 단계에서 요약을 확인하고 `등록`을 누르면 session store에 commit한다.
6. 성공 toast에서 `환자 상세 보기` 또는 `진료 접수` 후속 액션을 선택할 수 있다.

### Required UI Feedback

- 생성 전 필수 필드가 비어 있으면 저장 액션을 막거나 명확한 field-level feedback을 제공한다.
- 최종 확인 전 취소된 draft는 store에 저장되지 않는다.
- dirty 상태로 닫기/취소하면 이탈 확인 dialog를 보여준다.
- 등록 완료 후 자동 접수로 이동하지 않는다.
- 등록은 현재 workspace module 위에서 dialog로 시작할 수 있어야 하며, 접수 생성은 성공 toast의 `진료 접수` 후속 액션으로만 이어진다.

### Exception Handling

- 전역 command에서 등록을 시작하면 command palette는 닫히고 `신규 등록` dialog만 남아야 한다.
- chart, billing, lab, customer, home 등 reception 외 module에서 시작해도 현재 module context를 유지한 채 등록 dialog를 연다.
- 필수값 누락, 잘못된 날짜/나이, 기존 보호자 미선택, 중복 마이크로칩은 다음 단계 또는 commit을 막고 field-level feedback을 보여준다.
- 같은 휴대전화의 보호자가 이미 있으면 새 보호자 생성은 차단하고 기존 보호자 연결 branch로 유도한다.
- 같은 보호자 아래 동일 동물명은 경고를 보여주되, 최종 확인 전 사용자가 판단할 수 있게 한다.
- 권한 없음, inactive user, workspace membership 오류, 서버 저장 실패는 draft를 유지한 상태에서 재시도 가능한 오류로 보여준다.
- dirty draft가 있는 상태에서 닫기, 취소, module 이동을 시도하면 이탈 확인 dialog를 거친다.

## Primary Flow 1-B: 전역 신규 진료 접수

1. 직원이 현재 module에서 전역 command palette를 연다.
2. `신규 진료 접수` action을 선택한다.
3. 현재 module은 유지되고, 우측 drawer에 현장 접수 form이 열린다.
4. 직원은 보호자/동물 검색, 방문 목적, 진료과, 담당 수의사, 체중, 소요 시간, 메모를 입력한다.
5. `생성`을 누르면 기존 현장 접수 API/store 경로로 walk-in encounter와 queue row가 생성된다.
6. 생성 성공 시 생성한 접수 건이 자동 선택된 `접수 상세`로 전환되고, 성공 toast는 확인 안내만 표시한다.

### Required UI Feedback

- `신규 진료 접수` action은 어느 workspace module에서 실행해도 no-op이면 안 된다.
- initial click은 접수/예약 화면으로 강제 이동하지 않는다.
- 생성 후 대기열 선택, 환자 선택, encounter detail이 같은 생성 건을 가리켜야 한다.
- 생성 건 readback이 아직 늦으면 빈 상세가 아니라 기존 접수/예약 재조회 또는 실패 피드백을 보여야 한다.
- 같은 환자 당일 중복 접수 의심 확인과 작성 중 이탈 확인은 별도 후속 UX로 다룬다.

## Primary Flow 2: 예약 환자 접수 처리

1. 데스크 직원이 캘린더 또는 예약 목록에서 예약확정 항목을 선택한다.
2. Detail Drawer에서 보호자/환자, 예약 시간, 방문 목적, 담당 수의사를 확인한다.
3. 필요하면 접수 처리 전에 담당 수의사나 방문 목적을 보정한다.
4. 접수 처리 액션을 선택한다.
5. appointment는 접수완료 상태가 되고 encounter가 생성된다.
6. 생성된 encounter는 진료대기 상태로 대기열에 표시된다.
7. 캘린더와 사이드 패널은 예약확정이 아니라 접수완료/진료대기 상태를 반영한다.

### Required UI Feedback

- 이미 접수완료된 예약에는 접수 처리 액션을 다시 노출하지 않는다.
- 접수 처리 후 담당 수의사 지정/미지정이 대기열에서 명확히 보인다.
- 같은 환자의 당일 중복 접수가 의심되면 확인이 필요하다.

## Primary Flow 3: 하루 캘린더와 대기열 운영

1. 데스크 직원은 day view에서 병원 내 시간대별 예약과 접수 현황을 확인한다.
2. 기본적으로 오늘 출근일인 수의사들이 선택되어 있고, 담당 수의사 selector로 표시할 수의사 schedule lane을 조정한다.
3. 좌측 진료 대기열의 환자 카드 선택은 환자/접수 상세 맥락을 여는 동작이며, 스케줄 표시 대상과 연결하지 않는다.
4. 데스크 직원은 수의사별 스케줄과 빈 시간대를 확인한 뒤 현장 접수 환자를 배정한다.
5. 미지정 대기 환자를 확인하고 필요 시 담당 수의사를 지정한다.
6. 접수완료/진료대기 환자를 진료팀이 확인할 수 있는 상태로 유지한다.
7. 호출해 진료가 시작되면 해당 환자는 좌측 활성 대기열에서 제거되고 calendar/detail에는 `진료중`으로 표시된다.
8. 오더 수행 단계는 활성 대기열에서 제거하고 `진료 진행중`으로만 표시한다.
9. 수의사가 수납 청구한 환자는 수납 화면의 대기열에서 확인한다. 접수 화면에는 수납 대기 그룹이 없다.
10. 대기로 되돌린 encounter는 기존 접수/대기열 정렬 시각을 유지해 원래 순서로 복귀한다.
11. 진료 화면으로 이동해도 같은 encounter context가 보존된다.

### Required UI Feedback

- 예약확정과 진료대기는 색상, label, action으로 구분되어야 한다.
- 미지정 담당의는 빈 값처럼 보이지 않고 의도된 상태로 보여야 한다.
- 미지정 schedule card는 gray accent를 사용한다.
- 예약확정 card의 `접수 처리` action은 card background와 충분히 대비되는 solid button으로 표시한다.
- 오늘 운영 흐름에서 취소/노쇼는 주요 대기보다 낮은 시각적 우선순위를 가진다.
- 취소/노쇼는 선택한 운영일의 접힌 예외 그룹에 남고 활성 tab count에서는 제외한다.
- 노쇼 항목은 `노쇼`로 표시하며 취소 복구 action을 노출하지 않는다.
- 좌측 환자 카드 선택 강조와 스케줄 card 강조는 별개의 상태로 다룬다.
- Existing task drag/drop schedule editing remains deferred until appointment mutation behavior is scoped. New session-only task creation by clicking or dragging empty time ranges is in scope for the calendar creation UX.

## Secondary Flow 4: 예약 생성/변경/취소

1. 데스크 직원은 빈 시간대 또는 예약 생성 액션을 선택한다.
2. 환자/보호자, 예약 시간, 방문 목적, 담당 수의사, 메모를 입력한다.
3. 저장하면 예약확정 상태가 되고 생성된 예약을 자동 선택한 `예약 상세`가 열린다.
4. 미래 날짜 예약이면 캘린더는 생성된 예약 날짜로 이동해 선택된 예약 card를 보여준다.
5. 기존 예약 상세에서 시간, 담당 수의사, 방문 목적, 메모를 변경할 수 있다.
6. 예약 취소 시 취소 사유를 남긴다.
7. 취소된 예약은 운영 목록에서 낮은 우선순위로 유지되며 환자/보호자 이력에서 확인된다.

## Secondary Flow 5: 노쇼/지연/상태 관리

1. 예약 시간이 지났고 접수되지 않은 예약은 노쇼 후보가 된다.
2. MVP에서는 자동 확정이 아니라 데스크 직원의 수동 노쇼 처리를 기본으로 한다.
3. 노쇼 처리 액션은 예약확정 상태에서만 가능하다.
4. 노쇼 처리 후 예약은 노쇼 상태로 남고, 환자/보호자 이력에서 확인 가능해야 한다.

## Empty And Edge States

- 검색 결과 없음: 신규 환자 등록 또는 검색어 초기화로 이어진다.
- 오늘 예약 없음: 현장 접수와 예약 생성 액션을 우선 노출한다.
- 담당 수의사 없음: 미지정 상태로 접수 가능하지만 대기열에서 구분한다.
- 중복 접수 가능성: 같은 환자의 당일 active encounter가 있으면 확인한다.
- 중복 보호자 가능성: 같은 휴대전화 보호자가 있으면 새 보호자 생성은 차단한다.
- 전역 등록 진입 실패: command palette action이 reception 이동만 하고 dialog를 열지 않으면 regression으로 본다.
- 등록 저장 실패: draft를 보존하고 오류 메시지와 재시도 경로를 제공한다.
- 취소/노쇼 항목: 기본 운영 흐름을 방해하지 않되 이력 접근은 가능해야 한다.

## Verification Ideas

- 현장 접수 후 새 진료대기 row가 보인다.
- 예약확정 항목을 접수 처리하면 접수완료와 진료대기 상태가 반영된다.
- 담당 수의사 미지정 접수가 가능하고 목록에서 미지정으로 보인다.
- 접수/예약 검색은 보호자명, 환자명, 방문 목적을 찾는다.
- 전역 command palette의 `환자/보호자 등록` action은 어느 workspace module에서든 통합 등록 dialog를 연다.
- 등록 예외 케이스는 필수값, 중복, 권한/서버 실패, dirty draft 이탈 확인을 포함한다.
- 전역 command palette의 `신규 진료 접수` action은 어느 workspace module에서든 현장 접수 drawer를 열고, 생성 완료 toast의 `접수 확인하기` action으로 생성 encounter를 선택한 접수/예약 drawer 상태에 진입한다.
- 취소 또는 노쇼 항목은 접수 처리 액션을 노출하지 않는다.
