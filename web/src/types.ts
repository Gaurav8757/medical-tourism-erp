/**
 * Interface compatible with both Firebase JS SDK Timestamp and Admin SDK Timestamp.
 */
export interface FirestoreTimestamp {
    seconds: number;
    nanoseconds: number;
    toDate(): Date;
}

/**
 * 13-stage patient status — aligned with functions/src/constants/index.ts
 */
export type PatientStatus =
    | 'inquiry'
    | 'qualified'
    | 'consultation_booked'
    | 'consultation_done'
    | 'medical_review'
    | 'quote_issued'
    | 'quote_accepted'
    | 'payment_partial'
    | 'travel_booked'
    | 'arrived'
    | 'treatment'
    | 'recovery'
    | 'completed';

export type AppDocumentType =
    | 'passport'
    | 'medical_record'
    | 'insurance'
    | 'invoice';

export type AppSenderRole =
    | 'staff'
    | 'patient'
    | 'hospital'
    | 'doctor';

export type InvoiceStatus = 'pending' | 'paid' | 'overdue' | 'void';
export type InvoiceType = 'service' | 'consultation' | 'medication' | 'other';
export type Currency = 'USD' | 'EUR' | 'GBP' | 'AED';

export type UserRole = 'admin' | 'case_manager' | 'patient' | 'hospital' | 'agent' | 'doctor';

export interface LineItem {
    description: string;
    quantity: number;
    unitPrice: number;
}

export interface Patient {
    id: string;
    name: string;
    email: string;
    phone: string;
    nationality: string;
    caseManagerId: string;
    agentId: string;
    hospitalId: string;
    doctorId?: string; // Assigned doctor
    status: PatientStatus;
    language: string;
    createdAt: FirestoreTimestamp;
    // Partial update fields for Patient role
    allergies?: string;
    medications?: string;
    emergencyContact?: string;
}

export interface PatientDocument {
    id: string;
    type: AppDocumentType;
    storageRef: string;
    driveLink: string;
    uploadedAt: FirestoreTimestamp;
    verified: boolean;
    verifiedBy: string;
}

export interface AppMessage {
    id: string;
    text: string;
    senderRole: AppSenderRole;
    senderId: string;
    read: boolean;
    createdAt: FirestoreTimestamp;
    attachmentRef?: string;
}

export interface Invoice {
    id: string;
    patientId: string;
    type: InvoiceType;
    amount: number;
    currency: Currency;
    status: InvoiceStatus;
    issuedAt: FirestoreTimestamp;
    dueDate: FirestoreTimestamp;
    paidAt?: FirestoreTimestamp;
    lineItems: LineItem[];
    agentId?: string;
}

export interface Appointment {
    id: string;
    patientId: string;
    type: string;
    scheduledAt: FirestoreTimestamp;
    doctorName: string;
    meetLink?: string;
    status: 'pending' | 'completed' | 'cancelled';
}

export interface Task {
    id: string;
    title: string;
    patientId: string;
    assignedTo: string;
    dueDate: FirestoreTimestamp;
    status: 'pending' | 'in_progress' | 'done';
    createdAt: FirestoreTimestamp;
}

export interface Notification {
    id: string;
    userId: string;
    title: string;
    message: string;
    createdAt: FirestoreTimestamp;
    read: boolean;
}

export interface UserProfile {
    uid: string;
    email: string;
    name: string;
    role: UserRole;
}
