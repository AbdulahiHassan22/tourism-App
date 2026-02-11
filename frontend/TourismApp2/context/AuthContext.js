// app/context/AuthContext.js
import React, { createContext, useEffect, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import api, { setAuthToken } from "../api/client";

export const AuthContext = createContext();

export function AuthProvider({ children }) {
  const [auth, setAuth] = useState({ token: null, user: null });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const token = await AsyncStorage.getItem("token");
        if (!token) {
          if (mounted) { setAuth({ token: null, user: null }); setLoading(false); }
          return;
        }

        // set header before calling /me
        await setAuthToken(token);
        const res = await api.get("/me");
        const user = res?.data ?? null;
        if (!user) {
          await setAuthToken(null);
          await AsyncStorage.multiRemove(["token","user"]);
          if (mounted) { setAuth({ token: null, user: null }); setLoading(false); }
          return;
        }

        await AsyncStorage.setItem("user", JSON.stringify(user));
        if (mounted) setAuth({ token, user });
      } catch (err) {
        console.warn("[Auth] restore error:", err?.response?.data || err?.message);
        await setAuthToken(null);
        await AsyncStorage.multiRemove(["token","user"]);
        if (mounted) setAuth({ token: null, user: null });
      } finally {
        if (mounted) setLoading(false);
      }
    })();

    return () => { mounted = false; };
  }, []);

  // Push token registration disabled

  const signIn = async (email, password) => {
    const res = await api.post("/login", { email, password });
    const data = res?.data ?? res;
    const token = data?.token ?? null;
    const user = data?.user ?? null;

    if (token) {
      await setAuthToken(token);
      await AsyncStorage.setItem("token", token);
    }
    if (user) {
      await AsyncStorage.setItem("user", JSON.stringify(user));
    }
    setAuth({ token, user });
    return { token, user };
  };

  const signOut = async () => {
    try {
      await api.post('/logout');
    } catch (e) {
      // ignore
    }
    await setAuthToken(null);
    await AsyncStorage.multiRemove(["token","user"]);
    setAuth({ token: null, user: null });
  };

  return (
    <AuthContext.Provider value={{ auth, setAuth, loading, signIn, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}
