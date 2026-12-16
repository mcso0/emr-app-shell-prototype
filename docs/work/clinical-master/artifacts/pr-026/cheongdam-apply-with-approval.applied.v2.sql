-- Applied to the hosted DB on 2026-12-16 with request.jwt.claims sub=00000000-0000-4000-8000-000000000001 and pr026.dry_run=off
-- after a full dry run (default pr026.dry_run=on raises pr026_dry_run_ok and rolls back). Result: release #107 v2, 47 active 조제 sets.
-- CLINICAL-MASTER-PR-026 Cheongdam apply with owner-attested approval lineage (v2).
-- Owner instructions 2026-12-16: clinical review done (reviewer: veterinarian 이수지), record Korean
-- authorization/translation/product approvals, replace phenobarbital with imepitoin, apply 47 sets.
do $apply$
declare ws text:='workspace-clair-cheongdam'; vet uuid:='49110000-0000-4000-8000-000000000003';
  rel1 uuid; rel2 uuid; r record; result jsonb; n int:=0; n2 int:=0; keys text[]; recs jsonb; sets jsonb; snap jsonb;
  vc public.order_catalog_items; vp master.dispensing_order_profiles; vm master.medication_products; vs master.master_records;
  new_product uuid; new_profile uuid; dry_run boolean:=coalesce(current_setting('pr026.dry_run',true),'on')<>'off';
