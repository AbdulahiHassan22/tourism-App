import React, { useEffect, useState, useContext } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  StyleSheet,
  Image,
  FlatList,
  RefreshControl,
  Platform,
  Pressable,
  Modal
} from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import TouristBase from "../Tourist/TouristBase";
import api from "../../api/client";
import { AuthContext } from "../../context/AuthContext";
import { useNavigation } from "@react-navigation/native";
import { useTheme } from "../../context/ThemeContext";

export default function Tours() {
  const { auth } = useContext(AuthContext);
  const navigation = useNavigation();
  const { colors } = useTheme();
  const styles = createStyles(colors);
  const providerId = auth?.user?.id || auth?.user?._id;
  const [tours, setTours] = useState([]);
  const [filtered, setFiltered] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [query, setQuery] = useState("");
  const [detailVisible, setDetailVisible] = useState(false);
  const [selectedTour, setSelectedTour] = useState(null);
  const [reviewsModalVisible, setReviewsModalVisible] = useState(false);
  const [reviewsLoading, setReviewsLoading] = useState(false);
  const [reviewsList, setReviewsList] = useState([]);

  async function load() {
    if (!providerId) {
      setTours([]);
      setFiltered([]);
      setLoading(false);
      setRefreshing(false);
      return;
    }
    setLoading(true);
    try {
      const res = await api.get("/tours", {
        params: { providerId },
        headers: auth?.token ? { Authorization: `Bearer ${auth.token}` } : {}
      });
      let list = Array.isArray(res.data) ? res.data : [];

      // ensure only provider's tours (fallback)
      list = list.filter(t => {
        const pid = (t.provider && (t.provider._id || t.provider.id)) || t.provider || "";
        return String(pid) === String(providerId) || !providerId ? true : false;
      });

      // attach parsed schedule date/time
      const base = api.defaults?.baseURL || '';
      // attach parsed schedule date/time and normalize image URLs
      list = list.map(t => {
        const sd = t.scheduleDate ? new Date(t.scheduleDate) : (t._id ? new Date(parseInt((t._id || "").substring(0, 8), 16) * 1000) : new Date());
        // normalize image path to absolute URL if necessary
        let img = t.image || (t.images && t.images[0]) || null;
        if (img && typeof img === 'string' && !img.startsWith('http') && !img.startsWith('file') && !img.startsWith('content')) {
          img = `${base}${img.startsWith('/') ? '' : '/'}${img}`;
        }
        // normalize provider info/avatar
        const prov = t.provider || null;
        let providerNormalized = null;
        if (prov) {
          const pimg = prov.profileImage || prov.profilePicture || prov.avatar || prov.image || prov.photo || prov.picture || prov.photoUrl || null;
          let avatarUrl = pimg;
          if (avatarUrl && typeof avatarUrl === 'string' && !avatarUrl.startsWith('http') && !avatarUrl.startsWith('file') && !avatarUrl.startsWith('content')) {
            avatarUrl = `${base}${avatarUrl.startsWith('/') ? '' : '/'}${avatarUrl}`;
          }
          providerNormalized = { ...prov, avatarUrl };
        }

        return { ...t, __scheduleDate: sd, image: img, provider: providerNormalized };
      });

      // sort newest-first
      list.sort((a, b) => b.__scheduleDate - a.__scheduleDate);

      setTours(list);
      setFiltered(list);

      // prefetch images so they render immediately (helps web and slow networks)
      try {
        list.forEach(t => {
          const u = t.image || (t.images && t.images[0]);
          if (u && typeof u === 'string') {
            Image.prefetch(u).catch(() => {});
          }
        });
      } catch (err) {
        // non-fatal
        console.warn('Image prefetch error', err?.message || err);
      }
    } catch (err) {
      console.warn("Provider tours load", err?.response?.data || err?.message);
      Alert.alert("Error", "Could not load tours");
      setTours([]);
      setFiltered([]);
    } finally { setLoading(false); setRefreshing(false); }
  }

  useEffect(() => { load(); }, [auth?.user, providerId]);

  useEffect(() => {
    const q = (query || "").trim().toLowerCase();
    if (!q) { setFiltered(tours); return; }
    setFiltered(tours.filter(t => {
      const title = (t.title || "").toLowerCase();
      const prov = (t.provider && (t.provider.name || t.providerName)) || "";
      return title.includes(q) || String(prov).toLowerCase().includes(q);
    }));
  }, [query, tours]);

  function onRefresh() {
    setRefreshing(true);
    load();
  }

  function openTourDetail(item) {
    setSelectedTour(item);
    setDetailVisible(true);
  }

  function renderItem({ item }) {
    const img = item.image || (item.images && item.images[0]) || null;
    const dateObj = item.__scheduleDate instanceof Date ? item.__scheduleDate : new Date(item.scheduleDate || Date.now());
    const dateStr = dateObj.toLocaleDateString();
    const timeStr = item.scheduleTime ? item.scheduleTime : dateObj.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    const prov = item.provider || (auth?.user ? { name: auth.user.name, profileImage: auth.user.profilePicture, profilePicture: auth.user.profilePicture, avatarUrl: auth.user.profilePicture } : null);
    const occupied = item.seatsBooked ?? item.bookedSeats ?? item.seatsTaken ?? 0;
    const totalSeats = item.seatsAvailable ?? item.capacity ?? item.seats ?? item.totalSeats ?? 0;
    return (
      <View style={styles.cardWrapper}>
        <TouchableOpacity style={styles.card} onPress={() => openTourDetail(item)}>
          <View style={styles.imageWrap}>
            {img ? (
              <Image source={{ uri: img }} style={styles.thumb} resizeMode="cover" />
            ) : (
              <View style={[styles.thumb, styles.thumbPlaceholder]}>
                <MaterialCommunityIcons name="image-off-outline" size={20} color={colors.muted} />
              </View>
            )}
          </View>

          <View style={styles.info}>
            <Text style={styles.title} numberOfLines={2}>{item.title || "Untitled tour"}</Text>

            <View style={[styles.metaRow, { alignItems: 'center' }]}>
              <View style={{ flex: 0.6, flexDirection: 'row', alignItems: 'center' }}>
                <MaterialCommunityIcons name="map-marker" size={14} color={colors.muted} style={{ marginRight: 6 }} />
                <Text style={[styles.meta, { marginRight: 8 }]} numberOfLines={1}>{item.location || "Unknown location"}</Text>
              </View>

              <View style={{ flex: 0.4, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end' }}>
                {prov?.avatarUrl ? (
                  <Image source={{ uri: prov.avatarUrl }} style={styles.providerIcon} />
                ) : prov?.profileImage ? (
                  <Image source={{ uri: prov.profileImage }} style={styles.providerIcon} />
                ) : (
                  <View style={[styles.providerIcon, { backgroundColor: colors.glass, alignItems: 'center', justifyContent: 'center' }]}>
                    <Text style={{ color: colors.muted, fontSize: 12 }}>{(prov?.name || '?').slice(0,1).toUpperCase()}</Text>
                  </View>
                )}
                <Text style={[styles.meta, { marginLeft: 8, color: colors.accent }]} numberOfLines={1}>{prov?.name || 'Provider'}</Text>
              </View>
            </View>

            <View style={styles.rowBetween}>
              <View style={{ flex: 0.7, flexDirection: 'row', alignItems: 'center' }}>
                <MaterialCommunityIcons name="calendar" size={14} color={colors.muted} style={{ marginRight: 6 }} />
                <Text style={styles.meta}>{dateStr} • {timeStr}</Text>
              </View>

              <View style={{ flex: 0.3, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end' }}>
                <MaterialCommunityIcons name="cash" size={14} color={colors.success} style={{ marginRight: 4 }} />
                <Text style={styles.price}>${item.price ?? 0}</Text>
              </View>
            </View>

            <View style={styles.rowBetween}>
              <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 6 }}>
                <MaterialCommunityIcons name="account-multiple" size={14} color={colors.muted} style={{ marginRight: 6 }} />
                <Text style={styles.meta}>Seats {occupied}/{totalSeats}</Text>
              </View>
            </View>
          </View>
        </TouchableOpacity>
      </View>
    );
  }

  async function deleteTour(tourId) {
    try {
      await api.delete(`/tours/${tourId}`, { headers: auth?.token ? { Authorization: `Bearer ${auth.token}` } : {} });
      Alert.alert('Deleted', 'Tour removed');
      load();
    } catch (e) {
      Alert.alert('Error', e?.response?.data?.error || e?.message || 'Delete failed');
    }
  }

  function viewBookingsForTour(tour) {
    // navigate to Bookings and prefill the search with tour title
    navigation.navigate('Bookings', { search: tour.title || tour.name || '' });
    setDetailVisible(false);
  }

  return (
    <TouristBase title="My Tours">
      <View style={styles.controlsRow}>
        <TouchableOpacity style={styles.addBtn} onPress={() => navigation.navigate("AddTour")}>
          <MaterialCommunityIcons name="plus" size={20} color="#fff" />
        </TouchableOpacity>

        <TextInput
          placeholder="Search by title or provider"
          placeholderTextColor={colors.muted}
          value={query}
          onChangeText={setQuery}
          style={styles.searchInput}
        />

        <TouchableOpacity style={styles.refreshBtn} onPress={onRefresh}>
          <MaterialCommunityIcons name="refresh" size={20} color={colors.text} />
        </TouchableOpacity>
      </View>

      {loading ? <ActivityIndicator color={colors.primary} style={{ marginTop: 24 }} /> : (
        (() => {
          const now = Date.now();
          const active = (filtered || []).filter(t => t.__scheduleDate && new Date(t.__scheduleDate).getTime() >= now);
          const closed = (filtered || []).filter(t => !t.__scheduleDate || new Date(t.__scheduleDate).getTime() < now);
          const combined = [...active, ...closed];
          return (
            <FlatList
              data={combined}
              keyExtractor={t => String(t._id ?? t.id ?? Math.random())}
              renderItem={renderItem}
              numColumns={1}
              contentContainerStyle={{ paddingVertical: 12, paddingBottom: 40 }}
              refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
              ListEmptyComponent={<Text style={{ color: colors.muted, textAlign: "center", marginTop: 40 }}>No tours found</Text>}
            />
          );
        })()
      )}

      <Modal visible={detailVisible} animationType="slide" transparent>
        <View style={styles.modalWrap}>
          <View style={styles.modalCard}>
            {selectedTour ? (
              <View>
                <Text style={styles.sectionTitle}>{selectedTour.title || 'Tour details'}</Text>
                {selectedTour.image ? <Image source={{ uri: selectedTour.image }} style={{ width: '100%', height: 180, borderRadius: 8, marginBottom: 12 }} resizeMode="cover" /> : null}
                <Text style={styles.formLabel}>Date</Text>
                <Text style={styles.formInput}>{selectedTour.scheduleDate ? new Date(selectedTour.scheduleDate).toLocaleString() : '—'}</Text>
                <Text style={styles.formLabel}>Location</Text>
                <Text style={styles.formInput}>{selectedTour.location || '—'}</Text>
                <Text style={styles.formLabel}>Price</Text>
                <Text style={styles.formInput}>${selectedTour.price ?? 0}</Text>

                {/* Seats display: occupied / total */}
                <Text style={styles.formLabel}>Seats</Text>
                {(() => {
                  const occupied = selectedTour.seatsBooked ?? selectedTour.bookedSeats ?? selectedTour.seatsTaken ?? 0;
                  const totalSeats = selectedTour.seatsAvailable ?? selectedTour.capacity ?? selectedTour.seats ?? selectedTour.totalSeats ?? 0;
                  return <Text style={styles.formInput}>{occupied}/{totalSeats}</Text>;
                })()}

                <View style={styles.modalActionRow}>
                  {(() => {
                    const closed = selectedTour && selectedTour.__scheduleDate && new Date(selectedTour.__scheduleDate).getTime() < Date.now();
                    const tourId = selectedTour?._id || selectedTour?.id;
                    if (closed) {
                      return (
                        <TouchableOpacity style={[styles.modalActionBtn, { backgroundColor: '#34D399' }]} onPress={async () => {
                          try {
                            setReviewsLoading(true);
                            setReviewsModalVisible(true);
                            const res = await api.get('/reviews', { params: { tourId } });
                            setReviewsList(Array.isArray(res.data?.reviews) ? res.data.reviews : (res.data?.reviews || []));
                          } catch (e) {
                            console.warn('load reviews', e?.response?.data || e?.message || e);
                            setReviewsList([]);
                            Alert.alert('Error', 'Could not load reviews');
                          } finally { setReviewsLoading(false); }
                        }}>
                          <Text style={styles.modalActionText}>View Reviews</Text>
                        </TouchableOpacity>
                      );
                    }
                    return (
                      <TouchableOpacity style={[styles.modalActionBtn, { backgroundColor: '#34D399' }]} onPress={() => viewBookingsForTour(selectedTour)}>
                        <Text style={styles.modalActionText}>View Bookings</Text>
                      </TouchableOpacity>
                    );
                  })()}
                  <TouchableOpacity style={[styles.modalActionBtn, { backgroundColor: '#4F46E5' }]} onPress={() => { 
                    setDetailVisible(false);
                    // ensure capacity is provided to AddTour so seats prefill in edit
                    const totalSeats = selectedTour.seatsAvailable ?? selectedTour.capacity ?? selectedTour.seats ?? selectedTour.totalSeats ?? 0;
                    navigation.navigate('AddTour', { tour: { ...selectedTour, capacity: totalSeats } });
                  }}>
                    <Text style={styles.modalActionTextWhite}>Update</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={[styles.modalActionBtn, { backgroundColor: '#EF4444' }]} onPress={() => { Alert.alert('Delete tour', 'Are you sure?', [ { text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: () => deleteTour(selectedTour._id || selectedTour.id) } ]); }}>
                    <Text style={styles.modalActionTextWhite}>Delete</Text>
                  </TouchableOpacity>
                </View>

                <View style={{ marginTop: 10, alignItems: 'flex-end' }}>
                  <TouchableOpacity onPress={() => setDetailVisible(false)} style={{ padding: 8 }}>
                    <Text style={{ color: colors.muted }}>Close</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ) : <ActivityIndicator />}
          </View>
        </View>
      </Modal>
      {/* Reviews modal */}
      <Modal visible={reviewsModalVisible} animationType="slide" transparent>
        <View style={styles.modalWrap}>
          <View style={styles.modalCard}>
            <Text style={styles.sectionTitle}>Reviews</Text>
            {reviewsLoading ? <ActivityIndicator /> : (
              <FlatList
                data={Array.isArray(reviewsList) ? reviewsList : []}
                keyExtractor={r => String(r._id || r.id || Math.random())}
                renderItem={({ item: rv }) => (
                  <View style={{ marginBottom: 10, padding: 8, borderWidth: 1, borderColor: '#E5E7EB', borderRadius: 8 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      {rv.from?.profilePicture ? (
                        <Image source={{ uri: (rv.from.profilePicture.startsWith('http') ? rv.from.profilePicture : (api.defaults?.baseURL || '') + rv.from.profilePicture) }} style={{ width: 40, height: 40, borderRadius: 20 }} />
                      ) : (
                        <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: '#F3F4F6', alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: '#6B7280' }}>{(rv.from?.name || '?').slice(0,1).toUpperCase()}</Text></View>
                      )}
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontWeight: '700' }}>{rv.from?.name || rv.from?.email || 'User'}</Text>
                        <Text style={{ color: '#6B7280' }}>{rv.intention}</Text>
                      </View>
                      <Text style={{ color: '#0B6FFD', fontWeight: '800' }}>{'★'.repeat(Math.max(0, Math.min(5, rv.rating || 0)))}</Text>
                    </View>
                    {rv.text ? <Text style={{ marginTop: 8 }}>{rv.text}</Text> : null}
                    {(rv.blockchainStatus || rv.txHash) ? (
                      <View style={{ marginTop: 8, borderTopWidth: 1, borderTopColor: '#E5E7EB', paddingTop: 8 }}>
                        <Text style={{ color: '#6B7280', fontSize: 12 }}>On-chain: {rv.blockchainStatus || 'none'}</Text>
                        {rv.txHash ? <Text style={{ color: '#0B6FFD', fontSize: 12, marginTop: 4 }}>{(rv.txHash || '').slice(0,8)}…{(rv.txHash || '').slice(-6)}</Text> : null}
                        {rv.minedAt ? <Text style={{ color: '#6B7280', fontSize: 11, marginTop: 4 }}>Mined: {new Date(rv.minedAt).toLocaleString()}</Text> : null}
                      </View>
                    ) : null}
                  </View>
                )}
                ListEmptyComponent={<Text style={{ color: '#6B7280' }}>No reviews yet</Text>}
              />
            )}
            <View style={{ flexDirection: 'row', justifyContent: 'center', marginTop: 12 }}>
              <TouchableOpacity onPress={() => setReviewsModalVisible(false)} style={{ padding: 8 }}><Text style={{ color: colors.muted }}>Close</Text></TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </TouristBase>
  );
}

