"use client";

import { onAuthStateChanged, signOut, type Unsubscribe, type User } from "firebase/auth";
import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { FirebaseConfigurationError, getFirebaseAuth } from "@/lib/firebase";

type AuthContextValue = {
  user: User | null;
  error: unknown;
  signOutUser: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    let unsubscribe: Unsubscribe | undefined;
    try {
      unsubscribe = onAuthStateChanged(
        getFirebaseAuth(),
        (nextUser) => {
          setUser(nextUser);
          setError(null);
        },
        (authError) => {
          setUser(null);
          setError(authError);
        },
      );
    } catch (authError) {
      if (!(authError instanceof FirebaseConfigurationError)) {
        throw authError;
      }
    }

    return () => unsubscribe?.();
  }, []);

  const value = useMemo(
    () => ({
      user,
      error,
      signOutUser: async () => {
        await signOut(getFirebaseAuth());
      },
    }),
    [error, user],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within AuthProvider");
  }
  return context;
}

export function useOptionalAuth() {
  return useContext(AuthContext);
}
