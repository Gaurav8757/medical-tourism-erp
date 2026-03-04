import React from "react";

/** Loading skeleton for a single card */
export const CardSkeleton: React.FC = () => (
    <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-6 space-y-3 animate-pulse">
        <div className="h-4 bg-slate-100 rounded w-1/3" />
        <div className="h-16 bg-slate-100 rounded-xl" />
        <div className="h-4 bg-slate-100 rounded w-2/3" />
    </div>
);
