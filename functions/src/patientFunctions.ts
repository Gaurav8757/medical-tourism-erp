import { onDocumentUpdated } from "firebase-functions/v2/firestore";
import * as logger from "firebase-functions/logger";
import * as admin from "firebase-admin";
import { emailService } from "./services/emailService";
import { schedulerService } from "./services/schedulerService";
import { PATIENT_STATUS, COLLECTIONS, TASK_TITLES } from "./constants";
import { Patient } from "./types";

if (admin.apps.length === 0) {
    admin.initializeApp();
}

const db = admin.firestore();

/** Helper: hours from now as a Firestore Timestamp */
function hoursFromNow(hours: number): admin.firestore.Timestamp {
    const d = new Date();
    d.setHours(d.getHours() + hours);
    return admin.firestore.Timestamp.fromDate(d);
}

/** Helper: days from now as a Firestore Timestamp */
function daysFromNow(days: number): admin.firestore.Timestamp {
    const d = new Date();
    d.setDate(d.getDate() + days);
    return admin.firestore.Timestamp.fromDate(d);
}

/** Helper: create a pipeline entry and a case-manager task in one batch */
async function createPipelineAndTask(
    batch: admin.firestore.WriteBatch,
    patientId: string,
    stage: string,
    taskTitle: string,
    assignedTo: string,
    dueTs: admin.firestore.Timestamp
): Promise<void> {
    const now = admin.firestore.Timestamp.now();

    const pipelineRef = db
        .collection(COLLECTIONS.PATIENTS)
        .doc(patientId)
        .collection(COLLECTIONS.PIPELINE)
        .doc();
    batch.set(pipelineRef, { stage, enteredAt: now });

    const taskRef = db.collection(COLLECTIONS.TASKS).doc();
    batch.set(taskRef, {
        title: taskTitle,
        patientId,
        assignedTo,
        dueDate: dueTs,
        status: "pending",
        createdAt: now,
    });
}

/** Helper: create an in-app notification */
function createNotification(
    batch: admin.firestore.WriteBatch,
    userId: string,
    title: string,
    message: string
): void {
    const notifRef = db.collection(COLLECTIONS.NOTIFICATIONS).doc();
    batch.set(notifRef, {
        userId,
        title,
        message,
        createdAt: admin.firestore.Timestamp.now(),
        read: false,
    });
}

/**
 * Cloud Function triggered on update of /patients/{patientId}
 * Orchestrates automation based on patient stage transitions.
 */
