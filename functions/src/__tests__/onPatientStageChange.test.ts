/**
 * __tests__/onPatientStageChange.test.ts
 *
 * Unit tests for the patient pipeline stage-change Cloud Function.
 *
 * Strategy: Firebase Functions v2 + firebase-functions-test v3 requires
 * testing by calling the run() handler directly, not via test.wrap().
 * We mock firebase-admin's Firestore and test the business logic only.
 */

import { emailService } from "../services/emailService";
import { schedulerService } from "../services/schedulerService";

// Batch mock (declared before jest.mock so factory closure can reference it)   
const mockBatch = {
    set: jest.fn(),
    update: jest.fn(),
    commit: jest.fn().mockResolvedValue({}),
};

const mockGet = jest.fn().mockResolvedValue({
    empty: false,
    docs: [{ ref: {} }],
});

const mockDb = {
    batch: jest.fn(() => mockBatch),
    collection: jest.fn(() => ({
        doc: jest.fn(() => ({
            collection: jest.fn(() => ({
                doc: jest.fn(() => ({})),
            })),
        })),
        where: jest.fn(() => ({
            orderBy: jest.fn(() => ({
                limit: jest.fn(() => ({ get: mockGet })),
            })),
        })),
    })),
};

// Mock firebase-admin

jest.mock("firebase-admin", () => {
    const makeTs = (d: Date) => ({ seconds: Math.floor(d.getTime() / 1000), nanoseconds: 0, toDate: () => d });
    const Timestamp = {
        now: () => makeTs(new Date()),
        fromDate: (d: Date) => makeTs(d),
    };
    return {
        apps: ["placeholder"], // Prevents re-initialization guard
        initializeApp: jest.fn(),
        firestore: Object.assign(() => mockDb, { Timestamp }),
    };
});

// Mock services
jest.mock("../services/emailService", () => ({
    emailService: { sendWelcomeEmail: jest.fn().mockResolvedValue(undefined) },
}));

jest.mock("../services/schedulerService", () => ({
    schedulerService: { scheduleFollowUp: jest.fn().mockResolvedValue(undefined) },
}));

// Import the module AFTER mocks are set up
import { onPatientStageChange } from "../patientFunctions";

// Event builder
/** Builds a minimal FirestoreEvent compatible with onDocumentUpdated handler shape. */
function makeEvent(beforeStatus: string, afterStatus: string) {
    const base = {
        name: "Jane Doe",
        email: "jane@example.com",
        caseManagerId: "cm-456",
        agentId: "agent-1",
        hospitalId: "hosp-1",
        phone: "+971500000000",
        nationality: "British",
        language: "en",
        createdAt: { seconds: 1700000000, nanoseconds: 0 },
    };

    const makeSnap = (data: Record<string, unknown>) => ({
        data: () => data,
        exists: true,
        id: "patient-001",
        ref: {},
    });

    return {
        data: {
            before: makeSnap({ ...base, status: beforeStatus }),
            after: makeSnap({ ...base, status: afterStatus }),
        },
        params: { patientId: "patient-001" },
        type: "google.cloud.firestore.document.v1.updated",
        id: "test-event-id",
        source: "//firestore.googleapis.com/",
        specversion: "1.0",
        time: new Date(),
        datacontenttype: "application/json",
        subject: "documents/patients/patient-001",
    };
}

/** Calls the underlying handler of the v2 Cloud Function directly. */
async function callHandler(event: ReturnType<typeof makeEvent>): Promise<void> {
    // Access the .run() method which firebase-functions v2 exposes
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return (onPatientStageChange as any).run(event);
}

describe("onPatientStageChange", () => {
    beforeEach(() => {
        jest.clearAllMocks();
        mockBatch.commit.mockResolvedValue({});
    });

    // Inquiry → Qualified
    describe("Inquiry → Qualified", () => {
        it("commits a Firestore batch with pipeline + notification + task", async () => {
            await callHandler(makeEvent("inquiry", "qualified"));
            expect(mockBatch.commit).toHaveBeenCalledTimes(1);
            expect(mockBatch.set.mock.calls.length).toBeGreaterThanOrEqual(3);
        });

        it("sends a welcome email to the patient", async () => {
            await callHandler(makeEvent("inquiry", "qualified"));
            expect(emailService.sendWelcomeEmail).toHaveBeenCalledWith(
                "jane@example.com",
                "Jane Doe"
            );
        });

        it("does NOT call scheduleFollowUp", async () => {
            await callHandler(makeEvent("inquiry", "qualified"));
            expect(schedulerService.scheduleFollowUp).not.toHaveBeenCalled();
        });
    });

    // Consultation Booked → Done
    describe("Consultation Booked → Consultation Done", () => {
        it("commits a Firestore batch", async () => {
            await callHandler(makeEvent("consultation_booked", "consultation_done"));
            expect(mockBatch.commit).toHaveBeenCalledTimes(1);
        });

        it("schedules a follow-up reminder ~3 days out", async () => {
            await callHandler(makeEvent("consultation_booked", "consultation_done"));
            expect(schedulerService.scheduleFollowUp).toHaveBeenCalledWith(
                "patient-001",
                expect.any(Date)
            );
            const callDate: Date = (schedulerService.scheduleFollowUp as jest.Mock).mock.calls[0][1];
            const diffDays = (callDate.getTime() - Date.now()) / (1000 * 60 * 60 * 24);
            // Accept 2.5–3.5 day range to avoid floating-point timing edge cases
            expect(diffDays).toBeGreaterThanOrEqual(2.5);
            expect(diffDays).toBeLessThanOrEqual(3.5);
        });

        it("does NOT send a welcome email", async () => {
            await callHandler(makeEvent("consultation_booked", "consultation_done"));
            expect(emailService.sendWelcomeEmail).not.toHaveBeenCalled();
        });
    });

    // Recovery → Completed 
    describe("Recovery → Completed", () => {
        it("commits a batch and schedules a final follow-up", async () => {
            await callHandler(makeEvent("recovery", "completed"));
            expect(mockBatch.commit).toHaveBeenCalledTimes(1);
            expect(schedulerService.scheduleFollowUp).toHaveBeenCalledWith(
                "patient-001",
                expect.any(Date)
            );
        });
    });

    // No-op on unchanged status
    describe("No status change", () => {
        it("performs no writes", async () => {
            await callHandler(makeEvent("qualified", "qualified"));
            expect(mockBatch.commit).not.toHaveBeenCalled();
            expect(emailService.sendWelcomeEmail).not.toHaveBeenCalled();
        });
    });

    // Unknown / non-sequential transition
    describe("Unknown transition", () => {
        it("does not throw", async () => {
            await expect(callHandler(makeEvent("inquiry", "recovery"))).resolves.not.toThrow();
        });
    });
});
