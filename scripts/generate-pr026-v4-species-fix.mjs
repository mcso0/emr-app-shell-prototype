// CLINICAL-MASTER-PR-026 v4: species fix for master dispensing sets.
// 16 of the 47 sets held a product licensed for the other species only
// (e.g. Metaxx for cats in a dog set). Owner decision 2026-12-16: register a
// right-species product and swap it in. This release adds 7 synthetic
// dispensing orders (cd01 pattern, as in v1) and publishes revision 4 of the
// 14 sets whose members change. Every quantity is a demo fixture, not
// prescribing guidance.
// Output: a non-applied release JSON and a Cheongdam apply script whose
// default mode is a dry run that rolls back.
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { canonicalize, canonicalizePostgresJsonbText } from "./generate-clinical-master-execution-preset-release-v1.mjs";
import { uuidV5 } from "./generate-clinical-master-order-execution-presets-v1.mjs";
import { O, cd, newRecord, opt, sets } from "./generate-pr026-dispensing-sets-release.mjs";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const dir = "docs/work/clinical-master/artifacts/pr-026";
const releaseKey = "cm.release.dispensing-sets.2026-12-16.v4";
const setRevision = 4;

// [key, ko name, en product name, dosage form, strength, species, unit, route, dose, frequency, days, increment, subcategory, guardian note]
export const v4Products = [
  ["metacam-1mg-chewable-dog", "메타캄 1mg 츄어블정(개)", "Metacam 1 mg chewable tablets for dogs", "Chewable tablet", "meloxicam 1 mg/tablet", ["dog"], "tablet", "PO", 1, "sid", 5, 1, "oral-medication", "하루 1회, 밥과 함께 먹이세요."],
  ["milbemax-small-dog-tablet", "밀베맥스 소형견용 정", "Milbemax tablets for small dogs and puppies", "Film-coated tablet", "milbemycin oxime 2.5 mg + praziquantel 25 mg/tablet", ["dog"], "tablet", "PO", 1, "once", 1, 1, "oral-medication", "한 번에 1정 먹이세요. 다음 구충은 병원 안내 날짜에 맞춰 주세요."],
  ["amlodipine-5mg-tablet-dog", "암로디핀 5mg 정", "Amlodipine 5 mg tablet", "Tablet", "amlodipine besylate 5 mg/tablet", ["dog"], "tablet", "PO", 0.25, "sid", 30, 0.25, "oral-medication", "하루 1회, 같은 시간에 1/4정씩 먹이세요."],
  ["mirtazapine-15mg-tablet-dog", "미르타자핀 15mg 정", "Mirtazapine 15 mg tablet", "Film-coated tablet", "mirtazapine 15 mg/tablet", ["dog"], "tablet", "PO", 0.25, "sid", 5, 0.25, "oral-medication", "하루 1회 1/4정씩 먹이고, 식사량을 기록해 주세요."],
  ["fortekor-5mg-tablet-dog", "포르테코 5mg 정(베나제프릴)", "Fortekor 5 mg tablets", "Film-coated tablet", "benazepril hydrochloride 5 mg/tablet", ["dog"], "tablet", "PO", 1, "sid", 30, 0.5, "oral-medication", "하루 1회, 같은 시간에 먹이세요."],
  ["profender-cat-spot-on-0-7ml", "프로펜더 고양이용 스팟온 0.7mL", "Profender spot-on solution for medium cats (2.5-5 kg)", "Spot-on solution", "emodepside 21.4 mg/mL + praziquantel 85.8 mg/mL; 0.70 mL pipette", ["cat"], "pipette", "topical", 1, "once", 1, 1, "topical", "목덜미 털을 갈라 피부에 한 번에 바르고, 마를 때까지 핥지 않게 해 주세요."],
  ["fortiflora-feline-1g-sachet", "프로바이오틱스 고양이용 1g", "Purina Pro Plan FortiFlora Feline 1 g sachet", "Oral powder", "Enterococcus faecium SF68 probiotic 1 g/sachet", ["cat"], "g", "PO", 1, "sid", 7, 1, "oral-medication", "하루 1회 1포를 사료 위에 뿌려 주세요."],
].map(([key, ko, en, dosageForm, strength, species, unit, route, dose, frequency, days, increment, sub, guardianNote]) =>
  ({ key, ko, en, dosageForm, strength, species, unit, route, dose, frequency, days, increment, sub, guardianNote }));

