/**
 * summariseMedicalDocument.ts
 *
 * Firestore-triggered Cloud Function.
 * Fires when a new document is created under /patients/{patientId}/documents/{docId}.
 * Only processes documents of type "medical_record".
 *
 * Flow:
 *  1. Read storageRef from the new Firestore document.
 *  2. Download the file from Firebase Storage.
 *  3. Send file bytes to Gemini 1.5 Flash with a structured-JSON prompt.
 *  4. Parse the Gemini response into AiSummary fields.
 *  5. Write aiSummary back to the Firestore document.
 *  6. Create an in-app notification for the assigned case manager.
 *  7. Handle non-medical documents and Gemini failures gracefully.
 *
 * Prompting strategy:
 *  - System prompt instructs Gemini to ONLY return a JSON object — no prose.
 *  - JSON schema is explicitly required in the prompt so the model cannot deviate.
 *  - Language instruction ensures English output regardless of source language.
 *  - Confidence field asks the model to self-evaluate (0–1 float).
 */

import { onDocumentCreated } from "firebase-functions/v2/firestore";
import * as logger from "firebase-functions/logger";
import * as admin from "firebase-admin";
import { GoogleGenerativeAI, HarmCategory, HarmBlockThreshold } from "@google/generative-ai";
import { COLLECTIONS } from "./constants";
import type { AppDocumentType } from "./types";

if (admin.apps.length === 0) {
    admin.initializeApp();
}

const db = admin.firestore();
const storage = admin.storage();

// Types

/**
 * Structured AI extraction result written to Firestore.
 */
export interface AiSummary {
    diagnosis: string;
    medications: string[];
    allergies: string[];
    keyFindings: string;           // Plain English 2–3 sentence summary
    recommendedSpecialty: string;  // E.g. "Cardiology", "Oncology"
    confidence: number;            // 0.0 – 1.0 model self-assessment
    processedAt: admin.firestore.Timestamp;
    modelVersion: string;
}

/** Subset of the Firestore patient document record we need. */
interface PatientDocRecord {
    type: AppDocumentType;
    storageRef: string;
}

/** Subset of the patient root document we need. */
interface PatientRecord {
    name: string;
    caseManagerId: string;
}

// Constants

const SUPPORTED_MEDICAL_TYPE: AppDocumentType = "medical_record";
const MODEL_NAME = "gemini-1.5-flash";
const MAX_RETRIES = 3;
const BASE_DELAY_MS = 1000; // Exponential backoff base

// Main Function

export const summariseMedicalDocument = onDocumentCreated(
    `${COLLECTIONS.PATIENTS}/{patientId}/${COLLECTIONS.DOCUMENTS}/{docId}`,
    async (event) => {
        const snapshot = event.data;
        if (!snapshot) {
            logger.error("No snapshot data on document create event.");
            return;
        }

        const { patientId, docId } = event.params;
        const docRecord = snapshot.data() as PatientDocRecord;

        // Step 1: Gate on document type
        if (docRecord.type !== SUPPORTED_MEDICAL_TYPE) {
            logger.info(
                `Skipping document ${docId} for patient ${patientId}: ` +
                `type "${docRecord.type}" is not a medical_record.`
            );
            return;
        }

        if (!docRecord.storageRef) {
            logger.error(`Document ${docId} has no storageRef. Aborting.`);
            return;
        }

        logger.info(`Starting AI summarisation for patient=${patientId}, doc=${docId}`);

        // Step 2: Download file from Firebase Storage
        let fileBuffer: Buffer;
        let mimeType: string;
        try {
            ({ fileBuffer, mimeType } = await downloadFromStorage(docRecord.storageRef));
        } catch (err) {
            logger.error("Storage download failed:", err);
            await markSummaryFailed(patientId, docId, "Storage download failed.");
            return;
        }

        // Step 3: Call Gemini with retry + exponential backoff
        let aiSummary: AiSummary;
        try {
            aiSummary = await callGeminiWithRetry(fileBuffer, mimeType, patientId, docId);
        } catch (err) {
            logger.error("Gemini summarisation failed after retries:", err);
            await markSummaryFailed(patientId, docId, "AI extraction failed after retries.");
            return;
        }

        // Step 4: Write aiSummary to the Firestore document record
        // Step 5: Create notification for the case manager
        // Both written atomically in a batch.
        try {
            await writeSummaryAndNotification(patientId, docId, aiSummary);
            logger.info(`AI summary written for patient=${patientId}, doc=${docId}`);
        } catch (err) {
            logger.error("Firestore write failed after AI extraction:", err);
            // Non-fatal: summary was extracted; log and continue.
        }
    }
);

