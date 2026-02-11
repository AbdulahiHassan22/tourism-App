import React, { useEffect, useMemo, useState, useContext } from "react";
import { View, Text, FlatList, ActivityIndicator, StyleSheet, TouchableOpacity, Image } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import TouristBase from "./TouristBase";
import api from "../../api/client";
import { AuthContext } from "../../context/AuthContext";
import { useTheme } from "../../context/ThemeContext";

export default function Home({ navigation }) {
  const { auth } = useContext(AuthContext);
  const { colors } = useTheme();
  const styles = createStyles(colors);
  const [tours, setTours] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => { load(); }, [auth?.user]);

  async function load() {
    setLoading(true);
    try {
      const [tRes, bRes] = await Promise.all([
        api.get("/tours"),
        (() => {
          const touristId = auth?.user?.id || auth?.user?._id;
          if (!touristId) return Promise.resolve({ data: [] });
          return api.get(`/bookings?touristId=${touristId}`, { headers: auth?.token ? { Authorization: `Bearer ${auth.token}` } : {} });
        })()
      ]);
      const toursList = Array.isArray(tRes.data) ? tRes.data : [];
      const bookingsList = Array.isArray(bRes.data) ? bRes.data : [];
      setTours(toursList);
      setBookings(bookingsList);
    } catch (err) {
      console.warn("Home load error", err?.response?.data || err?.message);
      setTours([]);
      setBookings([]);
    } finally { setLoading(false); }
  }

  const totalBookings = bookings.length;
  const totalSpent = bookings.reduce((sum, b) => {
    const confirmed = String(b.status || '').toLowerCase().includes('confirm');
    return confirmed ? sum + (Number(b.amount) || 0) : sum;
  }, 0);

  const closingTours = useMemo(() => {
    const now = Date.now();
    const dayMs = 24*3600*1000;
    const base = api.defaults?.baseURL || '';
    const list = (tours || []).map(t => {
      const sd = t.scheduleDate ? new Date(t.scheduleDate).getTime() : 0;
      let img = t.image || t.images?.[0] || null;
      if (img && typeof img === 'string' && !img.startsWith('http') && !img.startsWith('file') && !img.startsWith('content')) {
        img = `${base}${img.startsWith('/') ? '' : '/'}${img}`;
      }
      return { ...t, __scheduleMs: sd, image: img };
    });
    return list.filter(t => t.__scheduleMs && t.__scheduleMs > now && (t.seatsAvailable <= 3 || t.__scheduleMs - now <= 7*dayMs) && (Number(t.seatsBooked || 0) > 0))
      .sort((a, b) => a.__scheduleMs - b.__scheduleMs)
      .slice(0, 4);
  }, [tours]);

  const DrawerToggle = (
    <TouchableOpacity onPress={() => setDrawerOpen(prev => !prev)} style={styles.menuBtn}>
      <MaterialCommunityIcons name="menu" size={22} color={colors.text} />
    </TouchableOpacity>
  );

  return (
    <TouristBase title="Tourist Dashboard" left={DrawerToggle}>
      {loading ? (
        <ActivityIndicator size="large" color={colors.primary} />
      ) : (
        <View>
          <View style={styles.statsRow}>
            <TouchableOpacity style={styles.stat} onPress={() => navigation.navigate('Bookings') }>
              <Text style={styles.statNum}>{totalBookings}</Text>
              <Text style={styles.statLabel}>Total bookings</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.stat} onPress={() => navigation.navigate('TouristReports') }>
              <Text style={styles.statNum}>${totalSpent}</Text>
              <Text style={styles.statLabel}>Total spent</Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.sectionTitle}>Closing tours</Text>
          <FlatList
            data={closingTours}
            keyExtractor={(t) => t._id || t.id}
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ paddingBottom: 8 }}
            renderItem={({ item }) => (
              <TouchableOpacity
                style={styles.tourCard}
                onPress={() => navigation.navigate('Browse', { screen: 'BrowseMain', params: { openTourId: item._id || item.id } })}
              >
                {item.image ? (
                  <Image source={{ uri: item.image }} style={styles.tourImage} />
                ) : (
                  <View style={styles.tourImagePlaceholder} />
                )}
                <View style={styles.tourInfo}>
                  <Text style={styles.tourTitle} numberOfLines={1}>{item.title || 'Tour'}</Text>
                  <Text style={styles.tourMeta} numberOfLines={1}>{item.location || '—'}</Text>
                  <Text style={styles.tourMeta} numberOfLines={1}>{item.scheduleDate ? new Date(item.scheduleDate).toLocaleDateString() : '—'}</Text>
                  <Text style={styles.tourMeta} numberOfLines={1}>Seats: {item.seatsAvailable ?? '—'}</Text>
                  <Text style={styles.tourMeta} numberOfLines={1}>Price: ${item.price ?? '—'}</Text>
                  <Text style={styles.tourMeta} numberOfLines={1}>Provider: {item.provider?.name || '—'}</Text>
                </View>
              </TouchableOpacity>
            )}
          />
        </View>
      )}

      {drawerOpen && (
        <View style={styles.drawerOverlay}>
          <TouchableOpacity style={styles.drawerBackdrop} onPress={() => setDrawerOpen(false)} />
          <View style={styles.drawerPanel}>
            <Text style={styles.drawerTitle}>Menu</Text>
            <TouchableOpacity style={styles.drawerItem} onPress={() => { setDrawerOpen(false); navigation.navigate('TouristChats'); }}>
              <MaterialCommunityIcons name="chat-outline" size={18} color={colors.text} />
              <Text style={styles.drawerText}>Chats</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.drawerItem} onPress={() => { setDrawerOpen(false); navigation.navigate('TouristReports'); }}>
              <MaterialCommunityIcons name="chart-line" size={18} color={colors.text} />
              <Text style={styles.drawerText}>Reports</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.drawerItem} onPress={() => { setDrawerOpen(false); navigation.navigate('TouristProfile'); }}>
              <MaterialCommunityIcons name="account-outline" size={18} color={colors.text} />
              <Text style={styles.drawerText}>Profile</Text>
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
    flex: 1,
    backgroundColor: colors.cardBg,
    borderWidth: 1,
    borderColor: colors.border,
    marginHorizontal: 4,
    padding: 12,
    borderRadius: 12,
    alignItems: "center",
    shadowColor: colors.shadow,
    shadowOpacity: 0.18,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 6 },
    elevation: 5,
  },
  statNum: { color: colors.text, fontSize: 20, fontWeight: "800" },
  statLabel: { color: colors.muted, marginTop: 6 },
  sectionTitle: { color: colors.text, fontSize: 16, fontWeight: "700", marginTop: 6, marginBottom: 8 },
  tourCard: { width: 280, backgroundColor: colors.cardBg, borderWidth: 1, borderColor: colors.border, borderRadius: 12, marginRight: 12, overflow: 'hidden' },
  tourImage: { width: '100%', height: 120, backgroundColor: colors.glass },
  tourImagePlaceholder: { width: '100%', height: 120, backgroundColor: colors.border },
  tourInfo: { padding: 10 },
  tourTitle: { color: colors.text, fontWeight: '700' },
  tourMeta: { color: colors.muted, marginTop: 4 },
  menuBtn: { padding: 4 },
  drawerOverlay: { ...StyleSheet.absoluteFillObject, zIndex: 20, flexDirection: 'row' },
  drawerBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.25)' },
  drawerPanel: { width: 220, backgroundColor: colors.drawerBg, padding: 16, borderLeftWidth: 1, borderLeftColor: colors.border },
  drawerTitle: { color: colors.text, fontWeight: '800', marginBottom: 12 },
  drawerItem: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, gap: 10 },
  drawerText: { color: colors.text, fontWeight: '600' }
});