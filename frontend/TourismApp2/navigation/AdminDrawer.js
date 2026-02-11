import React from "react";
import { createDrawerNavigator } from "@react-navigation/drawer";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import AdminTabs from "./AdminTabs";
import Chats from "../screens/Admin/Chats";
import Reports from "../screens/Admin/Reports";
import { useTheme } from "../context/ThemeContext";

const Drawer = createDrawerNavigator();

export default function AdminDrawer() {
  const { colors } = useTheme();

  return (
    <Drawer.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        drawerActiveTintColor: colors.primary,
        drawerInactiveTintColor: colors.muted,
        drawerActiveBackgroundColor: colors.glass,
        drawerStyle: { backgroundColor: colors.drawerBg },
        drawerContentStyle: { backgroundColor: colors.drawerBg },
        drawerInactiveBackgroundColor: colors.drawerBg,
        drawerIcon: ({ color, size }) => {
          const map = {
            Chats: "chat-processing",
            Reports: "file-chart",
          };
          return (
            <MaterialCommunityIcons
              name={map[route.name] ?? "cog"}
              size={size}
              color={color}
            />
          );
        },
      })}
    >
      <Drawer.Screen
        name="AdminTabs"
        component={AdminTabs}
        options={{ drawerItemStyle: { display: "none" } }}
      />
      <Drawer.Screen name="Chats" component={Chats} />
      <Drawer.Screen name="Reports" component={Reports} />
    </Drawer.Navigator>
  );
}
