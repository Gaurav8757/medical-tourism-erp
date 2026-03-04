/**
 * seed.ts — Populates the Firebase Emulator with realistic dummy data.
 *
 * Usage:
 *   1. Start emulators:  firebase emulators:start
 *   2. Run seed:         npx ts-node --esm seed.ts
 *      OR compile first: npx tsc seed.ts && node seed.js
 *
 * Creates:
 *   - 2 users (1 admin/case_manager, 1 patient)
 *   - 3 patients with full data
 *   - appointments, messages, documents, invoices, tasks, notifications
 */

import { initializeApp } from "firebase-admin/app";
import { getFirestore, Timestamp } from "firebase-admin/firestore";
import { getAuth } from "firebase-admin/auth";

// ── Firebase Admin init (emulator) ───────────────────────────────────────────

process.env.FIRESTORE_EMULATOR_HOST = "localhost:8080";
process.env.FIREBASE_AUTH_EMULATOR_HOST = "localhost:9099";

const app = initializeApp({
    projectId: "medical-tourism-erp",
});

const db = getFirestore(app);
const auth = getAuth(app);

// Helpers
const now = Timestamp.now();
const daysAgo = (n: number) => Timestamp.fromMillis(Date.now() - n * 86_400_000);
const daysFromNow = (n: number) => Timestamp.fromMillis(Date.now() + n * 86_400_000);

async function createAuthUser(email: string, password: string): Promise<string> {
    try {
        const user = await auth.getUserByEmail(email);
        return user.uid;
    } catch (err: unknown) {
        if (err && typeof err === 'object' && 'code' in err && err.code === 'auth/user-not-found') {
            const user = await auth.createUser({
                email,
                password,
            });
            return user.uid;
        }
        throw err;
    }
}

