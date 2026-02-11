import React, { useState, useEffect, useContext } from "react";
import { View, Text, TextInput, TouchableOpacity, ActivityIndicator, Alert, Image, StyleSheet, ScrollView, Platform } from "react-native";
import * as ImagePicker from "expo-image-picker";
import TouristBase from "./TouristBase";
import api from "../../api/client";
import { AuthContext } from "../../context/AuthContext";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useTheme } from "../../context/ThemeContext";

export default function UpdateProfile({ navigation, route }) {
  const { auth, setAuth } = useContext(AuthContext);
  const { colors } = useTheme();
  const styles = createStyles(colors);
  const initial = route?.params?.user || auth?.user || {};
  const [user, setUser] = useState(initial);
  const [loading, setLoading] = useState(false);
  const [imageUri, setImageUri] = useState(initial.profilePicture || "");
  const [password, setPassword] = useState("");
  const [sex, setSex] = useState(initial.sex || "");
  const [hormuud, setHormuud] = useState((initial.providerInfo && initial.providerInfo.hormuud) || initial.hormuud || "");
  const [somnet, setSomnet] = useState((initial.providerInfo && initial.providerInfo.somnet) || initial.somnet || "");
  const [somtel, setSomtel] = useState((initial.providerInfo && initial.providerInfo.somtel) || initial.somtel || "");

  useEffect(() => {
    setUser(route?.params?.user || auth?.user || {});
    setImageUri((route?.params?.user || auth?.user || {}).profilePicture || "");
    const src = route?.params?.user || auth?.user || {};
    setHormuud((src.providerInfo && src.providerInfo.hormuud) || src.hormuud || "");
    setSomnet((src.providerInfo && src.providerInfo.somnet) || src.somnet || "");
    setSomtel((src.providerInfo && src.providerInfo.somtel) || src.somtel || "");
  }, [route?.params?.user, auth?.user]);

  async function pickImage() {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) { Alert.alert("Permission required", "Allow access to photos."); return; }
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ImagePicker.MediaTypeOptions.Images, allowsEditing: true, quality: 0.8 });
    const uri = (res && res.assets && res.assets[0] && res.assets[0].uri) || res?.uri || "";
    if (!res?.canceled && uri) setImageUri(uri);
  }

  async function updateProfile() {
    if (!user.name || !user.email) { Alert.alert("Validation", "Name and email are required"); return; }
    setLoading(true);
    try {
      const id = user.id || user._id;

      // Decide whether we need multipart/form-data: only required when uploading a local file (file:// or content://)
      const needsMultipart = imageUri && (imageUri.startsWith('file') || imageUri.startsWith('content') || imageUri.startsWith('blob:') || imageUri.startsWith('data:'));

      if (!needsMultipart) {
        // send as JSON — more reliable across devices when the avatar is a remote URL or empty
        const payload = {
          name: user.name || "",
          phone: user.phone || "",
          location: user.location || "",
        };
        if (sex) payload.sex = sex;
        if (user.role === 'provider') {
          payload.hormuud = hormuud || "";
          payload.somnet = somnet || "";
          payload.somtel = somtel || "";
        }
        if (user.email) payload.email = user.email;
        if (password) payload.password = password;
        if (imageUri) payload.profilePicture = imageUri; // send URL or string

        await api.patch(`/users/${id}`, payload);
      } else {
        const form = new FormData();
        form.append("name", user.name || "");
        form.append("phone", user.phone || "");
        form.append("location", user.location || "");
        if (sex) form.append("sex", sex);
        if (user.role === 'provider') {
          form.append('hormuud', hormuud || "");
          form.append('somnet', somnet || "");
          form.append('somtel', somtel || "");
        }
        if (user.email) form.append("email", user.email);
        if (password) form.append("password", password);

        try {
          const parts = imageUri.split(".");
          const ext = parts[parts.length - 1] || "jpg";
          const mime = ext.toLowerCase() === "png" ? "image/png" : "image/jpeg";
          form.append("profilePicture", { uri: imageUri, name: `profile.${ext}`, type: mime });
        } catch (errAppend) {
          console.warn('append profilePicture error', errAppend);
        }

        await api.patch(`/users/${id}`, form, { headers: { 'Content-Type': 'multipart/form-data' } });
      }

      // refresh /me
      const me = await api.get("/me");
      if (me?.data) {
        setAuth && setAuth(prev => ({ ...prev, user: me.data }));
        try { await AsyncStorage.setItem('user', JSON.stringify(me.data)); } catch (e) { /* non-fatal */ }
      }

      Alert.alert("Updated", "Profile updated successfully");
      navigation.goBack();
    } catch (err) {
      console.warn("profile save", err?.response?.data || err?.message);
      Alert.alert("Error", err?.response?.data?.error || err?.message || "Save failed");
    } finally { setLoading(false); setPassword(""); }
  }

  return (
    <TouristBase title="Update profile">
      <ScrollView contentContainerStyle={styles.container}>
        <TouchableOpacity onPress={pickImage} style={styles.avatarWrap}>
          {imageUri ? (
            (() => {
              const base = api.defaults?.baseURL || '';
              let uri = imageUri;
              if (typeof uri === 'string' && !uri.startsWith('http') && !uri.startsWith('file') && !uri.startsWith('content')) {
                uri = `${base}${uri.startsWith('/') ? '' : '/'}${uri}`;
              }
              return <Image source={{ uri }} style={styles.avatar} />;
            })()
          ) : (
            <View style={styles.avatarPlaceholder}><Text style={{ color:"#9FB0C8" }}>Add</Text></View>
          )}
        </TouchableOpacity>

        <Text style={styles.label}>Name</Text>
        <TextInput style={styles.input} value={user.name || ""} onChangeText={v => setUser({ ...user, name: v })} placeholder="Full name" placeholderTextColor={colors.muted} />

        <Text style={styles.label}>Email</Text>
        <TextInput style={styles.input} value={user.email || ""} onChangeText={v => setUser({ ...user, email: v })} placeholder="Email" placeholderTextColor={colors.muted} autoCapitalize="none" keyboardType="email-address" />

        <Text style={styles.label}>New password</Text>
        <TextInput style={styles.input} value={password} onChangeText={setPassword} placeholder="Leave empty to keep current" placeholderTextColor={colors.muted} secureTextEntry />

        <Text style={styles.label}>Phone</Text>
        <TextInput style={styles.input} value={user.phone || ""} onChangeText={v => setUser({ ...user, phone: v })} placeholder="Phone" placeholderTextColor={colors.muted} />

        <Text style={styles.label}>Location</Text>
        <TextInput style={styles.input} value={user.location || ""} onChangeText={v => setUser({ ...user, location: v })} placeholder="Location" placeholderTextColor={colors.muted} />

        {user.role === 'provider' && (
          <>
            <Text style={styles.label}>Hormuud number</Text>
            <TextInput style={styles.input} value={hormuud} onChangeText={setHormuud} placeholder="e.g. 0612346578" placeholderTextColor={colors.muted} keyboardType="phone-pad" />

            <Text style={styles.label}>Somnet number</Text>
            <TextInput style={styles.input} value={somnet} onChangeText={setSomnet} placeholder="e.g. 0683765644" placeholderTextColor={colors.muted} keyboardType="phone-pad" />

            <Text style={styles.label}>Somtel number</Text>
            <TextInput style={styles.input} value={somtel} onChangeText={setSomtel} placeholder="e.g. 0625678909" placeholderTextColor={colors.muted} keyboardType="phone-pad" />
          </>
        )}

          {user.role !== 'provider' && (
            <>
              <Text style={styles.label}>Sex</Text>
              <View style={{ flexDirection:'row', gap:8 }}>
                <TouchableOpacity onPress={() => setSex('male')} style={[styles.segment, sex==='male' && styles.segmentActive]}>
                  <Text style={[styles.segmentText, sex==='male' && styles.segmentTextActive]}>Male</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => setSex('female')} style={[styles.segment, sex==='female' && styles.segmentActive]}>
                  <Text style={[styles.segmentText, sex==='female' && styles.segmentTextActive]}>Female</Text>
                </TouchableOpacity>
              </View>
            </>
          )}

        <TouchableOpacity onPress={updateProfile} style={styles.updateBtn} disabled={loading}>
          {loading ? <ActivityIndicator color={colors.text} /> : <Text style={styles.updateText}>Update</Text>}
        </TouchableOpacity>
      </ScrollView>
    </TouristBase>
  );
}

const createStyles = (colors) => StyleSheet.create({
  container: { padding: 16, paddingBottom: 40 },
  avatarWrap: { alignSelf: "center", marginBottom: 12 },
  avatar: { width: 120, height: 120, borderRadius: 60 },
  avatarPlaceholder: { width: 120, height: 120, borderRadius: 60, backgroundColor: colors.glass, alignItems: "center", justifyContent: "center" },
  label: { color: colors.muted, marginBottom: 6, marginTop: 8 },
  input: { backgroundColor: colors.cardBg, color: colors.text, padding: 12, borderRadius: 8, marginBottom: 6, borderWidth: 1, borderColor: colors.border },
  updateBtn: { backgroundColor: colors.primary, padding: 12, borderRadius: 10, alignItems: "center", marginTop: 12 },
  updateText: { color: "#fff", fontWeight: "800" },
  segment: { flex:1, backgroundColor: colors.glass, padding:10, borderRadius:8, alignItems:'center', marginTop: 6 },
  segmentActive: { backgroundColor: colors.primary },
  segmentText: { color: colors.muted, fontWeight:'600' },
  segmentTextActive: { color:'#fff' }
});