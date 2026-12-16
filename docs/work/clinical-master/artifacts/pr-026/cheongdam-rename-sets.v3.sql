-- CLINICAL-MASTER-PR-026 v3: append ' 조제 세트' to the 47 master dispensing set names and re-apply them in Cheongdam.
-- Owner request 2026-12-16 21:09 KST: the 조제 sets could not be told apart from other sets in the order modal.
-- Run with request.jwt.claims sub=00000000-0000-4000-8000-000000000001 (Cheongdam hospital_admin).
-- Default pr026.dry_run=on raises pr026_dry_run_ok and rolls back; set pr026.dry_run=off to apply.
-- Members are unchanged: each v3 set pins the same master order revisions as v2.
-- The release publisher requires at least one record, so the payload carries one member order
-- (imepitoin) rebuilt from its current snapshot; the script asserts that its revision does not move.
do $rename$
declare ws text:='workspace-clair-cheongdam'; rel2 uuid; rel3 uuid; r record; result jsonb; sets jsonb; n int:=0;
  set_id text; cur uuid; noop_key text:='cm.order.dispensing-v1-uk-vmd-a008340'; noop_rev int; recs jsonb; dry_run boolean:=coalesce(current_setting('pr026.dry_run',true),'on')<>'off';
begin
  select id into strict rel2 from master.master_releases where release_key='cm.release.dispensing-sets.2026-12-16.v2';
  select jsonb_agg(v.definition || jsonb_build_object('revision',3,
      'id',private.clair_b2_deterministic_uuid('pr026-set-v3',array[v.master_key])::text,
      'displayName',(v.definition->>'displayName')||' 조제 세트') order by v.master_key)
    into sets
  from master.dispensing_set_versions v where v.release_id=rel2 and v.definition->>'displayName' not like '%세트';
  if jsonb_array_length(sets)<>47 then raise exception 'pr026_v3_expected_47_set_defs:%',jsonb_array_length(sets); end if;
  select mr.current_revision, jsonb_build_array(v.snapshot - 'revision' - 'labOrderProfiles') into strict noop_rev, recs
  from master.master_records mr join master.master_record_versions v on v.master_record_id=mr.id and v.revision=mr.current_revision
  where mr.master_key=noop_key;
  result:=private.publish_clinical_master_release(jsonb_build_object('releaseKey','cm.release.dispensing-sets.2026-12-16.v3',
    'releaseNotes','CLINICAL-MASTER-PR-026 v3: 47 dispensing sets revision 3 append "조제 세트" to the display name so they can be told apart from lab and other sets. Members unchanged; the one order record is carried unchanged because a release needs a record. Demo data.',
    'adoptionScope','payload','publishedByLabel','CLiAR demo owner (PR-026)','records',recs,'dispensingSets',sets),null);
  rel3:=(result->>'releaseId')::uuid;
  if (result->>'dispensingSetCount')::int<>47 then raise exception 'pr026_v3_publish_counts:%',result; end if;
  if (select current_revision from master.master_records where master_key=noop_key)<>noop_rev then raise exception 'pr026_v3_noop_record_moved'; end if;
  -- v3 must pin exactly the members v2 pinned (no drug change).
  if exists(select 1 from master.dispensing_set_versions v3 join master.dispensing_set_versions v2
      on v2.master_key=v3.master_key and v2.release_id=rel2
      where v3.release_id=rel3 and v3.pinned_members<>v2.pinned_members) then raise exception 'pr026_v3_member_pins_changed'; end if;
  perform private.clair_adopt_master_release_to_workspace(ws,rel3);
  for r in select v.id, v.master_key from master.dispensing_set_versions v where v.release_id=rel3 order by v.master_key loop
    set_id:='dispensing-set:'||private.clair_b2_deterministic_uuid('dispensing-set',array[ws,r.master_key])::text;
    select current_revision_id into strict cur from public.order_sets where workspace_id=ws and id=set_id;
    result:=public.clair_apply_dispensing_set(ws,r.id,cur,private.clair_b2_deterministic_uuid('pr026-apply-v3',array[ws,r.master_key]));
    if result->'ok' is distinct from 'true'::jsonb then raise exception 'pr026_v3_apply_failed:%',r.master_key; end if;
    n:=n+1;
  end loop;
  if n<>47 then raise exception 'pr026_v3_expected_47_sets:%',n; end if;
  if (select count(*) from public.order_sets where workspace_id=ws and id like 'dispensing-set:%'
      and availability_status='active' and set_name like '% 조제 세트' and billing_name=set_name)<>47 then
    raise exception 'pr026_v3_names_not_applied'; end if;
  if dry_run then raise exception 'pr026_dry_run_ok rel3=% sets=% updates=%',rel3,n,
    (select jsonb_agg(jsonb_build_object('type',u.update_type,'status',u.status)) from public.workspace_master_updates u where u.workspace_id=ws and u.release_id=rel3); end if;
end $rename$;
