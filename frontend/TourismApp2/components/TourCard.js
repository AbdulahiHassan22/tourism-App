import React from "react";
import { View, Text, Image, TouchableOpacity, StyleSheet } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";

export default function TourCard({ tour, onPress }) {
  const title = tour?.title || "Untitled tour";
  const location = tour?.location || "Unknown";
  const price = tour?.price ?? 0;
  const image = tour?.coverImage || tour?.image || null;
  const occupied = tour?.seatsBooked ?? tour?.bookedSeats ?? tour?.seatsTaken ?? 0;
  const total = tour?.seatsAvailable ?? tour?.capacity ?? tour?.seats ?? tour?.totalSeats ?? 0;
  const seatsText = `${occupied}/${total}`;

  return (
    <TouchableOpacity style={styles.card} onPress={onPress} activeOpacity={0.85}>
      {image ? (
        <Image source={{ uri: image }} style={styles.image} />
      ) : (
        <View style={styles.imagePlaceholder}>
          <MaterialCommunityIcons name="image-off" size={28} color="#9FB0C8" />
        </View>
      )}

      <View sctyle={styles.body}>
        <Text style={styles.title} numberOfLines={1}>{title}</Text>
        <Text style={styles.meta}>{location}</Text>
        <Text style={styles.seats} numberOfLines={1}>{seatsText}</Text>
      </View>

      <View style={styles.side}>
        <Text style={styles.price}>${price}</Text>
        <MaterialCommunityIcons name="chevron-right" size={20} color="#9FB0C8" />
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.03)",
    padding: 12,
    borderRadius: 12,
    marginBottom: 12,
  },
  image: { width: 92, height: 68, borderRadius: 8, backgroundColor: "#0b1220" },
  imagePlaceholder: {
    width: 92,
    height: 68,
    borderRadius: 8,
    backgroundColor: "#0b1220",
    alignItems: "center",
    justifyContent: "center",
  },
  body: { flex: 1, marginLeft: 12, minWidth: 0 },
  title: { color: "#E6EEF8", fontWeight: "700" },
  meta: { color: "#9FB0C8", fontSize: 12, marginTop: 4 },
  seats: { color: "#9FB0C8", fontSize: 12, marginTop: 6 },
  side: { alignItems: "flex-end", marginLeft: 8 },
  price: { color: "#34D399", fontWeight: "800", marginBottom: 4 },
});