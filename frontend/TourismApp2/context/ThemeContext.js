import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import { View, ActivityIndicator } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { COLORS, setThemeMode } from "../theme";

export const ThemeContext = createContext();

export function ThemeProvider({ children }) {
  const [mode, setMode] = useState("light");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const saved = await AsyncStorage.getItem("themeMode");
        const initial = saved === "dark" ? "dark" : "light";
        setThemeMode(initial);
        if (mounted) setMode(initial);
      } catch (err) {
        setThemeMode("light");
      } finally {
        if (mounted) setReady(true);
      }
    })();
    return () => { mounted = false; };
  }, []);

  useEffect(() => {
    if (!ready) return;
    setThemeMode(mode);
    AsyncStorage.setItem("themeMode", mode).catch(() => {});
  }, [mode, ready]);

  const value = useMemo(() => ({
    mode,
    setMode,
    toggleMode: () => setMode((m) => (m === "dark" ? "light" : "dark")),
    colors: COLORS,
    ready,
  }), [mode, ready]);

  if (!ready) {
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
        <ActivityIndicator color={COLORS.primary} />
      </View>
    );
  }

  return (
    <ThemeContext.Provider value={value}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
