// CLINICAL-MASTER-PR-026 v5: replace demo/developer memo text in master dispensing orders.
// Owner decision 2026-12-18 (production review A, #1·#2): the 19 WP-03 orders carried the
// placeholder guardian note "합성 데모의 전달 메모 입력 예시 · 실제 투여 지시가 아님" and
// developer definitions as the compounding note; the 18 CD-01 orders carried
// "합성 데모 계수; 체중별 임상 처방값이 아님" as the compounding note. Replace them with short
// practical sentences that match each order's existing demo defaults (dose, frequency, days).
// Quantities stay demo fixtures, not prescribing guidance.
//
// The apply script reads each order's current master snapshot in the database, publishes
// revision+1 with only compoundNote/guardianNote changed (preset revision+1, content hash
// recomputed), republishes every dispensing set that pins one of these orders at revision+1
// (same definition, so set apply can pin the new order revisions), adopts the release in
// Cheongdam, accepts the source updates, re-applies those sets, then rewrites the old memo
// text in Cheongdam chart orders that already carry it.
// Default memo.dry_run=on raises memo_dry_run_ok and rolls back; set memo.dry_run=off to apply.
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const outputPath = "docs/work/clinical-master/artifacts/pr-026/cheongdam-memo-cleanup.v5.sql";
export const releaseKey = "cm.release.dispensing-memos.2026-12-18.v5";

const wp = key => `cm.order.dispensing-wp03.${key}`;
const cd = key => `cm.order.dispensing-cd01.${key}`;
const SPLIT_HALF = "반으로 나눠 0.5정씩 조제하세요.";
const SPLIT_QUARTER = "1/4정으로 나눠 조제하세요.";
const COUNT_TABLETS = "정제 수를 세어 일수와 맞춰 주세요.";
const COUNT_CAPSULES = "캡슐 수를 세어 일수와 맞춰 주세요.";

