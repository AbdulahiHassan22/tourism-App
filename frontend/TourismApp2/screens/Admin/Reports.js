import React, { useEffect, useMemo, useState, useContext } from "react";
import { View, Text, FlatList, TouchableOpacity, StyleSheet, ActivityIndicator, Alert } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import TouristBase from "../Tourist/TouristBase";
import api from "../../api/client";
import { AuthContext } from "../../context/AuthContext";
import { useTheme } from "../../context/ThemeContext";

function isActiveUser(user) {
  if (!user) return false;
  return user.isOnline === true;
}

function statusKey(status) {
  return String(status || "").toLowerCase();
}

export default function Reports({ navigation }) {
  const { auth } = useContext(AuthContext);
  const { colors } = useTheme();
  const styles = createStyles(colors);
  const [loading, setLoading] = useState(true);
  const [users, setUsers] = useState([]);
  const [bookings, setBookings] = useState([]);

  async function load() {
    setLoading(true);
    try {
      const headers = auth?.token ? { Authorization: `Bearer ${auth.token}` } : {};
      const [uRes, bRes] = await Promise.allSettled([
        api.get("/users", { headers }),
        api.get("/bookings", { headers }),
      ]);

      const userRows = uRes.status === "fulfilled" ? (Array.isArray(uRes.value.data) ? uRes.value.data : (uRes.value.data?.users || [])) : [];
      const bookingRows = bRes.status === "fulfilled" && Array.isArray(bRes.value.data) ? bRes.value.data : [];

      setUsers(userRows);
      setBookings(bookingRows);
    } catch (err) {
      console.warn("Reports load", err?.response?.data || err?.message);
      Alert.alert("Error", "Failed to load reports");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, [auth?.token]);

  const totals = useMemo(() => {
    const total = bookings.length;
    const confirmed = bookings.filter((b) => statusKey(b.status).includes("confirm")).length;
    const rejected = bookings.filter((b) => {
      const s = statusKey(b.status);
      return s.includes("reject") || s.includes("declin") || s.includes("cancel");
    }).length;
    return { total, confirmed, rejected };
  }, [bookings]);

  const activeUsers = useMemo(() => {
    return users.filter(isActiveUser);
  }, [users]);

  const topProvider = useMemo(() => {
    const map = new Map();
    bookings.forEach((b) => {
      const p = b.provider || {};
      const id = b.providerId || p._id || p.id;
      if (!id) return;
      const name = p.name || p.email || "Provider";
      map.set(id, { id, name, count: (map.get(id)?.count || 0) + 1 });
    });
    return Array.from(map.values()).sort((a, b) => b.count - a.count)[0] || null;
  }, [bookings]);

  const topTourist = useMemo(() => {
    const map = new Map();
    bookings.forEach((b) => {
      const t = b.tourist || {};
      const id = b.touristId || t._id || t.id;
      if (!id) return;
      const name = t.name || t.email || "Tourist";
      map.set(id, { id, name, count: (map.get(id)?.count || 0) + 1 });
    });
    return Array.from(map.values()).sort((a, b) => b.count - a.count)[0] || null;
  }, [bookings]);

  const menuBtn = (
    <TouchableOpacity onPress={() => navigation.openDrawer?.()} style={styles.menuBtn}>
      <MaterialCommunityIcons name="menu" size={22} color={colors.text} />
    </TouchableOpacity>
  );


  if (loading) {
    return (
      <TouristBase title="Reports" left={menuBtn}>
        <ActivityIndicator color={colors.primary} style={{ marginTop: 40 }} />
      </TouristBase>
    );
  }

  return (
    <TouristBase title="Reports" left={menuBtn}>
      <View style={styles.cardsRow}>
        <View style={styles.card}>
          <Text style={styles.cardLabel}>Total bookings</Text>
          <Text style={styles.cardValue}>{totals.total}</Text>
        </View>
        <View style={styles.card}>
          <Text style={styles.cardLabel}>Confirmed</Text>
          <Text style={styles.cardValue}>{totals.confirmed}</Text>
        </View>
        <View style={styles.card}>
          <Text style={styles.cardLabel}>Rejected</Text>
          <Text style={styles.cardValue}>{totals.rejected}</Text>
        </View>
      </View>

      <View style={styles.cardWide}>
        <Text style={styles.sectionTitle}>Top provider (most requests)</Text>
        <Text style={styles.sectionValue}>{topProvider ? `${topProvider.name} (${topProvider.count})` : "—"}</Text>
      </View>

      <View style={styles.cardWide}>
        <Text style={styles.sectionTitle}>Top tourist (most requests)</Text>
        <Text style={styles.sectionValue}>{topTourist ? `${topTourist.name} (${topTourist.count})` : "—"}</Text>
      </View>

      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Active users list</Text>
      </View>

      <FlatList
        data={activeUsers}
        keyExtractor={(u) => String(u._id || u.id || u.email)}
        renderItem={({ item }) => (
          <View style={styles.userRow}>
            <View style={styles.avatar}>
              <Text style={styles.avatarTxt}>{(item.name || item.email || "U").slice(0, 1).toUpperCase()}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.userName}>{item.name || "User"}</Text>
              <Text style={styles.userEmail}>{item.email || "—"}</Text>
            </View>
            <Text style={styles.userRole}>{item.role || "user"}</Text>
          </View>
        )}
        ListEmptyComponent={<Text style={styles.empty}>No active users</Text>}
      />
    </TouristBase>
  );
}

const createStyles = (colors) => StyleSheet.create({
  menuBtn: { padding: 6, marginRight: 6 },
  cardsRow: { flexDirection: "row", gap: 10, marginBottom: 12 },
  card: { flex: 1, backgroundColor: colors.cardBg, borderWidth: 1, borderColor: colors.border, padding: 12, borderRadius: 12 },
  cardLabel: { color: colors.muted, fontSize: 12 },
  cardValue: { color: colors.text, fontWeight: "800", fontSize: 18, marginTop: 6 },
  cardWide: { backgroundColor: colors.cardBg, borderWidth: 1, borderColor: colors.border, padding: 12, borderRadius: 12, marginBottom: 10 },
  sectionHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 6, marginBottom: 6 },
  sectionTitle: { color: colors.text, fontWeight: "800" },
  sectionValue: { color: colors.text, marginTop: 6 },
  userRow: { flexDirection: "row", alignItems: "center", paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  avatar: { width: 38, height: 38, borderRadius: 10, backgroundColor: colors.glass, alignItems: "center", justifyContent: "center", marginRight: 10 },
  avatarTxt: { color: colors.text, fontWeight: "800" },
  userName: { color: colors.text, fontWeight: "700" },
  userEmail: { color: colors.muted, fontSize: 12 },
  userRole: { color: colors.muted, fontSize: 12, textTransform: "capitalize" },
  empty: { color: colors.muted, textAlign: "center", marginTop: 16 }
});
