/**
 * Patient statuses for the pipeline (13 stages)
 */
export const PATIENT_STATUS = {
    INQUIRY: "inquiry",
    QUALIFIED: "qualified",
    CONSULTATION_BOOKED: "consultation_booked",
    CONSULTATION_DONE: "consultation_done",
    MEDICAL_REVIEW: "medical_review",
    QUOTE_ISSUED: "quote_issued",
    QUOTE_ACCEPTED: "quote_accepted",
    PAYMENT_PARTIAL: "payment_partial",
    TRAVEL_BOOKED: "travel_booked",
    ARRIVED: "arrived",
    TREATMENT: "treatment",
    RECOVERY: "recovery",
    COMPLETED: "completed",
} as const;

/**
 * Collection names for Firestore
 */
export const COLLECTIONS = {
    PATIENTS: "patients",
    PIPELINE: "pipeline",
    NOTIFICATIONS: "notifications",
    TASKS: "tasks",
    APPOINTMENTS: "appointments",
    INVOICES: "invoices",
    MESSAGES: "messages",
    DOCUMENTS: "documents",
};

/**
 * Task titles for automated task creation
 */
export const TASK_TITLES = {
    INTAKE_REVIEW: "Complete intake form review",
    TREATMENT_PROPOSAL: "Draft treatment proposal",
    SEND_QUOTE: "Send treatment quote to patient",
    SIGN_AGREEMENT: "Obtain quote acceptance agreement",
    COLLECT_DEPOSIT: "Collect deposit payment",
    ARRANGE_TRAVEL: "Arrange travel & visa documentation",
    COORDINATE_ARRIVAL: "Coordinate airport pickup & hotel",
    COORDINATE_TREATMENT: "Coordinate hospital treatment schedule",
    RECOVERY_CHECK: "Schedule recovery check-in call",
    FOLLOW_UP: "Send post-treatment follow-up survey",
};
