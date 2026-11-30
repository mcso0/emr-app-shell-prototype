\set ON_ERROR_STOP on
-- CHART-PR-043 stage 2B: reopen rights are read in this workspace only, a
-- caller still needs chart:update and an active membership, and an `amended`
-- chart reopens like a `signed` one.
-- Run through scripts/test-chart-lifecycle-local.mjs with synthetic rows only.
begin;
set local statement_timeout = '30s';
set local lock_timeout = '3s';

-- The encounter's completion fields, read as the session owner. It replaces
-- public.clair_get_chart_completion, which stage 4 drops.
create function pg_temp.encounter_completion(p_workspace_id text, p_encounter_id uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select pg_catalog.jsonb_build_object('status', e.status, 'chartCompletedAt', e.chart_completed_at,
    'chartCompletedByUserId', e.chart_completed_by_user_id::text)
  from public.encounters e where e.workspace_id = p_workspace_id and e.id = p_encounter_id
$$;

-- In workspace-clair-cheongdam:
--   ...0003 주치의 and 진료의 of the charts
--   ...0010 a plain vet here; in clair-demo a permission-role admin, a legacy hospital_admin and 병원장
--   ...0002 permission role `admin`, whose role has no chart:update
--   ...0006 진료의 of chart 2, with an inactive membership
update public.workspace_permission_roles role
set permissions = case when role.role_key = 'general'
  then '{"allowed":["reception:view","chart:view","chart:update"]}'::jsonb
  else '{"allowed":["reception:view","chart:view"]}'::jsonb end
where role.workspace_id = 'workspace-clair-cheongdam' and role.role_key in ('general', 'admin');
-- A membership status changes only through its RPC; the fixture sets that RPC's marker.
select set_config('clair.membership_status_rpc', 'on', true);
update public.user_memberships set status = 'inactive'
where workspace_id = 'workspace-clair-cheongdam' and user_id = '49110000-0000-4000-8000-000000000006';
select set_config('clair.membership_status_rpc', '', true);

insert into public.user_memberships(id, workspace_id, user_id, roles, status)
values ('96430000-0000-4000-8000-0000000000e1', 'clair-demo', '49110000-0000-4000-8000-000000000010',
  array['hospital_admin'], 'active');
insert into public.workspace_membership_permission_role_assignments(membership_id, workspace_id, permission_role_id, owner_source)
select '96430000-0000-4000-8000-0000000000e1', 'clair-demo', role.id, 'explicit'
from public.workspace_permission_roles role
where role.workspace_id = 'clair-demo' and role.role_key = 'admin'
on conflict (membership_id) do update set permission_role_id = excluded.permission_role_id;
insert into public.workspace_membership_job_position_assignments(membership_id, workspace_id, job_position_id)
select '96430000-0000-4000-8000-0000000000e1', 'clair-demo', position.id
from public.workspace_job_positions position
where position.workspace_id = 'clair-demo' and position.position_key = 'hospital_director'
on conflict (membership_id) do update set job_position_id = excluded.job_position_id;

insert into public.patients(id, workspace_id, patient_no, name, species, sex)
values ('96430000-0000-4000-8000-00000000000e', 'workspace-clair-cheongdam',
  'LIFECYCLE-043-N', 'Synthetic lifecycle reopen guards patient', 'dog', 'unknown');
insert into public.encounters(id, workspace_id, patient_id, primary_veterinarian_id, encounter_no,
  reception_type, status, checked_in_at, started_at, chart_completed_at)
values ('96430000-0000-4000-8000-0000000001c1', 'workspace-clair-cheongdam',
  '96430000-0000-4000-8000-00000000000e', '49110000-0000-4000-8000-000000000003',
  'LIFECYCLE-043-N1', 'walk_in', 'in_consultation', now(), now(), now());
insert into public.waiting_queue_entries(id, workspace_id, encounter_id, queue_type, status, entered_at, called_at, finished_at)
values ('96430000-0000-4000-8000-0000000002a1', 'workspace-clair-cheongdam',
  '96430000-0000-4000-8000-0000000001c1', 'consultation', 'done', now(), now(), now());
-- 1 amended (completed, then edited through the old amendment path)   2 signed, written by ...0006
insert into public.soap_notes(id, workspace_id, encounter_id, author_user_id, status, signed_at)
values
  ('96430000-0000-4000-8000-0000000005c1', 'workspace-clair-cheongdam', '96430000-0000-4000-8000-0000000001c1',
    '49110000-0000-4000-8000-000000000003', 'amended', now()),
  ('96430000-0000-4000-8000-0000000005c2', 'workspace-clair-cheongdam', '96430000-0000-4000-8000-0000000001c1',
    '49110000-0000-4000-8000-000000000006', 'signed', now());

-- The guard-level refusals check the caller before the chart is read, so the
-- fixture hands the test each chart's updated_at.
create temporary table lifecycle_chart_versions on commit drop as
select id, updated_at from public.soap_notes where encounter_id = '96430000-0000-4000-8000-0000000001c1';
grant select on lifecycle_chart_versions to authenticated;

set local role authenticated;
select set_config('request.jwt.claim.role', 'authenticated', true);
do $test$
declare
  w text := 'workspace-clair-cheongdam';
  e uuid := '96430000-0000-4000-8000-0000000001c1';
  amended_chart uuid := '96430000-0000-4000-8000-0000000005c1';
  signed_chart uuid := '96430000-0000-4000-8000-0000000005c2';
  reopened jsonb;
  observed text;
  attempt record;
begin
  for attempt in select * from (values
    -- admin, legacy hospital_admin and 병원장 in ANOTHER workspace; a plain vet here
    ('49110000-0000-4000-8000-000000000010', signed_chart, '42501:chart_reopen_not_allowed'),
    -- permission role admin without chart:update
    ('49110000-0000-4000-8000-000000000002', signed_chart, '42501:permission_missing'),
    -- 진료의 of the chart, but the membership is inactive
    ('49110000-0000-4000-8000-000000000006', signed_chart, '42501:workspace_membership_missing'),
    -- no session
    ('', signed_chart, '42501:unauthenticated')
  ) v(actor, chart_id, expected_error)
  loop
    perform set_config('request.jwt.claim.sub', attempt.actor, true);
    observed := null;
    begin perform public.clair_reopen_encounter_chart(w, attempt.actor, e, attempt.chart_id, 'Synthetic reason',
      (select updated_at from lifecycle_chart_versions where id = attempt.chart_id));
    exception when others then observed := sqlstate || ':' || sqlerrm; end;
    if observed is distinct from attempt.expected_error then
      raise exception 'reopen_as_%: %', coalesce(nullif(right(attempt.actor, 2), ''), 'anonymous'), coalesce(observed, 'accepted');
    end if;
  end loop;

  -- The same user's rights in the other workspace are real there.
  perform set_config('request.jwt.claim.sub', '49110000-0000-4000-8000-000000000010', true);
  if not private.clair_is_workspace_admin('clair-demo') or private.clair_is_workspace_admin(w) then
    raise exception 'other_workspace_fixture_wrong';
  end if;

  -- An amended chart reopens like a signed one; the revision keeps it as amended.
  perform set_config('request.jwt.claim.sub', '49110000-0000-4000-8000-000000000003', true);
  reopened := public.clair_reopen_encounter_chart(w, '49110000-0000-4000-8000-000000000003', e, amended_chart,
    'Synthetic reopen of an amended chart', (select updated_at from lifecycle_chart_versions where id = amended_chart));
  if reopened->>'status' <> 'autosaved' or reopened ? 'signedAt' then raise exception 'amended_reopen_result: %', reopened; end if;
  if pg_temp.encounter_completion(w, e)->>'chartCompletedAt' is not null then
    raise exception 'amended_reopen_not_projected';
  end if;
  if public.clair_list_chart_revisions(w, e, amended_chart)#>>'{0,snapshot,status}' <> 'amended'
    or public.clair_list_chart_revisions(w, e, amended_chart)#>>'{0,kind}' <> 'reopen' then
    raise exception 'amended_reopen_revision: %', public.clair_list_chart_revisions(w, e, amended_chart);
  end if;
end;
$test$;
reset role;

do $assert$
begin
  -- The refused callers changed nothing.
  if (select status from public.soap_notes where id = '96430000-0000-4000-8000-0000000005c2') <> 'signed'
    or exists (select 1 from public.soap_note_revisions where soap_note_id = '96430000-0000-4000-8000-0000000005c2') then
    raise exception 'refused_reopen_changed_chart';
  end if;
  if (select count(*) from public.soap_note_revisions where soap_note_id = '96430000-0000-4000-8000-0000000005c1') <> 1 then
    raise exception 'amended_reopen_revision_count';
  end if;
end;
$assert$;

select 'PASS chart_lifecycle_2b_reopen_guards_contract' as result;
rollback;
