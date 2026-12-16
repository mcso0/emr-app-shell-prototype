-- CLINICAL-MASTER-PR-026 Cheongdam apply. Generated; do not edit by hand.
do $apply$
declare ws text:='workspace-clair-cheongdam'; rel uuid; r record; result jsonb; n int:=0;
begin
  select id into strict rel from master.master_releases where release_key='cm.release.dispensing-sets.2026-12-16.v1';
  perform private.clair_adopt_master_release_to_workspace(ws,rel);
  -- 1. accept the 19 renamed WP-03 source revisions
  for r in select u.id, c.catalog_revision from public.workspace_master_updates u
    join public.order_catalog_items c on c.workspace_id=u.workspace_id and c.id=u.order_catalog_item_id
    where u.workspace_id=ws and u.release_id=rel and u.status='pending' and u.update_type='changed' loop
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
  update public.order_catalog_items c set availability_status='active', catalog_revision=c.catalog_revision+1, updated_at=now()
  where c.workspace_id=ws and c.availability_status='pending_activation' and c.price_krw is not null
    and c.source_master_record_id in (select (pm->>'sourceMasterOrderRecordId')::uuid from master.dispensing_set_versions v
      cross join lateral jsonb_array_elements(v.pinned_members) pm where v.release_id=rel);
  if exists(select 1 from master.dispensing_set_versions v cross join lateral jsonb_array_elements(v.pinned_members) pm
    left join public.order_catalog_items c on c.workspace_id=ws and c.source_master_record_id=(pm->>'sourceMasterOrderRecordId')::uuid
    where v.release_id=rel and (c.id is null or c.availability_status<>'active')) then raise exception 'pr026_member_not_active'; end if;
  -- 5. apply the 47 sets
  n:=0;
  for r in select v.id, v.master_key from master.dispensing_set_versions v where v.release_id=rel order by v.master_key loop
    result:=public.clair_apply_dispensing_set(ws,r.id,null,private.clair_b2_deterministic_uuid('pr026-apply',array[ws,r.master_key]));
    if result->'ok' is distinct from 'true'::jsonb then raise exception 'pr026_apply_failed:%',r.master_key; end if;
    n:=n+1;
  end loop;
  if n<>47 then raise exception 'pr026_expected_47_sets:%',n; end if;
end $apply$;
