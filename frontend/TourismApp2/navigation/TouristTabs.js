import React from "react";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { createStackNavigator } from "@react-navigation/stack";
import Home from "../screens/Tourist/Home";
import BrowseTours from "../screens/Tourist/BrowseTours";
import ProviderProfile from "../screens/Tourist/ProviderProfile";
import Chat from "../screens/Chat/Chat";
import MyBookings from "../screens/Tourist/MyBookings";
import Profile from "../screens/Tourist/Profile";
import UpdateProfile from "../screens/Tourist/UpdateProfile";
import TouristChats from "../screens/Tourist/Chats";
import TouristReports from "../screens/Tourist/Reports";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useTheme } from "../context/ThemeContext";

const Tab = createBottomTabNavigator();
const Stack = createStackNavigator();

function ProfileStack() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="ProfileMain" component={Profile} />
      <Stack.Screen name="UpdateProfile" component={UpdateProfile} />
    </Stack.Navigator>
  );
}

function BookingsStack() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="BookingsMain" component={MyBookings} />
      <Stack.Screen name="ProviderProfile" component={ProviderProfile} />
      <Stack.Screen name="Chat" component={Chat} />
    </Stack.Navigator>
  );
}

function HomeStack() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="HomeMain" component={Home} />
      <Stack.Screen name="TouristChats" component={TouristChats} />
      <Stack.Screen name="TouristReports" component={TouristReports} />
      <Stack.Screen name="TouristProfile" component={ProfileStack} />
    </Stack.Navigator>
  );
}

export default function TouristTabs() {
  const { colors } = useTheme();

  return (
    <Tab.Navigator
      initialRouteName="Browse"
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarActiveTintColor: colors.tabActive,
        tabBarInactiveTintColor: colors.tabInactive,
        tabBarStyle: { backgroundColor: colors.tabBarBg },
        tabBarIcon: ({ color, size }) => {
          const icons = {
            Home: "home-outline",
            Browse: "compass-outline",
            Bookings: "calendar-check",
          };
          return <MaterialCommunityIcons name={icons[route.name] ?? "cog-outline"} size={size} color={color} />;
        },
      })}
    >
      <Tab.Screen name="Home" component={HomeStack} />
          <Tab.Screen name="Browse" options={{ title: "Explore" }}>
            {() => (
              <Stack.Navigator screenOptions={{ headerShown: false }}>
                <Stack.Screen name="BrowseMain" component={BrowseTours} />
                <Stack.Screen name="ProviderProfile" component={ProviderProfile} />
                <Stack.Screen name="Chat" component={Chat} />
              </Stack.Navigator>
            )}
          </Tab.Screen>
      <Tab.Screen name="Bookings" component={BookingsStack} options={{ title: "My Bookings" }} />
    </Tab.Navigator>
  );
}