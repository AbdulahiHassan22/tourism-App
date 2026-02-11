import React from "react";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { createStackNavigator } from "@react-navigation/stack";
import Overview from "../screens/Admin/Overview";
import Users from "../screens/Admin/Users";
import Settings from "../screens/Admin/Settings";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import UpdateProfile from "../screens/Tourist/UpdateProfile";
import { useTheme } from "../context/ThemeContext";

const Tab = createBottomTabNavigator();
const Stack = createStackNavigator();

function SettingsStack() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="SettingsMain" component={Settings} />
      <Stack.Screen name="UpdateProfile" component={UpdateProfile} />
    </Stack.Navigator>
  );
}

export default function AdminTabs() {
  const { colors } = useTheme();

  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarStyle: { backgroundColor: colors.tabBarBg },
        tabBarActiveTintColor: colors.tabActive,
        tabBarInactiveTintColor: colors.tabInactive,
        tabBarIcon: ({ color, size }) => {
          const map = { Dashboard: "view-dashboard", Users: "account-multiple", Settings: "cog" };
          return <MaterialCommunityIcons name={map[route.name] ?? "cog"} size={size} color={color} />;
        },
      })}
    >
      <Tab.Screen name="Dashboard" component={Overview} />
      <Tab.Screen name="Users" component={Users} />
      <Tab.Screen name="Settings" component={SettingsStack} />
    </Tab.Navigator>
  );
}
