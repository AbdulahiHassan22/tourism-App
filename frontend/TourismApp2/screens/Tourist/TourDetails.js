import React from "react";
import { View, Text, Pressable, Alert, StyleSheet } from "react-native";
import TouristBase from "./TouristBase";
import api from "../../api/client";
import { useContext } from "react";
import { AuthContext } from "../../context/AuthContext";

export default function TourDetails({ route, navigation }) {
  const { tour } = route.params;
  const { auth } = useContext(AuthContext);

  const bookNow = async () => {
    if (!auth?.token) return navigation.navigate("Auth");
    try {
      await api.post("/bookings", { tour: tour._id, touristName: auth.user.email, amount: tour.price });
      Alert.alert("Booked", "Booking created. Submit paymentRef in My Bookings.");
      navigation.navigate("Bookings");
    } catch (err) {
      Alert.alert("Booking error", err.response?.data?.error || err.message || "Failed");
    }
  };

  return (
    <TouristBase title={tour.title || "Tour details"}>
      <View style={styles.wrap}>
        <Text style={styles.title}>{tour.title}</Text>
        <Text style={styles.desc}>{tour.description}</Text>
        <Text style={styles.price}>Price: ${tour.price}</Text>
        <Pressable onPress={bookNow} style={styles.button}>
          <Text style={styles.btnText}>Book Now</Text>
        </Pressable>
      </View>
    </TouristBase>
  );
}

const styles = StyleSheet.create({
  wrap: { padding: 16, backgroundColor: "rgba(255,255,255,0.02)", borderRadius: 10 },
  title: { fontSize: 20, fontWeight: "700", color: "#E6EEF8", marginBottom: 8 },
  desc: { color: "#9FB0C8", marginBottom: 12 },
  price: { color: "#34D399", fontWeight: "700", marginBottom: 12 },
  button: { backgroundColor: "#06B6D4", padding: 12, borderRadius: 8, alignItems: "center" },
  btnText: { color: "#071032", fontWeight: "700" },
});