import { createContext } from "react";
import { type User } from "firebase/auth";
import type { UserRole } from "../types";

export interface AuthContextType {
    user: User | null;
    role: UserRole | null;
    loading: boolean;
}

export const AuthContext = createContext<AuthContextType>({ user: null, role: null, loading: true });
