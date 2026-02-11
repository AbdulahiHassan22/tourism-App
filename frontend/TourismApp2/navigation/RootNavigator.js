import React, { useContext, useEffect } from "react";
import { ActivityIndicator, View } from "react-native";
import { NavigationContainer } from "@react-navigation/native";
import { createStackNavigator } from "@react-navigation/stack";
import AuthStack from "./AuthStack"; 
import AdminDrawer from "./AdminDrawer";
import ProviderTabs from "./ProviderTabs";
import TouristTabs from "./TouristTabs";
import { AuthContext } from "../context/AuthContext";

const Stack = createStackNavigator();

export default function RootNavigator() {
  const { auth, loading } = useContext(AuthContext);

  // Notification handling disabled

  // ✅ Ensure we do not load anything until restore completes
  if (loading) {
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
        <ActivityIndicator size="large" color="#4F46E5" />
      </View>
    );
  }

  // ✅ strict auth check — must have both token and user object
  const isAuthenticated = !!auth?.token && !!auth?.user;

  // ✅ Ensure NavigationContainer wraps a single navigator
  return (
    <NavigationContainer>
      <Stack.Navigator
        screenOptions={{ headerShown: false }}
        initialRouteName={isAuthenticated ? "RoleRouter" : "Auth"}
      >
        {!isAuthenticated ? (
          // ✅ Auth Flow
          <Stack.Screen name="Auth" component={AuthStack} />

        ) : (
          // ✅ Role-Based Router
          <Stack.Screen name="RoleRouter">
            {() =>
              auth.user.role === "admin" ? (
                <AdminDrawer />
              ) : auth.user.role === "provider" ? (
                <ProviderTabs />
              ) : (
                <TouristTabs />
              )
            }
          </Stack.Screen>
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
}
