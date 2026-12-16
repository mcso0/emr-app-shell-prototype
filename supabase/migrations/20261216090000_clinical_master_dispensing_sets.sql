-- Immutable master dispensing set versions (CLINICAL-MASTER-PR-026).
-- A master dispensing set is a flat bundle of existing master dispensing orders,
-- referenced by master key and pinned to the order revision current at publish
-- time. Applying a version to a workspace compiles a workspace order set whose
-- atomic children are that workspace's adopted catalog rows for the same master
-- orders. Nothing is copied: drug content stays on the individual orders.
-- Mirrors 20260906120152_clinical_master_lab_compositions.sql.
set lock_timeout='5s';
set statement_timeout='120s';

create table master.dispensing_set_versions (
  id uuid primary key, master_key text not null, revision integer not null check(revision>0),
  release_id uuid not null references master.master_releases(id), definition jsonb not null,
  pinned_members jsonb not null, definition_sha256 text not null,
  created_at timestamptz not null default now(), unique(master_key,revision),
  check(definition_sha256=private.clinical_master_sha256(jsonb_build_object('definition',definition,'pinnedMembers',pinned_members)))
);
create table master.dispensing_set_release_payloads (
  release_id uuid primary key references master.master_releases(id), payload jsonb not null,
  payload_sha256 text not null, check(payload_sha256=private.clinical_master_sha256(payload))
);
revoke all on master.dispensing_set_versions,master.dispensing_set_release_payloads from public,anon,authenticated,service_role;
create trigger dispensing_set_versions_immutable before update or delete on master.dispensing_set_versions
  for each row execute function private.clair_guard_lab_profile_history();
create trigger dispensing_set_release_payloads_immutable before update or delete on master.dispensing_set_release_payloads
  for each row execute function private.clair_guard_lab_profile_history();

