import React, { useEffect, useState } from "react";
import {
    collection,
    doc,
    onSnapshot,
    query,
    where,
    orderBy,
    limit,
    Timestamp,
} from "firebase/firestore";
import { signOut } from "firebase/auth";
import { auth, db } from "../firebase";
import { useAuth } from "../context/useAuth";
import { STAGES, STATUS_MAP, COLLECTIONS } from "../constants";
import type {
    Patient,
    Appointment,
    AppMessage,
    PatientDocument,
    Invoice,
} from "../types";
import {
    CheckCircle2,
    Clock,
    MessageSquare,
    Video,
    AlertCircle,
    ChevronRight,
    FileText,
    CreditCard,
    LogOut,
} from "lucide-react";
import { format, isAfter, addHours } from "date-fns";
import { CardSkeleton } from "./CardSkeleton";

export const PatientDashboard: React.FC = () => {
    const { user } = useAuth();
    const [patient, setPatient] = useState<Patient | null>(null);
    const [appointments, setAppointments] = useState<Appointment[]>([]);
    const [unreadMessages, setUnreadMessages] = useState<AppMessage[]>([]);
    const [recentMessages, setRecentMessages] = useState<AppMessage[]>([]);
    const [pendingDocs, setPendingDocs] = useState<PatientDocument[]>([]);
    const [unpaidInvoices, setUnpaidInvoices] = useState<Invoice[]>([]);
    const [activeSection, setActiveSection] = useState<"messages" | "docs" | "invoices" | null>(null);
    const [loading, setLoading] = useState({
        patient: true,
        appointments: true,
        messages: true,
        actions: true,
    });
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        if (!user) return;

        const patientId = user.uid;

        // 1. Patient Subscription
        const unsubPatient = onSnapshot(
            doc(db, COLLECTIONS.PATIENTS, patientId),
            (snap) => {
                if (snap.exists()) {
                    setPatient({ id: snap.id, ...snap.data() } as Patient);
                } else {
                    setError("Patient record not found. Please contact your case manager.");
                }
                setLoading(prev => ({ ...prev, patient: false }));
            },
            (err) => {
                console.error(err);
                setError("Failed to load patient data. Please refresh.");
                setLoading(prev => ({ ...prev, patient: false }));
            }
        );

        // 2. Appointments (next 7 days)
        const now = new Date();
        const nextWeek = addHours(now, 7 * 24);
        const qAppts = query(
            collection(db, COLLECTIONS.APPOINTMENTS),
            where("patientId", "==", patientId),
            where("scheduledAt", ">=", Timestamp.fromDate(now)),
            where("scheduledAt", "<=", Timestamp.fromDate(nextWeek)),
            orderBy("scheduledAt", "asc")
        );
        const unsubAppts = onSnapshot(
            qAppts,
            (snap) => {
                setAppointments(snap.docs.map(d => ({ id: d.id, ...d.data() } as Appointment)));
                setLoading(prev => ({ ...prev, appointments: false }));
            },
            (err) => {
                console.error("Appointments error:", err);
                setLoading(prev => ({ ...prev, appointments: false }));
            }
        );

        // 3. Unread Messages
        const qUnread = query(
            collection(db, COLLECTIONS.PATIENTS, patientId, COLLECTIONS.MESSAGES),
            where("read", "==", false)
        );
        const unsubUnread = onSnapshot(
            qUnread,
            (snap) => {
                setUnreadMessages(snap.docs.map(d => ({ id: d.id, ...d.data() } as AppMessage)));
            },
            (err) => console.error("Unread messages error:", err)
        );

        // 4. Recent Messages (last 3)
        const qRecent = query(
            collection(db, COLLECTIONS.PATIENTS, patientId, COLLECTIONS.MESSAGES),
            orderBy("createdAt", "desc"),
            limit(3)
        );
        const unsubRecent = onSnapshot(
            qRecent,
            (snap) => {
                setRecentMessages(snap.docs.map(d => ({ id: d.id, ...d.data() } as AppMessage)));
                setLoading(prev => ({ ...prev, messages: false }));
            },
            (err) => {
                console.error("Recent messages error:", err);
                setLoading(prev => ({ ...prev, messages: false }));
            }
        );

        // 5. Pending Documents
        const qDocs = query(
            collection(db, COLLECTIONS.PATIENTS, patientId, COLLECTIONS.DOCUMENTS),
            where("verified", "==", false)
        );
        const unsubDocs = onSnapshot(
            qDocs,
            (snap) => {
                setPendingDocs(snap.docs.map(d => ({ id: d.id, ...d.data() } as PatientDocument)));
            },
            (err) => console.error("Docs error:", err)
        );

        // 6. Unpaid Invoices
        const qInvoices = query(
            collection(db, COLLECTIONS.INVOICES),
            where("patientId", "==", patientId),
            where("status", "!=", "paid")
        );
        const unsubInvoices = onSnapshot(
            qInvoices,
            (snap) => {
                setUnpaidInvoices(snap.docs.map(d => ({ id: d.id, ...d.data() } as Invoice)));
                setLoading(prev => ({ ...prev, actions: false }));
            },
            (err) => {
                console.error("Invoices error:", err);
                setLoading(prev => ({ ...prev, actions: false }));
            }
        );

        return () => {
            unsubPatient();
            unsubAppts();
            unsubUnread();
            unsubRecent();
            unsubDocs();
            unsubInvoices();
        };
    }, [user]);

    if (error) {
        return (
            <div className="p-8 flex flex-col items-center gap-4 text-center">
                <AlertCircle className="w-10 h-10 text-red-400" />
                <p className="font-medium text-slate-700">{error}</p>
                <button
                    onClick={() => signOut(auth)}
                    className="text-sm text-slate-400 hover:text-slate-600 underline"
                >
                    Sign Out
                </button>
            </div>
        );
    }

    if (loading.patient) {
        return (
            <div className="min-h-screen bg-slate-50 p-4 md:p-8 space-y-6">
                <div className="h-8 bg-slate-200 rounded-xl w-64 animate-pulse" />
                <div className="h-32 bg-white border border-slate-100 rounded-2xl animate-pulse" />
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                    <CardSkeleton />
                    <CardSkeleton />
                    <CardSkeleton />
                </div>
            </div>
        );
    }

    const currentStageIndex = patient ? (STATUS_MAP[patient.status] ?? 0) : 0;
    const nextAppt = appointments[0];

    // Fix: meet is available 2h before AND during the meeting (up to 1h past scheduled time)
    const isMeetAvailable = nextAppt?.meetLink &&
        isAfter(new Date(), addHours(nextAppt.scheduledAt.toDate(), -2)) &&
        isAfter(addHours(nextAppt.scheduledAt.toDate(), 1), new Date());

    const pendingActionsCount = pendingDocs.length + unpaidInvoices.length + unreadMessages.length;

    return (
        <div className="min-h-screen bg-slate-50 p-4 md:p-8 font-sans text-slate-900">
            {/* Header */}
            <header className="mb-8 flex justify-between items-center">
                <div>
                    <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-slate-900">
                        Welcome back, {patient?.name}
                    </h1>
                    <p className="text-slate-500 mt-1">Here's an update on your medical journey.</p>
                </div>
                <div className="flex items-center gap-3">
                    <div className="hidden md:block">
                        <img
                            src={`https://ui-avatars.com/api/?name=${encodeURIComponent(patient?.name || "Patient")}&background=random`}
                            alt="Profile"
                            className="w-12 h-12 rounded-full border-2 border-white shadow-sm"
                        />
                    </div>
                    <button
                        onClick={() => signOut(auth)}
                        title="Sign Out"
                        className="flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-slate-500 hover:bg-red-50 hover:text-red-600 rounded-xl transition-all border border-slate-200"
                    >
                        <LogOut className="w-4 h-4" />
                        <span className="hidden md:inline">Sign Out</span>
                    </button>
                </div>
            </header>

            {/* Journey Progress */}
            <section className="mb-8 bg-white p-6 rounded-2xl shadow-sm border border-slate-100 overflow-x-auto">
                <h2 className="text-lg font-semibold mb-6 flex items-center gap-2">
                    <Clock className="w-5 h-5 text-blue-500" />
                    Journey Progress
                </h2>
                <div className="flex justify-between items-start min-w-[800px] px-2">
                    {STAGES.map((stage, idx) => (
                        <div key={stage} className="flex flex-col items-center flex-1 relative">
                            {/* Connector Line */}
                            {idx < STAGES.length - 1 && (
                                <div
                                    className={`absolute top-4 left-[50%] w-full h-0.5 ${idx < currentStageIndex ? "bg-blue-500" : "bg-slate-100"}`}
                                />
                            )}
                            {/* Stage Circle */}
                            <div className={`z-10 w-8 h-8 rounded-full flex items-center justify-center transition-all ${idx < currentStageIndex ? "bg-blue-500 text-white" :
                                idx === currentStageIndex ? "bg-blue-500 text-white ring-4 ring-blue-100" :
                                    "bg-white border-2 border-slate-200 text-slate-300"
                                }`}>
                                {idx < currentStageIndex ? <CheckCircle2 className="w-5 h-5" /> : <span className="text-xs font-bold">{idx + 1}</span>}
                            </div>
                            <span className={`mt-3 text-[10px] font-medium uppercase tracking-wider text-center px-1 ${idx === currentStageIndex ? "text-blue-600 font-bold" : "text-slate-400"
                                }`}>
                                {stage}
                            </span>
                        </div>
                    ))}
                </div>
            </section>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                {/* Next Appointment Card */}
                <div className="lg:col-span-1">
                    <section className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100 h-full">
                        <h2 className="text-lg font-semibold mb-4 flex items-center gap-2">
                            <Video className="w-5 h-5 text-indigo-500" />
                            Next Appointment
                        </h2>
                        {loading.appointments ? (
                            <div className="space-y-3 animate-pulse">
                                <div className="h-24 bg-slate-100 rounded-xl" />
                                <div className="h-10 bg-slate-100 rounded-xl" />
                            </div>
                        ) : nextAppt ? (
                            <div className="space-y-4">
                                <div className="p-4 bg-indigo-50 rounded-xl border border-indigo-100">
                                    <div className="text-sm text-indigo-600 font-bold uppercase tracking-tight">{nextAppt.type}</div>
                                    <div className="text-xl font-bold text-slate-900 mt-1">{format(nextAppt.scheduledAt.toDate(), "EEEE, MMM d")}</div>
                                    <div className="text-slate-600 font-medium">{format(nextAppt.scheduledAt.toDate(), "h:mm a")}</div>
                                    <div className="mt-4 flex items-center gap-3">
                                        <div className="w-10 h-10 rounded-full bg-indigo-200 flex items-center justify-center text-indigo-700 font-bold">
                                            {nextAppt.doctorName?.charAt(0)}
                                        </div>
                                        <div>
                                            <div className="text-sm font-bold text-slate-900">Dr. {nextAppt.doctorName}</div>
                                            <div className="text-xs text-slate-500">Specialist</div>
                                        </div>
                                    </div>
                                </div>
                                {isMeetAvailable ? (
                                    <button
                                        onClick={() => window.open(nextAppt.meetLink, "_blank")}
                                        className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-3 px-4 rounded-xl transition-colors flex items-center justify-center gap-2 shadow-lg shadow-blue-200"
                                    >
                                        <Video className="w-5 h-5" />
                                        Join Google Meet
                                    </button>
                                ) : (
                                    <div className="text-xs text-slate-400 text-center italic">
                                        Meet link will be active 2 hours before the start time.
                                    </div>
                                )}
                            </div>
                        ) : (
                            <div className="flex flex-col items-center justify-center p-8 text-slate-400 border-2 border-dashed border-slate-100 rounded-xl">
                                <Clock className="w-10 h-10 mb-2 opacity-20" />
                                <p>No upcoming appointments</p>
                            </div>
                        )}
                    </section>
                </div>

                {/* Pending Actions */}
                <div className="lg:col-span-1">
                    <section className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100 h-full">
                        <div className="flex justify-between items-center mb-4">
                            <h2 className="text-lg font-semibold flex items-center gap-2">
                                <AlertCircle className="w-5 h-5 text-amber-500" />
                                Pending Actions
                            </h2>
                            {pendingActionsCount > 0 && (
                                <span className="bg-amber-100 text-amber-700 px-2 py-0.5 rounded-full text-xs font-bold ring-2 ring-white">
                                    {pendingActionsCount}
                                </span>
                            )}
                        </div>
                        <div className="space-y-3">
                            {unreadMessages.length > 0 && (
                                <button
                                    onClick={() => setActiveSection(activeSection === "messages" ? null : "messages")}
                                    className="w-full flex items-center justify-between p-3 bg-slate-50 rounded-xl border border-slate-100 group hover:bg-white hover:shadow-md transition-all text-left"
                                >
                                    <div className="flex items-center gap-3">
                                        <div className="p-2 bg-blue-100 text-blue-600 rounded-lg">
                                            <MessageSquare className="w-4 h-4" />
                                        </div>
                                        <div>
                                            <div className="text-sm font-bold text-slate-900">Unread Messages</div>
                                            <div className="text-xs text-slate-500">{unreadMessages.length} updates from CM</div>
                                        </div>
                                    </div>
                                    <ChevronRight className={`w-4 h-4 text-slate-300 group-hover:text-blue-500 transition-all ${activeSection === "messages" ? "rotate-90" : ""}`} />
                                </button>
                            )}
                            {pendingDocs.length > 0 && (
                                <button
                                    onClick={() => setActiveSection(activeSection === "docs" ? null : "docs")}
                                    className="w-full flex items-center justify-between p-3 bg-slate-50 rounded-xl border border-slate-100 group hover:bg-white hover:shadow-md transition-all text-left"
                                >
                                    <div className="flex items-center gap-3">
                                        <div className="p-2 bg-purple-100 text-purple-600 rounded-lg">
                                            <FileText className="w-4 h-4" />
                                        </div>
                                        <div>
                                            <div className="text-sm font-bold text-slate-900">Unverified Documents</div>
                                            <div className="text-xs text-slate-500">{pendingDocs.length} pending review</div>
                                        </div>
                                    </div>
                                    <ChevronRight className={`w-4 h-4 text-slate-300 group-hover:text-purple-500 transition-all ${activeSection === "docs" ? "rotate-90" : ""}`} />
                                </button>
                            )}
                            {unpaidInvoices.length > 0 && (
                                <button
                                    onClick={() => setActiveSection(activeSection === "invoices" ? null : "invoices")}
                                    className="w-full flex items-center justify-between p-3 bg-slate-50 rounded-xl border border-slate-100 group hover:bg-white hover:shadow-md transition-all text-left"
                                >
                                    <div className="flex items-center gap-3">
                                        <div className="p-2 bg-emerald-100 text-emerald-600 rounded-lg">
                                            <CreditCard className="w-4 h-4" />
                                        </div>
                                        <div>
                                            <div className="text-sm font-bold text-slate-900">Unpaid Invoices</div>
                                            <div className="text-xs text-slate-500">{unpaidInvoices.length} invoices pending</div>
                                        </div>
                                    </div>
                                    <ChevronRight className={`w-4 h-4 text-slate-300 group-hover:text-emerald-500 transition-all ${activeSection === "invoices" ? "rotate-90" : ""}`} />
                                </button>
                            )}
                            {pendingActionsCount === 0 && (
                                <div className="flex flex-col items-center justify-center p-8 text-slate-400 border-2 border-dashed border-slate-100 rounded-xl">
                                    <CheckCircle2 className="w-10 h-10 mb-2 opacity-20 text-emerald-500" />
                                    <p>You're all caught up!</p>
                                </div>
                            )}
                        </div>

                        {/* Expanded Detail Panels */}
                        {activeSection === "messages" && unreadMessages.length > 0 && (
                            <div className="mt-4 space-y-2 border-t border-slate-100 pt-4">
                                {unreadMessages.map(msg => (
                                    <div key={msg.id} className="p-3 bg-blue-50 border border-blue-100 rounded-xl">
                                        <p className="text-sm text-slate-700 line-clamp-2">{msg.text}</p>
                                        <p className="text-[10px] text-slate-400 mt-1">
                                            {msg.createdAt && format(msg.createdAt.toDate(), "MMM d, h:mm a")}
                                        </p>
                                    </div>
                                ))}
                            </div>
                        )}
                        {activeSection === "docs" && pendingDocs.length > 0 && (
                            <div className="mt-4 space-y-2 border-t border-slate-100 pt-4">
                                {pendingDocs.map(d => (
                                    <div key={d.id} className="p-3 bg-purple-50 border border-purple-100 rounded-xl flex items-center gap-2">
                                        <FileText className="w-4 h-4 text-purple-400 flex-shrink-0" />
                                        <div>
                                            <div className="text-sm font-medium text-slate-700 capitalize">{d.type.replace("_", " ")}</div>
                                            <div className="text-[10px] text-slate-400">Awaiting verification</div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                        {activeSection === "invoices" && unpaidInvoices.length > 0 && (
                            <div className="mt-4 space-y-2 border-t border-slate-100 pt-4">
                                {unpaidInvoices.map(inv => (
                                    <div key={inv.id} className="p-3 bg-emerald-50 border border-emerald-100 rounded-xl flex items-center justify-between">
                                        <div>
                                            <div className="text-sm font-medium text-slate-700 capitalize">{inv.type}</div>
                                            <div className="text-[10px] text-slate-400 capitalize">{inv.status}</div>
                                        </div>
                                        <div className="text-sm font-bold text-slate-900">
                                            ₹{inv.amount.toLocaleString()}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </section>
                </div>

                {/* Messages Preview */}
                <div className="lg:col-span-1">
                    <section className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100 h-full flex flex-col">
                        <div className="flex justify-between items-center mb-4">
                            <h2 className="text-lg font-semibold flex items-center gap-2">
                                <MessageSquare className="w-5 h-5 text-blue-500" />
                                Recent Messages
                            </h2>
                        </div>
                        <div className="space-y-4 flex-1">
                            {loading.messages ? (
                                <div className="space-y-3 animate-pulse">
                                    {[1, 2, 3].map(i => (
                                        <div key={i} className="h-16 bg-slate-100 rounded-xl" />
                                    ))}
                                </div>
                            ) : recentMessages.length > 0 ? (
                                recentMessages.map((msg) => (
                                    <div key={msg.id} className={`p-3 rounded-xl ${msg.read ? "bg-slate-50" : "bg-blue-50 border border-blue-100"}`}>
                                        <div className="flex justify-between items-start mb-1 text-[10px] font-bold uppercase tracking-wider">
                                            <span className={msg.senderRole === "staff" ? "text-blue-600" : "text-slate-500"}>
                                                {msg.senderRole === "staff" ? "Case Manager" : "You"}
                                            </span>
                                            <span className="text-slate-400">
                                                {msg.createdAt && format(msg.createdAt.toDate(), "MMM d, h:mm a")}
                                            </span>
                                        </div>
                                        <p className="text-sm text-slate-700 line-clamp-2 leading-relaxed">{msg.text}</p>
                                    </div>
                                ))
                            ) : (
                                <div className="flex-1 flex flex-col items-center justify-center text-slate-400 border-2 border-dashed border-slate-100 rounded-xl p-4">
                                    <p className="text-sm">No messages yet</p>
                                </div>
                            )}
                        </div>
                        <button
                            onClick={() => setActiveSection("messages")}
                            className="mt-4 w-full text-center py-2 text-sm font-bold text-blue-600 border border-blue-100 rounded-xl hover:bg-blue-50 transition-colors"
                        >
                            Go to Full Inbox
                        </button>
                    </section>
                </div>
            </div>
        </div>
    );
};
