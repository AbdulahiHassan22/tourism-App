import React, { useEffect, useState, useContext, useMemo } from "react";
import { View, Text, FlatList, TouchableOpacity, ActivityIndicator, Alert, StyleSheet, Image, Modal, Button, TextInput, ScrollView, Pressable } from "react-native";
import { MaterialCommunityIcons } from '@expo/vector-icons';
import TouristBase from "../Tourist/TouristBase";
import api from "../../api/client";
import { AuthContext } from "../../context/AuthContext";
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useTheme } from "../../context/ThemeContext";
// consolidated react-native imports above

export default function Bookings({ navigation, route }) { 
  const { auth } = useContext(AuthContext);
  const { colors } = useTheme();
  const [selectedBooking, setSelectedBooking] = useState(null);
  const [showBookingModal, setShowBookingModal] = useState(false);
  const [selectedTourist, setSelectedTourist] = useState(null);
  const [showTouristModal, setShowTouristModal] = useState(false);
  const [reviewsModalVisible, setReviewsModalVisible] = useState(false);
  const [reviewsLoading, setReviewsLoading] = useState(false);
  const [reviewsList, setReviewsList] = useState([]);
  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [query, setQuery] = useState("");
  const [range, setRange] = useState(null); // 'today' | 'week' | 'month' | null

  async function load() {
    if (!refreshing) setLoading(true);
    try {
      const providerId = auth?.user?.id || auth?.user?._id;
      if (!providerId) {
        setList([]);
        setLoading(false);
        setRefreshing(false);
        return;
      }
      const res = await api.get(`/bookings?providerId=${providerId}`, {
        headers: auth?.token ? { Authorization: `Bearer ${auth.token}` } : {}
      });
      let fetched = Array.isArray(res.data) ? res.data : [];

      // Sort bookings descending (newest first) using when the booking was made,
      // fallback to tour schedule date so future tours still sort consistently.
      const toTs = (b) => {
        const bd = b?.bookingDate ? new Date(b.bookingDate).getTime() : 0;
        const cd = b?.createdAt ? new Date(b.createdAt).getTime() : 0;
        const sd = b?.tour?.scheduleDate ? new Date(b.tour.scheduleDate).getTime() : 0;
        return bd || cd || sd || 0;
      };
      fetched.sort((a, b) => toTs(b) - toTs(a));
      setList(fetched);
    } catch (err) {
      console.warn("Provider bookings load", err?.response?.data || err?.message);
      setList([]);
    } finally { setLoading(false); setRefreshing(false); }
  }

  useEffect(() => { load(); }, [auth?.user]);

  // accept a search param from navigation (e.g., from Tours -> View Bookings)
  useEffect(() => {
    const s = route?.params?.search || route?.params?.tourTitle || '';
    if (s && String(s).trim()) {
      setQuery(String(s));
      // clear param so repeated opens don't reapply automatically
      navigation?.setParams?.({ search: undefined, tourTitle: undefined });
    }
  }, [route?.params?.search, route?.params?.tourTitle]);

  useEffect(() => {
    const openId = route?.params?.openBookingId;
    if (!openId || !list?.length) return;
    const found = list.find(b => String(b._id || b.id) === String(openId));
    if (found) {
      setSelectedBooking(found);
      setShowBookingModal(true);
      navigation?.setParams?.({ openBookingId: undefined });
    }
  }, [route?.params?.openBookingId, list]);

  const filtered = useMemo(() => {
    const q = (query || "").trim().toLowerCase();
    const startOfDay = (ts) => {
      if (!ts) return 0;
      const d = new Date(ts);
      if (isNaN(d.getTime())) return 0;
      d.setHours(0,0,0,0);
      return d.getTime();
    };
    const todayStart = startOfDay(Date.now());
    const dayMs = 24*3600*1000;
    const rollingWeekCutoff = todayStart - 6 * dayMs; // include today + previous 6 days = 7-day window
    const startOfThisMonth = (() => { const d = new Date(); d.setDate(1); d.setHours(0,0,0,0); return d.getTime(); })();
    const isSameDay = (ts) => {
      if (!ts) return false;
      const d = new Date(ts);
      if (isNaN(d.getTime())) return false;
      return d.toDateString() === new Date().toDateString();
    };

    // use booking creation time for range filters so new bookings appear even if the tour date is far in the future
    const bookingTs = (b) => {
      if (b?.bookingDate) {
        const d = new Date(b.bookingDate).getTime();
        if (!isNaN(d)) return d;
      }
      if (b?.createdAt) {
        const d = new Date(b.createdAt).getTime();
        if (!isNaN(d)) return d;
      }
      if (b?.tour?.scheduleDate) {
        const d = new Date(b.tour.scheduleDate).getTime();
        if (!isNaN(d)) return d;
      }
      return 0;
    };

    return (list || []).filter(b => {
      const ts = bookingTs(b);
      const dayTs = startOfDay(ts);

      if (range === 'today') {
        if (!isSameDay(ts)) return false;
      } else if (range === 'week') {
        // rolling last 7 days (today + previous 6 days)
        if (!dayTs || dayTs < rollingWeekCutoff) return false;
      } else if (range === 'month') {
        if (!dayTs || dayTs < startOfThisMonth) return false;
      }

      if (!q) return true;
      const title = (b?.tour?.title || '').toLowerCase();
      return title.includes(q);
    });
  }, [list, query, range]);

  async function confirmBooking(id) {
    try {
      await api.put(`/bookings/${id}/confirm`, {}, { headers: { Authorization: `Bearer ${auth.token}` } });
      Alert.alert("Success", "Booking confirmed");
      load();
    } catch (err) {
      console.warn("confirm error", err?.response?.data || err?.message);
      Alert.alert("Error", err?.response?.data?.error || err?.message || "Confirm failed");
    }
  }

  async function rejectBooking(id) {
    try {
      await api.put(`/bookings/${id}/reject`, {}, { headers: { Authorization: `Bearer ${auth.token}` } });
      Alert.alert("Success", "Booking rejected");
      load();
    } catch (err) {
      console.warn("reject error", err?.response?.data || err?.message);
      Alert.alert("Error", err?.response?.data?.error || err?.message || "Reject failed");
    }
  }

  function renderItem({ item }) {
    const tour = item.tour || {};
    const tourist = item.tourist || {};
    const bookingDate = item.bookingDate ? new Date(item.bookingDate) : (item.createdAt ? new Date(item.createdAt) : null);

    // pick best image and normalize relative paths to the API base URL so they load on device
    const rawImg = tour.image || tour.images?.[0] || tour.cover || tour.coverImage || null;
    const base = api.defaults?.baseURL || "";
    let imgUri = rawImg;
    if (imgUri && typeof imgUri === "string" && !imgUri.startsWith("http") && !imgUri.startsWith("file") && !imgUri.startsWith("content")) {
      imgUri = `${base}${imgUri.startsWith("/") ? "" : "/"}${imgUri}`;
    }

    // prefer tour schedule but fall back to booking date
    const tourDateObj = tour.scheduleDate ? new Date(tour.scheduleDate) : (tour.__scheduleDate instanceof Date ? tour.__scheduleDate : null);
    const displayDate = tourDateObj || bookingDate;
    const dateStr = displayDate ? displayDate.toLocaleDateString() : '—';
    const timeStr = displayDate ? displayDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—';

    return (
      <TouchableOpacity style={styles.card} onPress={() => { setSelectedBooking(item); setShowBookingModal(true); }}>
        {/* Title row goes first */}
        <Text style={styles.titleRow} numberOfLines={1} ellipsizeMode="tail">{tour.title || "Untitled tour"}</Text>

        <View style={styles.cardInner}>
          {imgUri ? (
            <Image source={{ uri: imgUri }} style={styles.cardThumb} resizeMode="cover" />
          ) : (
            <View style={[styles.cardThumb, styles.thumbPlaceholder]} />
          )}

          <View style={styles.cardInfo}>
            {/* Bottom-aligned, uniform detail rows */}
            <View style={styles.detailsStack}>
              <TouchableOpacity onPress={() => { setSelectedTourist(tourist); setShowTouristModal(true); }} activeOpacity={0.8} style={styles.detailRow}>
                <MaterialCommunityIcons name="account-circle" size={16} color="#06B6D4" style={styles.detailIcon} />
                <Text style={[styles.detailText, { color: '#06B6D4' }]} numberOfLines={2}>{tourist.name || tourist.email || '—'}</Text>
              </TouchableOpacity>

              {(() => {
                const seats = Number(item.seatsBooked ?? item.seats ?? 1) || 1;
                const per = Number(tour.price ?? item.amount ?? 0) || 0;
                const total = per * seats;
                return (
                  <View style={styles.detailRow}>
                    <MaterialCommunityIcons name="cash" size={16} color="#34D399" style={styles.detailIcon} />
                    <Text style={[styles.detailText, { color: '#34D399' }]} numberOfLines={1}>${total}</Text>
                  </View>
                );
              })()}

              <View style={styles.detailRow}>
                <MaterialCommunityIcons name="receipt" size={16} color="#6B7280" style={styles.detailIcon} />
                <Text style={[styles.detailText, { color: '#111827', fontWeight: '700' }]} numberOfLines={1}>{item.paymentRef || item.txHash || '—'}</Text>
              </View>

              <View style={styles.detailRow}>
                <MaterialCommunityIcons name="clock-outline" size={16} color={item.status === 'pending' ? '#FBBF24' : '#9FB0C8'} style={styles.detailIcon} />
                <Text style={[styles.detailText, { color: item.status === 'pending' ? '#FBBF24' : '#9FB0C8' }]} numberOfLines={1}>{String(item.status || 'pending')}</Text>
              </View>
            </View>
          </View>

          <View style={styles.cardActions}>
            <TouchableOpacity style={[styles.confirm, styles.smallActionExtra]} onPress={() => confirmBooking(item._id)}>
              <Text style={[styles.actionText, styles.smallActionTextExtra]}>Confirm</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.reject, styles.smallActionExtra]} onPress={() => rejectBooking(item._id)}>
              <Text style={[styles.actionText, styles.smallActionTextExtra]}>Reject</Text>
            </TouchableOpacity>
          </View>
        </View>
      </TouchableOpacity>
    );
  }

  const RightHeader = (
    <View style={{ flexDirection: 'row' }}>
      <TouchableOpacity onPress={load} style={{ padding: 8 }}>
        <MaterialCommunityIcons name="refresh" size={20} color="#E6EEF8" />
      </TouchableOpacity>
    </View>
  );
  if (loading) return <TouristBase title="Bookings" right={RightHeader}><ActivityIndicator color="#4F46E5" /></TouristBase>;

  return (
    <TouristBase title="Bookings" right={RightHeader}>
  <View style={styles.filtersRow}>
    <TextInput
      placeholder="Search by title"
      placeholderTextColor={colors.muted}
      style={[styles.searchInput, { backgroundColor: colors.cardBg, color: colors.text, borderColor: colors.border }]}
      value={query}
      onChangeText={setQuery}
    />
    <View style={styles.rangeRow}>
      {['today','week','month'].map(r => (
        <TouchableOpacity key={r} style={[styles.rangeBtn, range === r && styles.rangeBtnActive]} onPress={() => setRange(prev => prev === r ? null : r)}>
          <Text style={range === r ? styles.rangeTxtActive : styles.rangeTxt}>{r === 'today' ? 'Today' : r === 'week' ? 'Last week' : 'Last month'}</Text>
        </TouchableOpacity>
      ))}
    </View>
  </View>

  <FlatList
    data={filtered}
    keyExtractor={b => String(b._id ?? b.id ?? Math.random())}
    renderItem={renderItem}
    contentContainerStyle={{ paddingBottom: 40 }}
    refreshing={refreshing}
    onRefresh={() => { setRefreshing(true); load(); }}
  />

      {/* Booking detail modal for provider to see tourist info and confirm/reject */}
      <Modal visible={showBookingModal} transparent animationType="slide">
        <View style={styles.modalWrap}>
          <View style={[styles.modal, { maxHeight: '85%' }]}>
            {selectedBooking && (
              <>
                {/* Use a ScrollView to avoid content clipping on smaller screens */}
                <FlatList
                  data={[1]}
                  keyExtractor={() => 'content'}
                  renderItem={() => (
                    <View>
                      {/* Tour summary */}
                      <Text style={styles.modalTitle}>{selectedBooking.tour?.title || 'Untitled tour'}</Text>
                      <Text style={styles.modalMeta}>Location: {selectedBooking.tour?.location || '-'}</Text>
                      <Text style={styles.modalMeta}>Date: {selectedBooking.tour?.scheduleDate ? new Date(selectedBooking.tour.scheduleDate).toLocaleString() : (selectedBooking.bookingDate ? new Date(selectedBooking.bookingDate).toLocaleString() : '-')}</Text>
                      <Text style={styles.modalMeta}>Price: ${selectedBooking.tour?.price ?? selectedBooking.amount ?? '-'}</Text>

                      {/* Booking details */}
                      <View style={{ height: 12 }} />
                      <Text style={styles.detailLabel}>Booked user</Text>
                      <TouchableOpacity onPress={() => { setSelectedTourist(selectedBooking.tourist || {}); setShowTouristModal(true); }}>
                        <Text style={styles.detailValue}>{selectedBooking.tourist?.name || selectedBooking.tourist?.email || '-'}</Text>
                      </TouchableOpacity>

                      <Text style={[styles.detailLabel, { marginTop: 8 }]}>Payment reference</Text>
                      <Text style={styles.detailValue}>{selectedBooking.paymentRef || selectedBooking.txHash || '-'}</Text>

                      {(selectedBooking.blockchainStatus || selectedBooking.txHash) ? (
                        <View style={{ marginTop: 8 }}>
                          <Text style={[styles.detailLabel]}>On-chain</Text>
                          <Text style={styles.detailValue}>{selectedBooking.blockchainStatus || 'none'}</Text>
                          {selectedBooking.txHash ? <Text style={[styles.detailValue, { color: '#0B6FFD' }]}>{(selectedBooking.txHash || '').slice(0,8)}…{(selectedBooking.txHash || '').slice(-6)}</Text> : null}
                          {selectedBooking.minedAt ? <Text style={[styles.detailValue, { color: '#6B7280', fontSize: 12 }]}>Mined: {new Date(selectedBooking.minedAt).toLocaleString()}</Text> : null}
                        </View>
                      ) : null}

                      <Text style={[styles.detailLabel, { marginTop: 8 }]}>Seats booked</Text>
                      <Text style={styles.detailValue}>{selectedBooking.seatsBooked ?? selectedBooking.seats ?? '-'}</Text>
                      {(() => {
                        const pax = Array.isArray(selectedBooking.passengers) && selectedBooking.passengers.length > 0
                          ? selectedBooking.passengers
                          : selectedBooking.tourist ? [{ name: selectedBooking.tourist.name || selectedBooking.tourist.email || 'Tourist', phone: selectedBooking.tourist.phone || '—', sex: selectedBooking.tourist.sex || '—' }] : [];
                        if (!pax.length) return null;
                        return (
                          <View style={{ marginTop: 6, gap: 4 }}>
                            {pax.map((p, idx) => (
                              <Text key={`${p.name || 'p'}-${idx}`} style={styles.passengerLine}>{idx + 1}. {p.name} ({p.sex || '—'}) • {p.phone}</Text>
                            ))}
                          </View>
                        );
                      })()}

                      <Text style={[styles.detailLabel, { marginTop: 8 }]}>Status</Text>
                      <Text style={styles.detailValue}>{selectedBooking.status || '-'}</Text>
                    </View>
                  )}
                  ListFooterComponent={
                    <View>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 12 }}>
                        <TouchableOpacity style={[styles.modalAction, styles.confirm, { marginRight: 8 }]} onPress={() => { confirmBooking(selectedBooking._id); setShowBookingModal(false); }}>
                          <Text style={[styles.modalActionText]} numberOfLines={1} ellipsizeMode="tail">Confirm</Text>
                        </TouchableOpacity>
                        <TouchableOpacity style={[styles.modalAction, styles.reject]} onPress={() => { rejectBooking(selectedBooking._id); setShowBookingModal(false); }}>
                          <Text style={[styles.modalActionText]} numberOfLines={1} ellipsizeMode="tail">Reject</Text>
                        </TouchableOpacity>
                      </View>
                      <View style={{ marginTop: 8 }}>
                        {selectedBooking && selectedBooking.tour && selectedBooking.tour.scheduleDate && new Date(selectedBooking.tour.scheduleDate).getTime() < Date.now() ? (
                          <View style={{ marginBottom: 8 }}>
                            <Button title="View Reviews" onPress={async () => {
                              try {
                                setReviewsLoading(true);
                                setReviewsModalVisible(true);
                                const tourId = selectedBooking.tour._id || selectedBooking.tour.id || selectedBooking.tour;
                                const res = await api.get('/reviews', { params: { tourId } });
                                setReviewsList(Array.isArray(res.data?.reviews) ? res.data.reviews : (res.data?.reviews || []));
                              } catch (e) {
                                console.warn('load reviews', e?.response?.data || e?.message || e);
                                setReviewsList([]);
                                Alert.alert('Error', 'Could not load reviews');
                              } finally { setReviewsLoading(false); }
                            }} />
                          </View>
                        ) : null}
                        <Button title="Close" onPress={() => setShowBookingModal(false)} />
                      </View>
                    </View>
                  }
                />
              </>
            )}
          </View>
        </View>
      </Modal>

      {/* Tourist profile modal when clicking booked-by */}
      <Modal visible={showTouristModal} transparent animationType="fade">
        <View style={styles.modalWrap}>
          <View style={styles.modal}>
            {selectedTourist && (
              <>
                <View style={{ alignItems: 'center', marginBottom: 12 }}>
                  {selectedTourist.profilePicture ? (
                    (() => {
                      const base = api.defaults?.baseURL || '';
                      let uri = selectedTourist.profilePicture;
                      if (typeof uri === 'string' && !uri.startsWith('http') && !uri.startsWith('file') && !uri.startsWith('content')) {
                        uri = `${base}${uri.startsWith('/') ? '' : '/'}${uri}`;
                      }
                      return <Image source={{ uri }} style={styles.touristAvatar} />;
                    })()
                  ) : (
                    <View style={[styles.touristAvatar, { alignItems: 'center', justifyContent: 'center' }]}><Text style={{ color: '#9FB0C8' }}>No</Text></View>
                  )}
                </View>
                <Text style={styles.modalTitle}>{selectedTourist.name || selectedTourist.email || 'User'}</Text>
                <Text style={styles.modalMeta}>Email: {selectedTourist.email || '-'}</Text>
                <Text style={styles.modalMeta}>Phone: {selectedTourist.phone || '-'}</Text>
                <Text style={styles.modalMeta}>Location: {selectedTourist.location || '-'}</Text>
                  <View style={{ marginTop: 12 }}>
                    <View style={{ marginBottom: 8 }}>
                      <Button title="Message" onPress={async () => {
                        try {
                          const toId = selectedTourist._id || selectedTourist.id;
                          if (!toId) return Alert.alert('Error', 'No tourist id');
                          // store pending chat id so Chats screen opens with this user selected
                          await AsyncStorage.setItem('pendingChatWith', String(toId));
                          setShowTouristModal(false);
                          navigation.navigate('Dashboard', { screen: 'ProviderChats' });
                        } catch (e) {
                          console.warn('open chat', e?.message || e);
                          Alert.alert('Error', e?.message || 'Failed to open chat');
                        }
                      }} />
                    </View>
                    <Button title="Close" onPress={() => setShowTouristModal(false)} />
                  </View>
              </>
            )}
          </View>
        </View>
      </Modal>
      {/* Reviews modal for a tour (provider view) */}
      <Modal visible={reviewsModalVisible} transparent animationType="slide">
        <View style={styles.modalWrap}>
          <View style={[styles.modal, { maxHeight: '85%' }]}>
            <Text style={styles.modalTitle}>Reviews</Text>
            {reviewsLoading ? <ActivityIndicator /> : (
              <ScrollView>
                {Array.isArray(reviewsList) && reviewsList.length ? reviewsList.map(rv => (
                  <View key={rv._id || rv.id} style={{ marginBottom: 10, padding: 8, borderWidth: 1, borderColor: '#E5E7EB', borderRadius: 8 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      {rv.from?.profilePicture ? (
                        (() => {
                          const base = api.defaults?.baseURL || '';
                          let uri = rv.from.profilePicture;
                          if (uri && typeof uri === 'string' && !uri.startsWith('http') && !uri.startsWith('file') && !uri.startsWith('content')) uri = `${base}${uri.startsWith('/') ? '' : '/'}${uri}`;
                          return <Image source={{ uri }} style={{ width: 40, height: 40, borderRadius: 20 }} />;
                        })()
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
                  </View>
                )) : <Text style={{ color: '#6B7280' }}>No reviews yet</Text>}
              </ScrollView>
            )}
            <View style={{ flexDirection: 'row', justifyContent: 'center', marginTop: 12 }}>
              <Button title="Close" onPress={() => setReviewsModalVisible(false)} />
            </View>
          </View>
        </View>
      </Modal>
    </TouristBase>
  );
}

const styles = StyleSheet.create({
  card: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    marginVertical: 8,
    marginHorizontal: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 6,
    elevation: 3
  },
  cardInner: { flexDirection: 'row', alignItems: 'center', minHeight: 92 },
  cardInfo: { flex: 1, paddingLeft: 10, minWidth: 0, justifyContent: 'flex-end' },
  cardActions: { justifyContent: 'center', marginLeft: 10, minWidth: 72, flexShrink: 0, alignItems: 'center' },
  title: { color: '#111827', fontWeight: '700', marginBottom: 6, fontSize: 15 },
  titleRow: { color: '#111827', fontWeight: '700', fontSize: 16, marginBottom: 8 },
  meta: { color: '#6B7280', fontSize: 13, lineHeight: 18 },
  actionText: { color: '#fff', fontWeight: '600' },
  cardThumb: { width: 96, height: '100%', borderRadius: 8, backgroundColor: '#F3F4F6' },
  thumbPlaceholder: { alignItems: 'center', justifyContent: 'center', backgroundColor: '#F3F4F6' },
  modalWrap: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'center', padding: 16 },
  modal: { backgroundColor: '#071032', borderRadius: 10, padding: 12 },
  touristAvatar: { width: 96, height: 96, borderRadius: 48, backgroundColor: '#0b1220' },
  detailsRow: { flexDirection: 'row', marginBottom: 8 },
  detailsCol: { flex: 1, paddingRight: 8 },
  detailLabel: { color: '#9FB0C8', fontSize: 12 },
  detailValue: { color: '#E6EEF8', marginTop: 4 },
  confirm: { backgroundColor: '#10B981', paddingVertical: 6, paddingHorizontal: 10, borderRadius: 6, alignItems: 'center', minWidth: 72, justifyContent: 'center', minHeight: 32 },
  reject: { backgroundColor: '#EF4444', paddingVertical: 6, paddingHorizontal: 10, borderRadius: 6, alignItems: 'center', minWidth: 72, justifyContent: 'center', minHeight: 32 },
  smallAction: { paddingVertical: 6, paddingHorizontal: 8, borderRadius: 6 },
  smallActionText: { fontSize: 13 },
  smallActionExtra: { paddingVertical: 4, paddingHorizontal: 6, borderRadius: 6, minWidth: 56, alignItems: 'center', marginBottom: 8 },
  smallActionTextExtra: { fontSize: 12 },
  modalAction: { flex: 1, paddingVertical: 10, alignItems: 'center', justifyContent: 'center', borderRadius: 8 },
  modalActionText: { color: '#fff', fontWeight: '700' },
  modalTitle: { color: '#E6EEF8', fontSize: 17, fontWeight: '700', marginBottom: 6 },
  modalMeta: { color: '#9FB0C8', fontSize: 13, marginBottom: 4 },
  compactRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' },
  smallMeta: { color: '#BFD6EA', fontSize: 12, marginRight: 10 },
  metaItem: { flexDirection: 'row', alignItems: 'center', marginRight: 8 },
  detailsStack: { marginTop: 'auto' },
  detailRow: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 8, minHeight: 22 },
  detailIcon: { marginRight: 8 },
  detailText: { fontSize: 13, color: '#4B5563', flex: 1, lineHeight: 18 },
  passengerLine: { color: '#FFFFFF', fontSize: 12, lineHeight: 18 },
  filtersRow: { paddingHorizontal: 12, paddingTop: 8, paddingBottom: 4 },
  searchInput: { backgroundColor: 'rgba(255,255,255,0.05)', color: '#E6EEF8', paddingHorizontal: 12, paddingVertical: 10, borderRadius: 10, marginBottom: 8 },
  rangeRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 6 },
  rangeBtn: { flex: 1, paddingVertical: 8, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.05)', alignItems: 'center' },
  rangeBtnActive: { backgroundColor: '#4F46E5' },
  rangeTxt: { color: '#9FB0C8', fontWeight: '600', fontSize: 12 },
  rangeTxtActive: { color: '#071032', fontWeight: '700', fontSize: 12 }
});