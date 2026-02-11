import React from "react";
import { View, Text, Image, TouchableOpacity, StyleSheet } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";

export default function ProviderTourCard({ tour, onPress }) {
  const occupied = tour?.seatsBooked ?? tour?.bookedSeats ?? tour?.seatsTaken ?? 0;
  const total = tour?.seatsAvailable ?? tour?.capacity ?? tour?.seats ?? tour?.totalSeats ?? 0;
  const seatsText = `${occupied}/${total}`;

  return (
    <TouchableOpacity style={styles.card} onPress={onPress} activeOpacity={0.9}>
      {tour?.image ? <Image source={{ uri: tour.image }} style={styles.image} /> : <View style={styles.imagePlaceholder}><MaterialCommunityIcons name="image-off" size={24} color="#9FB0C8" /></View>}
      <View style={styles.body}>
        <Text style={styles.title} numberOfLines={1}>{tour.title}</Text>
        <Text style={styles.meta}>{tour.location}</Text>
      </View>
      <View style={styles.side}>
        <Text style={styles.price}>${tour.price}</Text>
        <Text style={styles.seats}>{seatsText}</Text>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection:"row", alignItems:"center", backgroundColor:"rgba(255,255,255,0.03)", padding:12, borderRadius:12, marginBottom:10 },
  image: { width:84, height:64, borderRadius:8, backgroundColor:"#0b1220" },
  imagePlaceholder: { width:84, height:64, borderRadius:8, backgroundColor:"#0b1220", alignItems:"center", justifyContent:"center" },
  body: { flex:1, marginLeft:12, minWidth: 0 },
  title: { color:"#E6EEF8", fontWeight:"700" },
  meta: { color:"#9FB0C8", fontSize:12, marginTop:4 },
  side: { alignItems:"flex-end" },
  price: { color:"#34D399", fontWeight:"800" },
  seats: { color:"#9FB0C8", marginTop:6 }
});