// [master key, compound note, guardian note (null = keep current)]
export const memoUpdates = [
  [wp("neurontin-100mg-capsule"), COUNT_CAPSULES, "하루 1회 1캡슐 먹이세요. 많이 졸려하거나 비틀거리면 연락 주세요."],
  [wp("omeprazole-10mg-delayed-capsule"), "장용 캡슐이라 열거나 갈지 마세요.", "하루 1회, 아침 밥 먹기 전에 먹이세요. 캡슐은 열지 마세요."],
  [wp("famotidine-20mg-tablet"), "쪼개지 않고 1정 단위로 조제하세요.", "하루 1회, 밥 먹기 전에 먹이세요."],
  [wp("ursodiol-300mg-capsule"), COUNT_CAPSULES, "하루 1회, 밥과 함께 먹이세요."],
  [wp("legalon-silymarin-140mg-capsule"), "캡슐은 열거나 나누지 마세요.", "하루 1회 1캡슐 먹이세요."],
  [wp("vetmedin-1-25mg-tablet"), SPLIT_HALF, "하루 2회, 밥 먹기 1시간 전에 반 정씩 먹이세요."],
  [wp("prilactone-next-10mg-tablet"), SPLIT_HALF, "하루 1회, 밥과 함께 반 정씩 먹이세요."],
  [wp("fortiflora-canine-1g-sachet"), "1포(1g) 단위로 조제하세요.", "하루 1회 1포를 사료 위에 뿌려 주세요."],
  [wp("oralade-advanced-gi-500ml"), "병째 주고 1회 5mL 계량법을 안내하세요.", "하루 2회 5mL씩 먹이세요. 개봉 후엔 냉장 보관하세요."],
  [wp("durvet-chlorhexidine-2-percent"), "외용 전용 라벨을 붙여 주세요.", "상처 주변을 닦을 때만 쓰고, 눈·입에 닿지 않게 해 주세요."],
  [wp("topcare-povidone-iodine-10-percent"), "외용 전용 라벨을 붙여 주세요. 눈에는 쓰지 않습니다.", "상처 부위에만 바르고, 눈에 들어가지 않게 해 주세요."],
  [wp("muricin-mupirocin-2-percent"), "튜브째 조제하세요.", "하루 2회 상처에 얇게 바르고, 핥지 않게 해 주세요."],
  [wp("silvadene-silver-sulfadiazine-1-percent"), "튜브째 조제하세요.", "하루 1회 상처에 얇게 바르고, 핥지 않게 해 주세요."],
  [wp("refresh-tears-cmc-0-5-percent"), "병에 개봉일을 적어 주세요.", "하루 2회, 한 방울씩 눈에 넣어 주세요."],
  [wp("caplin-ofloxacin-0-3-percent"), "병에 개봉일을 적어 주세요.", "하루 1회 한 방울씩 넣어 주세요. 다른 안약과는 5분 간격을 두세요."],
  [wp("optimmune-ciclosporin-0-2-percent"), "1회분은 약 0.5cm입니다.", "하루 2회, 눈에 약 0.5cm씩 짜 넣어 주세요."],
  [wp("epi-otic-za-ear-cleaner"), "병째 조제하세요.", "귀에 채운 뒤 귀 밑을 부드럽게 문지르고, 흘러나온 건 닦아 주세요."],
  [wp("humilac-jp-moisturizer-spray"), "병째 조제하세요.", "하루 1회 피부에 뿌려 주세요. 눈 주변은 피해 주세요."],
  [wp("cerenia-maropitant-10mg-ml-sc"), "원내 피하주사용입니다.", "병원에서 주사했습니다. 구토가 계속되면 연락 주세요."],
  [cd("amlodipine-5mg-tablet-dog"), SPLIT_QUARTER, null],
  [cd("clopidogrel-75mg-tablet"), SPLIT_QUARTER, null],
  [cd("mirtazapine-15mg-tablet-dog"), SPLIT_QUARTER, null],
  [cd("ondansetron-4mg-tablet"), SPLIT_HALF, null],
  [cd("prazosin-1mg-capsule"), SPLIT_HALF, null],
  [cd("sucralfate-1g-tablet"), SPLIT_HALF, null],
  [cd("tramadol-50mg-tablet"), SPLIT_HALF, null],
  [cd("trazodone-50mg-tablet"), SPLIT_HALF, null],
  [cd("theophylline-100mg-sr-tablet"), "서방정이라 반으로만 나누고 부수지 마세요.", null],
  [cd("fortekor-5mg-tablet-dog"), COUNT_TABLETS, null],
  [cd("metacam-1mg-chewable-dog"), COUNT_TABLETS, null],
  [cd("oclacitinib-5-4mg-tablet"), COUNT_TABLETS, null],
  [cd("milbemax-small-dog-tablet"), "1정만 조제합니다.", null],
  [cd("spherical-carbon-200mg-capsule"), COUNT_CAPSULES, null],
  [cd("fortiflora-feline-1g-sachet"), "1포(1g) 단위로 조제하세요.", null],
  [cd("chlorhexidine-0-12-oral-gel"), "튜브째 조제하세요.", null],
  [cd("profender-cat-spot-on-0-7ml"), "피펫째 조제하세요.", null],
  [cd("insulin-glargine-100iu-10ml"), "냉장 상태로 주고 인슐린 주사기를 함께 챙겨 주세요.", null],
];

// Old texts that must not survive anywhere in Cheongdam's catalog or chart orders.
export const oldGuardianNote = "합성 데모의 전달 메모 입력 예시 · 실제 투여 지시가 아님";
export const oldCd01CompoundNote = "합성 데모 계수; 체중별 임상 처방값이 아님";

