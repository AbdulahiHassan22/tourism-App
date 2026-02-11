import React, { useState } from "react";
import { View, Text, TextInput, TouchableOpacity, Alert, ActivityIndicator, StyleSheet, Image, ScrollView } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { LinearGradient } from "expo-linear-gradient";
import { useTheme } from "../../context/ThemeContext";
import api from "../../api/client";

export default function Register({ navigation }) {
  const { colors } = useTheme();
  const styles = createStyles(colors);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [phone, setPhone] = useState("");
  const [location, setLocation] = useState("");
  const [sex, setSex] = useState("");
  const [imageUri, setImageUri] = useState("");
  const [loading, setLoading] = useState(false);

  async function pickImage() {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) { Alert.alert("Permission required", "Allow access to photos."); return; }
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ImagePicker.MediaTypeOptions.Images, allowsEditing: true, quality: 0.8 });
    const uri = (res && res.assets && res.assets[0] && res.assets[0].uri) || res?.uri || "";
    if (!res?.canceled && uri) setImageUri(uri);
  }

  async function submit() {
    if (!name || !email || !password) { Alert.alert("Validation", "Name, email and password required"); return; }
    if (password !== confirm) { Alert.alert("Validation", "Passwords do not match"); return; }
    setLoading(true);
    try {
      const form = new FormData();
      form.append("name", name);
      form.append("email", email);
      form.append("password", password);
      form.append("phone", phone);
      form.append("location", location);
      if (sex) form.append("sex", sex);

      if (imageUri) {
        // content:// URIs often lack extension; default to jpeg
        let ext = "jpg";
        if (imageUri.startsWith("file") || imageUri.includes(".")) {
          const parts = imageUri.split(".");
          ext = parts[parts.length - 1] || "jpg";
        }
        const mime = ext.toLowerCase() === "png" ? "image/png" : "image/jpeg";
        form.append("profilePicture", { uri: imageUri, name: `profile.${ext}`, type: mime });
      }

      await api.post("/register", form, { headers: { "Content-Type": "multipart/form-data" } });
      Alert.alert("Success", "Account created. You can log in now.");
      navigation.navigate("Login");
    } catch (err) {
      console.warn("register error", err?.response?.data || err?.message);
      Alert.alert("Error", err?.response?.data?.error || err?.message || "Registration failed");
    } finally { setLoading(false); }
  }

  return (
    <LinearGradient colors={[colors.bgTop, colors.bgBottom]} style={styles.bg}>
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.header}>
          <Text style={styles.title}>Create your account</Text>
          <Text style={styles.subtitle}>Register as a tourist and sign in.</Text>
        </View>

        <TextInput style={styles.input} placeholder="Name" placeholderTextColor={colors.muted} value={name} onChangeText={setName} />

        <TextInput style={styles.input} placeholder="Email" placeholderTextColor={colors.muted} autoCapitalize="none" keyboardType="email-address" value={email} onChangeText={setEmail} />

        <TextInput style={styles.input} placeholder="Password" placeholderTextColor={colors.muted} secureTextEntry value={password} onChangeText={setPassword} />

        <TextInput style={styles.input} placeholder="Confirm password" placeholderTextColor={colors.muted} secureTextEntry value={confirm} onChangeText={setConfirm} />

        <TextInput style={styles.input} placeholder="Phone" placeholderTextColor={colors.muted} value={phone} onChangeText={setPhone} />

        <TextInput style={styles.input} placeholder="Location" placeholderTextColor={colors.muted} value={location} onChangeText={setLocation} />
        <View style={styles.segmentRow}>
          <TouchableOpacity onPress={() => setSex('male')} style={[styles.segment, sex==='male' && styles.segmentActive]}>
            <Text style={[styles.segmentText, sex==='male' && styles.segmentTextActive]}>Male</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => setSex('female')} style={[styles.segment, sex==='female' && styles.segmentActive]}>
            <Text style={[styles.segmentText, sex==='female' && styles.segmentTextActive]}>Female</Text>
          </TouchableOpacity>
        </View>

        <TouchableOpacity onPress={pickImage} style={styles.pickBtn}>
          <Text style={styles.pickBtnText}>{imageUri ? "Change Photo" : "Pick Profile Photo"}</Text>
        </TouchableOpacity>

        {imageUri ? <Image source={{ uri: imageUri }} style={styles.avatar} /> : null}

        <TouchableOpacity onPress={submit} style={styles.save} disabled={loading}>
          {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.saveText}>Register</Text>}
        </TouchableOpacity>

        <View style={styles.footer}>
          <Text style={styles.footerText}>Already have an account?</Text>
          <TouchableOpacity onPress={() => navigation.navigate("Login")}>
            <Text style={styles.footerLink}>Sign in</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </LinearGradient>
  );
}

const createStyles = (colors) => StyleSheet.create({
  bg: { flex: 1 },
  container: { padding: 16, paddingTop: 50, paddingBottom: 32 },
  header: { marginBottom: 12 },
  title: { fontSize: 22, fontWeight: '800', color: colors.text },
  subtitle: { marginTop: 6, color: colors.muted },
  input: { backgroundColor: colors.cardBg, color: colors.text, padding: 12, borderRadius: 10, marginBottom: 10, borderWidth: 1, borderColor: colors.border },
  segmentRow: { flexDirection:'row', gap:8, marginBottom:10 },
  segment: { flex:1, backgroundColor: colors.glass, padding:10, borderRadius:8, alignItems:'center' },
  segmentActive: { backgroundColor: colors.primary },
  segmentText: { color: colors.muted, fontWeight:'600' },
  segmentTextActive: { color:'#fff' },
  pickBtn: { backgroundColor: colors.accent, padding:12, borderRadius:10, alignItems:"center", marginBottom:10 },
  pickBtnText: { color: '#fff', fontWeight: '700' },
  avatar: { width: 120, height: 120, borderRadius: 60, marginTop: 8, alignSelf: 'center' },
  save: { backgroundColor: colors.primary, padding:12, borderRadius:10, alignItems:"center", marginTop:8 },
  saveText: { color: '#fff', fontWeight: '800' },
  footer: { marginTop: 12, alignItems: "center" },
  footerText: { color: colors.muted },
  footerLink: { color: colors.primary, marginTop: 6, fontWeight: '700' }
});