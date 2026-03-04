import React, { useEffect, useState } from "react";
import {
    collection,
    onSnapshot,
    query,
    orderBy,
    updateDoc,
    doc,
    where,
} from "firebase/firestore";
import { signOut } from "firebase/auth";
import { auth, db } from "../firebase";
import { COLLECTIONS, STAGES, STATUS_MAP } from "../constants";
import type { Patient, Invoice, Task, PatientStatus } from "../types";
import {
    LayoutDashboard,
    Users,
    FileText,
    CheckSquare,
    LogOut,
    ChevronDown,
    Activity,
    DollarSign,
    ClipboardList,
    Search,
    RefreshCw,
    AlertCircle,
    CheckCircle2,
    Clock,
} from "lucide-react";

type Tab = "pipeline" | "tasks" | "invoices";

const STATUS_LABELS: Record<PatientStatus, string> = {
    inquiry: "Inquiry",
    qualified: "Qualified",
    consultation_booked: "Cons. Booked",
    consultation_done: "Cons. Done",
    medical_review: "Med. Review",
    quote_issued: "Quote Issued",
    quote_accepted: "Quote Accepted",
    payment_partial: "Deposit Paid",
    travel_booked: "Travel Booked",
    arrived: "Arrived",
    treatment: "Treatment",
    recovery: "Recovery",
    completed: "Completed",
};

const STATUS_COLORS: Record<PatientStatus, string> = {
    inquiry: "bg-slate-100 text-slate-700",
    qualified: "bg-blue-100 text-blue-700",
    consultation_booked: "bg-indigo-100 text-indigo-700",
    consultation_done: "bg-violet-100 text-violet-700",
    medical_review: "bg-purple-100 text-purple-700",
    quote_issued: "bg-amber-100 text-amber-700",
    quote_accepted: "bg-orange-100 text-orange-700",
    payment_partial: "bg-yellow-100 text-yellow-700",
    travel_booked: "bg-cyan-100 text-cyan-700",
    arrived: "bg-teal-100 text-teal-700",
    treatment: "bg-emerald-100 text-emerald-700",
    recovery: "bg-green-100 text-green-700",
    completed: "bg-lime-100 text-lime-700",
};

const INVOICE_STATUS_COLORS = {
    pending: "bg-amber-100 text-amber-700",
    paid: "bg-emerald-100 text-emerald-700",
    overdue: "bg-red-100 text-red-700",
    void: "bg-slate-100 text-slate-500",
};

const TASK_STATUS_COLORS = {
    pending: "bg-amber-100 text-amber-700",
    in_progress: "bg-blue-100 text-blue-700",
    done: "bg-emerald-100 text-emerald-700",
};

