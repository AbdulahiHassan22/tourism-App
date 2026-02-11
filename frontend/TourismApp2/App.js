import React from "react";
import { View, Text, Button, ScrollView, StyleSheet, DevSettings } from "react-native";
import { AuthProvider } from "./context/AuthContext";
import { ThemeProvider } from "./context/ThemeContext";
import RootNavigator from "./navigation/RootNavigator";

class ErrorBoundary extends React.Component {
  state = { hasError: false, error: null, info: null };
  static getDerivedStateFromError(error) { return { hasError: true, error }; }
  componentDidCatch(error, info) { this.setState({ error, info }); console.error(error, info); }
  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <View style={styles.wrap}>
        <Text style={styles.title}>Something went wrong</Text>
        <Button title="Reload app" onPress={() => DevSettings.reload()} />
        <ScrollView style={styles.scroll}>
          <Text style={styles.err}>{String(this.state.error?.message ?? this.state.error)}</Text>
          <Text style={styles.stack}>{this.state.info?.componentStack ?? ""}</Text>
        </ScrollView>
      </View>
    );
  }
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <ErrorBoundary>
          <RootNavigator />
        </ErrorBoundary>
      </AuthProvider>
    </ThemeProvider>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, padding: 16, backgroundColor: "#fff" },
  title: { fontSize: 18, fontWeight: "700", marginBottom: 12 },
  scroll: { marginTop: 12 },
  err: { color: "#c00", fontWeight: "700", marginBottom: 8 },
  stack: { color: "#444" }
});