// Storage Helper

/**
 * Downloads a file from Firebase Storage and returns its bytes + MIME type.
 * storageRef is expected to be a full GCS path, e.g. "patients/p1/docs/record.pdf"
 */
async function downloadFromStorage(
    storageRef: string
): Promise<{ fileBuffer: Buffer; mimeType: string }> {
    const bucket = storage.bucket(); // Default bucket
    const file = bucket.file(storageRef);

    const [fileBuffer] = await file.download();
    const [metadata] = await file.getMetadata();
    const mimeType = (metadata.contentType as string) || "application/octet-stream";

    logger.info(`Downloaded ${storageRef}: ${fileBuffer.length} bytes, mime=${mimeType}`);
    return { fileBuffer, mimeType };
}

// Gemini Helper

/**
 * Gemini structured-extraction prompt.
 *
 * Design decisions:
 *  - Instructs model to return ONLY a JSON object — no markdown or prose.
 *  - Explicitly lists field names, types, and expectations.
 *  - Asks for English output regardless of source document language.
 *  - Requests a confidence score so downstream consumers can threshold.
 *  - If the document is clearly not a medical record, returns { notMedical: true }.
 */
const EXTRACTION_PROMPT = `
You are a medical document analysis assistant. Analyse the attached document and extract the following information.

IMPORTANT RULES:
1. Respond ONLY with a valid JSON object — no markdown, no explanations, no code fences.
2. If the document is NOT a medical record (e.g. passport, hotel booking, invoice), return exactly: {"notMedical":true}
3. Always write the summary in English, even if the source document is in another language.
4. If a field cannot be determined from the document, use an empty string or empty array.

Required JSON schema:
{
  "diagnosis": "string — primary diagnosis or chief complaint",
  "medications": ["string array — current medications listed in the document"],
  "allergies": ["string array — documented allergies or intolerances"],
  "keyFindings": "string — plain English 2 to 3 sentence summary of the most important clinical findings",
  "recommendedSpecialty": "string — best-matched medical specialty to review this patient, e.g. Cardiology, Oncology, Orthopaedics",
  "confidence": number between 0.0 and 1.0 indicating how confident you are in the accuracy of your extraction
}
`.trim();

/**
 * Calls Gemini with exponential backoff on rate-limit (429) errors.
 */
async function callGeminiWithRetry(
    fileBuffer: Buffer,
    mimeType: string,
    patientId: string,
    docId: string
): Promise<AiSummary> {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
        throw new Error("GEMINI_API_KEY environment variable is not set.");
    }

    const genAI = new GoogleGenerativeAI(apiKey);
    const model = genAI.getGenerativeModel({
        model: MODEL_NAME,
        safetySettings: [
            { category: HarmCategory.HARM_CATEGORY_DANGEROUS_CONTENT, threshold: HarmBlockThreshold.BLOCK_NONE },
            { category: HarmCategory.HARM_CATEGORY_HARASSMENT, threshold: HarmBlockThreshold.BLOCK_NONE },
            { category: HarmCategory.HARM_CATEGORY_HATE_SPEECH, threshold: HarmBlockThreshold.BLOCK_NONE },
            { category: HarmCategory.HARM_CATEGORY_SEXUALLY_EXPLICIT, threshold: HarmBlockThreshold.BLOCK_NONE },
        ],
        generationConfig: {
            temperature: 0.1,         // Low temperature for deterministic extraction
            responseMimeType: "application/json", // Force JSON output mode
        },
    });

    let lastError: unknown;

    for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
        try {
            logger.info(`Gemini API call attempt ${attempt}/${MAX_RETRIES} for doc=${docId}`);

            const result = await model.generateContent([
                {
                    inlineData: {
                        data: fileBuffer.toString("base64"),
                        mimeType,
                    },
                },
                EXTRACTION_PROMPT,
            ]);

            const rawText = result.response.text().trim();
            return parseGeminiResponse(rawText, docId);
        } catch (err: unknown) {
            lastError = err;
            const isRateLimit = isRateLimitError(err);

            if (!isRateLimit || attempt === MAX_RETRIES) {
                throw err;
            }

            const delayMs = BASE_DELAY_MS * Math.pow(2, attempt - 1);
            logger.warn(`Rate limit hit (attempt ${attempt}). Retrying in ${delayMs}ms…`);
            await sleep(delayMs);
        }
    }

    throw lastError;
}

