import React, { useState } from "react";
import {
    signInWithEmailAndPassword,
    sendPasswordResetEmail,
} from "firebase/auth";
import { auth } from "../firebase";
import { LogIn, Mail, Lock, Loader2, KeyRound, ArrowLeft } from "lucide-react";

/** Map Firebase error codes to user-friendly messages. */
function friendlyError(code: string): string {
    switch (code) {
        case "auth/user-not-found":
        case "auth/invalid-credential":
            return "No account found for this email address.";
        case "auth/wrong-password":
            return "Incorrect password. Please try again.";
        case "auth/too-many-requests":
            return "Too many failed attempts. Please try again later.";
        case "auth/invalid-email":
            return "Please enter a valid email address.";
        case "auth/network-request-failed":
            return "Network error. Please check your connection.";
        default:
            return "Sign in failed. Please try again.";
    }
}

export const Login: React.FC = () => {
    const [view, setView] = useState<"login" | "forgot">("login");
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [resetSent, setResetSent] = useState(false);

    const handleLogin = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        setLoading(true);
        setError("");
        try {
            await signInWithEmailAndPassword(auth, email, password);
        } catch (err: unknown) {
            const code = (err as { code?: string }).code ?? "";
            setError(friendlyError(code));
        } finally {
            setLoading(false);
        }
    };

    const handleForgotPassword = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        setLoading(true);
        setError("");
        try {
            await sendPasswordResetEmail(auth, email);
            setResetSent(true);
        } catch (err: unknown) {
            const code = (err as { code?: string }).code ?? "";
            setError(friendlyError(code));
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="min-h-screen flex items-center justify-center bg-slate-50 p-4 font-sans">
            <div className="w-full max-w-md bg-white rounded-3xl shadow-xl shadow-slate-200/50 p-8 border border-slate-100">
                <div className="mb-8 text-center">
                    <div className="w-16 h-16 bg-blue-600 rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-lg shadow-blue-200">
                        {view === "login" ? (
                            <LogIn className="w-8 h-8 text-white" />
                        ) : (
                            <KeyRound className="w-8 h-8 text-white" />
                        )}
                    </div>
                    {view === "login" ? (
                        <>
                            <h1 className="text-2xl font-bold text-slate-900">Patient Portal</h1>
                            <p className="text-slate-500 mt-2">Sign in to track your medical journey</p>
                        </>
                    ) : (
                        <>
                            <h1 className="text-2xl font-bold text-slate-900">Reset Password</h1>
                            <p className="text-slate-500 mt-2">We'll send a reset link to your email</p>
                        </>
                    )}
                </div>

                {view === "login" ? (
                    <form onSubmit={handleLogin} className="space-y-6">
                        <div>
                            <label className="block text-sm font-bold text-slate-700 mb-2">Email Address</label>
                            <div className="relative">
                                <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                                <input
                                    type="email"
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    className="w-full pl-12 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-100 focus:border-blue-500 outline-none transition-all"
                                    placeholder="name@example.com"
                                    required
                                />
                            </div>
                        </div>

                        <div>
                            <label className="block text-sm font-bold text-slate-700 mb-2">Password</label>
                            <div className="relative">
                                <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                                <input
                                    type="password"
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    className="w-full pl-12 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-100 focus:border-blue-500 outline-none transition-all"
                                    placeholder="••••••••"
                                    required
                                />
                            </div>
                            <div className="text-right mt-2">
                                <button
                                    type="button"
                                    onClick={() => { setView("forgot"); setError(""); }}
                                    className="text-sm text-blue-600 hover:underline font-medium"
                                >
                                    Forgot password?
                                </button>
                            </div>
                        </div>

                        {error && (
                            <div className="text-red-600 text-sm font-medium bg-red-50 p-3 rounded-lg border border-red-100">
                                {error}
                            </div>
                        )}

                        <button
                            type="submit"
                            disabled={loading}
                            className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-4 rounded-xl transition-all shadow-lg shadow-blue-200 flex items-center justify-center gap-2 group disabled:opacity-70"
                        >
                            {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : (
                                <>
                                    Sign In
                                    <LogIn className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
                                </>
                            )}
                        </button>
                    </form>
                ) : (
                    <form onSubmit={handleForgotPassword} className="space-y-6">
                        {resetSent ? (
                            <div className="text-center space-y-4">
                                <div className="text-emerald-600 font-medium bg-emerald-50 p-4 rounded-xl border border-emerald-100">
                                    ✓ Reset link sent! Check your inbox.
                                </div>
                                <button
                                    type="button"
                                    onClick={() => { setView("login"); setResetSent(false); setError(""); }}
                                    className="text-sm text-blue-600 hover:underline font-medium flex items-center justify-center gap-1 mx-auto"
                                >
                                    <ArrowLeft className="w-4 h-4" /> Back to Sign In
                                </button>
                            </div>
                        ) : (
                            <>
                                <div>
                                    <label className="block text-sm font-bold text-slate-700 mb-2">Email Address</label>
                                    <div className="relative">
                                        <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                                        <input
                                            type="email"
                                            value={email}
                                            onChange={(e) => setEmail(e.target.value)}
                                            className="w-full pl-12 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-100 focus:border-blue-500 outline-none transition-all"
                                            placeholder="name@example.com"
                                            required
                                        />
                                    </div>
                                </div>

                                {error && (
                                    <div className="text-red-600 text-sm font-medium bg-red-50 p-3 rounded-lg border border-red-100">
                                        {error}
                                    </div>
                                )}

                                <button
                                    type="submit"
                                    disabled={loading}
                                    className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-4 rounded-xl transition-all shadow-lg shadow-blue-200 flex items-center justify-center gap-2 disabled:opacity-70"
                                >
                                    {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : "Send Reset Link"}
                                </button>

                                <button
                                    type="button"
                                    onClick={() => { setView("login"); setError(""); }}
                                    className="w-full text-sm text-slate-500 hover:text-slate-700 flex items-center justify-center gap-1"
                                >
                                    <ArrowLeft className="w-4 h-4" /> Back to Sign In
                                </button>
                            </>
                        )}
                    </form>
                )}

                {view === "login" && (
                    <div className="mt-8 text-center text-sm text-slate-400">
                        Trouble logging in? Contact your case manager.
                    </div>
                )}
            </div>
        </div>
    );
};