-- Node contract (schemaVersion 1):
-- {schemaVersion, id, masterKey, revision, displayName, group, targetSpecies, members:[{memberKey, defaultIncluded}]}
create function private.clair_validate_dispensing_set_graph(p_graph jsonb) returns void
language plpgsql immutable set search_path=pg_catalog as $f$
declare node jsonb;
begin
  if jsonb_typeof(p_graph) is distinct from 'array' or jsonb_array_length(p_graph) not between 1 and 200 then raise exception 'invalid_dispensing_set_graph'; end if;
  if exists(select 1 from jsonb_array_elements(p_graph) n group by n->>'masterKey' having count(*)>1)
    or exists(select 1 from jsonb_array_elements(p_graph) n group by n->>'id' having count(*)>1) then raise exception 'invalid_dispensing_set_graph'; end if;
  for node in select value from jsonb_array_elements(p_graph) loop
    if jsonb_typeof(node) is distinct from 'object' or (select count(*) from jsonb_object_keys(node))<>8
      or not node ?& array['schemaVersion','id','masterKey','revision','displayName','group','targetSpecies','members']
      or node->'schemaVersion' is distinct from '1'::jsonb or jsonb_typeof(node->'revision') is distinct from 'number' or node->>'revision' !~ '^[1-9][0-9]*$'
      or exists(select 1 from jsonb_each(node) kv where kv.key in ('id','masterKey','displayName','group') and (jsonb_typeof(kv.value)<>'string' or length(btrim(kv.value#>>'{}')) not between 1 and 300))
      or node->>'masterKey' !~ '^cm\.set\.dispensing\.[a-z0-9-]+$'
      or jsonb_typeof(node->'targetSpecies') is distinct from 'array' or jsonb_array_length(node->'targetSpecies') not between 1 and 2
      or exists(select 1 from jsonb_array_elements(node->'targetSpecies') species where species not in ('"dog"'::jsonb,'"cat"'::jsonb))
      or exists(select 1 from jsonb_array_elements(node->'targetSpecies') species group by species having count(*)>1)
      or jsonb_typeof(node->'members') is distinct from 'array' or jsonb_array_length(node->'members') not between 1 and 30
      or exists(select 1 from jsonb_array_elements(node->'members') member where jsonb_typeof(member)<>'object'
        or (select count(*) from jsonb_object_keys(member))<>2 or not member ?& array['memberKey','defaultIncluded']
        or jsonb_typeof(member->'memberKey')<>'string' or length(btrim(member->>'memberKey')) not between 1 and 200
        or jsonb_typeof(member->'defaultIncluded')<>'boolean')
      or exists(select 1 from jsonb_array_elements(node->'members') member group by member->>'memberKey' having count(*)>1)
      or not exists(select 1 from jsonb_array_elements(node->'members') member where (member->>'defaultIncluded')::boolean) then
      raise exception 'invalid_dispensing_set_graph';
    end if;
    perform (node->>'id')::uuid;
  end loop;
end $f$;
revoke all on function private.clair_validate_dispensing_set_graph(jsonb) from public,anon,authenticated,service_role;

alter function private.publish_clinical_master_release(jsonb,uuid) rename to publish_clinical_master_release_before_dispensing_sets;
revoke all on function private.publish_clinical_master_release_before_dispensing_sets(jsonb,uuid) from public,anon,authenticated,service_role;
create function private.publish_clinical_master_release(p_payload jsonb,p_actor_user_id uuid default null) returns jsonb
language plpgsql security definer set search_path=pg_catalog,public,private,master as $f$
declare graph jsonb:=p_payload->'dispensingSets'; node jsonb; member jsonb; pinned jsonb; source master.master_records;
  result jsonb; released uuid; prior_release uuid; prior_hash text; existing master.dispensing_set_versions; hash text;
begin
  if not p_payload ? 'dispensingSets' then return private.publish_clinical_master_release_before_dispensing_sets(p_payload,p_actor_user_id); end if;
  perform private.clair_validate_dispensing_set_graph(graph);
  select id into prior_release from master.master_releases where release_key=p_payload->>'releaseKey';
  -- Records in the same payload (new orders, renamed orders) are published first so sets can pin them.
  result:=private.publish_clinical_master_release_before_dispensing_sets(p_payload-'dispensingSets',p_actor_user_id);
  released:=(result->>'releaseId')::uuid;
  select payload_sha256 into prior_hash from master.dispensing_set_release_payloads where release_id=released;
  if found then
    if prior_hash<>private.clinical_master_sha256(graph) then raise exception 'dispensing_set_release_retry_conflict'; end if;
    return result||jsonb_build_object('dispensingSetCount',jsonb_array_length(graph));
  end if;
  if prior_release is not null then raise exception 'dispensing_set_release_late_attachment'; end if;
  for node in select value from jsonb_array_elements(graph) loop
    pinned:='[]';
    for member in select value from jsonb_array_elements(node->'members') loop
      select m.* into source from master.master_records m
        join master.orders o on o.master_record_id=m.id
        join master.classification_paths cp on cp.id=o.classification_path_id and cp.path_key='cm.path.dispensing'
        where m.master_key=member->>'memberKey' and m.record_type='order' and m.lifecycle_status='published';
      if not found then raise exception 'dispensing_set_member_order_missing: %',member->>'memberKey'; end if;
      pinned:=pinned||jsonb_build_array(member||jsonb_build_object('sourceMasterOrderRecordId',source.id,'sourceMasterOrderRevision',source.current_revision));
    end loop;
    hash:=private.clinical_master_sha256(jsonb_build_object('definition',node,'pinnedMembers',pinned));
    select * into existing from master.dispensing_set_versions where master_key=node->>'masterKey' and revision=(node->>'revision')::integer;
    if found then
      if existing.id<>(node->>'id')::uuid or existing.definition_sha256<>hash then raise exception 'dispensing_set_version_conflict'; end if;
    else insert into master.dispensing_set_versions(id,master_key,revision,release_id,definition,pinned_members,definition_sha256)
      values((node->>'id')::uuid,node->>'masterKey',(node->>'revision')::integer,released,node,pinned,hash); end if;
  end loop;
  insert into master.dispensing_set_release_payloads values(released,graph,private.clinical_master_sha256(graph));
  return result||jsonb_build_object('dispensingSetCount',jsonb_array_length(graph));
end $f$;
revoke all on function private.publish_clinical_master_release(jsonb,uuid) from public,anon,authenticated,service_role;

create table public.workspace_dispensing_set_revisions (
  workspace_id text not null references public.workspaces(id), set_version_id uuid not null references master.dispensing_set_versions(id),
  order_set_id text not null, order_set_revision_id uuid not null, compiled_members jsonb not null,
  actor_user_id uuid not null references public.users(id), created_at timestamptz not null default now(),
  primary key(workspace_id,order_set_revision_id), foreign key(workspace_id,order_set_revision_id) references public.order_set_revisions(workspace_id,id)
);
create table public.workspace_dispensing_set_apply_requests (
  workspace_id text not null references public.workspaces(id), request_id uuid not null, actor_user_id uuid not null references public.users(id),
  payload_sha256 text not null, outcome jsonb not null, created_at timestamptz not null default now(), primary key(workspace_id,request_id)
);
alter table public.workspace_dispensing_set_revisions enable row level security;
alter table public.workspace_dispensing_set_apply_requests enable row level security;
revoke all on public.workspace_dispensing_set_revisions,public.workspace_dispensing_set_apply_requests from public,anon,authenticated,service_role;
create trigger workspace_dispensing_set_revisions_immutable before update or delete on public.workspace_dispensing_set_revisions
  for each row execute function private.clair_guard_lab_profile_history();
create trigger workspace_dispensing_set_apply_requests_immutable before update or delete on public.workspace_dispensing_set_apply_requests
  for each row execute function private.clair_guard_lab_profile_history();

-- Workspace apply: one call per set version. Every member must already be an
-- active catalog row adopted from the pinned master order revision; a stale or
-- inactive member fails the whole call instead of silently dropping a drug.
create function public.clair_apply_dispensing_set(p_workspace_id text,p_version_id uuid,p_expected_set_revision_id uuid,p_request_id uuid) returns jsonb
language plpgsql security definer set search_path=pg_catalog,public,private,master as $f$
declare version master.dispensing_set_versions; member jsonb; catalog public.order_catalog_items;
  items jsonb:='[]'; compiled jsonb:='[]'; definition jsonb; result jsonb; prior public.workspace_dispensing_set_apply_requests;
  hash text; set_id text; current_set public.order_sets; ordinal integer:=0; revision_id uuid;
begin
  if auth.uid() is null or not private.clair_is_active_workspace_member(p_workspace_id) then raise exception 'workspace_membership_missing' using errcode='42501'; end if;
  if not private.clair_current_user_has_workspace_permission(p_workspace_id,'service_catalog:manage') then raise exception 'permission_missing' using errcode='42501'; end if;
  if p_version_id is null or p_request_id is null then raise exception 'invalid_dispensing_set_request'; end if;
  hash:=private.clinical_master_sha256(jsonb_build_object('versionId',p_version_id,'expectedRevision',p_expected_set_revision_id));
  perform pg_advisory_xact_lock(hashtextextended('clinical_master_workspace_adoption:'||p_workspace_id,0));
  select * into prior from public.workspace_dispensing_set_apply_requests where workspace_id=p_workspace_id and request_id=p_request_id;
  if found then
    if prior.actor_user_id<>auth.uid() or prior.payload_sha256<>hash then raise exception 'dispensing_set_request_conflict'; end if;
    return prior.outcome;
  end if;
  select * into version from master.dispensing_set_versions where id=p_version_id;
  if not found then raise exception 'dispensing_set_version_missing'; end if;
  set_id:='dispensing-set:'||private.clair_b2_deterministic_uuid('dispensing-set',array[p_workspace_id,version.master_key])::text;
  select * into current_set from public.order_sets where workspace_id=p_workspace_id and id=set_id for update;
  if current_set.current_revision_id is distinct from p_expected_set_revision_id then raise exception 'dispensing_set_revision_conflict'; end if;
  if current_set.id is not null and not exists(select 1 from public.workspace_dispensing_set_revisions r where r.workspace_id=p_workspace_id
    and r.order_set_revision_id=current_set.current_revision_id) then raise exception 'dispensing_set_local_override_requires_explicit_reconciliation'; end if;
  for member in select value from jsonb_array_elements(version.pinned_members) loop
    select * into catalog from public.order_catalog_items where workspace_id=p_workspace_id and source_master_record_id=(member->>'sourceMasterOrderRecordId')::uuid for share;
    if not found or catalog.availability_status<>'active' or catalog.source_master_revision<>(member->>'sourceMasterOrderRevision')::integer then
      raise exception 'dispensing_set_catalog_pin_stale: %',member->>'memberKey'; end if;
    ordinal:=ordinal+1;
    items:=items||jsonb_build_array(jsonb_build_object('childKind','atomic','childOrderCatalogItemId',catalog.id,'childOrderCatalogRevision',catalog.catalog_revision,
      'childOrderSetId',null,'childSetRevisionId',null,'sortOrder',ordinal,'defaultSelected',(member->>'defaultIncluded')::boolean,
      'billingReflectionDefault',catalog.billing_eligible and catalog.billing_reflection_enabled,'defaultQuantity',1,'quantitySource','fixed_one'));
    compiled:=compiled||jsonb_build_array(member||jsonb_build_object('workspaceCatalogItemId',catalog.id,'workspaceCatalogRevision',catalog.catalog_revision,'sortOrder',ordinal));
  end loop;
  definition:=jsonb_build_object('setCategory','조제','setName',version.definition->>'displayName','billingName',version.definition->>'displayName',
    'amountBasis','included_order_sum','setPriceKrw',null,'rangeBasis',null,'salesUnit','per_each','billingReflectionEnabled',false,'taxType','derived',
    'targetSpecies',version.definition->'targetSpecies','careGuide',null,'internalInstruction',version.definition->>'group','items',items,'priceRanges','[]'::jsonb);
  if current_set.id is null then result:=private.clair_b2_create_core(p_workspace_id,definition,'active',auth.uid(),p_request_id,set_id);
  else result:=private.clair_b2_save_core(p_workspace_id,set_id,p_expected_set_revision_id,definition,current_set.availability_status,auth.uid(),p_request_id); end if;
  if result->'ok' is distinct from 'true'::jsonb then raise exception 'dispensing_set_workspace_compile_failed: %',result->>'code'; end if;
  select current_revision_id into strict revision_id from public.order_sets where workspace_id=p_workspace_id and id=set_id;
  insert into public.workspace_dispensing_set_revisions(workspace_id,set_version_id,order_set_id,order_set_revision_id,compiled_members,actor_user_id)
    values(p_workspace_id,p_version_id,set_id,revision_id,compiled,auth.uid());
  result:=jsonb_build_object('ok',true,'status',200,'workspaceId',p_workspace_id,'orderSetId',set_id,'orderSetRevisionId',revision_id,'setVersionId',p_version_id,'memberCount',ordinal);
  insert into public.workspace_dispensing_set_apply_requests(workspace_id,request_id,actor_user_id,payload_sha256,outcome) values(p_workspace_id,p_request_id,auth.uid(),hash,result);
  return result;
end $f$;
revoke all on function public.clair_apply_dispensing_set(text,uuid,uuid,uuid) from public,anon,service_role;
grant execute on function public.clair_apply_dispensing_set(text,uuid,uuid,uuid) to authenticated;

-- Read: published master dispensing set versions with this workspace's applied state.
create function public.clair_list_master_dispensing_sets(p_workspace_id text) returns jsonb
language plpgsql stable security definer set search_path=pg_catalog,public,private,master as $f$
declare rows jsonb;
begin
  if auth.uid() is null or not private.clair_is_active_workspace_member(p_workspace_id)
    or not private.clair_current_user_has_workspace_permission(p_workspace_id,'service_catalog:view') then raise exception 'permission_missing' using errcode='42501'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('id',v.id,'masterKey',v.master_key,'revision',v.revision,'name',v.definition->>'displayName',
    'group',v.definition->>'group','memberCount',jsonb_array_length(v.pinned_members),'members',v.pinned_members,
    'currentSetRevisionId',s.current_revision_id,'currentSetVersionId',r.set_version_id) order by v.master_key,v.revision),'[]'::jsonb) into rows
  from master.dispensing_set_versions v
  left join public.order_sets s on s.workspace_id=p_workspace_id and s.id='dispensing-set:'||private.clair_b2_deterministic_uuid('dispensing-set',array[p_workspace_id,v.master_key])::text
  left join public.workspace_dispensing_set_revisions r on r.workspace_id=s.workspace_id and r.order_set_revision_id=s.current_revision_id;
  return jsonb_build_object('sets',rows);
end $f$;
revoke all on function public.clair_list_master_dispensing_sets(text) from public,anon,service_role;
grant execute on function public.clair_list_master_dispensing_sets(text) to authenticated;