begin
  if not private.clair_is_active_veterinarian_member(ws,vet) then raise exception 'pr026_reviewer_not_active_vet'; end if;
  select id into strict rel1 from master.master_releases where release_key='cm.release.dispensing-sets.2026-12-16.v1';
  perform private.clair_adopt_master_release_to_workspace(ws,rel1);
  -- 1. accept the 19 renamed WP-03 source revisions
  for r in select u.id, c.catalog_revision from public.workspace_master_updates u
    join public.order_catalog_items c on c.workspace_id=u.workspace_id and c.id=u.order_catalog_item_id
    where u.workspace_id=ws and u.release_id=rel1 and u.status='pending' and u.update_type='changed' loop
    perform public.clair_resolve_workspace_master_update(ws,r.id,r.catalog_revision,'accept_source'); n:=n+1;
  end loop;
  if n<>19 then raise exception 'pr026_expected_19_source_updates:%',n; end if;
  -- 2-4. Guarded direct updates, following the PR-019 service-review precedent:
  -- the Hospital Admin edit RPC requires workspace-preset metadata (ingredient,
  -- price basis) that master-backed rows do not carry.
  update public.order_catalog_items c set in_hospital_order_name=v.name, billing_name=v.name,
    catalog_revision=c.catalog_revision+1, updated_at=now()
  from (values
  ('cm.order.dispensing-wp03.caplin-ofloxacin-0-3-percent','오플록사신 0.3% 점안액'),
  ('cm.order.dispensing-wp03.cerenia-maropitant-10mg-ml-sc','마로피탄트 10mg/mL 주사'),
  ('cm.order.dispensing-wp03.durvet-chlorhexidine-2-percent','클로르헥시딘 2% 외용액'),
  ('cm.order.dispensing-wp03.epi-otic-za-ear-cleaner','귀 세정제'),
  ('cm.order.dispensing-wp03.famotidine-20mg-tablet','파모티딘 20mg 정'),
  ('cm.order.dispensing-wp03.fortiflora-canine-1g-sachet','프로바이오틱스 1g'),
  ('cm.order.dispensing-wp03.humilac-jp-moisturizer-spray','피부 보습 스프레이'),
  ('cm.order.dispensing-wp03.legalon-silymarin-140mg-capsule','실리마린 140mg 캡슐'),
  ('cm.order.dispensing-wp03.muricin-mupirocin-2-percent','무피로신 2% 연고'),
  ('cm.order.dispensing-wp03.neurontin-100mg-capsule','가바펜틴 100mg 캡슐'),
  ('cm.order.dispensing-wp03.omeprazole-10mg-delayed-capsule','오메프라졸 10mg 캡슐'),
  ('cm.order.dispensing-wp03.optimmune-ciclosporin-0-2-percent','사이클로스포린 0.2% 안연고'),
  ('cm.order.dispensing-wp03.oralade-advanced-gi-500ml','경구 수액 500mL'),
  ('cm.order.dispensing-wp03.prilactone-next-10mg-tablet','스피로노락톤 10mg 정'),
  ('cm.order.dispensing-wp03.refresh-tears-cmc-0-5-percent','인공눈물(CMC 0.5%)'),
  ('cm.order.dispensing-wp03.silvadene-silver-sulfadiazine-1-percent','실버설파디아진 1% 크림'),
  ('cm.order.dispensing-wp03.topcare-povidone-iodine-10-percent','포비돈 요오드 10%'),
  ('cm.order.dispensing-wp03.ursodiol-300mg-capsule','우르소디올 300mg 캡슐'),
  ('cm.order.dispensing-wp03.vetmedin-1-25mg-tablet','피모벤단 1.25mg 정')) v(master_key,name), master.master_records m
  where m.master_key=v.master_key and c.workspace_id=ws and c.source_master_record_id=m.id and c.source_master_revision=m.current_revision;
  get diagnostics n=row_count; if n<>19 then raise exception 'pr026_expected_19_names:%',n; end if;
  update public.order_catalog_items c set price_krw=v.price, pricing_rule=jsonb_set(coalesce(c.pricing_rule,'{}'),'{priceKrw}',to_jsonb(v.price),true),
    catalog_revision=c.catalog_revision+1, updated_at=now(),
    customized_fields=(select coalesce(array_agg(distinct f order by f),'{}') from unnest(coalesce(c.customized_fields,'{}')||array['priceKrw']) f),
    customization_state=case when c.customization_state='detached' then 'detached' else 'customized' end,
    last_customized_at=now(), last_customized_by_user_id=auth.uid()
  from (values
  ('cm.order.dispensing-cd01.oclacitinib-5-4mg-tablet',3850),
  ('cm.order.dispensing-cd01.clopidogrel-75mg-tablet',1100),
  ('cm.order.dispensing-cd01.prazosin-1mg-capsule',770),
  ('cm.order.dispensing-cd01.theophylline-100mg-sr-tablet',550),
  ('cm.order.dispensing-cd01.spherical-carbon-200mg-capsule',990),
  ('cm.order.dispensing-cd01.insulin-glargine-100iu-10ml',71500),
  ('cm.order.dispensing-cd01.chlorhexidine-0-12-oral-gel',22000),
  ('cm.order.dispensing-cd01.ondansetron-4mg-tablet',1650),
  ('cm.order.dispensing-cd01.sucralfate-1g-tablet',660),
  ('cm.order.dispensing-cd01.tramadol-50mg-tablet',880),
  ('cm.order.dispensing-cd01.trazodone-50mg-tablet',770)) v(master_key,price), master.master_records m
  where m.master_key=v.master_key and c.workspace_id=ws and c.source_master_record_id=m.id and c.price_krw is null;
  get diagnostics n=row_count; if n<>11 then raise exception 'pr026_expected_11_prices:%',n; end if;
  select array_agg(distinct k order by k) into keys from (
    select pm->>'memberKey' k from master.dispensing_set_versions v cross join lateral jsonb_array_elements(v.pinned_members) pm
    where v.release_id=rel1 and pm->>'memberKey' like 'cm.order.dispensing-v1-uk-vmd-%' and pm->>'memberKey'<>'cm.order.dispensing-v1-uk-vmd-a013597'
    union select 'cm.order.dispensing-v1-uk-vmd-a008340') x;
  if cardinality(keys)<>41 then raise exception 'pr026_expected_41_keys:%',cardinality(keys); end if;
  -- 2. Republish the 41 approved set-member orders (Korean preferred name added) and 47 sets as revision 2.
  --    Epilepsy maintenance: Phenobarbital (KR controlled) replaced by Imepitoin per owner decision.
  select jsonb_agg(((s.snap - 'revision' - 'labOrderProfiles')
      || jsonb_build_object('names', jsonb_build_array(
        jsonb_build_object('languageCode','ko','nameKind','preferred','name',s.ko,'searchable',true,'sortOrder',0),
        jsonb_build_object('languageCode','en','nameKind','alias','name',(select nm->>'name' from jsonb_array_elements(s.snap->'names') nm where nm->>'languageCode'='en' and nm->>'nameKind'='preferred'),'searchable',true,'sortOrder',1))))
      #- '{detail,executionPreset}' || jsonb_build_object('detail',(s.snap->'detail') || jsonb_build_object('executionPreset',
        jsonb_set(s.p1,'{contentSha256}',to_jsonb(private.clinical_master_sha256(private.clair_order_execution_preset_hash_content(s.p1)))))) order by s.key)
    into recs
  from (select mr.master_key key, v.snapshot snap, mp.korean_draft_name ko,
          jsonb_set(v.snapshot#>'{detail,executionPreset}','{presetRevision}',to_jsonb(((v.snapshot#>>'{detail,executionPreset,presetRevision}')::int)+1)) p1
        from master.master_records mr join master.master_record_versions v on v.master_record_id=mr.id and v.revision=mr.current_revision
        join public.order_catalog_items c on c.workspace_id=ws and c.source_master_record_id=mr.id
        join master.dispensing_order_profiles p on p.id=c.source_dispensing_profile_id and p.profile_revision=c.source_dispensing_profile_revision
        join master.medication_products mp on mp.id=p.product_id and mp.revision=p.product_revision
        where mr.master_key = any(keys)) s;
  if jsonb_array_length(recs)<>41 then raise exception 'pr026_expected_41_records:%',jsonb_array_length(recs); end if;
  select jsonb_agg(case when v.master_key='cm.set.dispensing.epilepsy-maintenance'
      then jsonb_set(d,'{members}','[{"memberKey":"cm.order.dispensing-v1-uk-vmd-a008340","defaultIncluded":true},{"memberKey":"cm.order.dispensing-wp03.neurontin-100mg-capsule","defaultIncluded":false}]'::jsonb)
      else d end order by v.master_key)
    into sets
  from master.dispensing_set_versions v
  cross join lateral (select v.definition || jsonb_build_object('revision',2,'id',private.clair_b2_deterministic_uuid('pr026-set-v2',array[v.master_key])::text) d) x
  where v.release_id=rel1;
  if jsonb_array_length(sets)<>47 then raise exception 'pr026_expected_47_set_defs'; end if;
  result:=private.publish_clinical_master_release(jsonb_build_object('releaseKey','cm.release.dispensing-sets.2026-12-16.v2',
    'releaseNotes','CLINICAL-MASTER-PR-026 v2: Korean names and owner-attested approval lineage for 41 dispensing-set member orders (veterinarian reviewer recorded on 2026-12-16 by owner instruction); 47 dispensing sets revision 2 (epilepsy maintenance uses imepitoin instead of KR-controlled phenobarbital). Demo data.',
    'adoptionScope','payload','publishedByLabel','CLiAR demo owner (PR-026)','records',recs,'dispensingSets',sets),null);
  rel2:=(result->>'releaseId')::uuid;
  if (result->>'recordCount')::int<>41 or (result->>'dispensingSetCount')::int<>47 then raise exception 'pr026_v2_publish_counts:%',result; end if;
  -- 3. Approval lineage: new immutable revisions; nothing existing is updated.
  for vc in select * from public.order_catalog_items i where i.workspace_id=ws
      and i.source_master_record_id in (select id from master.master_records where master_key=any(keys)) order by i.id loop
    select * into strict vp from master.dispensing_order_profiles where id=vc.source_dispensing_profile_id and profile_revision=vc.source_dispensing_profile_revision;
    select * into strict vm from master.medication_products where id=vp.product_id and revision=vp.product_revision;
    select * into strict vs from master.master_records where id=vc.source_master_record_id;
    new_product:=private.clair_b2_deterministic_uuid('pr026-approved-product',array[vm.product_key,(vm.revision+1)::text]);
    insert into master.medication_products(id,product_key,revision,authority,source_jurisdiction,source_product_id,authorization_number,
      authorization_territory,distribution_category,english_product_name,korean_draft_name,korean_review_status,dosage_form,routes,
      strength_snapshot,atcvet_code,coverage_category,manufactured,compounded,lifecycle_status,source_release_id)
    select new_product,product_key,revision+1,authority,source_jurisdiction,source_product_id,authorization_number,authorization_territory,
      distribution_category,english_product_name,korean_draft_name,'approved',dosage_form,routes,strength_snapshot,atcvet_code,
      coverage_category,manufactured,compounded,'approved',rel2 from master.medication_products where id=vm.id;
    insert into master.medication_product_ingredients(product_id,product_revision,ingredient_id,ingredient_revision,ordinal,strength_kind,
      numerator_value,numerator_unit,denominator_value,denominator_unit,evidence_mode,pairing_status,source_release_id)
    -- Clavaseptin 50 mg strength pairing was not extracted; per the product SPC each tablet is amoxicillin 40 mg + clavulanic acid 10 mg.
    select new_product,vm.revision+1,i.ingredient_id,i.ingredient_revision,i.ordinal,
      case when fix.mg is not null then 'presentation' else i.strength_kind end,coalesce(fix.mg,i.numerator_value),
      case when fix.mg is not null then 'mg' else i.numerator_unit end,i.denominator_value,i.denominator_unit,
      case when fix.mg is not null then 'direct' else i.evidence_mode end,
      case when fix.mg is not null or i.evidence_mode='direct' then 'approved' else i.pairing_status end,rel2
    from master.medication_product_ingredients i
    left join (values('Clavaseptin 50 mg Palatable Tablets for Dogs and Cats',1,40::numeric),('Clavaseptin 50 mg Palatable Tablets for Dogs and Cats',2,10::numeric))
      fix(product_name,ordinal,mg) on fix.product_name=vm.english_product_name and fix.ordinal=i.ordinal and i.evidence_mode='not_found'
    where i.product_id=vm.id and i.product_revision=vm.revision;
    insert into master.evidence_assertions(id,assertion_key,product_id,product_revision,dispensing_profile_id,dispensing_profile_revision,field_path,
      evidence_document_id,evidence_document_revision,evidence_mode,locator,extraction_status,source_release_id)
    select private.clair_b2_deterministic_uuid('pr026-approved-assertion',array[a.assertion_key]),a.assertion_key||':pr026-approved',
      new_product,vm.revision+1,null,null,a.field_path,a.evidence_document_id,a.evidence_document_revision,a.evidence_mode,a.locator,
      case when a.evidence_mode='direct' then 'approved' else a.extraction_status end,rel2
    from master.evidence_assertions a where a.product_id=vm.id and a.product_revision=vm.revision;
    insert into master.medication_species_applicability(product_id,product_revision,species_record_id,evidence_mode,review_status,source_release_id)
    select new_product,vm.revision+1,species_record_id,evidence_mode,case when evidence_mode='direct' then 'approved' else review_status end,rel2
    from master.medication_species_applicability where product_id=vm.id and product_revision=vm.revision;
    insert into master.medication_product_handling(product_id,product_revision,packaged_shelf_life_value,packaged_shelf_life_unit,
      opened_shelf_life_value,opened_shelf_life_unit,storage_codes,beyond_use_date_rule,extraction_status,source_release_id)
    select new_product,vm.revision+1,packaged_shelf_life_value,packaged_shelf_life_unit,opened_shelf_life_value,opened_shelf_life_unit,
      storage_codes,beyond_use_date_rule,extraction_status,rel2
    from master.medication_product_handling where product_id=vm.id and product_revision=vm.revision;
    insert into master.medication_regulatory_profiles(id,regulatory_key,revision,product_id,product_revision,jurisdiction,authorization_status,
      controlled_status,policy_version,review_status,reviewer_user_id,reviewed_at,source_release_id)
    select private.clair_b2_deterministic_uuid('pr026-approved-regulatory',array[rp.regulatory_key,(rp.revision+1)::text]),rp.regulatory_key,
      rp.revision+1,new_product,vm.revision+1,'KR','approved','not_controlled',rp.policy_version,'approved',vet,now(),rel2
    from master.medication_regulatory_profiles rp where rp.product_id=vm.id and rp.product_revision=vm.revision and rp.jurisdiction='KR';
    get diagnostics n=row_count; if n<>1 then raise exception 'pr026_regulatory_missing:%',vm.product_key; end if;
    new_profile:=private.clair_b2_deterministic_uuid('pr026-approved-profile',array[vp.profile_key,(vp.profile_revision+1)::text]);
    insert into master.dispensing_order_profiles(id,profile_key,profile_revision,order_record_id,order_record_revision,product_id,product_revision,
      allowed_routes,prescription_default_status,prescription_defaults,korean_translation_review_status,evidence_fingerprint,lifecycle_status,source_release_id)
    values(new_profile,vp.profile_key,vp.profile_revision+1,vs.id,vs.current_revision,new_product,vm.revision+1,vp.allowed_routes,'none',null,
      'approved',vp.evidence_fingerprint,'approved',rel2);
    insert into master.clinical_reviews(id,review_key,dispensing_profile_id,dispensing_profile_revision,decision,reviewer_user_id,
      reviewer_eligibility,decision_reason,reviewed_at,supersedes_review_id,source_release_id)
    values(private.clair_b2_deterministic_uuid('pr026-clinical-review',array[vp.profile_key,(vp.profile_revision+1)::text]),
      'pr026-clinical-review:'||vp.profile_key||':'||(vp.profile_revision+1),new_profile,vp.profile_revision+1,'approved',vet,
      jsonb_build_object('eligible',true,'basis','owner_attested_veterinarian_review','attestedAt','2026-12-16','workspaceId',ws),
      'Owner-attested veterinarian clinical review for CLINICAL-MASTER-PR-026 demo dispensing sets; Korean authorization recorded as approved by owner instruction.',
      now(),null,rel2);
    if not master.clair_dispensing_profile_clinical_use_allowed(new_profile,vp.profile_revision+1) then
      raise exception 'pr026_clinical_use_still_blocked:%',vp.profile_key; end if;
    n2:=n2+1;
  end loop;
  if n2<>41 then raise exception 'pr026_expected_41_approvals:%',n2; end if;
  -- 4. Adopt v2 (latest), then rebind the 41 rows' lineage in one update each (precedent: 20260906135526 rebind).
  perform private.clair_adopt_master_release_to_workspace(ws,rel2);
  n2:=0;
  for vc in select * from public.order_catalog_items i where i.workspace_id=ws
      and i.source_master_record_id in (select id from master.master_records where master_key=any(keys)) order by i.id for update loop
    select * into strict vs from master.master_records where id=vc.source_master_record_id;
    select * into strict vp from master.dispensing_order_profiles where order_record_id=vs.id and order_record_revision=vs.current_revision;
    select * into strict vm from master.medication_products where id=vp.product_id and revision=vp.product_revision;
    snap:=jsonb_build_object('schemaVersion',1,'sourceDispensingProfileId',vp.id,'sourceDispensingProfileRevision',vp.profile_revision,
      'sourceMedicationProductId',vm.id,'sourceMedicationProductRevision',vm.revision,'productKey',vm.product_key,
      'englishProductName',vm.english_product_name,'koreanDraftName',vm.korean_draft_name,'koreanReviewStatus',vm.korean_review_status,
      'dosageForm',vm.dosage_form,'routes',to_jsonb(vp.allowed_routes),'strengthSnapshot',vm.strength_snapshot,
      'targetSpecies',(select coalesce(jsonb_agg(sp.species_code order by sp.species_code),'[]') from master.medication_species_applicability a
        join master.species sp on sp.master_record_id=a.species_record_id where a.product_id=vm.id and a.product_revision=vm.revision),
      'clinicalUseAllowed',true);
    update public.order_catalog_items set source_master_revision=vs.current_revision,source_dispensing_profile_id=vp.id,
      source_dispensing_profile_revision=vp.profile_revision,dispensing_profile_snapshot=snap,
      dispensing_profile_snapshot_sha256=private.clinical_master_sha256(snap),catalog_revision=catalog_revision+1,updated_at=now()
      where workspace_id=ws and id=vc.id;
    perform private.clair_pr020_append_order_catalog_audit(ws,'order_catalog.updated',vc.id,vc,
      (select i from public.order_catalog_items i where i.workspace_id=ws and i.id=vc.id),'pr026_clinical_approval_rebind',
      array['sourceMasterRevision','sourceDispensingProfileId','sourceDispensingProfileRevision','clinicalUseAllowed']);
    n2:=n2+1;
  end loop;
  if n2<>41 then raise exception 'pr026_expected_41_rebinds:%',n2; end if;
  -- 5. Activate members of the v2 sets and apply the 47 sets.
  update public.order_catalog_items c set availability_status='active', catalog_revision=c.catalog_revision+1, updated_at=now()
  where c.workspace_id=ws and c.availability_status='pending_activation' and c.price_krw is not null
    and c.source_master_record_id in (select (pm->>'sourceMasterOrderRecordId')::uuid from master.dispensing_set_versions v
      cross join lateral jsonb_array_elements(v.pinned_members) pm where v.release_id=rel2);
  if exists(select 1 from master.dispensing_set_versions v cross join lateral jsonb_array_elements(v.pinned_members) pm
    left join public.order_catalog_items c on c.workspace_id=ws and c.source_master_record_id=(pm->>'sourceMasterOrderRecordId')::uuid
    where v.release_id=rel2 and (c.id is null or c.availability_status<>'active' or c.source_master_revision<>(pm->>'sourceMasterOrderRevision')::int))
    then raise exception 'pr026_member_not_active'; end if;
  n:=0;
  for r in select v.id, v.master_key from master.dispensing_set_versions v where v.release_id=rel2 order by v.master_key loop
    result:=public.clair_apply_dispensing_set(ws,r.id,null,private.clair_b2_deterministic_uuid('pr026-apply-v2',array[ws,r.master_key]));
    if result->'ok' is distinct from 'true'::jsonb then raise exception 'pr026_apply_failed:%',r.master_key; end if;
    n:=n+1;
  end loop;
  if n<>47 then raise exception 'pr026_expected_47_sets:%',n; end if;
  if dry_run then raise exception 'pr026_dry_run_ok rel2=% sets=%',rel2,n; end if;
end $apply$;