export const onPatientStageChange = onDocumentUpdated(
    `${COLLECTIONS.PATIENTS}/{patientId}`,
    async (event) => {
        const snapshot = event.data;
        if (!snapshot) {
            logger.error("No data associated with the event");
            return;
        }

        const beforeData = snapshot.before.data() as Patient;
        const afterData = snapshot.after.data() as Patient;

        if (!beforeData || !afterData) {
            logger.error("Data is undefined");
            return;
        }

        const patientId = event.params.patientId;
        const oldStatus = beforeData.status;
        const newStatus = afterData.status;

        if (oldStatus === newStatus) {
            logger.info("Status did not change, skipping automation");
            return;
        }

        logger.info(
            `Patient ${patientId} status changed from ${oldStatus} to ${newStatus}`
        );

        type Transition = `${string}->${string}`;
        const transition: Transition = `${oldStatus}->${newStatus}`;

        try {
            switch (transition) {
                // Stage 1 → 2: Inquiry → Qualified
                case `${PATIENT_STATUS.INQUIRY}->${PATIENT_STATUS.QUALIFIED}`:
                    await handleInquiryToQualified(patientId, afterData);
                    break;

                // Stage 2 → 3: Qualified → Consultation Booked
                case `${PATIENT_STATUS.QUALIFIED}->${PATIENT_STATUS.CONSULTATION_BOOKED}`:
                    await handleGenericTransition(
                        patientId,
                        afterData,
                        PATIENT_STATUS.CONSULTATION_BOOKED,
                        "Consultation Booked",
                        `Patient ${afterData.name} has booked a consultation.`,
                        TASK_TITLES.INTAKE_REVIEW,
                        hoursFromNow(24)
                    );
                    break;

                // ── Stage 3 → 4: Consultation Booked → Consultation Done ───────────
                case `${PATIENT_STATUS.CONSULTATION_BOOKED}->${PATIENT_STATUS.CONSULTATION_DONE}`:
                    await handleConsultationBookedToDone(patientId, afterData);
                    break;

                // ── Stage 4 → 5: Consultation Done → Medical Review ───────────────
                case `${PATIENT_STATUS.CONSULTATION_DONE}->${PATIENT_STATUS.MEDICAL_REVIEW}`:
                    await handleGenericTransition(
                        patientId,
                        afterData,
                        PATIENT_STATUS.MEDICAL_REVIEW,
                        "Medical Review Started",
                        `Medical review in progress for ${afterData.name}.`,
                        TASK_TITLES.TREATMENT_PROPOSAL,
                        hoursFromNow(48)
                    );
                    break;

                // ── Stage 5 → 6: Medical Review → Quote Issued ────────────────────
                case `${PATIENT_STATUS.MEDICAL_REVIEW}->${PATIENT_STATUS.QUOTE_ISSUED}`:
                    await handleGenericTransition(
                        patientId,
                        afterData,
                        PATIENT_STATUS.QUOTE_ISSUED,
                        "Quote Issued",
                        `Treatment quote has been sent to ${afterData.name}.`,
                        TASK_TITLES.SEND_QUOTE,
                        hoursFromNow(72)
                    );
                    break;

                // ── Stage 6 → 7: Quote Issued → Quote Accepted ───────────────────
                case `${PATIENT_STATUS.QUOTE_ISSUED}->${PATIENT_STATUS.QUOTE_ACCEPTED}`:
                    await handleGenericTransition(
                        patientId,
                        afterData,
                        PATIENT_STATUS.QUOTE_ACCEPTED,
                        "Quote Accepted",
                        `${afterData.name} has accepted the treatment quote.`,
                        TASK_TITLES.SIGN_AGREEMENT,
                        daysFromNow(3)
                    );
                    break;

                // ── Stage 7 → 8: Quote Accepted → Payment Partial ────────────────
                case `${PATIENT_STATUS.QUOTE_ACCEPTED}->${PATIENT_STATUS.PAYMENT_PARTIAL}`:
                    await handleGenericTransition(
                        patientId,
                        afterData,
                        PATIENT_STATUS.PAYMENT_PARTIAL,
                        "Deposit Received",
                        `Deposit payment received from ${afterData.name}.`,
                        TASK_TITLES.COLLECT_DEPOSIT,
                        daysFromNow(2)
                    );
                    break;

                // ── Stage 8 → 9: Payment Partial → Travel Booked ─────────────────
                case `${PATIENT_STATUS.PAYMENT_PARTIAL}->${PATIENT_STATUS.TRAVEL_BOOKED}`:
                    await handleGenericTransition(
                        patientId,
                        afterData,
                        PATIENT_STATUS.TRAVEL_BOOKED,
                        "Travel Arranged",
                        `Travel and visa documents arranged for ${afterData.name}.`,
                        TASK_TITLES.ARRANGE_TRAVEL,
                        daysFromNow(5)
                    );
                    break;

                // ── Stage 9 → 10: Travel Booked → Arrived ────────────────────────
                case `${PATIENT_STATUS.TRAVEL_BOOKED}->${PATIENT_STATUS.ARRIVED}`:
                    await handleGenericTransition(
                        patientId,
                        afterData,
                        PATIENT_STATUS.ARRIVED,
                        "Patient Arrived",
                        `${afterData.name} has arrived. Coordinate arrival logistics.`,
                        TASK_TITLES.COORDINATE_ARRIVAL,
                        hoursFromNow(4)
                    );
                    break;

                // ── Stage 10 → 11: Arrived → Treatment ───────────────────────────
                case `${PATIENT_STATUS.ARRIVED}->${PATIENT_STATUS.TREATMENT}`:
                    await handleGenericTransition(
                        patientId,
                        afterData,
                        PATIENT_STATUS.TREATMENT,
                        "Treatment Started",
                        `${afterData.name} has started treatment.`,
                        TASK_TITLES.COORDINATE_TREATMENT,
                        hoursFromNow(24)
                    );
                    break;

                // ── Stage 11 → 12: Treatment → Recovery ──────────────────────────
                case `${PATIENT_STATUS.TREATMENT}->${PATIENT_STATUS.RECOVERY}`:
                    await handleGenericTransition(
                        patientId,
                        afterData,
                        PATIENT_STATUS.RECOVERY,
                        "Recovery Phase",
                        `${afterData.name} is now in recovery.`,
                        TASK_TITLES.RECOVERY_CHECK,
                        daysFromNow(3)
                    );
                    break;

                // ── Stage 12 → 13: Recovery → Completed ──────────────────────────
                case `${PATIENT_STATUS.RECOVERY}->${PATIENT_STATUS.COMPLETED}`:
                    await handleRecoveryToCompleted(patientId, afterData);
                    break;

                default:
                    logger.info(
                        `No automation defined for transition ${oldStatus} → ${newStatus}`
                    );
            }
        } catch (error) {
            logger.error(
                `Error processing stage change for patient ${patientId}:`,
                error
            );
        }
    }
);