const createStyles = (colors) => StyleSheet.create({
  controlsRow: { flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingTop: 12, gap: 8 },
  addBtn: { backgroundColor: colors.primary, padding: 10, borderRadius: 8, alignItems: "center", justifyContent: "center" },
  searchInput: { flex: 1, marginLeft: 8, backgroundColor: colors.cardBg, color: colors.text, padding: 10, borderRadius: 8, borderWidth: 1, borderColor: colors.border },
  refreshBtn: { backgroundColor: colors.success, padding: 10, borderRadius: 8, marginLeft: 8 },

  cardWrapper: { paddingHorizontal: 12, marginBottom: 14 },
  card: { backgroundColor: colors.cardBg, borderRadius: 14, overflow: 'hidden', aspectRatio: 1, justifyContent: 'space-between', borderWidth: 1, borderColor: colors.border,
    shadowColor: colors.shadow, shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.12, shadowRadius: 6, elevation: 4 },
  imageWrap: { flex: 0.58 },
  thumb: { width: '100%', height: '100%', backgroundColor: colors.glass },
  thumbPlaceholder: { alignItems: "center", justifyContent: "center" },
  info: { flex: 0.42, padding: 12, justifyContent: 'space-between' },
  title: { color: colors.text, fontWeight: "800", fontSize: 18 },
  metaRow: { flexDirection: 'row', alignItems: 'center', marginTop: 6 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 },
  meta: { color: colors.muted, fontSize: 12, flexShrink: 1 },
  price: { color: colors.success, fontWeight: "800", fontSize: 14 },
  providerIcon: { width: 28, height: 28, borderRadius: 14, overflow: 'hidden' },
  modalWrap: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center' },
  modalCard: { width: '92%', backgroundColor: colors.cardBg, padding: 16, borderRadius: 12, maxHeight: '85%' },
  sectionTitle: { fontWeight: '800', fontSize: 18, marginBottom: 8, color: colors.text },
  formLabel: { color: colors.muted, fontSize: 12, marginTop: 8 },
  formInput: { color: colors.text, padding: 8, backgroundColor: colors.cardBg, borderWidth: 1, borderColor: colors.border, borderRadius: 8 },
  actionBtn: { paddingVertical: 10, paddingHorizontal: 12, borderRadius: 8, minWidth: 100, alignItems: 'center' },
  modalActionRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 8, marginTop: 12 },
  modalActionBtn: { flex: 1, minWidth: 84, marginRight: 8, paddingVertical: 10, paddingHorizontal: 10, borderRadius: 8, alignItems: 'center' },
  modalActionText: { color: '#071032', fontWeight: '700' },
  modalActionTextWhite: { color: '#fff', fontWeight: '700' },
});