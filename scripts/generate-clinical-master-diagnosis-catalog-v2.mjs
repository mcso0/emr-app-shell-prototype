#!/usr/bin/env node
// Builds the synthetic diagnosis catalog v2 authoring export from the reviewed
// taxonomy. Keys ending in "*" in the taxonomy are the 24 pilot records that
// were already published; their content is preserved byte-for-byte.
import { readFileSync, writeFileSync } from "node:fs";

const taxonomy = JSON.parse(readFileSync("tests/fixtures/clinical-master-diagnosis-catalog-v2-taxonomy.json", "utf8"));
const isPilot = (key) => key.endsWith("*");
const strip = (key) => key.replace(/\*$/, "");
const records = [];
const diagnosisCategoryLinks = [];

function addRecord(masterKey, recordType, detail, name, pilot) {
  records.push({
    masterKey,
    recordType,
    authoringStatus: "approved",
    lifecycleStatus: "published",
    safetyStatus: "normal",
    safetyReason: null,
    changeSummary: pilot ? "synthetic operational pilot v1" : "synthetic diagnosis catalog expansion v2",
    sourceAssertionScope: "synthetic system-flow testing only; no clinical authority",
    sourceNotes: "no external clinical source",
    sourceKey: "source.synthetic.operational-pilot.v1",
    names: [{ languageCode: "ko", nameKind: "preferred", name, searchable: true, sortOrder: 0 }],
    detail,
  });
}

taxonomy.forEach(([systemKey, systemName, groups], systemIndex) => {
  const systemMasterKey = `cm.diagnosis-category.system.${strip(systemKey)}`;
  addRecord(systemMasterKey, "diagnosis_category", { categoryKind: "system", sortOrder: systemIndex }, systemName, isPilot(systemKey));
  groups.forEach(([groupKey, groupName, diagnoses], groupIndex) => {
    const groupMasterKey = `cm.diagnosis-category.group.${strip(groupKey)}`;
    addRecord(
      groupMasterKey,
      "diagnosis_category",
      { categoryKind: "disease_group", parentMasterKey: systemMasterKey, sortOrder: groupIndex },
      groupName,
      isPilot(groupKey),
    );
    for (const [diagnosisKey, diagnosisName] of diagnoses) {
      const diagnosisMasterKey = `cm.diagnosis.${strip(diagnosisKey)}`;
      addRecord(diagnosisMasterKey, "diagnosis", {}, diagnosisName, isPilot(diagnosisKey));
      diagnosisCategoryLinks.push({ diagnosisMasterKey, categoryMasterKey: groupMasterKey, isPrimary: true, sortOrder: 0 });
    }
  });
});

const authoring = {
  schemaVersion: "clinical-master-airtable-authoring/v1",
  release: {
    releaseKey: "cm.release.airtable.diagnosis-catalog.v2",
    status: "approved",
    releaseNotes: "Synthetic diagnosis catalog v2 with expanded systems, disease groups, and diagnoses; explicitly non-authoritative.",
    publishedByLabel: "CLAiR synthetic operational master publisher",
    authoredByLabel: "CLAiR synthetic operational master author",
    reviewedByLabel: "CLAiR synthetic operational master reviewer",
    clinicalReviewerLabel: null,
    reviewReason: "Deterministic classification-search fixture; terminology scope review is not clinical approval.",
  },
  sources: [
    {
      sourceKey: "source.synthetic.operational-pilot.v1",
      sourceType: "synthetic",
      title: "CLAiR operational pilot fixture",
      referenceUri: null,
      sourceVersion: "v1",
      accessedAt: "2026-08-23",
      licenseNotes: "Synthetic structural data; not for clinical use.",
    },
  ],
  records: records.sort((left, right) => left.masterKey.localeCompare(right.masterKey)),
  classificationPaths: [],
  labPanelItems: [],
  labOrderProfiles: [],
  diagnosisCategoryLinks,
};

writeFileSync("tests/fixtures/clinical-master-diagnosis-catalog-v2-authoring.json", `${JSON.stringify(authoring, null, 2)}\n`);