const N = {
  metacamDog: cd("metacam-1mg-chewable-dog"), milbemaxDog: cd("milbemax-small-dog-tablet"),
  amlodipineDog: cd("amlodipine-5mg-tablet-dog"), mirtazapineDog: cd("mirtazapine-15mg-tablet-dog"),
  fortekorDog: cd("fortekor-5mg-tablet-dog"), profenderCat: cd("profender-cat-spot-on-0-7ml"),
  fortifloraCat: cd("fortiflora-feline-1g-sachet"),
};

// New member lists for the 14 changed sets (slug -> members). Single-species
// sets get the right-species product; dog-and-cat sets get the other
// species' counterpart, and set expansion picks the one that fits the patient.
export const v4Members = {
  "dog-hypertension": [N.amlodipineDog, N.fortekorDog],
  "dog-inappetence": [N.mirtazapineDog, opt(O.maropitant)],
  "dog-routine-parasite": [N.milbemaxDog, O.fipronilPermethrin],
  "soft-tissue-surgery-discharge": [N.metacamDog, O.gabapentin, opt(O.amoxClav), opt(O.tramadol)],
  "mmvd-b2": [O.pimobendan, opt(N.fortekorDog)],
  "cat-routine-parasite": [O.sarolanerSelamectin, N.profenderCat],
  "cat-ckd": [O.telmisartan, O.carbon, O.famotidine, opt(O.ondansetron)],
  "cat-inappetence": [O.mirtazapine, opt(O.ondansetron)],
  "post-extraction": [O.clindamycin, O.meloxicamChew, N.metacamDog, O.oralGel],
  "bite-abscess": [O.amoxClav, O.meloxicamChew, N.metacamDog, O.povidone],
  "bacterial-cystitis": [O.amoxicillin, opt(O.meloxicamSusp), opt(N.metacamDog)],
  "acute-diarrhea": [O.probiotic, N.fortifloraCat, O.oralFluid, opt(O.metronidazole)],
  "puppy-kitten-parasite": [O.emodepsideToltrazuril, N.profenderCat, O.selamectin],
  "pancreatitis-discharge": [O.maropitant, O.omeprazole, O.gabapentin, opt(O.ondansetron)],
};

// Demo Cheongdam prices (KRW) for the 7 new orders.
export const v4Prices = {
  "metacam-1mg-chewable-dog": 1100, "milbemax-small-dog-tablet": 8800, "amlodipine-5mg-tablet-dog": 330,
  "mirtazapine-15mg-tablet-dog": 550, "fortekor-5mg-tablet-dog": 1320, "profender-cat-spot-on-0-7ml": 16500,
  "fortiflora-feline-1g-sachet": 1100,
};

function authoringSha256() {
  return createHash("sha256").update(canonicalize({ v4Products, v4Members, v4Prices })).digest("hex");
}