/**
 * Parses the raw Gemini JSON response string into AiSummary.
 * Throws if the response is not medical or is structurally invalid.
 */
function parseGeminiResponse(rawText: string, docId: string): AiSummary {
    let parsed: Record<string, unknown>;
    try {
        parsed = JSON.parse(rawText);
    } catch {
        throw new Error(`Gemini returned non-JSON for doc=${docId}: ${rawText.substring(0, 200)}`);
    }

    // Non-medical document gate
    if (parsed.notMedical === true) {
        throw new Error(`Document ${docId} was identified as non-medical by Gemini. Aborting.`);
    }

    // Validate required fields exist
    const required: (keyof AiSummary)[] = ["diagnosis", "medications", "allergies", "keyFindings", "recommendedSpecialty"];
    for (const field of required) {
        if (!(field in parsed)) {
            logger.warn(`Gemini response missing field "${field}" for doc=${docId}. Defaulting.`);
        }
    }

    return {
        diagnosis: String(parsed.diagnosis ?? ""),
        medications: Array.isArray(parsed.medications) ? parsed.medications.map(String) : [],
        allergies: Array.isArray(parsed.allergies) ? parsed.allergies.map(String) : [],
        keyFindings: String(parsed.keyFindings ?? ""),
        recommendedSpecialty: String(parsed.recommendedSpecialty ?? ""),
        confidence: typeof parsed.confidence === "number"
            ? Math.max(0, Math.min(1, parsed.confidence))
            : 0.5,
        processedAt: admin.firestore.Timestamp.now(),
        modelVersion: MODEL_NAME,
    };
}

// Firestore Writes

/**
 * Atomically writes the AI summary to the document record and
 * creates a notification for the case manager.
 */
async function writeSummaryAndNotification(
    patientId: string,
    docId: string,
    aiSummary: AiSummary
): Promise<void> {
    const batch = db.batch();

    // 4. Write aiSummary to the document record
    const docRef = db
        .collection(COLLECTIONS.PATIENTS)
        .doc(patientId)
        .collection(COLLECTIONS.DOCUMENTS)
        .doc(docId);
    batch.update(docRef, { aiSummary });

    // 5. Create notification for the case manager
    const patientSnap = await db.collection(COLLECTIONS.PATIENTS).doc(patientId).get();
    const patientData = patientSnap.data() as PatientRecord | undefined;
    const patientName = patientData?.name ?? "Unknown Patient";
    const caseManagerId = patientData?.caseManagerId;

    if (caseManagerId) {
        const notifRef = db.collection(COLLECTIONS.NOTIFICATIONS).doc();
        batch.set(notifRef, {
            userId: caseManagerId,
            title: "AI Summary Ready",
            message: `AI summary ready for ${patientName}. Confidence: ${aiSummary.confidence.toFixed(0)}%.`,
            read: false,
            createdAt: admin.firestore.Timestamp.now(),
            patientId,
            docId,
        });
    }

    await batch.commit();
}

/**
 * Marks the document with a failed AI processing status so staff are aware.
 */
async function markSummaryFailed(
    patientId: string,
    docId: string,
    reason: string
): Promise<void> {
    try {
        await db
            .collection(COLLECTIONS.PATIENTS)
            .doc(patientId)
            .collection(COLLECTIONS.DOCUMENTS)
            .doc(docId)
            .update({
                "aiSummary.error": reason,
                "aiSummary.processedAt": admin.firestore.Timestamp.now(),
            });
    } catch {
        // Best-effort — don't throw from error handler
    }
}

// Utilities

function sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRateLimitError(err: unknown): boolean {
    const message = err instanceof Error ? err.message : String(err);
    return message.includes("429") || message.toLowerCase().includes("rate limit");
}
