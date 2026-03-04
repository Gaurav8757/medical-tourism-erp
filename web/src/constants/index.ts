/**
 * 13 Stages of the Patient Journey
 */
export const STAGES = [
    "Inquiry",
    "Qualified",
    "Cons. Booked",
    "Cons. Done",
    "Med. Review",
    "Quote Issued",
    "Quote Accepted",
    "Deposit Paid",
    "Travel Booked",
    "Arrived",
    "Treatment",
    "Recovery",
    "Completed"
];

/**
 * Mapping of patient status strings to STAGES array indices
 */
export const STATUS_MAP: Record<string, number> = {
    "inquiry": 0,
    "qualified": 1,
    "consultation_booked": 2,
    "consultation_done": 3,
    "medical_review": 4,
    "quote_issued": 5,
    "quote_accepted": 6,
    "payment_partial": 7,
    "travel_booked": 8,
    "arrived": 9,
    "treatment": 10,
    "recovery": 11,
    "completed": 12
};

/**
 * Collection paths for Firestore
 */
export const COLLECTIONS = {
    PATIENTS: 'patients',
    NOTIFICATIONS: 'notifications',
    TASKS: 'tasks',
    INVOICES: 'invoices',
    APPOINTMENTS: 'appointments',
    DOCUMENTS: 'documents',
    MESSAGES: 'messages'
};
