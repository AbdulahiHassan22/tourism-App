import React from "react";
import { View } from "react-native";
import { useTheme } from "../context/ThemeContext";

export default function Card({ children }) {
  const { colors } = useTheme();
  return (
    <View
      style={{
        backgroundColor: colors.cardBg,
        borderRadius: 8,
        padding: 12,
        shadowColor: colors.shadow,
        shadowOpacity: 0.1,
        shadowRadius: 3,
        elevation: 2,
        borderWidth: 1,
        borderColor: colors.border,
      }}
    >
      {children}
    </View>
  );
}
