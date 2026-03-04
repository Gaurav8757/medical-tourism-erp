import React, { useEffect, useState } from "react";
import { onAuthStateChanged, type User } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import { auth, db } from "../firebase";
import type { UserRole } from "../types";

import { AuthContext } from "./AuthContextType";

// Only the component (AuthProvider) is exported from this file.
// useAuth hook lives in ./useAuth.ts to satisfy Vite Fast Refresh requirements.
export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const [user, setUser] = useState<User | null>(null);
    const [role, setRole] = useState<UserRole | null>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
            setUser(firebaseUser);
            if (firebaseUser) {
                try {
                    const userDoc = await getDoc(doc(db, "users", firebaseUser.uid));
                    if (userDoc.exists()) {
                        setRole((userDoc.data().role as UserRole) ?? null);
                    } else {
                        // Default to patient if no /users/{uid} document exists
                        setRole("patient");
                    }
                } catch {
                    setRole("patient");
                }
            } else {
                setRole(null);
            }
            setLoading(false);
        });
        return unsubscribe;
    }, []);

    return (
        <AuthContext.Provider value={{ user, role, loading }}>
            {children}
        </AuthContext.Provider>
    );
};
