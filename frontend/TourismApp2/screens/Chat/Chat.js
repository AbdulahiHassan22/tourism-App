import React from "react";
import { View, Text, TouchableOpacity, StyleSheet } from "react-native";
import TouristBase from "../Tourist/TouristBase";
import { useTheme } from "../../context/ThemeContext";

export default function Chat({ route, navigation }) {
  const provider = route?.params?.provider || null;
  const { colors } = useTheme();
  const styles = createStyles(colors);
  return (
    <TouristBase title="Chat" showBack onBack={() => navigation.goBack()}>
      <View style={styles.wrap}>
        <Text style={styles.title}>Chat with {provider?.name || 'Provider'}</Text>
        <Text style={styles.note}>This is a placeholder chat page. Integrate your messaging backend here.</Text>
        <TouchableOpacity style={styles.btn} onPress={() => navigation.goBack()}>
          <Text style={styles.btnTxt}>Back</Text>
        </TouchableOpacity>
      </View>
    </TouristBase>
  );
}

const createStyles = (colors) => StyleSheet.create({
  wrap: { flex: 1, padding: 16, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 18, fontWeight: '700', marginBottom: 8, color: colors.text },
  note: { color: colors.muted, marginBottom: 12, textAlign: 'center' },
  btn: { backgroundColor: colors.primary, paddingVertical: 10, paddingHorizontal: 16, borderRadius: 8 },
  btnTxt: { color: '#fff', fontWeight: '700' },
});
