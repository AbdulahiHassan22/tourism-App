import React, { useContext, useState, useEffect } from "react";
import { View, Text, TouchableOpacity, StyleSheet, ActivityIndicator, Image } from "react-native";
import { MaterialCommunityIcons } from '@expo/vector-icons';
import TouristBase from "../Tourist/TouristBase";
import { AuthContext } from "../../context/AuthContext";
import api from "../../api/client";
import { useTheme } from "../../context/ThemeContext";

export default function Settings({ navigation }) {
  const { auth, signOut } = useContext(AuthContext);
  const { colors } = useTheme();
  const styles = createStyles(colors);
  const [user, setUser] = useState(auth?.user);
  const [loading, setLoading] = useState(false);

  useEffect(() => { setUser(auth?.user); }, [auth]);

  async function refresh() {
    setLoading(true);
    try {
      const res = await api.get("/me");
      setUser(res.data);
    } catch (err) {
      console.warn("refresh profile", err);
    } finally { setLoading(false); }
  }

  return (
    <TouristBase
      title="Settings"
      right={(
        <TouchableOpacity onPress={refresh} style={{ padding: 8 }}>
          <MaterialCommunityIcons name="refresh" size={20} color={colors.primary} />
        </TouchableOpacity>
      )}
    >
      {loading ? <ActivityIndicator color={colors.primary} /> : (
        <View style={[styles.card, styles.cardCenter]}>
          {user?.profilePicture ? (
            <Image source={{ uri: user.profilePicture.startsWith('http') ? user.profilePicture : `${api.defaults.baseURL}${user.profilePicture.startsWith('/') ? '' : '/'}${user.profilePicture}` }} style={styles.avatar} />
          ) : null}
          <Text style={styles.name}>{user?.name || user?.email}</Text>
          <Text style={styles.meta}>{user?.email}</Text>
          <Text style={styles.meta}>Role: {user?.role}</Text>

          <View style={styles.actionsRow}>
            <TouchableOpacity onPress={() => navigation.navigate('UpdateProfile', { user })} style={[styles.btn, { backgroundColor: colors.accent }]}><Text style={styles.btnTxt}>Edit profile</Text></TouchableOpacity>
            <TouchableOpacity onPress={signOut} style={[styles.btn, { backgroundColor: colors.danger }]}><Text style={styles.btnTxt}>Sign out</Text></TouchableOpacity>
          </View>
        </View>
      )}
    </TouristBase>
  );
}

const createStyles = (colors) => StyleSheet.create({
  card: { backgroundColor: colors.cardBg, padding: 16, borderRadius: 12, borderWidth: 1, borderColor: colors.border },
  cardCenter: { alignItems: 'center' },
  avatar: { width: 88, height: 88, borderRadius: 44, marginBottom: 8, borderWidth: 2, borderColor: colors.primary, backgroundColor: colors.cardBg },
  name: { color: colors.text, fontWeight: "800", fontSize: 18 },
  meta: { color: colors.muted, marginTop: 6 },
  btn: { backgroundColor: colors.primary, padding: 10, borderRadius: 10, minWidth: 140, alignItems: "center", marginHorizontal: 8 },
  btnTxt: { color: "#fff", fontWeight: "700" },
  actionsRow: { marginTop: 18, flexDirection: 'row', justifyContent: 'center', width: '100%' }
});
