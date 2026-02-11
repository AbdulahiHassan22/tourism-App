// ...existing code...
import React, { useState, useContext } from "react";
import { View, TextInput, TouchableOpacity, Text, Alert, StyleSheet } from "react-native";
import { AuthContext } from "../../context/AuthContext";
import { LinearGradient } from "expo-linear-gradient";
import { useTheme } from "../../context/ThemeContext";
import api from "../../api/client";


export default function LoginScreen({ navigation }) {
  const { signIn } = useContext(AuthContext);
  const { colors } = useTheme();
  const styles = createStyles(colors);
  const [email, setEmail] = useState("A@gmail.com");
  const [password, setPassword] = useState("123");
  const [loading, setLoading] = useState(false);

  const submit = async () => {
    try {
      setLoading(true);
      const res = await signIn(email, password);
      console.log("Login response:", res?.data ?? res);
    } catch (err) {
      console.warn("Login error details:", err.response ?? err);
      const msg = err.response?.data?.error || err.message || "Login failed";
      Alert.alert("Login error", msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <LinearGradient colors={[colors.bgTop, colors.bgBottom]} style={styles.bg}>
      <View style={styles.wrap}>
        <Text style={styles.title}>Sign in</Text>

        <TextInput
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          keyboardType="email-address"
          placeholder="Email"
          placeholderTextColor={colors.muted}
          style={styles.input}
        />

        <TextInput
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          placeholder="Password"
          placeholderTextColor={colors.muted}
          style={styles.input}
        />

        <TouchableOpacity onPress={submit} style={styles.btn}>
          <Text style={styles.btnTxt}>{loading ? "Signing in..." : "Sign in"}</Text>
        </TouchableOpacity>

        <TouchableOpacity onPress={() => navigation.navigate("Register")} style={styles.linkWrap}>
          <Text style={styles.linkText}>
            Don't have an account? <Text style={styles.linkAccent}>Register</Text>
          </Text>
        </TouchableOpacity>
      </View>
    </LinearGradient>
  );
}

const createStyles = (colors) => StyleSheet.create({
  bg: { flex: 1 },
  wrap: { flex: 1, justifyContent: "center", padding: 16 },
  title: { fontSize: 20, fontWeight: "700", marginBottom: 12, color: colors.text },
  input: { borderWidth: 1, borderColor: colors.border, backgroundColor: colors.cardBg, color: colors.text, padding: 10, borderRadius: 8, marginBottom: 10 },
  btn: { backgroundColor: colors.primary, padding: 12, borderRadius: 8, alignItems: "center" },
  btnTxt: { color: "#fff", fontWeight: "700" },
  linkWrap: { marginTop: 12, alignItems: "center" },
  linkText: { color: colors.muted },
  linkAccent: { color: colors.primary, fontWeight: "700" },
});
// ...existing code...