export const AdminDashboard: React.FC = () => {
    const [tab, setTab] = useState<Tab>("pipeline");
    const [patients, setPatients] = useState<Patient[]>([]);
    const [invoices, setInvoices] = useState<Invoice[]>([]);
    const [tasks, setTasks] = useState<Task[]>([]);
    const [loading, setLoading] = useState({ patients: true, invoices: true, tasks: true });
    const [error, setError] = useState<string | null>(null);
    const [search, setSearch] = useState("");
    const [updatingStatus, setUpdatingStatus] = useState<string | null>(null);

    useEffect(() => {
        // Patients subscription
        const qPatients = query(collection(db, COLLECTIONS.PATIENTS), orderBy("createdAt", "desc"));
        const unsubPatients = onSnapshot(qPatients, (snap) => {
            setPatients(snap.docs.map(d => ({ id: d.id, ...d.data() } as Patient)));
            setLoading(prev => ({ ...prev, patients: false }));
        }, (err) => {
            console.error(err);
            setError("Failed to load patients.");
            setLoading(prev => ({ ...prev, patients: false }));
        });

        // Invoices subscription
        const qInvoices = query(collection(db, COLLECTIONS.INVOICES), orderBy("issuedAt", "desc"));
        const unsubInvoices = onSnapshot(qInvoices, (snap) => {
            setInvoices(snap.docs.map(d => ({ id: d.id, ...d.data() } as Invoice)));
            setLoading(prev => ({ ...prev, invoices: false }));
        }, (err) => {
            console.error(err);
            setLoading(prev => ({ ...prev, invoices: false }));
        });

        // Tasks subscription – pending/in_progress first
        const qTasks = query(
            collection(db, COLLECTIONS.TASKS),
            where("status", "!=", "done"),
            orderBy("status"),
            orderBy("dueDate", "asc")
        );
        const unsubTasks = onSnapshot(qTasks, (snap) => {
            setTasks(snap.docs.map(d => ({ id: d.id, ...d.data() } as Task)));
            setLoading(prev => ({ ...prev, tasks: false }));
        }, (err) => {
            console.error(err);
            setLoading(prev => ({ ...prev, tasks: false }));
        });

        return () => {
            unsubPatients();
            unsubInvoices();
            unsubTasks();
        };
    }, []);

    const handleStatusChange = async (patientId: string, newStatus: PatientStatus) => {
        setUpdatingStatus(patientId);
        try {
            await updateDoc(doc(db, COLLECTIONS.PATIENTS, patientId), { status: newStatus });
        } catch (err) {
            console.error(err);
            setError("Failed to update status.");
        } finally {
            setUpdatingStatus(null);
        }
    };

    const handleTaskDone = async (taskId: string) => {
        try {
            await updateDoc(doc(db, COLLECTIONS.TASKS, taskId), { status: "done" });
        } catch (err) {
            console.error(err);
        }
    };

    const handleTaskInProgress = async (taskId: string) => {
        try {
            await updateDoc(doc(db, COLLECTIONS.TASKS, taskId), { status: "in_progress" });
        } catch (err) {
            console.error(err);
        }
    };

    const filteredPatients = patients.filter(
        p => p.name.toLowerCase().includes(search.toLowerCase()) ||
            p.email.toLowerCase().includes(search.toLowerCase()) ||
            p.nationality.toLowerCase().includes(search.toLowerCase())
    );

    const totalUnpaid = invoices
        .filter(i => i.status !== "paid" && i.status !== "void")
        .reduce((acc, i) => acc + i.amount, 0);

    const STATS = [
        { label: "Total Patients", value: patients.length, icon: <Users className="w-5 h-5 text-blue-500" />, color: "bg-blue-50" },
        { label: "Active Cases", value: patients.filter(p => !["completed", "inquiry"].includes(p.status)).length, icon: <Activity className="w-5 h-5 text-violet-500" />, color: "bg-violet-50" },
        { label: "Pending Tasks", value: tasks.length, icon: <ClipboardList className="w-5 h-5 text-amber-500" />, color: "bg-amber-50" },
        { label: "Unpaid Revenue", value: `₹${totalUnpaid.toLocaleString()}`, icon: <DollarSign className="w-5 h-5 text-emerald-500" />, color: "bg-emerald-50" },
    ];

    return (
        <div className="min-h-screen bg-slate-50 font-sans text-slate-900">
            {/* Sidebar + Main Layout */}
            <div className="flex">
                {/* Sidebar */}
                <aside className="hidden md:flex flex-col w-60 min-h-screen bg-white border-r border-slate-100 p-4 fixed top-0 left-0">
                    <div className="flex items-center gap-3 px-2 mb-8 mt-2">
                        <div className="w-9 h-9 bg-blue-600 rounded-xl flex items-center justify-center shadow-md shadow-blue-200">
                            <LayoutDashboard className="w-5 h-5 text-white" />
                        </div>
                        <div>
                            <div className="text-sm font-bold text-slate-900">MedERP</div>
                            <div className="text-[11px] text-slate-400">Admin Panel</div>
                        </div>
                    </div>

                    <nav className="flex-1 space-y-1">
                        {([
                            { id: "pipeline", label: "Patient Pipeline", icon: <Users className="w-4 h-4" /> },
                            { id: "tasks", label: "Tasks", icon: <CheckSquare className="w-4 h-4" /> },
                            { id: "invoices", label: "Invoices", icon: <FileText className="w-4 h-4" /> },
                        ] as { id: Tab; label: string; icon: React.ReactNode }[]).map(item => (
                            <button
                                key={item.id}
                                onClick={() => setTab(item.id)}
                                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all ${tab === item.id
                                    ? "bg-blue-600 text-white shadow-md shadow-blue-200"
                                    : "text-slate-600 hover:bg-slate-50"
                                    }`}
                            >
                                {item.icon}
                                {item.label}
                                {item.id === "tasks" && tasks.length > 0 && (
                                    <span className={`ml-auto text-[10px] font-bold px-1.5 py-0.5 rounded-full ${tab === "tasks" ? "bg-white/20 text-white" : "bg-amber-100 text-amber-700"}`}>
                                        {tasks.length}
                                    </span>
                                )}
                            </button>
                        ))}
                    </nav>

                    <button
                        onClick={() => signOut(auth)}
                        className="flex items-center gap-2 px-3 py-2.5 text-sm font-medium text-slate-500 hover:bg-red-50 hover:text-red-600 rounded-xl transition-all mt-4"
                    >
                        <LogOut className="w-4 h-4" />
                        Sign Out
                    </button>
                </aside>

                {/* Main Content */}
                <main className="flex-1 md:ml-60 p-4 md:p-8">
                    {/* Header */}
                    <header className="mb-8">
                        <h1 className="text-2xl md:text-3xl font-bold tracking-tight">
                            {tab === "pipeline" && "Patient Pipeline"}
                            {tab === "tasks" && "Task Manager"}
                            {tab === "invoices" && "Invoice Management"}
                        </h1>
                        <p className="text-slate-500 mt-1">
                            {tab === "pipeline" && "Monitor and manage all patient journeys"}
                            {tab === "tasks" && "Track and complete pending case manager tasks"}
                            {tab === "invoices" && "Track all patient billing and payments"}
                        </p>
                    </header>

                    {/* Mobile Nav */}
                    <div className="flex md:hidden gap-2 mb-6 overflow-x-auto pb-1">
                        {([
                            { id: "pipeline", label: "Pipeline" },
                            { id: "tasks", label: "Tasks" },
                            { id: "invoices", label: "Invoices" },
                        ] as { id: Tab; label: string }[]).map(item => (
                            <button
                                key={item.id}
                                onClick={() => setTab(item.id)}
                                className={`flex-shrink-0 px-4 py-2 rounded-xl text-sm font-medium transition-all ${tab === item.id ? "bg-blue-600 text-white" : "bg-white border border-slate-200 text-slate-600"}`}
                            >
                                {item.label}
                            </button>
                        ))}
                        <button
                            onClick={() => signOut(auth)}
                            className="ml-auto flex-shrink-0 px-4 py-2 rounded-xl text-sm font-medium bg-white border border-slate-200 text-red-500 flex items-center gap-1"
                        >
                            <LogOut className="w-4 h-4" />
                        </button>
                    </div>

                    {/* Error Banner */}
                    {error && (
                        <div className="mb-6 flex items-center gap-3 p-4 bg-red-50 border border-red-100 rounded-xl text-red-600 text-sm">
                            <AlertCircle className="w-4 h-4 flex-shrink-0" />
                            {error}
                            <button onClick={() => setError(null)} className="ml-auto text-red-400 hover:text-red-600">✕</button>
                        </div>
                    )}

                    {/* Stats Row */}
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
                        {STATS.map(stat => (
                            <div key={stat.label} className="bg-white rounded-2xl border border-slate-100 p-4 shadow-sm flex items-center gap-4">
                                <div className={`${stat.color} p-2.5 rounded-xl`}>{stat.icon}</div>
                                <div>
                                    <div className="text-xl font-bold text-slate-900">{stat.value}</div>
                                    <div className="text-xs text-slate-500">{stat.label}</div>
                                </div>
                            </div>
                        ))}
                    </div>

                    {/* ---- PIPELINE TAB ---- */}
                    {tab === "pipeline" && (
                        <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
                            <div className="p-4 border-b border-slate-100 flex items-center gap-3">
                                <div className="relative flex-1 max-w-xs">
                                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                                    <input
                                        type="text"
                                        value={search}
                                        onChange={e => setSearch(e.target.value)}
                                        placeholder="Search patients…"
                                        className="w-full pl-9 pr-4 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-500 transition-all"
                                    />
                                </div>
                                <span className="text-sm text-slate-400">{filteredPatients.length} patients</span>
                            </div>

                            {loading.patients ? (
                                <div className="p-8 space-y-3">
                                    {[...Array(5)].map((_, i) => (
                                        <div key={i} className="h-14 bg-slate-100 rounded-xl animate-pulse" />
                                    ))}
                                </div>
                            ) : filteredPatients.length === 0 ? (
                                <div className="p-12 text-center text-slate-400">
                                    <Users className="w-10 h-10 mx-auto mb-3 opacity-20" />
                                    <p>No patients found</p>
                                </div>
                            ) : (
                                <div className="overflow-x-auto">
                                    <table className="w-full text-sm">
                                        <thead>
                                            <tr className="border-b border-slate-100 text-xs uppercase tracking-wider text-slate-400">
                                                <th className="text-left px-4 py-3">Patient</th>
                                                <th className="text-left px-4 py-3">Nationality</th>
                                                <th className="text-left px-4 py-3">Stage</th>
                                                <th className="text-left px-4 py-3">Progress</th>
                                                <th className="text-left px-4 py-3">Change Status</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-50">
                                            {filteredPatients.map(patient => {
                                                const stageIdx = STATUS_MAP[patient.status] ?? 0;
                                                const progressPct = Math.round((stageIdx / (STAGES.length - 1)) * 100);
                                                return (
                                                    <tr key={patient.id} className="hover:bg-slate-50 transition-colors">
                                                        <td className="px-4 py-3">
                                                            <div className="font-semibold text-slate-900">{patient.name}</div>
                                                            <div className="text-xs text-slate-400">{patient.email}</div>
                                                        </td>
                                                        <td className="px-4 py-3 text-slate-600">{patient.nationality}</td>
                                                        <td className="px-4 py-3">
                                                            <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${STATUS_COLORS[patient.status] ?? "bg-slate-100 text-slate-600"}`}>
                                                                {STATUS_LABELS[patient.status] ?? patient.status}
                                                            </span>
                                                        </td>
                                                        <td className="px-4 py-3">
                                                            <div className="flex items-center gap-2">
                                                                <div className="flex-1 h-1.5 bg-slate-100 rounded-full w-24">
                                                                    <div
                                                                        className="h-1.5 bg-blue-500 rounded-full transition-all"
                                                                        style={{ width: `${progressPct}%` }}
                                                                    />
                                                                </div>
                                                                <span className="text-xs text-slate-400">{progressPct}%</span>
                                                            </div>
                                                        </td>
                                                        <td className="px-4 py-3">
                                                            <div className="relative inline-block">
                                                                {updatingStatus === patient.id ? (
                                                                    <RefreshCw className="w-4 h-4 animate-spin text-blue-500" />
                                                                ) : (
                                                                    <div className="flex items-center gap-1">
                                                                        <select
                                                                            value={patient.status}
                                                                            onChange={e => handleStatusChange(patient.id, e.target.value as PatientStatus)}
                                                                            className="text-xs pl-2 pr-6 py-1.5 border border-slate-200 rounded-lg bg-white outline-none focus:ring-2 focus:ring-blue-100 cursor-pointer appearance-none"
                                                                        >
                                                                            {Object.entries(STATUS_LABELS).map(([val, label]) => (
                                                                                <option key={val} value={val}>{label}</option>
                                                                            ))}
                                                                        </select>
                                                                        <ChevronDown className="w-3 h-3 text-slate-400 -ml-5 pointer-events-none" />
                                                                    </div>
                                                                )}
                                                            </div>
                                                        </td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </div>
                    )}

                    {/* ---- TASKS TAB ---- */}
                    {tab === "tasks" && (
                        <div className="space-y-3">
                            {loading.tasks ? (
                                [...Array(4)].map((_, i) => (
                                    <div key={i} className="h-20 bg-white border border-slate-100 rounded-2xl animate-pulse shadow-sm" />
                                ))
                            ) : tasks.length === 0 ? (
                                <div className="bg-white border border-slate-100 rounded-2xl shadow-sm p-12 text-center text-slate-400">
                                    <CheckCircle2 className="w-10 h-10 mx-auto mb-3 opacity-20 text-emerald-500" />
                                    <p>All tasks are done! Great work.</p>
                                </div>
                            ) : (
                                tasks.map(task => {
                                    const dueDate = task.dueDate?.toDate?.();
                                    const isOverdue = dueDate ? dueDate < new Date() : false;
                                    return (
                                        <div key={task.id} className="bg-white border border-slate-100 rounded-2xl shadow-sm p-4 flex items-center gap-4">
                                            <div className={`p-2 rounded-xl ${isOverdue ? "bg-red-50" : "bg-amber-50"}`}>
                                                {isOverdue
                                                    ? <AlertCircle className="w-5 h-5 text-red-500" />
                                                    : <Clock className="w-5 h-5 text-amber-500" />
                                                }
                                            </div>
                                            <div className="flex-1 min-w-0">
                                                <div className="font-semibold text-slate-900 truncate">{task.title}</div>
                                                <div className="flex items-center gap-3 mt-1">
                                                    <span className="text-xs text-slate-400">
                                                        Patient: {task.patientId}
                                                    </span>
                                                    {dueDate && (
                                                        <span className={`text-xs font-medium ${isOverdue ? "text-red-500" : "text-slate-400"}`}>
                                                            Due: {dueDate.toLocaleDateString()}
                                                        </span>
                                                    )}
                                                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${TASK_STATUS_COLORS[task.status]}`}>
                                                        {task.status.replace("_", " ")}
                                                    </span>
                                                </div>
                                            </div>
                                            <div className="flex gap-2">
                                                {task.status === "pending" && (
                                                    <button
                                                        onClick={() => handleTaskInProgress(task.id)}
                                                        className="px-3 py-1.5 text-xs font-semibold bg-blue-50 text-blue-600 rounded-lg hover:bg-blue-100 transition-colors"
                                                    >
                                                        Start
                                                    </button>
                                                )}
                                                <button
                                                    onClick={() => handleTaskDone(task.id)}
                                                    className="px-3 py-1.5 text-xs font-semibold bg-emerald-50 text-emerald-600 rounded-lg hover:bg-emerald-100 transition-colors flex items-center gap-1"
                                                >
                                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                                    Done
                                                </button>
                                            </div>
                                        </div>
                                    );
                                })
                            )}
                        </div>
                    )}

                    {/* ---- INVOICES TAB ---- */}
                    {tab === "invoices" && (
                        <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
                            {loading.invoices ? (
                                <div className="p-8 space-y-3">
                                    {[...Array(5)].map((_, i) => (
                                        <div key={i} className="h-14 bg-slate-100 rounded-xl animate-pulse" />
                                    ))}
                                </div>
                            ) : invoices.length === 0 ? (
                                <div className="p-12 text-center text-slate-400">
                                    <FileText className="w-10 h-10 mx-auto mb-3 opacity-20" />
                                    <p>No invoices yet</p>
                                </div>
                            ) : (
                                <div className="overflow-x-auto">
                                    <table className="w-full text-sm">
                                        <thead>
                                            <tr className="border-b border-slate-100 text-xs uppercase tracking-wider text-slate-400">
                                                <th className="text-left px-4 py-3">Patient ID</th>
                                                <th className="text-left px-4 py-3">Type</th>
                                                <th className="text-left px-4 py-3">Amount</th>
                                                <th className="text-left px-4 py-3">Currency</th>
                                                <th className="text-left px-4 py-3">Status</th>
                                                <th className="text-left px-4 py-3">Due Date</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-50">
                                            {invoices.map(invoice => {
                                                const dueDate = invoice.dueDate?.toDate?.();
                                                const isOverdue = dueDate && invoice.status === "pending" && dueDate < new Date();
                                                return (
                                                    <tr key={invoice.id} className="hover:bg-slate-50 transition-colors">
                                                        <td className="px-4 py-3 text-slate-500 text-xs font-mono">{invoice.patientId}</td>
                                                        <td className="px-4 py-3 capitalize text-slate-700">{invoice.type}</td>
                                                        <td className="px-4 py-3 font-semibold text-slate-900">
                                                            ₹{invoice.amount.toLocaleString()}
                                                        </td>
                                                        <td className="px-4 py-3 text-slate-500">{invoice.currency}</td>
                                                        <td className="px-4 py-3">
                                                            <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${INVOICE_STATUS_COLORS[invoice.status]}`}>
                                                                {invoice.status}
                                                            </span>
                                                        </td>
                                                        <td className={`px-4 py-3 text-xs ${isOverdue ? "text-red-500 font-medium" : "text-slate-500"}`}>
                                                            {dueDate ? dueDate.toLocaleDateString() : "—"}
                                                            {isOverdue && " ⚠"}
                                                        </td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </div>
                    )}
                </main>
            </div>
        </div>
    );
};
