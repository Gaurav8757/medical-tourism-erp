import { useContext } from "react";
import { AuthContext, type AuthContextType } from "./AuthContextType";

export const useAuth = (): AuthContextType => useContext(AuthContext);
