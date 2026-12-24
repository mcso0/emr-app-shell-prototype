import type { Guardian, Patient } from "@/types/emr-domain";

export type ReceptionPatientGuardianLookupItem = {
  patient: Patient;
  primaryGuardian?: Guardian;
  searchText?: string;
};

export type ReceptionPatientGuardianLookupResponse =
  | {
      ok: true;
      patients: ReceptionPatientGuardianLookupItem[];
      /** Only for `scope=all`: more patients remain after this page. */
      nextCursor?: string;
      enforcedBy: "reception-patient-guardian-lookup";
    }
  | {
      ok: false;
      error?: "db_read_failed" | "invalid_cursor" | "validation_failed";
      denialReason?:
        | "unauthenticated"
        | "inactive_user"
        | "workspace_membership_missing"
        | "workspace_membership_inactive"
        | "permission_missing";
      sessionStatus?: string;
      sessionReason?: string;
    };
