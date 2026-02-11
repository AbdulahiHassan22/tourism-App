import React from "react";
import { View, Text, StyleSheet, TouchableOpacity } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useTheme } from "../../context/ThemeContext";

export default function TouristBase({ title, children, right, left, showBack = false, onBack }) {
  const { colors } = useTheme();
  const styles = createStyles(colors);

  return (
    <LinearGradient colors={[colors.bgTop, colors.bgBottom]} style={styles.bg}>
      <View style={styles.header}>
        <View style={styles.leftWrap}>
          {left ? <View style={{ marginRight: 8 }}>{left}</View> : null}
          {showBack ? (
            <TouchableOpacity onPress={onBack} style={styles.backBtn}>
              <MaterialCommunityIcons name="arrow-left" size={22} color={colors.text} />
            </TouchableOpacity>
          ) : null}
          <Text style={styles.title}>{title}</Text>
        </View>
        {right ? <View style={{ marginLeft: 8 }}>{right}</View> : null}
      </View>
      <View style={styles.content}>{children}</View>
    </LinearGradient>
  );
}

const createStyles = (colors) => StyleSheet.create({
  bg: { flex: 1 },
  header: {
    paddingTop: 48,
    paddingHorizontal: 20,
    paddingBottom: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  leftWrap: { flexDirection: "row", alignItems: "center", flex: 1 },
  backBtn: { marginRight: 10, padding: 4 },
  title: { fontSize: 22, fontWeight: "800", color: colors.text },
  content: { flex: 1, padding: 20 },
});
