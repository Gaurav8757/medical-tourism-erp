import React from "react";
import { AuthProvider } from "./context/AuthProvider";
import { useAuth } from "./context/useAuth";
import { PatientDashboard } from "./components/PatientDashboard";
import { AdminDashboard } from "./components/AdminDashboard";
import { Login } from "./components/Login";

const AppContent: React.FC = () => {
  const { user, role, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="flex flex-col items-center gap-4">
          <div className="w-10 h-10 border-4 border-blue-600 border-t-transparent rounded-full animate-spin" />
          <p className="text-slate-400 text-sm font-medium">Loading your session…</p>
        </div>
      </div>
    );
  }

  if (!user) return <Login />;

  if (role === "admin" || role === "case_manager") return <AdminDashboard />;

  return <PatientDashboard />;
};

function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  );
}

export default App;
