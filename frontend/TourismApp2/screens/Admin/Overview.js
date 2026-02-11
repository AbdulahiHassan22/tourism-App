import React, { useEffect, useMemo, useState, useContext, useRef } from "react";
import { View, Text, ScrollView, TouchableOpacity, StyleSheet, ActivityIndicator, Alert } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import api from "../../api/client";
import TouristBase from "../Tourist/TouristBase";
import { AuthContext } from "../../context/AuthContext";
import { useTheme } from "../../context/ThemeContext";

const defaultStats = [
  { id: "1", label: "All Users", value: "—", icon: "account-multiple", colorKey: "accent" },
  { id: "2", label: "Active Users", value: "—", icon: "account-check", colorKey: "success" },
  { id: "3", label: "Bookings", value: "—", icon: "calendar-check", colorKey: "primary" },
];

function isActiveUser(user) {
  if (!user) return false;
  return user.isOnline === true;
}

export default function Overview({ navigation }) {
  const { auth } = useContext(AuthContext);
  const { colors } = useTheme();
  const styles = createStyles(colors);
  const [stats, setStats] = useState(defaultStats);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [users, setUsers] = useState([]);
  const mountedRef = useRef(true);

  useEffect(() => () => { mountedRef.current = false; }, []);

  async function load(silent = false) {
    try {
      if (!silent) setLoading(true);
      setRefreshing(true);
      const headers = auth?.token ? { Authorization: `Bearer ${auth.token}` } : {};
      const [uRes, bRes] = await Promise.allSettled([
        api.get("/users", { headers }),
        api.get("/bookings", { headers }),
      ]);

      const userRows = uRes.status === "fulfilled" ? (Array.isArray(uRes.value.data) ? uRes.value.data : (uRes.value.data?.users || [])) : [];
      const bookingRows = bRes.status === "fulfilled" && Array.isArray(bRes.value.data) ? bRes.value.data : [];

      const activeUsers = userRows.filter(isActiveUser);

      if (!mountedRef.current) return;
      setUsers(activeUsers);
      setStats([
        { ...defaultStats[0], value: String(userRows.length || 0) },
        { ...defaultStats[1], value: String(activeUsers.length || 0) },
        { ...defaultStats[2], value: String(bookingRows.length || 0) },
      ]);
    } catch (err) {
      console.warn("Overview load error", err);
      if (!silent) Alert.alert("Error", "Failed to load overview");
    } finally {
      if (mountedRef.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }

  useEffect(() => {
    load(false);
    const interval = setInterval(() => load(true), 15000);
    return () => clearInterval(interval);
  }, [auth?.token]);

  const activeTop = useMemo(() => {
    const sorted = [...users].sort((a, b) => {
      const da = new Date(a.updatedAt || a.createdAt || a._id || 0).getTime();
      const db = new Date(b.updatedAt || b.createdAt || b._id || 0).getTime();
      return db - da;
    });
    return sorted.slice(0, 6);
  }, [users]);

  const menuBtn = (
    <TouchableOpacity onPress={() => navigation.openDrawer?.()} style={styles.menuBtn}>
      <MaterialCommunityIcons name="menu" size={22} color={colors.text} />
    </TouchableOpacity>
  );

  const refreshBtn = (
    <TouchableOpacity onPress={() => load(false)} style={styles.refreshIconBtn} disabled={refreshing}>
      <MaterialCommunityIcons name="refresh" size={20} color={colors.text} />
    </TouchableOpacity>
  );

  return (
    <TouristBase title="Dashboard" left={menuBtn} right={refreshBtn}>
      {loading ? (
        <ActivityIndicator size="large" color={colors.primary} style={{ marginTop: 40 }} />
      ) : (
        <ScrollView contentContainerStyle={{ paddingBottom: 20 }}>
          <View style={styles.statsRow}>
            {stats.map((s) => (
              <View key={s.id} style={styles.statCard}>
                <View style={[styles.statIcon, { backgroundColor: colors[s.colorKey] + "20" }]}> 
                  <MaterialCommunityIcons name={s.icon} size={20} color={colors[s.colorKey]} />
                </View>
                <Text style={styles.statValue}>{s.value}</Text>
                <Text style={styles.statLabel}>{s.label}</Text>
              </View>
            ))}
          </View>

          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Active users</Text>
            <TouchableOpacity onPress={() => navigation.navigate("Reports")}>
              <Text style={styles.linkTxt}>See more</Text>
            </TouchableOpacity>
          </View>

          {activeTop.length ? (
            activeTop.map((u) => (
              <View key={u._id || u.id || u.email} style={styles.userRow}>
                <View style={styles.avatar}>
                  <Text style={styles.avatarTxt}>{(u.name || u.email || "U").slice(0, 1).toUpperCase()}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.userName}>{u.name || "User"}</Text>
                  <Text style={styles.userEmail}>{u.email || "—"}</Text>
                </View>
                <Text style={styles.userRole}>{u.role || "user"}</Text>
              </View>
            ))
          ) : (
            <Text style={styles.empty}>No active users</Text>
          )}
        </ScrollView>
      )}
    </TouristBase>
  );
}

const createStyles = (colors) => StyleSheet.create({
  menuBtn: { padding: 6, marginRight: 6 },
  refreshIconBtn: { padding: 6, marginLeft: 6 },

  statsRow: { flexDirection: "row", justifyContent: "space-between", gap: 10, marginBottom: 16 },
  statCard: { flex: 1, backgroundColor: colors.cardBg, borderWidth: 1, borderColor: colors.border, padding: 14, borderRadius: 12, shadowColor: colors.shadow, shadowOpacity: 0.05, shadowRadius: 8, elevation: 1 },
  statIcon: { width: 44, height: 44, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  statValue: { color: colors.text, fontWeight: "800", marginTop: 8, fontSize: 16 },
  statLabel: { color: colors.muted, fontSize: 12, marginTop: 4 },

  sectionHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 10 },
  sectionTitle: { color: colors.text, fontWeight: "800", fontSize: 16 },
  linkTxt: { color: colors.primary, fontWeight: "700" },

  userRow: { flexDirection: "row", alignItems: "center", paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  avatar: { width: 38, height: 38, borderRadius: 10, backgroundColor: colors.glass, alignItems: "center", justifyContent: "center", marginRight: 10 },
  avatarTxt: { color: colors.text, fontWeight: "800" },
  userName: { color: colors.text, fontWeight: "700" },
  userEmail: { color: colors.muted, fontSize: 12 },
  userRole: { color: colors.muted, fontSize: 12, textTransform: "capitalize" },
  empty: { color: colors.muted, textAlign: "center", marginTop: 12 },
});