// ──────────────────────────────────────────────────────────────────────────────
// Specific Handlers
// ──────────────────────────────────────────────────────────────────────────────

/**
 * Handles Inquiry → Qualified transition.
 */
async function handleInquiryToQualified(patientId: string, patientData: Patient) {
    const batch = db.batch();

    await createPipelineAndTask(
        batch,
        patientId,
        PATIENT_STATUS.QUALIFIED,
        TASK_TITLES.INTAKE_REVIEW,
        patientData.caseManagerId,
        hoursFromNow(48)
    );

    createNotification(
        batch,
        patientData.caseManagerId,
        "Patient Qualified",
        `Patient ${patientData.name} has been moved to Qualified stage.`
    );

    await batch.commit();
    logger.info(`Batch commit successful for patient ${patientId} (Qualified)`);

    // Send welcome email (non-blocking)
    emailService.sendWelcomeEmail(patientData.email, patientData.name).catch((err) => {
        logger.error(`Failed to send welcome email for patient ${patientId}:`, err);
    });
}

/**
 * Generic handler for simple stage transitions.
 */
async function handleGenericTransition(
    patientId: string,
    patientData: Patient,
    stage: string,
    notifTitle: string,
    notifMessage: string,
    taskTitle: string,
    dueTs: admin.firestore.Timestamp
) {
    const batch = db.batch();

    await createPipelineAndTask(
        batch,
        patientId,
        stage,
        taskTitle,
        patientData.caseManagerId,
        dueTs
    );

    createNotification(batch, patientData.caseManagerId, notifTitle, notifMessage);

    await batch.commit();
    logger.info(`Batch commit successful for patient ${patientId} (${stage})`);
}

/**
 * Handles Consultation Booked → Consultation Done transition.
 */
async function handleConsultationBookedToDone(patientId: string, patientData: Patient) {
    const batch = db.batch();

    await createPipelineAndTask(
        batch,
        patientId,
        PATIENT_STATUS.CONSULTATION_DONE,
        TASK_TITLES.TREATMENT_PROPOSAL,
        patientData.caseManagerId,
        hoursFromNow(24)
    );

    createNotification(
        batch,
        patientData.caseManagerId,
        "Consultation Completed",
        `Consultation done for ${patientData.name}. Draft treatment proposal.`
    );

    // Mark most recent appointment as completed
    const appointmentsQuery = await db
        .collection(COLLECTIONS.APPOINTMENTS)
        .where("patientId", "==", patientId)
        .orderBy("scheduledAt", "desc")
        .limit(1)
        .get();

    if (!appointmentsQuery.empty) {
        batch.update(appointmentsQuery.docs[0].ref, { status: "completed" });
    }

    await batch.commit();
    logger.info(`Batch commit successful for patient ${patientId} (Consultation Done)`);

    // Schedule follow-up reminder (non-blocking)
    schedulerService.scheduleFollowUp(patientId, daysFromNow(3).toDate()).catch((err) => {
        logger.error(`Failed to schedule follow-up for patient ${patientId}:`, err);
    });
}

/**
 * Handles Recovery → Completed transition.
 */
async function handleRecoveryToCompleted(patientId: string, patientData: Patient) {
    const batch = db.batch();

    await createPipelineAndTask(
        batch,
        patientId,
        PATIENT_STATUS.COMPLETED,
        TASK_TITLES.FOLLOW_UP,
        patientData.caseManagerId,
        daysFromNow(7)
    );

    createNotification(
        batch,
        patientData.caseManagerId,
        "Journey Completed 🎉",
        `${patientData.name} has completed their medical journey. Send follow-up survey.`
    );

    await batch.commit();
    logger.info(`Batch commit successful for patient ${patientId} (Completed)`);

    // Schedule final follow-up (non-blocking)
    schedulerService.scheduleFollowUp(patientId, daysFromNow(14).toDate()).catch((err) => {
        logger.error(`Failed to schedule final follow-up for patient ${patientId}:`, err);
    });
}
