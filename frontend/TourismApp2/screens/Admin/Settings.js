// ...existing code...
import React, { useContext, useMemo } from "react";
import { View, Text, Alert, Platform, TouchableOpacity, StyleSheet, Image, Switch } from "react-native";
import { AuthContext } from "../../context/AuthContext";
import TouristBase from "../Tourist/TouristBase";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useTheme } from "../../context/ThemeContext";
import api from "../../api/client";

export default function Settings({ navigation }) {
  const { auth, signOut } = useContext(AuthContext);
  const { mode, toggleMode, colors } = useTheme();
  const user = auth?.user || {};

  const avatarUri = useMemo(() => {
    const base = api.defaults?.baseURL || "";
    let uri = user?.profilePicture || "";
    if (uri && !uri.startsWith("http") && !uri.startsWith("file") && !uri.startsWith("content")) {
      uri = `${base}${uri.startsWith("/") ? "" : "/"}${uri}`;
    }
    return uri;
  }, [user?.profilePicture]);

  const confirmLogout = () => {
    if (Platform.OS === "web") {
      const ok = window.confirm("Are you sure you want to sign out?");
      if (ok) signOut();
      return;
    }

    Alert.alert("Sign out", "Are you sure you want to sign out?", [
      { text: "Cancel", style: "cancel" },
      { text: "Sign out", style: "destructive", onPress: () => signOut() },
    ]);
  };

  const menuBtn = (
    <TouchableOpacity onPress={() => navigation.openDrawer?.()} style={styles.menuBtn}>
      <MaterialCommunityIcons name="menu" size={22} color={colors.text} />
    </TouchableOpacity>
  );

  return (
    <TouristBase title="Settings" left={menuBtn}>
      <View style={[styles.card, { backgroundColor: colors.cardBg, borderColor: colors.border }]}>
        <View style={styles.profileRow}>
          {avatarUri ? (
            <Image source={{ uri: avatarUri }} style={[styles.avatar, { borderColor: colors.primary }]} />
          ) : (
            <View style={[styles.avatarPlaceholder, { backgroundColor: colors.glass }]}> 
              <Text style={[styles.avatarTxt, { color: colors.text }]}>
                {(user?.name || user?.email || "A").slice(0, 1).toUpperCase()}
              </Text>
            </View>
          )}
          <View style={{ marginLeft: 12, flex: 1 }}>
            <Text style={[styles.name, { color: colors.text }]}>{user?.name || "Admin"}</Text>
            <Text style={[styles.email, { color: colors.muted }]}>{user?.email || "—"}</Text>
          </View>
        </View>

        <View style={styles.actionsRow}>
          <TouchableOpacity
            onPress={() => navigation.navigate("UpdateProfile", { user })}
            style={[styles.btn, styles.btnLeft, { backgroundColor: colors.accent }]}
          >
            <Text style={styles.btnTxt}>Update</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={confirmLogout}
            style={[styles.btn, styles.btnRight, { backgroundColor: colors.danger }]}
          >
            <Text style={styles.btnTxt}>Sign out</Text>
          </TouchableOpacity>
        </View>
      </View>

      <View style={[styles.card, { backgroundColor: colors.cardBg, borderColor: colors.border, marginTop: 12 }]}>
        <View style={styles.toggleRow}>
          <View>
            <Text style={[styles.toggleTitle, { color: colors.text }]}>Dark mode</Text>
            <Text style={[styles.toggleSub, { color: colors.muted }]}>Apply dark theme across the app</Text>
          </View>
          <Switch
            value={mode === "dark"}
            onValueChange={toggleMode}
            thumbColor={mode === "dark" ? colors.primary : "#FFFFFF"}
            trackColor={{ false: "#E5E7EB", true: "#2563EB" }}
          />
        </View>
      </View>
    </TouristBase>
  );
}

const styles = StyleSheet.create({
  menuBtn: { padding: 6, marginRight: 6 },
  card: { borderWidth: 1, padding: 16, borderRadius: 12 },
  profileRow: { flexDirection: "row", alignItems: "center" },
  avatar: { width: 64, height: 64, borderRadius: 32, borderWidth: 2 },
  avatarPlaceholder: { width: 64, height: 64, borderRadius: 32, alignItems: "center", justifyContent: "center" },
  avatarTxt: { fontWeight: "800", fontSize: 20 },
  name: { fontWeight: "800", fontSize: 16 },
  email: { marginTop: 4 },
  actionsRow: { flexDirection: "row", justifyContent: "space-between", marginTop: 16 },
  btn: { flex: 1, paddingVertical: 10, borderRadius: 10, alignItems: "center" },
  btnLeft: { marginRight: 8 },
  btnRight: { marginLeft: 8 },
  btnTxt: { color: "#fff", fontWeight: "700" },
  toggleRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  toggleTitle: { fontWeight: "800" },
  toggleSub: { fontSize: 12, marginTop: 4 },
});
// ...existing code...