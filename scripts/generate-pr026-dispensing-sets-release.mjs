// CLINICAL-MASTER-PR-026: one master release with
//   - 11 new synthetic dispensing orders (cm.order.dispensing-cd01.*)
//   - revision+1 of the 19 WP-03 dispensing orders with a Korean preferred name
//   - 47 master dispensing sets (members referenced by master key)
// Output is a non-applied artifact. Publishing needs the owner's approval.
// Every quantity below is an authored demo fixture, not prescribing guidance.
import { writeFileSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { publisherContentHash, canonicalize } from "./generate-clinical-master-execution-preset-release-v1.mjs";
import { uuidV5 } from "./generate-clinical-master-order-execution-presets-v1.mjs";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const dir = "docs/work/clinical-master/artifacts/pr-026";
const outputPath = `${dir}/release.non-applied.v1.json`;
const counts = { once: 1, sid: 1, bid: 2, tid: 3, qid: 4 };
const status = { availabilityIntent: "active", dataOrigin: "synthetic", clinicalValidation: "not_clinically_validated", intendedUse: "prototype_only", clinicalUseAllowed: false };
const notice = "합성 데모 전용 · 임상 검증 안 됨 · 실제 처방에 사용 금지";
const dm = query => `https://dailymed.nlm.nih.gov/dailymed/search.cfm?query=${encodeURIComponent(query)}`;

export const koreanNames = {
  "caplin-ofloxacin-0-3-percent": "오플록사신 0.3% 점안액",
  "cerenia-maropitant-10mg-ml-sc": "마로피탄트 10mg/mL 주사",
  "durvet-chlorhexidine-2-percent": "클로르헥시딘 2% 외용액",
  "epi-otic-za-ear-cleaner": "귀 세정제",
  "famotidine-20mg-tablet": "파모티딘 20mg 정",
  "fortiflora-canine-1g-sachet": "프로바이오틱스 1g",
  "humilac-jp-moisturizer-spray": "피부 보습 스프레이",
  "legalon-silymarin-140mg-capsule": "실리마린 140mg 캡슐",
  "muricin-mupirocin-2-percent": "무피로신 2% 연고",
  "neurontin-100mg-capsule": "가바펜틴 100mg 캡슐",
  "omeprazole-10mg-delayed-capsule": "오메프라졸 10mg 캡슐",
  "optimmune-ciclosporin-0-2-percent": "사이클로스포린 0.2% 안연고",
  "oralade-advanced-gi-500ml": "경구 수액 500mL",
  "prilactone-next-10mg-tablet": "스피로노락톤 10mg 정",
  "refresh-tears-cmc-0-5-percent": "인공눈물(CMC 0.5%)",
  "silvadene-silver-sulfadiazine-1-percent": "실버설파디아진 1% 크림",
  "topcare-povidone-iodine-10-percent": "포비돈 요오드 10%",
  "ursodiol-300mg-capsule": "우르소디올 300mg 캡슐",
  "vetmedin-1-25mg-tablet": "피모벤단 1.25mg 정",
};

// [key, ko name, en product name, dosage form, strength, species, unit, route, dose, frequency, days, increment, subcategory, guardian note]
export const newProducts = [
  ["oclacitinib-5-4mg-tablet", "오클라시티닙 5.4mg 정", "Oclacitinib 5.4 mg film-coated tablet", "Film-coated tablet", "oclacitinib 5.4 mg/tablet", ["dog"], "tablet", "PO", 1, "bid", 14, 1, "oral-medication", "처음 14일은 하루 2회, 이후 하루 1회로 줄입니다."],
  ["clopidogrel-75mg-tablet", "클로피도그렐 75mg 정", "Clopidogrel 75 mg tablet", "Film-coated tablet", "clopidogrel 75 mg/tablet", ["cat"], "tablet", "PO", 0.25, "sid", 30, 0.25, "oral-medication", "하루 1회, 1/4정씩 먹이세요."],
  ["prazosin-1mg-capsule", "프라조신 1mg 정", "Prazosin 1 mg", "Tablet", "prazosin 1 mg/unit", ["cat"], "tablet", "PO", 0.5, "bid", 7, 0.5, "oral-medication", "하루 2회 먹이세요. 소변을 못 보면 바로 내원하세요."],
  ["theophylline-100mg-sr-tablet", "테오필린 100mg 서방정", "Theophylline 100 mg extended-release tablet", "Extended-release tablet", "theophylline 100 mg/tablet", ["cat", "dog"], "tablet", "PO", 0.5, "bid", 7, 0.5, "oral-medication", "하루 2회 먹이세요. 쪼갠 정제는 씹지 않게 해 주세요."],
  ["spherical-carbon-200mg-capsule", "구형흡착탄 200mg 캡슐", "Spherical adsorptive carbon 200 mg capsule", "Hard capsule", "spherical adsorptive carbon 200 mg/capsule", ["cat", "dog"], "capsule", "PO", 1, "bid", 30, 1, "oral-medication", "다른 약과 2시간 간격을 두고 먹이세요."],
  ["insulin-glargine-100iu-10ml", "인슐린 글라진 100IU/mL 10mL", "Insulin glargine 100 units/mL 10 mL vial", "Injectable solution", "insulin glargine 100 units/mL; 10 mL vial", ["cat", "dog"], "ml", "SC", 0.02, "bid", 30, 0.1, "injection", "1회 2단위(0.02mL)를 하루 2회, 식사 후 피하주사합니다. 냉장 보관하세요."],
  ["chlorhexidine-0-12-oral-gel", "클로르헥시딘 0.12% 구강 겔", "Chlorhexidine 0.12% oral gel", "Oromucosal gel", "chlorhexidine gluconate 0.12%", ["cat", "dog"], "application", "topical", 1, "sid", 14, 1, "topical", "하루 1회, 잇몸에 발라 주세요."],
  ["ondansetron-4mg-tablet", "온단세트론 4mg 정", "Ondansetron 4 mg tablet", "Film-coated tablet", "ondansetron 4 mg/tablet", ["cat", "dog"], "tablet", "PO", 0.5, "bid", 3, 0.5, "oral-medication", "하루 2회, 밥 먹기 30분 전에 먹이세요."],
  ["sucralfate-1g-tablet", "수크랄페이트 1g 정", "Sucralfate 1 g tablet", "Tablet", "sucralfate 1 g/tablet", ["cat", "dog"], "tablet", "PO", 0.5, "tid", 7, 0.5, "oral-medication", "물에 풀어 빈속에 먹이고, 다른 약과 2시간 간격을 두세요."],
  ["tramadol-50mg-tablet", "트라마돌 50mg 정", "Tramadol 50 mg tablet", "Film-coated tablet", "tramadol hydrochloride 50 mg/tablet", ["dog"], "tablet", "PO", 0.5, "bid", 5, 0.5, "oral-medication", "통증이 있을 때 하루 2회까지 먹이세요."],
  ["trazodone-50mg-tablet", "트라조돈 50mg 정", "Trazodone 50 mg tablet", "Tablet", "trazodone hydrochloride 50 mg/tablet", ["dog"], "tablet", "PO", 0.5, "sid", 14, 0.5, "oral-medication", "외출 1~2시간 전에 먹이세요."],
].map(([key, ko, en, dosageForm, strength, species, unit, route, dose, frequency, days, increment, sub, guardianNote]) =>
  ({ key, ko, en, dosageForm, strength, species, unit, route, dose, frequency, days, increment, sub, guardianNote }));

const vmd = id => `cm.order.dispensing-v1-uk-vmd-${id}`;
const wp = key => `cm.order.dispensing-wp03.${key}`;
export const cd = key => `cm.order.dispensing-cd01.${key}`;
export const O = {
  maropitant: vmd("a006644"), famotidine: wp("famotidine-20mg-tablet"), metoclopramide: vmd("a011738"), ondansetron: cd("ondansetron-4mg-tablet"),
  probiotic: wp("fortiflora-canine-1g-sachet"), oralFluid: wp("oralade-advanced-gi-500ml"), metronidazole: vmd("a012088"),
  omeprazole: wp("omeprazole-10mg-delayed-capsule"), sucralfate: cd("sucralfate-1g-tablet"), gabapentin: wp("neurontin-100mg-capsule"),
  capromorelin: vmd("a013034"), mirtazapine: vmd("a010086"), silymarin: wp("legalon-silymarin-140mg-capsule"), ursodiol: wp("ursodiol-300mg-capsule"),
  lactulose: vmd("a014092"), pimobendan: wp("vetmedin-1-25mg-tablet"), benazepril: vmd("a012147"), furosemide: vmd("a014343"),
  benazeprilSpironolactone: vmd("a008570"), benazeprilPimobendan: vmd("a008970"), spironolactone: wp("prilactone-next-10mg-tablet"),
  amlodipine: vmd("a012051"), amlodipineChew: vmd("a013835"), telmisartan: vmd("a008454"), carbon: cd("spherical-carbon-200mg-capsule"),
  amoxicillin: vmd("a011336"), meloxicamSusp: vmd("a013391"), meloxicamChew: vmd("a013016"), prazosin: cd("prazosin-1mg-capsule"),
  oclacitinib: cd("oclacitinib-5-4mg-tablet"), chlorhexidineShampoo: vmd("a011588"), ciclosporin: vmd("a011393"), moisturizer: wp("humilac-jp-moisturizer-spray"),
  mupirocin: wp("muricin-mupirocin-2-percent"), cefalexin: vmd("a011528"), satSpray: vmd("a011642"), chlorhexidine2: wp("durvet-chlorhexidine-2-percent"),
  prednisolone: vmd("a002967"), earCleaner: wp("epi-otic-za-ear-cleaner"), betaTerbinafine: vmd("a013840"), satOtic: vmd("a012406"),
  povidone: wp("topcare-povidone-iodine-10-percent"), silverSulfadiazine: wp("silvadene-silver-sulfadiazine-1-percent"), amoxClav: vmd("a011579"),
  ofloxacin: wp("caplin-ofloxacin-0-3-percent"), acetylcysteine: vmd("a012998"), tears: wp("refresh-tears-cmc-0-5-percent"),
  ciclosporinEye: wp("optimmune-ciclosporin-0-2-percent"), chloramDexa: vmd("a013760"), doxycycline: vmd("a011677"), bromhexine: vmd("a014340"),
  theophylline: cd("theophylline-100mg-sr-tablet"), carprofen: vmd("a006858"), carprofenChew: vmd("a011516"), tramadol: cd("tramadol-50mg-tablet"),
  clindamycin: vmd("a000129"), oralGel: cd("chlorhexidine-0-12-oral-gel"), thiamazole: vmd("a011819"), phenobarbital: vmd("a013597"),
  clomipramine: vmd("a05081"), trazodone: cd("trazodone-50mg-tablet"), pregabalin: vmd("a010709"), milbemycinPraziquantel: vmd("a008889"),
  fipronilPermethrin: vmd("a008873"), sarolanerSelamectin: vmd("a010345"), emodepsidePraziquantel: vmd("a007066"),
  emodepsideToltrazuril: vmd("a007860"), selamectin: vmd("a009990"), clopidogrel: cd("clopidogrel-75mg-tablet"), insulin: cd("insulin-glargine-100iu-10ml"),
};

// [slug, group, name, species, members]  members: key or ["?", key] for optional (default unchecked)
export const opt = key => ["?", key];
export const sets = [
  ["acute-vomiting", "소화기", "급성 구토", ["dog", "cat"], [O.maropitant, O.famotidine, opt(O.metoclopramide), opt(O.ondansetron)]],
  ["acute-diarrhea", "소화기", "급성 설사", ["dog", "cat"], [O.probiotic, O.oralFluid, opt(O.metronidazole)]],
  ["gastritis-ulcer", "소화기", "위염·위궤양", ["dog", "cat"], [O.omeprazole, O.sucralfate, opt(O.maropitant)]],
  ["pancreatitis-discharge", "소화기", "췌장염 퇴원", ["dog", "cat"], [O.maropitant, O.omeprazole, O.gabapentin]],
  ["dog-inappetence", "소화기", "개 식욕부진", ["dog"], [O.capromorelin, opt(O.maropitant)]],
  ["cat-inappetence", "소화기", "고양이 식욕부진", ["cat"], [O.mirtazapine, opt(O.maropitant)]],
  ["liver-support", "간담도", "간 보호", ["dog", "cat"], [O.silymarin, O.ursodiol]],
  ["hepatic-encephalopathy", "간담도", "간성뇌증", ["dog", "cat"], [O.lactulose, O.metronidazole]],
  ["mmvd-b2", "심장·혈압", "판막질환 B2", ["dog"], [O.pimobendan, opt(O.benazepril)]],
  ["chf-stage-c", "심장·혈압", "심부전 C단계", ["dog"], [O.furosemide, O.benazeprilSpironolactone, O.pimobendan]],
  ["chf-stage-c-combo", "심장·혈압", "심부전 C단계(복합정)", ["dog"], [O.furosemide, O.benazeprilPimobendan, O.spironolactone]],
  ["dog-hypertension", "심장·혈압", "개 고혈압", ["dog"], [O.amlodipine, O.benazepril]],
  ["cat-hypertension", "심장·혈압", "고양이 고혈압", ["cat"], [O.amlodipineChew, opt(O.telmisartan)]],
  ["cat-ckd", "신장·비뇨", "고양이 만성 신장병", ["cat"], [O.telmisartan, O.carbon, O.famotidine, opt(O.maropitant)]],
  ["bacterial-cystitis", "신장·비뇨", "세균성 방광염", ["dog", "cat"], [O.amoxicillin, opt(O.meloxicamSusp)]],
  ["cat-flutd", "신장·비뇨", "고양이 하부요로", ["cat"], [O.gabapentin, opt(O.prazosin), opt(O.meloxicamSusp)]],
  ["allergic-dermatitis", "피부·귀", "알레르기 피부염", ["dog"], [O.oclacitinib, O.chlorhexidineShampoo]],
  ["atopy-maintenance", "피부·귀", "아토피 장기 관리", ["dog"], [O.ciclosporin, O.moisturizer]],
  ["pyoderma", "피부·귀", "세균성 농피증", ["dog"], [O.chlorhexidineShampoo, O.mupirocin, opt(O.cefalexin)]],
  ["hot-spot", "피부·귀", "급성 습진(핫스팟)", ["dog"], [O.satSpray, O.chlorhexidine2, opt(O.prednisolone)]],
  ["infectious-otitis", "피부·귀", "감염성 외이염", ["dog"], [O.earCleaner, O.betaTerbinafine]],
  ["allergic-otitis", "피부·귀", "알레르기성 외이염", ["dog"], [O.earCleaner, O.satOtic]],
  ["wound-care", "피부·귀", "창상 관리", ["dog", "cat"], [O.povidone, O.silverSulfadiazine, opt(O.amoxClav)]],
  ["bite-abscess", "피부·귀", "교상·농양", ["dog", "cat"], [O.amoxClav, O.meloxicamChew, O.povidone]],
  ["bacterial-conjunctivitis", "안과", "세균성 결막염", ["dog", "cat"], [O.ofloxacin, O.tears]],
  ["corneal-ulcer", "안과", "각막궤양", ["dog", "cat"], [O.ofloxacin, O.acetylcysteine, O.tears]],
  ["kcs", "안과", "건성각결막염", ["dog"], [O.ciclosporinEye, O.tears]],
  ["allergic-conjunctivitis", "안과", "알레르기성 결막염", ["dog", "cat"], [O.chloramDexa, O.tears]],
  ["cat-uri", "호흡기", "고양이 상부호흡기 감염", ["cat"], [O.tears, opt(O.doxycycline)]],
  ["kennel-cough", "호흡기", "개 전염성 기관기관지염", ["dog"], [O.bromhexine, opt(O.doxycycline)]],
  ["chronic-bronchitis", "호흡기", "만성 기관지염", ["dog", "cat"], [O.prednisolone, O.bromhexine, opt(O.theophylline)]],
  ["dog-arthritis", "통증·수술", "개 관절염", ["dog"], [O.carprofen, opt(O.gabapentin)]],
  ["cat-arthritis", "통증·수술", "고양이 관절염", ["cat"], [O.meloxicamSusp, opt(O.gabapentin)]],
  ["acute-pain-sprain", "통증·수술", "급성 통증·염좌", ["dog"], [O.carprofenChew, opt(O.gabapentin)]],
  ["soft-tissue-surgery-discharge", "통증·수술", "연부조직 수술 후 퇴원", ["dog"], [O.meloxicamChew, O.gabapentin, opt(O.amoxClav), opt(O.tramadol)]],
  ["orthopedic-surgery-discharge", "통증·수술", "정형 수술 후 퇴원", ["dog"], [O.carprofen, O.gabapentin, O.cefalexin]],
  ["post-extraction", "통증·수술", "발치 후", ["dog", "cat"], [O.clindamycin, O.meloxicamChew, O.oralGel]],
  ["cat-hyperthyroidism", "내분비", "고양이 갑상선기능항진", ["cat"], [O.thiamazole, opt(O.amlodipineChew)]],
  ["epilepsy-maintenance", "신경·행동", "간질 유지", ["dog"], [O.phenobarbital, opt(O.gabapentin)]],
  ["separation-anxiety", "신경·행동", "분리불안", ["dog"], [O.clomipramine, opt(O.trazodone)]],
  ["cat-pre-visit-calming", "신경·행동", "고양이 내원 전 안정", ["cat"], [O.pregabalin, opt(O.gabapentin)]],
  ["dog-routine-parasite", "예방", "개 정기 구충", ["dog"], [O.milbemycinPraziquantel, O.fipronilPermethrin]],
  ["cat-routine-parasite", "예방", "고양이 정기 구충", ["cat"], [O.sarolanerSelamectin, O.emodepsidePraziquantel]],
  ["puppy-kitten-parasite", "예방", "자견·자묘 구충", ["dog", "cat"], [O.emodepsideToltrazuril, O.selamectin]],
  ["steroid-course", "기타", "스테로이드 처방", ["dog", "cat"], [O.prednisolone, O.famotidine]],
  ["cat-hcm-thromboprophylaxis", "심장·혈압", "고양이 심근증 혈전 예방", ["cat"], [O.clopidogrel, opt(O.furosemide)]],
  ["diabetes-management", "내분비", "당뇨 관리", ["dog", "cat"], [O.insulin]],
];

function authoringSha256() {
  return createHash("sha256").update(canonicalize({ newProducts, koreanNames, sets })).digest("hex");
}

function finishPreset(preset) { return { ...preset, contentSha256: publisherContentHash(preset) }; }
const round = value => Math.round(value * 1e6) / 1e6;

export function newRecord(p, fieldPolicyKeys, sourceArtifactSha256 = authoringSha256(), instructionScope = "PR-026 세트 구성용 합성 개별 오더") {
  const masterKey = cd(p.key);
  const theoretical = p.dose * counts[p.frequency] * p.days;
  const total = round(Math.ceil(round(theoretical / p.increment)) * p.increment);
  const sourceUri = dm(p.en);
  const authority = { schemaVersion: 2, calculationMode: "product_unit", dispenseUnit: p.unit,
    preparationPolicy: { quantityScope: "course_total", increment: p.increment, roundingMode: "up", displayPrecision: p.increment === 1 ? 0 : p.increment === 0.1 ? 1 : 2 },
    productReference: { referenceKey: `cd01.product.${p.key}`, productName: p.en, dosageForm: p.dosageForm, strengthDescription: p.strength,
      sourceUri, referenceSpecies: ["human"], clinicalUseAllowed: false } };
  const defaults = { doseBasis: "patient", dose: p.dose, doseUnit: p.unit, route: p.route, frequency: p.frequency, durationDays: p.days,
    totalQuantity: total, totalQuantityUnit: p.unit, compoundNote: "합성 데모 계수; 체중별 임상 처방값이 아님", guardianNote: p.guardianNote,
    extraLabelSpeciesConfirmed: false, planOrderAuthority: authority };
  const fieldPolicies = Object.fromEntries(fieldPolicyKeys.map(key => [key, Object.hasOwn(defaults, key) ? "preset_fixed" : "not_applicable"]));
  const preset = finishPreset({ presetId: uuidV5(`preset:cd01:${p.key}`), presetKey: `preset:cd01:${p.key}`, presetRevision: 1,
    clinicalOrderType: "dispensing", detailSchemaVersion: 1, defaultDetailInputs: defaults, fieldPolicies,
    provenance: { prototypeContract: status, generatorProfileKey: `cd01.product.${p.key}`, sourceType: "official-identity-plus-synthetic-functional-fixture",
      productSourceUri: sourceUri, referenceSpecies: ["human"], syntheticTargetSpecies: [...p.species].sort(),
      fieldEvidence: { productIdentity: "identity_search_reference", strengthDescription: "identity_search_reference", referenceSpecies: "identity_search_reference",
        dose: "synthetic_assumption", frequency: "synthetic_assumption", durationDays: "synthetic_assumption",
        totalQuantity: "derived_synthetic_course_preparation", syntheticTargetSpecies: "synthetic_assumption", preparationPolicy: "synthetic_assumption" },
      clinicalUseNotice: notice, instructionScope },
    presetStatus: "synthetic_unreviewed", clinicalUseAllowed: false, sourceArtifactSha256 });
  return { masterKey, recordType: "order", lifecycleStatus: "published", safetyStatus: "normal", safetyReason: null,
    names: [{ languageCode: "ko", nameKind: "preferred", name: p.ko, searchable: true, sortOrder: 0 },
      { languageCode: "en", nameKind: "alias", name: p.en, searchable: true, sortOrder: 1 }],
    source: { sourceType: "synthetic", title: "PR-026 synthetic product order for master dispensing sets", referenceUri: sourceUri,
      sourceVersion: "cd01.product.v1", accessedAt: "2026-12-16", licenseNotes: "Public identity search reference; synthetic functional values, not clinically validated or authorized for real use." },
    detail: { classificationPathKey: "cm.path.dispensing", defaultSalesUnitCode: "case", defaultBillingReflectionEnabled: true,
      defaultQuantity: 1, species: [...p.species].sort(), adminSubcategoryCode: p.sub, labFamilyCode: null, executionPreset: preset } };
}

function renamedRecord(snapshot) {
  const slug = snapshot.masterKey.replace("cm.order.dispensing-wp03.", "");
  const ko = koreanNames[slug];
  if (!ko) throw new Error(`missing_korean_name:${slug}`);
  const { revision, labOrderProfiles, ...record } = snapshot;
  const english = snapshot.names.find(name => name.languageCode === "en" && name.nameKind === "preferred");
  const preset = snapshot.detail.executionPreset;
  return { ...record,
    names: [{ languageCode: "ko", nameKind: "preferred", name: ko, searchable: true, sortOrder: 0 },
      { languageCode: "en", nameKind: "alias", name: english.name, searchable: true, sortOrder: 1 }],
    detail: { ...record.detail, executionPreset: finishPreset({ ...preset, presetRevision: preset.presetRevision + 1 }) } };
}

export function buildRelease() {
  const snapshots = JSON.parse(readFileSync(resolve(root, `${dir}/wp03-current.snapshot.json`), "utf8")).records;
  if (snapshots.length !== 19) throw new Error("wp03_snapshot_count");
  const fieldPolicyKeys = Object.keys(snapshots[0].detail.executionPreset.fieldPolicies);
  const records = [...snapshots.map(renamedRecord), ...newProducts.map(p => newRecord(p, fieldPolicyKeys))]
    .sort((a, b) => a.masterKey.localeCompare(b.masterKey));
  const known = new Set(Object.values(O));
  const dispensingSets = sets.map(([slug, group, name, species, members]) => {
    const masterKey = `cm.set.dispensing.${slug}`;
    return { schemaVersion: 1, id: uuidV5(`dispensing-set:${masterKey}:1`), masterKey, revision: 1, displayName: name, group,
      targetSpecies: species, members: members.map(m => {
        const key = Array.isArray(m) ? m[1] : m;
        if (!key || !known.has(key)) throw new Error(`unknown_member:${slug}`);
        return { memberKey: key, defaultIncluded: !Array.isArray(m) };
      }) };
  });
  if (dispensingSets.length !== 47 || new Set(dispensingSets.map(s => s.masterKey)).size !== 47) throw new Error("set_count");
  if (records.length !== 30) throw new Error("record_count");
  const payload = { releaseKey: "cm.release.dispensing-sets.2026-12-16.v1",
    releaseNotes: "CLINICAL-MASTER-PR-026: 47 master dispensing sets, 11 new synthetic dispensing orders, Korean names for 19 WP-03 orders. Demo only, not clinically validated.",
    adoptionScope: "payload", publishedByLabel: "CLiAR demo owner (PR-026)", records, dispensingSets };
  const memberKeys = [...new Set(dispensingSets.flatMap(s => s.members.map(m => m.memberKey)))].sort();
  return { schemaVersion: 1, applied: false, payload, memberKeys, counts: { records: records.length, newOrders: newProducts.length, renamed: snapshots.length, sets: dispensingSets.length, distinctMembers: memberKeys.length } };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const artifact = buildRelease();
  writeFileSync(resolve(root, outputPath), `${JSON.stringify(artifact, null, 1)}\n`);
  console.log(JSON.stringify({ outputPath, ...artifact.counts }));
}

// Cheongdam prices for the 11 new master orders: reused from the Cheongdam
// workspace_custom rows of the same product (7) or authored (4).
export const cheongdamNewOrderPrices = {
  "oclacitinib-5-4mg-tablet": 3850, "clopidogrel-75mg-tablet": 1100, "prazosin-1mg-capsule": 770,
  "theophylline-100mg-sr-tablet": 550, "spherical-carbon-200mg-capsule": 990, "insulin-glargine-100iu-10ml": 71500,
  "chlorhexidine-0-12-oral-gel": 22000, "ondansetron-4mg-tablet": 1650, "sucralfate-1g-tablet": 660,
  "tramadol-50mg-tablet": 880, "trazodone-50mg-tablet": 770,
};

// Workspace apply script. Run as an active Cheongdam hospital admin
// (auth context set by the operator). One transaction; any failure rolls back.
export function buildCheongdamApplySql(artifact, workspaceId = "workspace-clair-cheongdam") {
  const q = value => `'${String(value).replaceAll("'", "''")}'`;
  const releaseKey = artifact.payload.releaseKey;
  const names = artifact.payload.records.filter(r => r.masterKey.startsWith("cm.order.dispensing-wp03."))
    .map(r => [r.masterKey, r.names.find(n => n.nameKind === "preferred").name]);
  const prices = Object.entries(cheongdamNewOrderPrices).map(([key, price]) => [cd(key), price]);
  const values = rows => rows.map(([k, v]) => `(${q(k)},${typeof v === "number" ? v : q(v)})`).join(",\n  ");
  return `-- CLINICAL-MASTER-PR-026 Cheongdam apply. Generated; do not edit by hand.
do $apply$
declare ws text:=${q(workspaceId)}; rel uuid; r record; result jsonb; n int:=0;
begin
  select id into strict rel from master.master_releases where release_key=${q(releaseKey)};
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
  ${values(names)}) v(master_key,name), master.master_records m
  where m.master_key=v.master_key and c.workspace_id=ws and c.source_master_record_id=m.id and c.source_master_revision=m.current_revision;
  get diagnostics n=row_count; if n<>19 then raise exception 'pr026_expected_19_names:%',n; end if;
  update public.order_catalog_items c set price_krw=v.price, pricing_rule=jsonb_set(coalesce(c.pricing_rule,'{}'),'{priceKrw}',to_jsonb(v.price),true),
    catalog_revision=c.catalog_revision+1, updated_at=now(),
    customized_fields=(select coalesce(array_agg(distinct f order by f),'{}') from unnest(coalesce(c.customized_fields,'{}')||array['priceKrw']) f),
    customization_state=case when c.customization_state='detached' then 'detached' else 'customized' end,
    last_customized_at=now(), last_customized_by_user_id=auth.uid()
  from (values
  ${values(prices)}) v(master_key,price), master.master_records m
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
`;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const artifact = JSON.parse(readFileSync(resolve(root, outputPath), "utf8"));
  writeFileSync(resolve(root, `${dir}/cheongdam-apply.non-applied.v1.sql`), buildCheongdamApplySql(artifact));
}
