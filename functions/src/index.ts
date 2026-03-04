import { setGlobalOptions } from "firebase-functions";

/**
 * Global Cloud Function options.
 * maxInstances limits cost during unexpected traffic spikes.
 */
setGlobalOptions({ maxInstances: 10 });

/**
 * Task 2 — Patient Pipeline Automation
 * Triggered on update of /patients/{patientId} when status changes.
 */
export { onPatientStageChange } from "./patientFunctions";

/**
 * Task 4 — Gemini AI Medical Document Summariser
 * Triggered on create of /patients/{patientId}/documents/{docId}.
 * Only processes documents of type "medical_record".
 */
export { summariseMedicalDocument } from "./summariseMedicalDocument";