async function seed() {
    console.log("🌱 Seeding Firebase Emulator…\n");

    // 1. Auth users via Admin SDK
    const cmUid = await createAuthUser("admin@clinic.in", "Admin1234!");
    const p1Uid = await createAuthUser("arjun.sharma@example.com", "Patient1234!");
    const p2Uid = await createAuthUser("priya.patel@example.com", "Patient1234!");
    const p3Uid = await createAuthUser("siddharth.m@example.com", "Patient1234!");

    console.log("✅ Auth users synced:", { cmUid, p1Uid, p2Uid, p3Uid });

    // 2. User role documents

    await db.collection("users").doc(cmUid).set({
        name: "Dr. Rajesh Kumar",
        email: "admin@clinic.in",
        role: "case_manager",
        createdAt: now,
    });

    await db.collection("users").doc(p1Uid).set({
        name: "Arjun Sharma",
        email: "arjun.sharma@example.com",
        role: "patient",
        createdAt: now,
    });

    await db.collection("users").doc(p2Uid).set({
        name: "Priya Patel",
        email: "priya.patel@example.com",
        role: "patient",
        createdAt: now,
    });

    await db.collection("users").doc(p3Uid).set({
        name: "Siddharth Malhotra",
        email: "siddharth.m@example.com",
        role: "patient",
        createdAt: now,
    });

    console.log("✅ User role documents created");

    // 3. Patients

    const patients = [
        {
            id: p1Uid,
            name: "Arjun Sharma",
            email: "arjun.sharma@example.com",
            phone: "+919876543210",
            nationality: "Indian",
            caseManagerId: cmUid,
            agentId: "agent-001",
            hospitalId: "hospital-001",
            status: "consultation_done",
            language: "hi",
            allergies: "Peanuts",
            medications: "Metformin 500mg",
            emergencyContact: "Anjali Sharma: +919876543211",
            createdAt: daysAgo(30),
        },
        {
            id: p2Uid,
            name: "Priya Patel",
            email: "priya.patel@example.com",
            phone: "+919823456789",
            nationality: "Indian",
            caseManagerId: cmUid,
            agentId: "agent-001",
            hospitalId: "hospital-001",
            status: "quote_issued",
            language: "gu",
            allergies: "",
            medications: "",
            emergencyContact: "Vikram Patel: +919823456780",
            createdAt: daysAgo(14),
        },
        {
            id: p3Uid,
            name: "Siddharth Malhotra",
            email: "siddharth.m@example.com",
            phone: "+919123456780",
            nationality: "Indian",
            caseManagerId: cmUid,
            agentId: "agent-002",
            hospitalId: "hospital-002",
            status: "treatment",
            language: "hi",
            allergies: "Dust",
            medications: "Atorvastatin 20mg",
            emergencyContact: "Karan Malhotra: +919123456781",
            createdAt: daysAgo(60),
        },
    ];

    for (const p of patients) {
        const { id, ...data } = p;
        await db.collection("patients").doc(id).set(data);
    }
    console.log("✅ Patients created:", patients.map(p => p.name).join(", "));

    // ── 4. Appointments ────────────────────────────────────────────────────────

    const apptRef = db.collection("appointments");
    await apptRef.add({
        patientId: p1Uid,
        type: "Initial Consultation",
        scheduledAt: daysFromNow(1),
        doctorName: "Dr. Ananya Iyer",
        meetLink: "https://meet.google.com/abc-defg-hij",
        status: "pending",
    });
    await apptRef.add({
        patientId: p1Uid,
        type: "Follow-up Review",
        scheduledAt: daysFromNow(7),
        doctorName: "Dr. Ananya Iyer",
        meetLink: "https://meet.google.com/xyz-uvwx-yz1",
        status: "pending",
    });
    await apptRef.add({
        patientId: p2Uid,
        type: "Specialist Consultation",
        scheduledAt: daysFromNow(3),
        doctorName: "Dr. Sameer Deshmukh",
        meetLink: "https://meet.google.com/klm-nopq-rst",
        status: "pending",
    });
    console.log("✅ Appointments created");

    // ── 5. Messages ────────────────────────────────────────────────────────────

    const msgCol1 = db.collection("patients").doc(p1Uid).collection("messages");
    await msgCol1.add({
        text: "Namaste! I'm Dr. Rajesh, your case manager. Please upload your documents.",
        senderRole: "staff",
        senderId: cmUid,
        read: true,
        createdAt: daysAgo(7),
    });
    await msgCol1.add({
        text: "Ji doctor, I have uploaded my blood work reports.",
        senderRole: "patient",
        senderId: p1Uid,
        read: true,
        createdAt: daysAgo(6),
    });

    console.log("✅ Messages created");

    // ── 6. Documents ───────────────────────────────────────────────────────────

    const docCol1 = db.collection("patients").doc(p1Uid).collection("documents");
    await docCol1.add({
        type: "passport",
        storageRef: "patients/" + p1Uid + "/passport.pdf",
        driveLink: "",
        uploadedAt: daysAgo(6),
        verified: true,
        verifiedBy: cmUid,
    });
    await docCol1.add({
        type: "medical_record",
        storageRef: "patients/" + p1Uid + "/report.pdf",
        driveLink: "",
        uploadedAt: daysAgo(5),
        verified: false,
        verifiedBy: null,
        aiSummary: {
            diagnosis: "Type 2 Diabetes",
            medications: ["Metformin 500mg"],
            allergies: ["Peanuts"],
            keyFindings: "Patient reports history of high blood sugar. HbA1c is 7.5%.",
            recommendedSpecialty: "Diabetology",
            confidence: 0.95,
            processedAt: daysAgo(4),
            modelVersion: "gemini-1.5-flash",
        },
    });

    console.log("✅ Documents created");

    // ── 7. Invoices ────────────────────────────────────────────────────────────

    const invRef = db.collection("invoices");
    await invRef.add({
        patientId: p1Uid,
        agentId: "agent-001",
        type: "consultation",
        amount: 2500,
        currency: "INR",
        status: "paid",
        issuedAt: daysAgo(10),
        dueDate: daysAgo(3),
        paidAt: daysAgo(5),
        lineItems: [{ description: "Initial video consultation (60 min)", quantity: 1, unitPrice: 2500 }],
    });
    await invRef.add({
        patientId: p1Uid,
        agentId: "agent-001",
        type: "treatment",
        amount: 850000,
        currency: "INR",
        status: "pending",
        issuedAt: daysAgo(2),
        dueDate: daysFromNow(14),
        lineItems: [
            { description: "Cardiac catheterisation procedure", quantity: 1, unitPrice: 650000 },
            { description: "Hospital stay (3 nights)", quantity: 3, unitPrice: 50000 },
            { description: "Post-op medications", quantity: 1, unitPrice: 50000 },
        ],
    });
    await invRef.add({
        patientId: p2Uid,
        agentId: "agent-001",
        type: "consultation",
        amount: 3000,
        currency: "INR",
        status: "pending",
        issuedAt: daysAgo(1),
        dueDate: daysFromNow(7),
        lineItems: [{ description: "Specialist consultation — Orthopaedics", quantity: 1, unitPrice: 3000 }],
    });
    await invRef.add({
        patientId: p3Uid,
        agentId: "agent-002",
        type: "treatment",
        amount: 1200000,
        currency: "INR",
        status: "overdue",
        issuedAt: daysAgo(25),
        dueDate: daysAgo(10),
        lineItems: [
            { description: "Open heart surgery", quantity: 1, unitPrice: 1000000 },
            { description: "ICU stay (2 days)", quantity: 2, unitPrice: 100000 },
        ],
    });

    console.log("✅ Invoices created");

    // ── 8. Tasks ───────────────────────────────────────────────────────────────

    const taskRef = db.collection("tasks");
    await taskRef.add({
        title: "Verify Arjun's documents",
        patientId: p1Uid,
        assignedTo: cmUid,
        dueDate: daysFromNow(1),
        status: "pending",
        createdAt: daysAgo(2),
    });

    console.log("✅ Tasks created");

    // ── 9. Notifications ───────────────────────────────────────────────────────

    const notifRef = db.collection("notifications");
    await notifRef.add({
        userId: cmUid,
        title: "New Report Uploaded",
        message: "Arjun Sharma has uploaded a new medical record.",
        read: false,
        createdAt: daysAgo(1),
        patientId: p1Uid,
    });

    console.log("✅ Notifications created");

    // ── 10. Pipeline entries ───────────────────────────────────────────────────

    const p1Pipeline = db.collection("patients").doc(p1Uid).collection("pipeline");
    await p1Pipeline.add({ stage: "inquiry", enteredAt: daysAgo(30) });
    await p1Pipeline.add({ stage: "qualified", enteredAt: daysAgo(28) });

    console.log("✅ Pipeline entries created");

    console.log("\n🎉 Indian Seeding complete! Log in with:\n");
    console.log("   Admin / Case Manager:");
    console.log("     Email:    admin@clinic.in");
    console.log("     Password: Admin1234!\n");
    console.log("   Patient (Arjun Sharma):");
    console.log("     Email:    arjun.sharma@example.com");
    console.log("     Password: Patient1234!\n");
    console.log("   Patient (Priya Patel):");
    console.log("     Email:    priya.patel@example.com");
    console.log("     Password: Patient1234!\n");
    console.log("   Patient (Siddharth Malhotra):");
    console.log("     Email:    siddharth.m@example.com");
    console.log("     Password: Patient1234!\n");
}

seed()
    .then(() => process.exit(0))
    .catch((err) => {
        console.error("❌ Seeding failed:", err);
        process.exit(1);
    });

