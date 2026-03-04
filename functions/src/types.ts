import * as admin from "firebase-admin";
import { PATIENT_STATUS } from "./constants";

export type PatientStatusType = typeof PATIENT_STATUS[keyof typeof PATIENT_STATUS];

/**
 * Interface for Patient document in Firestore Admin SDK.
 */
export interface Patient {
    id: string;
    name: string;
    email: string;
    phone: string;
    nationality: string;
    caseManagerId: string;
    agentId: string;
    hospitalId: string;
    doctorId?: string;
    status: PatientStatusType;  // Strictly typed — no loose `string`
    language: string;
    createdAt: admin.firestore.Timestamp;
    allergies?: string;
    medications?: string;
    emergencyContact?: string;
}

/**
 * Interface for Appointment document.
 */
export interface Appointment {
    id: string;
    patientId: string;
    type: string;
    scheduledAt: admin.firestore.Timestamp;
    doctorName: string;
    meetLink?: string;
    status: 'pending' | 'completed' | 'cancelled';
}

/**
 * Type definitions shared with web client
 */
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

export interface AppMessage {
    id: string;
    text: string;
    senderRole: AppSenderRole;
    senderId: string;
    read: boolean;
    createdAt: admin.firestore.Timestamp;
    attachmentRef?: string;
}

export interface Task {
    id: string;
    title: string;
    patientId: string;
    assignedTo: string;
    dueDate: admin.firestore.Timestamp;
    status: 'pending' | 'in_progress' | 'done';
    createdAt: admin.firestore.Timestamp;
}
