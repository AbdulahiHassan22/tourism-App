import React, { useEffect, useState, useContext } from "react";
import { View, Text, FlatList, ActivityIndicator, StyleSheet, TouchableOpacity } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import TouristBase from "../Tourist/TouristBase";
import api from "../../api/client";
import { AuthContext } from "../../context/AuthContext";
import BookingCard from "../../components/BookingCard";
import { useNavigation } from "@react-navigation/native";
import { useTheme } from "../../context/ThemeContext";

export default function Dashboard() {
  const { auth } = useContext(AuthContext);
  const navigation = useNavigation();
  const { colors } = useTheme();
  const styles = createStyles(colors);
  const [loading, setLoading] = useState(true);
  const [tours, setTours] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [earnings, setEarnings] = useState(0);
  const [drawerOpen, setDrawerOpen] = useState(false);

  async function loadAll() {
    setLoading(true);
    try {
      const providerId = auth?.user?.id || auth?.user?._id;
      if (!providerId) {
        setTours([]); setBookings([]); setEarnings(0); setLoading(false);
        return;
      }
      const [tRes, bRes] = await Promise.all([
        api.get(`/tours?providerId=${providerId}`),
        api.get(`/bookings?providerId=${providerId}`)
      ]);
      const toursList = Array.isArray(tRes.data) ? tRes.data : [];
      const bookingsList = Array.isArray(bRes.data) ? bRes.data : [];
      setTours(toursList);
      setBookings(bookingsList);
      const confirmed = bookingsList.filter(b => String(b.status || '').toLowerCase().includes('confirm'));
      const sum = confirmed.reduce((s, b) => s + (Number(b.amount) || 0), 0);
      setEarnings(sum);
    } catch (err) {
      console.warn("Dashboard load error", err?.response?.data || err?.message);
      setTours([]); setBookings([]); setEarnings(0);
    } finally { setLoading(false); }
  }

  useEffect(() => { loadAll(); }, [auth?.user]);

  const DrawerToggle = (
    <TouchableOpacity onPress={() => setDrawerOpen(prev => !prev)} style={styles.menuBtn}>
      <MaterialCommunityIcons name="menu" size={22} color={colors.text} />
    </TouchableOpacity>
  );

  if (loading) return <TouristBase title="Provider Dashboard" left={DrawerToggle}><ActivityIndicator color={colors.primary} /></TouristBase>;

  const recentBookings = bookings.slice(0,3);

  return (
    <TouristBase title="Provider Dashboard" left={DrawerToggle}>
      <View style={styles.statsRow}>
        <TouchableOpacity style={styles.stat} onPress={() => navigation.navigate('Tours') }>
          <Text style={styles.statNum}>{tours.length}</Text>
          <Text style={styles.statLabel}>Total tours</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.stat} onPress={() => navigation.navigate('Bookings') }>
          <Text style={styles.statNum}>{bookings.length}</Text>
          <Text style={styles.statLabel}>Total bookings</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.stat} onPress={() => navigation.navigate('Earnings') }>
          <Text style={styles.statNum}>${earnings}</Text>
          <Text style={styles.statLabel}>Earnings</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.sectionHeaderRow}>
        <Text style={styles.sectionTitle}>Last bookings</Text>
      </View>
      <FlatList
        data={recentBookings}
        keyExtractor={b => b._id || b.id}
        renderItem={({item}) => (
          <BookingCard
            booking={item}
            showActions={false}
            onPress={() => navigation.navigate('Bookings', { openBookingId: item._id || item.id })}
          />
        )}
        horizontal={false}
        contentContainerStyle={styles.lastBookingsList}
      />

      {drawerOpen && (
        <View style={styles.drawerOverlay}>
          <TouchableOpacity style={styles.drawerBackdrop} onPress={() => setDrawerOpen(false)} />
          <View style={styles.drawerPanel}>
            <Text style={styles.drawerTitle}>Menu</Text>
            <TouchableOpacity style={styles.drawerItem} onPress={() => { setDrawerOpen(false); navigation.navigate('Dashboard', { screen: 'ProviderChats' }); }}>
              <MaterialCommunityIcons name="chat-outline" size={18} color={colors.text} />
              <Text style={styles.drawerText}>Chats</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.drawerItem} onPress={() => { setDrawerOpen(false); navigation.navigate('ProviderReports'); }}>
              <MaterialCommunityIcons name="chart-line" size={18} color={colors.text} />
              <Text style={styles.drawerText}>Reports</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.drawerItem} onPress={() => { setDrawerOpen(false); navigation.navigate('ProviderSettings'); }}>
              <MaterialCommunityIcons name="cog-outline" size={18} color={colors.text} />
              <Text style={styles.drawerText}>Settings</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}
    </TouristBase>
  );
}

const createStyles = (colors) => StyleSheet.create({
  statsRow: { flexDirection: "row", justifyContent: "space-between", marginBottom: 18 },
  stat: {
    flex:1,
    backgroundColor: colors.cardBg,
    borderWidth: 1,
    borderColor: colors.border,
    marginHorizontal:4,
    padding:12,
    borderRadius:12,
    alignItems:"center",
    shadowColor: colors.shadow,
    shadowOpacity: 0.18,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 6 },
    elevation: 5,
  },
  statNum: { color: colors.text, fontSize:20, fontWeight:"800" },
  statLabel: { color: colors.muted, marginTop:6 },
  sectionHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 12, marginBottom: 6 },
  sectionTitle: { color: colors.text, fontSize:16, fontWeight:"700" },
  seeMore: { color: colors.primary, fontWeight: '700' },
  lastBookingsList: { marginTop: 6 },
  menuBtn: { padding: 4 },
  drawerOverlay: { ...StyleSheet.absoluteFillObject, zIndex: 20, flexDirection: 'row' },
  drawerBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.25)' },
  drawerPanel: { width: 220, backgroundColor: colors.drawerBg, padding: 16, borderLeftWidth: 1, borderLeftColor: colors.border },
  drawerTitle: { color: colors.text, fontWeight: '800', marginBottom: 12 },
  drawerItem: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, gap: 10 },
  drawerText: { color: colors.text, fontWeight: '600' }
});
