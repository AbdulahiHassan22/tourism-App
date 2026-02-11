import React from "react";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { createStackNavigator } from "@react-navigation/stack";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useTheme } from "../context/ThemeContext";

import Dashboard from "../screens/Provider/Dashboard";
import Tours from "../screens/Provider/Tours";
import AddTour from "../screens/Provider/AddTour";
import Bookings from "../screens/Provider/Bookings";
import Earnings from "../screens/Provider/Earnings";
import Settings from "../screens/Provider/Settings";
import Chats from "../screens/Provider/Chats";
import Reports from "../screens/Provider/Reports";
import UpdateProfile from "../screens/Tourist/UpdateProfile";
import TourDetails from "../screens/Tourist/TourDetails"; // optional detail screen

const Tab = createBottomTabNavigator();
const Stack = createStackNavigator();

function ToursStack() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="ToursList" component={Tours} />
      <Stack.Screen name="AddTour" component={AddTour} />
      {/* optional: view a single tour from provider list */}
      <Stack.Screen name="TourDetail" component={TourDetails} />
    </Stack.Navigator>
  );
}

function SettingsStack() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="SettingsMain" component={Settings} />
      <Stack.Screen name="UpdateProfile" component={UpdateProfile} />
    </Stack.Navigator>
  );
}

function DashboardStack() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="DashboardHome" component={Dashboard} />
      <Stack.Screen name="ProviderChats" component={Chats} />
      <Stack.Screen name="ProviderReports" component={Reports} />
      <Stack.Screen name="ProviderSettings" component={SettingsStack} />
    </Stack.Navigator>
  );
}

export default function ProviderTabs() {
  const { colors } = useTheme();

  return (
    <Tab.Navigator screenOptions={({ route }) => ({
      headerShown: false,
      tabBarStyle: { backgroundColor: colors.tabBarBg },
      tabBarActiveTintColor: colors.tabActive,
      tabBarInactiveTintColor: colors.tabInactive,
      tabBarShowLabel: true,
    })}>
      <Tab.Screen
        name="Dashboard"
        component={DashboardStack}
        options={{
          tabBarIcon: ({ color, size }) => <MaterialCommunityIcons name="view-dashboard" color={color} size={size} />
        }}
      />
      <Tab.Screen
        name="Tours"
        component={ToursStack}
        options={{
          tabBarIcon: ({ color, size }) => <MaterialCommunityIcons name="briefcase" color={color} size={size} />
        }}
      />
      <Tab.Screen
        name="Bookings"
        component={Bookings}
        options={{
          tabBarIcon: ({ color, size }) => <MaterialCommunityIcons name="clipboard-list" color={color} size={size} />
        }}
      />
      <Tab.Screen
        name="Earnings"
        component={Earnings}
        options={{
          tabBarIcon: ({ color, size }) => <MaterialCommunityIcons name="currency-usd" color={color} size={size} />
        }}
      />
    </Tab.Navigator>
  );
}