export function buildV4Release() {
  const snapshots = JSON.parse(readFileSync(resolve(root, `${dir}/wp03-current.snapshot.json`), "utf8")).records;
  const fieldPolicyKeys = Object.keys(snapshots[0].detail.executionPreset.fieldPolicies);
  const sha = authoringSha256();
  const records = v4Products.map(p => newRecord(p, fieldPolicyKeys, sha, "PR-026 v4 종별 세트 보완용 합성 개별 오더"))
    .sort((a, b) => a.masterKey.localeCompare(b.masterKey));
  const bySlug = new Map(sets.map(s => [s[0], s]));
  const dispensingSets = Object.entries(v4Members).map(([slug, members]) => {
    const base = bySlug.get(slug);
    if (!base) throw new Error(`unknown_set:${slug}`);
    const [, group, name, species] = base;
    const masterKey = `cm.set.dispensing.${slug}`;
    return { schemaVersion: 1, id: uuidV5(`dispensing-set:${masterKey}:${setRevision}`), masterKey, revision: setRevision,
      displayName: `${name} 조제 세트`, group, targetSpecies: species,
      members: members.map(m => ({ memberKey: Array.isArray(m) ? m[1] : m, defaultIncluded: !Array.isArray(m) })) };
  }).sort((a, b) => a.masterKey.localeCompare(b.masterKey));
  for (const set of dispensingSets) {
    for (const member of set.members) if (!member.memberKey) throw new Error(`missing_member:${set.masterKey}`);
    if (new Set(set.members.map(m => m.memberKey)).size !== set.members.length) throw new Error(`duplicate_member:${set.masterKey}`);
  }
  if (records.length !== 7 || dispensingSets.length !== 14) throw new Error("v4_counts");
  const payload = { releaseKey,
    releaseNotes: "CLINICAL-MASTER-PR-026 v4: 7 synthetic dispensing orders for the missing species (dog meloxicam, milbemycin/praziquantel, amlodipine, mirtazapine, benazepril; cat emodepside/praziquantel spot-on, probiotic) and revision 4 of 14 dispensing sets so that no set offers a product licensed for the other species only. Demo only, not clinically validated.",
    adoptionScope: "payload", publishedByLabel: "CLiAR demo owner (PR-026)", records, dispensingSets };
  return { schemaVersion: 1, applied: false, payload, counts: { records: records.length, sets: dispensingSets.length } };
}

