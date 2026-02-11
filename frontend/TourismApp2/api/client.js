// app/api/client.js
import axios from "axios";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";
import Constants from "expo-constants";

function resolveBaseURL() {
  // Manual override: prefer this host if provided via env/app config
  // To override the API host set `EXPO_PUBLIC_API_HOST` in your environment or app config.
  // Leave empty to let the dev heuristics pick the correct host for emulator/device.
  const MANUAL_HOST = process.env.EXPO_PUBLIC_API_HOST || ""; // remove hardcoded LAN IP
  const MANUAL_PORT = process.env.EXPO_PUBLIC_API_PORT || 5000;
  if (MANUAL_HOST) return `http://${MANUAL_HOST}:${MANUAL_PORT}`;

  // 1) Allow override via env or app config extras
  const envUrl = process.env.EXPO_PUBLIC_API_URL
    || Constants?.expoConfig?.extra?.apiUrl
    || Constants?.manifest?.extra?.apiUrl;
  if (envUrl) return envUrl;

  // 2) Dev heuristics: infer host from Expo hostUri
  const hostUri = Constants?.expoConfig?.hostUri || Constants?.manifest?.hostUri || "";
  const host = hostUri ? hostUri.split(":")[0] : "";

  if (__DEV__) {
    if (Platform.OS === "android") {
      // Use Android emulator loopback if dev host is localhost
      const isLocal = !host || host === "localhost" || host === "127.0.0.1";
      const addr = isLocal ? "10.0.2.2" : host;
      return `http://${addr}:5000`;
    }
    if (Platform.OS === "ios") {
      const isLocal = !host || host === "localhost";
      const addr = isLocal ? "127.0.0.1" : host;
      return `http://${addr}:5000`;
    }
    // web or other: default to host or localhost
    return `http://${host || "127.0.0.1"}:5000`;
  }

  // 3) Fallback
  return "http://127.0.0.1:5000";
}

const BASE_URL = resolveBaseURL();

// helpful debug: show which base URL the app will use
try { console.log('[API] BASE_URL resolved to', BASE_URL); } catch (e) {}

// Do not set a default Content-Type here — leave axios to set it per-request.
const api = axios.create({
  baseURL: BASE_URL,
  timeout: 20000,
});

// helper to set defaults (kept for compatibility)
export async function setAuthToken(token) {
  try {
    if (token) {
      api.defaults.headers.common["Authorization"] = `Bearer ${token}`;
      await AsyncStorage.setItem("token", token);
    } else {
      delete api.defaults.headers.common["Authorization"];
      await AsyncStorage.removeItem("token");
    }
  } catch (err) {
    console.warn("[client] setAuthToken error:", err?.message || err);
  }
}

// interceptor: always ensure Authorization header is present by reading storage
api.interceptors.request.use(async (req) => {
  try {
    let token = null;
    // Prefer token already in headers (explicit call), otherwise read AsyncStorage
    token = req.headers?.Authorization || req.headers?.authorization || api.defaults.headers.common?.Authorization;

    if (!token) {
      // read token from AsyncStorage (may be null)
      const stored = await AsyncStorage.getItem("token");
      if (stored) token = `Bearer ${stored}`;
    }

    if (token) {
      // attach (use standard Authorization)
      req.headers = req.headers || {};
      req.headers.Authorization = token;
    } else {
      // ensure no leftover header
      if (req.headers) { delete req.headers.Authorization; delete req.headers.authorization; }
    }

    // debug: print first 32 chars of token (if any)
    const debugToken = (req.headers?.Authorization || "").toString();
    console.log("[API] →", (req.method || "").toUpperCase(), req.baseURL + (req.url || ""), "AUTH:", debugToken ? debugToken.slice(0, 40) : "<none>");
  } catch (err) {
    console.warn("[API req interceptor] error", err?.message || err);
  }
  return req;
}, (err) => Promise.reject(err));

// response debug
api.interceptors.response.use(
  (res) => res,
  (err) => {
    const url = (err?.config?.baseURL || "") + (err?.config?.url || "");
    console.error("[API] ✖", err.message || err, "URL:", url, err.response?.data || "");
    return Promise.reject(err);
  }
);

export default api;