export function buildApplySql(workspaceId = "workspace-clair-cheongdam") {
  if (memoUpdates.length !== 37 || new Set(memoUpdates.map(([key]) => key)).size !== 37) throw new Error("memo_update_count");
  const q = value => (value === null ? "null" : `'${String(value).replaceAll("'", "''")}'`);
  const rows = memoUpdates.map(([key, compound, guardian]) => `(${q(key)},${q(compound)},${q(guardian)})`).join(",\n    ");
  return `-- CLINICAL-MASTER-PR-026 v5 (memo cleanup). Generated by scripts/generate-pr026-v5-memo-cleanup.mjs; do not edit by hand.
-- Publishes ${releaseKey}: 37 dispensing orders at revision+1 (compoundNote/guardianNote only) and every
-- dispensing set that pins one of them at revision+1 (same definition). Adopts it in Cheongdam, accepts the
-- source updates, re-applies those sets, and rewrites the old memo text in Cheongdam chart orders.
-- Runs as Cheongdam hospital_admin 00000000-0000-4000-8000-000000000001 (set inside the block).
-- Default memo.dry_run=on raises memo_dry_run_ok and rolls back; set memo.dry_run=off to apply.
do $v5$
declare ws text:=${q(workspaceId)}; rel uuid; r record; result jsonb; n int:=0; recs jsonb; sets jsonb; set_id text; cur uuid; cnt int; old_compounds text[];
  old_guardian_text text:=${q(oldGuardianNote)}; old_cd01 text:=${q(oldCd01CompoundNote)};
  dry_run boolean:=coalesce(current_setting('memo.dry_run',true),'on')<>'off';
  log text:='';
begin
  perform set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000001","role":"authenticated"}',true);
  if exists(select 1 from master.master_releases where release_key=${q(releaseKey)}) then raise exception 'memo_v5_release_exists'; end if;
  create temp table memo_v5(master_key text primary key, compound_note text not null, guardian_note text, old_compound text, old_guardian text) on commit drop;
  insert into memo_v5(master_key, compound_note, guardian_note) values
    ${rows};
  update memo_v5 m set old_compound=v.snapshot#>>'{detail,executionPreset,defaultDetailInputs,compoundNote}',
      old_guardian=v.snapshot#>>'{detail,executionPreset,defaultDetailInputs,guardianNote}'
    from master.master_records mr join master.master_record_versions v on v.master_record_id=mr.id and v.revision=mr.current_revision
    where mr.master_key=m.master_key;
  if exists(select 1 from memo_v5 where old_compound is null or (guardian_note is not null and old_guardian is distinct from old_guardian_text))
    then raise exception 'memo_v5_unexpected_current_text'; end if;
  select array_agg(distinct '%'||old_compound||'%') into old_compounds from memo_v5;
  -- 1. Order records: current snapshot, only the two notes change.
  select jsonb_agg(((s.snap - 'revision' - 'labOrderProfiles') #- '{detail,executionPreset}')
      || jsonb_build_object('detail',(s.snap->'detail') || jsonb_build_object('executionPreset',
        jsonb_set(s.p1,'{contentSha256}',to_jsonb(private.clinical_master_sha256(private.clair_order_execution_preset_hash_content(s.p1))))))
      order by s.key)
    into recs
  from (select mr.master_key key, v.snapshot snap,
          jsonb_set(jsonb_set(v.snapshot#>'{detail,executionPreset}','{presetRevision}',
              to_jsonb(((v.snapshot#>>'{detail,executionPreset,presetRevision}')::int)+1)),
            '{defaultDetailInputs}', (v.snapshot#>'{detail,executionPreset,defaultDetailInputs}')
              || jsonb_build_object('compoundNote',m.compound_note)
              || case when m.guardian_note is null then '{}'::jsonb else jsonb_build_object('guardianNote',m.guardian_note) end) p1
        from memo_v5 m join master.master_records mr on mr.master_key=m.master_key
        join master.master_record_versions v on v.master_record_id=mr.id and v.revision=mr.current_revision) s;
  if coalesce(jsonb_array_length(recs),0)<>37 then raise exception 'memo_v5_expected_37_records:%',coalesce(jsonb_array_length(recs),0); end if;
  -- 2. Sets that pin any of these orders: latest definition at revision+1.
  select jsonb_agg(l.definition || jsonb_build_object('revision',l.revision+1,
      'id',private.clair_b2_deterministic_uuid('pr026-set-v5',array[l.master_key])::text) order by l.master_key)
    into sets
  from (select distinct on (master_key) * from master.dispensing_set_versions order by master_key, revision desc) l
  where exists(select 1 from jsonb_array_elements(l.pinned_members) pm join memo_v5 m on m.master_key=pm->>'memberKey');
  result:=private.publish_clinical_master_release(jsonb_build_object('releaseKey',${q(releaseKey)},
    'releaseNotes','CLINICAL-MASTER-PR-026 v5: practical compounding and guardian notes for 37 dispensing orders (replacing demo placeholder and developer definition text, owner decision 2026-12-18); dispensing sets that pin them republished at revision+1 with unchanged definitions. Demo data.',
    'adoptionScope','payload','publishedByLabel','CLiAR demo owner (PR-026)','records',recs,'dispensingSets',sets),null);
  rel:=(result->>'releaseId')::uuid;
  if (result->>'recordCount')::int<>37 or (result->>'dispensingSetCount')::int<>jsonb_array_length(sets) then raise exception 'memo_v5_publish_counts:%',result; end if;
  -- 3. Adopt in Cheongdam and accept the source updates.
  perform private.clair_adopt_master_release_to_workspace(ws,rel);
  n:=0;
  for r in select u.id, c.catalog_revision from public.workspace_master_updates u
    join public.order_catalog_items c on c.workspace_id=u.workspace_id and c.id=u.order_catalog_item_id
    where u.workspace_id=ws and u.release_id=rel and u.status='pending' order by u.id loop
    perform public.clair_resolve_workspace_master_update(ws,r.id,r.catalog_revision,'accept_source'); n:=n+1;
  end loop;
  log:=log||' accepted='||n;
  if exists(select 1 from memo_v5 m join master.master_records mr on mr.master_key=m.master_key
      left join public.order_catalog_items c on c.workspace_id=ws and c.source_master_record_id=mr.id
      where c.id is null or c.source_master_revision<>mr.current_revision
        or c.default_detail_inputs->>'compoundNote' is distinct from m.compound_note
        or (m.guardian_note is not null and c.default_detail_inputs->>'guardianNote' is distinct from m.guardian_note))
    then raise exception 'memo_v5_catalog_not_updated'; end if;
  -- 4. Re-apply the republished sets.
  n:=0;
  for r in select v.id, v.master_key from master.dispensing_set_versions v where v.release_id=rel order by v.master_key loop
    set_id:='dispensing-set:'||private.clair_b2_deterministic_uuid('dispensing-set',array[ws,r.master_key])::text;
    select current_revision_id into strict cur from public.order_sets where workspace_id=ws and id=set_id;
    result:=public.clair_apply_dispensing_set(ws,r.id,cur,private.clair_b2_deterministic_uuid('pr026-apply-v5',array[ws,r.master_key]));
    if result->'ok' is distinct from 'true'::jsonb then raise exception 'memo_v5_apply_failed:%:%',r.master_key,result; end if;
    n:=n+1;
  end loop;
  if n<>jsonb_array_length(sets) then raise exception 'memo_v5_expected_sets:%/%',n,jsonb_array_length(sets); end if;
  if exists(select 1 from public.order_sets s where s.workspace_id=ws and s.id like 'dispensing-set:%' and s.availability_status<>'active'
      and s.id in (select 'dispensing-set:'||private.clair_b2_deterministic_uuid('dispensing-set',array[ws,v.master_key])::text
        from master.dispensing_set_versions v where v.release_id=rel)) then raise exception 'memo_v5_set_inactive'; end if;
  if exists(select 1 from public.order_catalog_items c where c.workspace_id=ws and c.archived_at is null
      and (c.default_detail_inputs::text like '%'||old_guardian_text||'%' or c.default_detail_inputs::text like '%'||old_cd01||'%'))
    then raise exception 'memo_v5_old_text_left_in_catalog'; end if;
  -- 5. Chart orders already carrying the old text. Only what the chart and the
  --    dispensing instruction read now: orders.detail_inputs, open task plans
  --    (order_tasks.effective_snapshot) and queue copies (work item source_snapshot).
  --    History stays as recorded: confirmed_snapshot (DB-immutable), applied_snapshot
  --    (hash-pinned lineage), order events, instruction snapshots, preset lineage cells.
  --    A note is replaced only while it still equals the old master text, so memos a
  --    clinician edited stay. Claims are cleared so no change notification is sent.
  perform set_config('request.jwt.claims','',true);
  create function pg_temp.memo_v5_rewrite(doc jsonb, ctx text) returns jsonb language plpgsql as $f$
  declare k text; v jsonb; out jsonb; m record; item_key text;
  begin
    if jsonb_typeof(doc)='array' then
      select coalesce(jsonb_agg(pg_temp.memo_v5_rewrite(e,ctx) order by i),'[]') into out from jsonb_array_elements(doc) with ordinality x(e,i);
      return out;
    elsif jsonb_typeof(doc)<>'object' then return doc; end if;
    item_key:=coalesce(substring(doc->>'workspaceCatalogItemId' from '(cm\\.order\\.dispensing-(?:wp03|cd01)\\..+)$'),ctx);
    out:='{}';
    for k,v in select * from jsonb_each(doc) loop
      if k in ('executionPresetLineage','executionSourceBaseline','defaultDetailInputPolicies') then out:=out||jsonb_build_object(k,v); continue; end if;
      if k in ('detailInputs','defaultDetailInputs') and jsonb_typeof(v)='object' and item_key is not null then
        select * into m from memo_v5 where master_key=item_key;
        if found then
          if v->>'compoundNote'=m.old_compound then v:=v||jsonb_build_object('compoundNote',m.compound_note); end if;
          if m.guardian_note is not null and v->>'guardianNote'=m.old_guardian then v:=v||jsonb_build_object('guardianNote',m.guardian_note); end if;
        end if;
      end if;
      out:=out||jsonb_build_object(k,pg_temp.memo_v5_rewrite(v,item_key));
    end loop;
    return out;
  end $f$;
  n:=0;
  for r in select o.id, o.detail_inputs, substring(o.workspace_catalog_item_id from '(cm\\.order\\.dispensing-(?:wp03|cd01)\\..+)$') k
      from public.orders o where o.workspace_id=ws
        and (o.detail_inputs::text like '%'||old_guardian_text||'%' or o.detail_inputs::text like any(old_compounds)) loop
    update public.orders set detail_inputs=pg_temp.memo_v5_rewrite(jsonb_build_object('detailInputs',r.detail_inputs),r.k)->'detailInputs'
      where workspace_id=ws and id=r.id and detail_inputs is distinct from pg_temp.memo_v5_rewrite(jsonb_build_object('detailInputs',r.detail_inputs),r.k)->'detailInputs';
    get diagnostics cnt=row_count; n:=n+cnt;
  end loop;
  log:=log||' orders='||n;
  update public.order_tasks t set effective_snapshot=pg_temp.memo_v5_rewrite(t.effective_snapshot,null)
    where t.workspace_id=ws and t.status not in ('complete','returned','cancelled')
      and (t.effective_snapshot::text like '%'||old_guardian_text||'%' or t.effective_snapshot::text like any(old_compounds))
      and t.effective_snapshot is distinct from pg_temp.memo_v5_rewrite(t.effective_snapshot,null);
  get diagnostics n=row_count; log:=log||' tasks='||n;
  update public.order_fulfillment_work_items w set source_snapshot=pg_temp.memo_v5_rewrite(w.source_snapshot,null)
    where w.workspace_id=ws
      and (w.source_snapshot::text like '%'||old_guardian_text||'%' or w.source_snapshot::text like any(old_compounds))
      and w.source_snapshot is distinct from pg_temp.memo_v5_rewrite(w.source_snapshot,null);
  get diagnostics n=row_count; log:=log||' workitems='||n;
  select count(*) into n from public.orders o where o.workspace_id=ws
    and (o.detail_inputs::text like '%'||old_guardian_text||'%' or o.detail_inputs::text like any(old_compounds));
  if n>0 then raise exception 'memo_v5_old_text_left_in_orders:%',n; end if;
  select count(*) into n from public.order_tasks t where t.workspace_id=ws and t.status not in ('complete','returned','cancelled')
    and (pg_temp.memo_v5_rewrite(t.effective_snapshot,null) is distinct from t.effective_snapshot);
  if n>0 then raise exception 'memo_v5_old_text_left_in_tasks:%',n; end if;
  select count(*) into n from public.notification_events where created_at > now() - interval '1 second';
  log:=log||' notifications_in_txn='||n;
  if dry_run then raise exception 'memo_dry_run_ok rel=% sets=% %',rel,jsonb_array_length(sets),log; end if;
  raise notice 'memo_v5 applied rel=% sets=% %',rel,jsonb_array_length(sets),log;
end $v5$;
`;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  writeFileSync(resolve(root, outputPath), buildApplySql());
  console.log(JSON.stringify({ outputPath, orders: memoUpdates.length }));
}
