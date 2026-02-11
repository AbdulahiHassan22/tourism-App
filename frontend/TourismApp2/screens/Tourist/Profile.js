// ...existing code...
import React, { useContext, useEffect, useState } from "react";
import { View, Text, TouchableOpacity, StyleSheet, ActivityIndicator, Image } from "react-native";
import TouristBase from "./TouristBase";
import { AuthContext } from "../../context/AuthContext";
import api from "../../api/client";
import { useTheme } from "../../context/ThemeContext";

export default function Profile({ navigation }) {
  const { auth, signOut, setAuth } = useContext(AuthContext);
  const { colors } = useTheme();
  const styles = createStyles(colors);
  const [user, setUser] = useState(auth?.user || {});
  const [loading, setLoading] = useState(false);

  useEffect(() => { setUser(auth?.user || {}); }, [auth?.user]);

  async function refresh() {
    setLoading(true);
    try {
      const res = await api.get("/me", { headers: auth?.token ? { Authorization: `Bearer ${auth.token}` } : {} });
      if (res?.data) {
        setUser(res.data);
        setAuth && setAuth(prev => ({ ...prev, user: res.data }));
      }
    } catch (err) {
      console.warn("profile refresh", err?.response?.data || err?.message);
    } finally { setLoading(false); }
  }

  return (
    <TouristBase title="Profile">
      {loading ? <ActivityIndicator color={colors.primary} /> : (
        <View style={styles.card}>
          <View style={{ alignItems: "center", marginBottom: 12 }}>
            {user?.profilePicture ? (
              (() => {
                const base = api.defaults?.baseURL || '';
                let uri = user.profilePicture;
                if (typeof uri === 'string' && !uri.startsWith('http') && !uri.startsWith('file') && !uri.startsWith('content')) {
                  uri = `${base}${uri.startsWith('/') ? '' : '/'}${uri}`;
                }
                return <Image source={{ uri }} style={styles.avatar} />;
              })()
            ) : (
              <View style={styles.avatarPlaceholder}><Text style={{ color: colors.muted }}>{(user?.name || "").charAt(0).toUpperCase()}</Text></View>
            )}
          </View>

          <Text style={styles.name}>{user?.name || user?.email}</Text>
          <Text style={styles.meta}>{user?.email}</Text>
          <Text style={styles.meta}>Role: {user?.role}</Text>
          <Text style={styles.meta}>Sex: {user?.sex || "—"}</Text>
          <Text style={styles.meta}>Phone: {user?.phone || "—"}</Text>
          <Text style={styles.meta}>Location: {user?.location || "—"}</Text>

          <View style={styles.actionsRow}>
            <TouchableOpacity onPress={() => navigation.navigate("UpdateProfile", { user })} style={styles.btn}>
              <Text style={styles.btnTxt}>Update</Text>
            </TouchableOpacity>

            <TouchableOpacity onPress={signOut} style={[styles.btn, styles.signout]}>
              <Text style={styles.btnTxt}>Logout</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}
    </TouristBase>
  );
}

const createStyles = (colors) => StyleSheet.create({
  card: { backgroundColor: colors.cardBg, padding: 16, borderRadius: 12, borderWidth: 1, borderColor: colors.border },
  avatar: { width: 120, height: 120, borderRadius: 60 },
  avatarPlaceholder: { width: 120, height: 120, borderRadius: 60, backgroundColor: colors.glass, alignItems: "center", justifyContent: "center" },
  name: { color: colors.text, fontWeight: "800", fontSize: 18, textAlign: "center" },
  meta: { color: colors.muted, marginTop: 6, textAlign: "center" },
  actionsRow: { marginTop: 18, flexDirection: "row", justifyContent: "space-between" },
  btn: { backgroundColor: colors.primary, padding: 10, borderRadius: 10, minWidth: 140, alignItems: "center" },
  signout: { backgroundColor: colors.danger },
  btnTxt: { color: "#fff", fontWeight: "700" },
});