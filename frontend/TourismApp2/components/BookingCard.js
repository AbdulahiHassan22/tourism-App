import React from "react";
import { View, Text, TouchableOpacity, StyleSheet, Image } from "react-native";
import api from "../api/client";

export default function BookingCard({ booking, onConfirm, onCancel, showActions = true, onPress }) {
  const tour = booking.tour || booking.tourInfo || {};
  const seatsRequested = booking.seatsBooked ?? booking.seats ?? (booking.passengers ? booking.passengers.length : 1);
  const seatsTotal = tour.seatsAvailable ?? tour.capacity ?? tour.seats ?? tour.totalSeats ?? booking.tourSeats ?? 0;
  const seatsText = `${seatsRequested}/${seatsTotal}`;
  const passengers = booking.passengers || booking.travellers || [];

  const rawImg = tour.image || tour.images?.[0] || tour.cover || tour.coverImage || null;
  const base = api.defaults?.baseURL || "";
  let imgUri = rawImg;
  if (imgUri && typeof imgUri === "string" && !imgUri.startsWith("http") && !imgUri.startsWith("file") && !imgUri.startsWith("content")) {
    imgUri = `${base}${imgUri.startsWith("/") ? "" : "/"}${imgUri}`;
  }

  return (
      <TouchableOpacity style={styles.card} activeOpacity={onPress ? 0.85 : 1} onPress={onPress}>
        <View style={styles.row}>
          {imgUri ? (
            <Image source={{ uri: imgUri }} style={styles.thumb} />
          ) : (
            <View style={styles.thumbPlaceholder} />
          )}
          <View style={{flex:1, minWidth:0, flexShrink:1}}>
          <Text style={styles.title} numberOfLines={2} ellipsizeMode="tail">{tour.title || booking.tourTitle || "Booking"}</Text>
          <Text style={[styles.meta, styles.touristName]} numberOfLines={1} ellipsizeMode="tail">{booking.touristName || booking.touristPhone || booking.user?.email}</Text>
          <Text style={styles.meta} numberOfLines={1} ellipsizeMode="tail">Seats: {seatsText}</Text>
          {passengers.length > 0 && (
            <View style={styles.passengerList}>
              {passengers.map((p, idx) => (
                <Text key={`${p.name || 'p'}-${idx}`} style={styles.passengerItem} numberOfLines={1} ellipsizeMode="tail">{idx + 1}. {p.name} ({p.sex || '—'}) • {p.phone}</Text>
              ))}
            </View>
          )}
          <Text style={styles.meta} numberOfLines={1} ellipsizeMode="tail">Status: <Text style={{ fontWeight:"700" }}>{booking.status || "pending"}</Text></Text>
          </View>
          <View style={[styles.actions, { minWidth: 72, flexShrink: 0 }]}>
            {showActions && (
              <>
                <TouchableOpacity onPress={onConfirm} style={[styles.btn, { backgroundColor:"#34D399" }]}
                  accessibilityRole="button">
                  <Text style={styles.btnTxt}>Confirm</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={onCancel} style={[styles.btn, { backgroundColor:"#F97373", marginTop:8 }]}
                  accessibilityRole="button">
                  <Text style={styles.btnTxt}>Cancel</Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        </View>
      </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor:"#FFFFFF",
    padding:12,
    borderRadius:12,
    marginBottom:10,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    shadowColor: "#000",
    shadowOpacity: 0.08,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  row: { flexDirection:"row", alignItems:"center", gap: 10 },
  thumb: { width: 64, height: 64, borderRadius: 8, backgroundColor: "#F3F4F6" },
  thumbPlaceholder: { width: 64, height: 64, borderRadius: 8, backgroundColor: "#E5E7EB" },
  title: { color:"#111827", fontWeight:"700" },
  meta: { color:"#6B7280", marginTop:4 },
  actions: { marginLeft:12, alignItems:"flex-end" },
  btn: { paddingVertical:6, paddingHorizontal:8, borderRadius:8 },
  btnTxt: { color:"#071032", fontWeight:"800", fontSize:13 },
  touristName: { flexShrink: 1, minWidth: 0 },
  passengerList: { marginTop: 6, gap: 4 },
  passengerItem: { color: "#6B7280", fontSize: 12 }
});