export function buildV4ApplySql(artifact, workspaceId = "workspace-clair-cheongdam") {
  const q = value => `'${String(value).replaceAll("'", "''")}'`;
  const prices = Object.entries(v4Prices).map(([key, price]) => `(${q(cd(key))},${price})`).join(",\n    ");
  return `-- CLINICAL-MASTER-PR-026 v4 (species fix). Generated by scripts/generate-pr026-v4-species-fix.mjs; do not edit by hand.
-- Publishes ${artifact.payload.releaseKey} (7 new orders, 14 sets at revision ${setRevision}), adopts it in Cheongdam,
-- prices and activates the 7 orders, and re-applies the 14 sets.
-- Run with request.jwt.claims sub=00000000-0000-4000-8000-000000000001 (Cheongdam hospital_admin).
-- Default pr026.dry_run=on raises pr026_dry_run_ok and rolls back; set pr026.dry_run=off to apply.
do $v4$
declare ws text:=${q(workspaceId)}; rel uuid; r record; result jsonb; n int:=0; set_id text; cur uuid;
  dry_run boolean:=coalesce(current_setting('pr026.dry_run',true),'on')<>'off';
  payload jsonb:=${q(JSON.stringify(artifact.payload))}::jsonb;
begin
  -- Guards against a damaged copy of this script: md5 of the payload's jsonb text.
  if md5(payload::text)<>${q(createHash("md5").update(canonicalizePostgresJsonbText(artifact.payload)).digest("hex"))} then raise exception 'pr026_v4_payload_mismatch'; end if;
  if exists(select 1 from master.master_releases where release_key=${q(artifact.payload.releaseKey)}) then raise exception 'pr026_v4_release_exists'; end if;
  result:=private.publish_clinical_master_release(payload,null);
  rel:=(result->>'releaseId')::uuid;
  if (result->>'dispensingSetCount')::int<>14 then raise exception 'pr026_v4_publish_counts:%',result; end if;
  perform private.clair_adopt_master_release_to_workspace(ws,rel);
  update public.order_catalog_items c set price_krw=v.price, pricing_rule=jsonb_set(coalesce(c.pricing_rule,'{}'),'{priceKrw}',to_jsonb(v.price),true),
    catalog_revision=c.catalog_revision+1, updated_at=now(),
    customized_fields=(select coalesce(array_agg(distinct f order by f),'{}') from unnest(coalesce(c.customized_fields,'{}')||array['priceKrw']) f),
    customization_state=case when c.customization_state='detached' then 'detached' else 'customized' end,
    last_customized_at=now(), last_customized_by_user_id=auth.uid()
  from (values
    ${prices}) v(master_key,price), master.master_records m
  where m.master_key=v.master_key and c.workspace_id=ws and c.source_master_record_id=m.id and c.price_krw is null;
  get diagnostics n=row_count; if n<>7 then raise exception 'pr026_v4_expected_7_prices:%',n; end if;
  update public.order_catalog_items c set availability_status='active', catalog_revision=c.catalog_revision+1, updated_at=now()
  where c.workspace_id=ws and c.availability_status='pending_activation' and c.price_krw is not null
    and c.source_master_record_id in (select (pm->>'sourceMasterOrderRecordId')::uuid from master.dispensing_set_versions v
      cross join lateral jsonb_array_elements(v.pinned_members) pm where v.release_id=rel);
  get diagnostics n=row_count; if n<>7 then raise exception 'pr026_v4_expected_7_activations:%',n; end if;
  if exists(select 1 from master.dispensing_set_versions v cross join lateral jsonb_array_elements(v.pinned_members) pm
    left join public.order_catalog_items c on c.workspace_id=ws and c.source_master_record_id=(pm->>'sourceMasterOrderRecordId')::uuid
    where v.release_id=rel and (c.id is null or c.availability_status<>'active')) then raise exception 'pr026_v4_member_not_active'; end if;
  n:=0;
  for r in select v.id, v.master_key from master.dispensing_set_versions v where v.release_id=rel order by v.master_key loop
    set_id:='dispensing-set:'||private.clair_b2_deterministic_uuid('dispensing-set',array[ws,r.master_key])::text;
    select current_revision_id into strict cur from public.order_sets where workspace_id=ws and id=set_id;
    result:=public.clair_apply_dispensing_set(ws,r.id,cur,private.clair_b2_deterministic_uuid('pr026-apply-v4',array[ws,r.master_key]));
    if result->'ok' is distinct from 'true'::jsonb then raise exception 'pr026_v4_apply_failed:%',r.master_key; end if;
    n:=n+1;
  end loop;
  if n<>14 then raise exception 'pr026_v4_expected_14_sets:%',n; end if;
  -- Every active dispensing set: each set species has a default member that fits it,
  -- and a single-species set holds no member for another species only.
  if exists(select 1 from public.order_sets s cross join lateral unnest(s.target_species) sp(species)
      where s.workspace_id=ws and s.id like 'dispensing-set:%' and s.availability_status='active'
        and not exists(select 1 from public.order_set_revision_items i join public.order_catalog_items c
          on c.workspace_id=i.workspace_id and c.id=i.child_order_catalog_item_id
          where i.workspace_id=ws and i.order_set_revision_id=s.current_revision_id and i.default_selected
            and sp.species=any(c.target_species))) then raise exception 'pr026_v4_species_without_default_member'; end if;
  if exists(select 1 from public.order_sets s join public.order_set_revision_items i
      on i.workspace_id=s.workspace_id and i.order_set_revision_id=s.current_revision_id
      join public.order_catalog_items c on c.workspace_id=i.workspace_id and c.id=i.child_order_catalog_item_id
      where s.workspace_id=ws and s.id like 'dispensing-set:%' and s.availability_status='active'
        and cardinality(s.target_species)=1 and not (s.target_species[1]=any(c.target_species))) then
    raise exception 'pr026_v4_single_species_set_mismatch'; end if;
  if dry_run then raise exception 'pr026_dry_run_ok rel=% sets=%',rel,n; end if;
end $v4$;
`;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const artifact = buildV4Release();
  writeFileSync(resolve(root, `${dir}/release.v4.json`), `${JSON.stringify(artifact, null, 1)}\n`);
  writeFileSync(resolve(root, `${dir}/cheongdam-apply-species-fix.v4.sql`), buildV4ApplySql(artifact));
  console.log(JSON.stringify(artifact.counts));
}
