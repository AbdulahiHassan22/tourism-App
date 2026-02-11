import React, { useEffect, useState, useContext, useMemo } from "react";
import { View, Text, Image, FlatList, ActivityIndicator, Alert, StyleSheet, Pressable, ScrollView, Modal, Button, TouchableOpacity } from "react-native";
import TouristBase from "./TouristBase";
import api from "../../api/client";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { AuthContext } from "../../context/AuthContext";
import AsyncStorage from "@react-native-async-storage/async-storage";

export default function ProviderProfile({ route, navigation }) {
  const { auth } = useContext(AuthContext);
  const provider = route?.params?.provider || null;
  const providerId = provider?._id ?? provider?.id;
  const [tours, setTours] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedTour, setSelectedTour] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [bookingModal, setBookingModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [bookedIds, setBookedIds] = useState([]);
  const [reviewsModalVisible, setReviewsModalVisible] = useState(false);
  const [reviewsList, setReviewsList] = useState([]);
  const [reviewsLoading, setReviewsLoading] = useState(false);

  const touristId = auth?.user?.id || auth?.user?._id;

  const providerImage = useMemo(() => {
    const base = api.defaults?.baseURL || '';
    let uri = provider?.avatarUrl || provider?.profileImage || provider?.profilePicture || '';
    if (uri && typeof uri === 'string' && !uri.startsWith('http') && !uri.startsWith('file') && !uri.startsWith('content')) {
      uri = `${base}${uri.startsWith('/') ? '' : '/'}${uri}`;
    }
    return uri;
  }, [provider?.avatarUrl, provider?.profileImage, provider?.profilePicture]);

  useEffect(() => {
    async function load() { if (providerId) await loadTours(); }
    if (providerId) load();
  }, [providerId]);

  // extracted so header refresh can call it
  async function loadTours() {
    setLoading(true);
    try {
      const res = await api.get('/tours', { params: { providerId } });
      let list = Array.isArray(res.data) ? res.data : [];
      const base = api.defaults?.baseURL || '';
      list = list.map(t => {
        const sd = t.scheduleDate ? new Date(t.scheduleDate) : (t._id ? new Date(parseInt((t._id || "").substring(0,8),16)*1000) : new Date());
        let img = t.image || (t.images && t.images[0]) || null;
        if (img && typeof img === 'string' && !img.startsWith('http') && !img.startsWith('file') && !img.startsWith('content')) {
          img = `${base}${img.startsWith('/') ? '' : '/'}${img}`;
        }
        return { ...t, image: img, __scheduleDate: sd };
      });
      list.sort((a,b)=> b.__scheduleDate - a.__scheduleDate);
      setTours(list);
    } catch (err) {
      console.warn('ProviderProfile load error', err);
      Alert.alert('Error', 'Could not load provider tours');
      setTours([]);
    } finally { setLoading(false); }
  }

  useEffect(() => {
    async function loadMyBookings() {
      if (!touristId) return;
      try {
        const res = await api.get('/bookings', { params: { touristId }, headers: auth?.token ? { Authorization: `Bearer ${auth.token}` } : {} });
        const ids = (Array.isArray(res.data) ? res.data : []).map(b => String(b.tour?._id || b.tour || ''));
        setBookedIds(ids.filter(Boolean));
      } catch (err) {
        console.warn('loadMyBookings provider profile', err?.response?.data || err?.message);
      }
    }
    loadMyBookings();
  }, [touristId, auth?.token]);

  const openTour = (tour) => {
    if (!tour) return;
    setSelectedTour(tour);
    setShowModal(true);
    setBookingModal(false);
  };

  const openBooking = () => {
    setBookingModal(true);
  };

  const createBooking = async () => {
    if (!selectedTour) return;
    if (!auth?.token) { Alert.alert('Login required', 'Please log in to book tours.'); return navigation.navigate('Auth'); }
    const tid = String(selectedTour._id ?? selectedTour.id ?? '');
    if (tid && bookedIds.includes(tid)) {
      Alert.alert('Already booked', 'You already have a booking for this tour.');
      return;
    }
    const touristName = auth?.user?.name || auth?.user?.email || '';
    const touristPhone = auth?.user?.phone || '';
    if (!touristName || !touristPhone) {
      Alert.alert('Profile needed', 'Please add your name and phone in profile before booking.');
      return;
    }
    setSubmitting(true);
    try {
      const payload = {
        tour: selectedTour._id ?? selectedTour.id,
        touristName,
        touristPhone,
        seatsBooked: 1,
        passengers: [{ name: touristName, phone: touristPhone, sex: auth?.user?.sex || 'unknown' }],
        note: '',
        amount: selectedTour.price || 0,
        bookingDate: new Date().toISOString(),
        paymentRef: ''
      };
      await api.post('/bookings', payload, { headers: auth?.token ? { Authorization: `Bearer ${auth.token}` } : {} });
      Alert.alert('Booked', 'Your booking request was sent.');
      if (tid) setBookedIds(prev => prev.includes(tid) ? prev : [...prev, tid]);
      setShowModal(false);
      navigation.navigate('Bookings');
    } catch (err) {
      console.warn('createBooking provider profile', err?.response?.data || err?.message || err);
      Alert.alert('Error', err?.response?.data?.error || err?.message || 'Failed to book');
    } finally {
      setSubmitting(false);
    }
  };

  const renderItem = ({ item }) => {
    const dateStr = item.__scheduleDate ? item.__scheduleDate.toLocaleDateString() : '—';
    const timeStr = item.scheduleTime || (item.__scheduleDate ? item.__scheduleDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '');
    const occupied = item.seatsBooked ?? item.bookedSeats ?? item.seatsTaken ?? 0;
    const totalSeats = item.seatsAvailable ?? item.capacity ?? item.seats ?? item.totalSeats ?? 0;
    return (
      <Pressable style={styles.card} onPress={() => openTour(item)}>
        <View style={styles.imageWrap}>
          {item?.image ? (
            <Image source={{ uri: item.image }} style={styles.thumb} resizeMode="cover" />
          ) : (
            <View style={[styles.thumb, styles.thumbPlaceholder]}>
              <MaterialCommunityIcons name="image-off-outline" size={20} color="#9FB0C8" />
            </View>
          )}
        </View>

        <View style={styles.info}>
          <Text style={styles.title} numberOfLines={2}>{item.title || "Untitled tour"}</Text>

          <View style={[styles.metaRow, { alignItems: 'center' }]}> 
            <View style={{ flex: 0.7, flexDirection: 'row', alignItems: 'center' }}>
              <MaterialCommunityIcons name="map-marker" size={14} color="#9FB0C8" style={{ marginRight: 6 }} />
              <Text style={[styles.meta, { marginRight: 8 }]} numberOfLines={1}>{item.location || "Location unknown"}</Text>
            </View>
            <View style={{ flex: 0.3, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end' }}>
              <Text style={[styles.meta, { color: '#06B6D4' }]} numberOfLines={1}>{provider?.name || item.providerName || 'Provider'}</Text>
            </View>
          </View>

          <View style={styles.rowBetween}>
            <View style={{ flex: 0.7, flexDirection: 'row', alignItems: 'center' }}>
              <MaterialCommunityIcons name="calendar" size={14} color="#9FB0C8" style={{ marginRight: 6 }} />
              <Text style={styles.meta}>{dateStr}{timeStr ? ` • ${timeStr}` : ''}</Text>
            </View>
            <View style={{ flex: 0.3, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end' }}>
              <MaterialCommunityIcons name="cash" size={14} color="#34D399" style={{ marginRight: 4 }} />
              <Text style={styles.price}>${item.price ?? 0}</Text>
            </View>
          </View>

          <View style={styles.rowBetween}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <MaterialCommunityIcons name="account-multiple" size={14} color="#9FB0C8" style={{ marginRight: 6 }} />
              <Text style={styles.meta}>Seats {occupied}/{totalSeats}</Text>
            </View>
          </View>
        </View>
      </Pressable>
    );
  };

  const details = selectedTour;
  const dateStr = details?.__scheduleDate ? details.__scheduleDate.toLocaleDateString() : (details?.scheduleDate ? new Date(details.scheduleDate).toLocaleDateString() : '—');
  const timeStr = details?.scheduleTime || (details?.__scheduleDate ? details.__scheduleDate.toLocaleTimeString([], { hour:'2-digit', minute:'2-digit' }) : '');

  return (
    <TouristBase
      title={provider?.name || 'Provider'}
      showBack
      onBack={() => navigation.goBack()}
      right={(
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <TouchableOpacity onPress={loadTours} style={{ padding: 8 }}>
            <MaterialCommunityIcons name="refresh" size={20} color="#0B6FFD" />
          </TouchableOpacity>
        </View>
      )}
    >
      <View style={styles.profileHeader}>
        {providerImage ? (
          <Image source={{ uri: providerImage }} style={styles.avatar} />
        ) : (
          <View style={[styles.avatar, { backgroundColor: '#F3F4F6', alignItems: 'center', justifyContent: 'center' }]}>
            <Text style={{ color: '#6B7280' }}>{(provider?.name || '?').slice(0,1).toUpperCase()}</Text>
          </View>
        )}
        <Text style={styles.name}>{provider?.name || '—'}</Text>
        <Text style={styles.bio}>{provider?.bio || ''}</Text>

        <TouchableOpacity
          style={styles.chatBtn}
          onPress={async () => {
            if (!providerId) return;
            await AsyncStorage.setItem('pendingChatWith', String(providerId));
            navigation.navigate('Home', { screen: 'TouristChats' });
          }}
        >
          <MaterialCommunityIcons name="chat" size={16} color="#fff" />
          <Text style={styles.chatBtnText}>Chat</Text>
        </TouchableOpacity>
      </View>

      {loading ? <ActivityIndicator color="#4F46E5" /> : (
        <FlatList
          data={tours}
          keyExtractor={t=>String(t._id ?? t.id)}
          renderItem={renderItem}
          contentContainerStyle={{ paddingHorizontal: 12, paddingBottom: 32 }}
          ItemSeparatorComponent={() => <View style={{ height: 10 }} />}
          ListEmptyComponent={<Text style={{ color: '#9FB0C8', textAlign: 'center', marginTop: 24 }}>No tours from this provider</Text>}
        />
      )}

      <Modal visible={showModal} animationType="slide" transparent>
        <View style={styles.modalWrap}>
          <View style={styles.modalCard}>
            <ScrollView>
              <Text style={styles.modalTitle}>{details?.title || 'Tour details'}</Text>
              {details?.image ? (
                <Image source={{ uri: details.image }} style={styles.modalImage} />
              ) : null}

              <View style={styles.detailsRow}>
                <View style={styles.detailsCol}><Text style={styles.detailLabel}>Location</Text><Text style={styles.detailValue}>{details?.location || '—'}</Text></View>
                <View style={styles.detailsCol}><Text style={styles.detailLabel}>Provider</Text><Text style={styles.detailValue}>{provider?.name || details?.providerName || '—'}</Text></View>
              </View>

              <View style={styles.detailsRow}>
                <View style={styles.detailsCol}><Text style={styles.detailLabel}>Date</Text><Text style={styles.detailValue}>{dateStr}</Text></View>
                <View style={styles.detailsCol}><Text style={styles.detailLabel}>Time</Text><Text style={styles.detailValue}>{timeStr || '—'}</Text></View>
              </View>

              <View style={styles.detailsRow}>
                <View style={styles.detailsCol}><Text style={styles.detailLabel}>Price</Text><Text style={styles.detailValue}>${details?.price ?? 0}</Text></View>
                <View style={styles.detailsCol}><Text style={styles.detailLabel}>Seats</Text><Text style={styles.detailValue}>{(details?.seatsBooked ?? details?.bookedSeats ?? details?.seatsTaken ?? 0)}/{details?.seatsAvailable ?? details?.seats ?? details?.capacity ?? '—'}</Text></View>
              </View>

              <View style={styles.detailsRow}>
                <View style={styles.detailsCol}><Text style={styles.detailLabel}>Duration</Text><Text style={styles.detailValue}>{details?.duration ?? details?.durationText ?? '—'}</Text></View>
                <View style={styles.detailsCol}><Text style={styles.detailLabel}>Capacity</Text><Text style={styles.detailValue}>{details?.seatsAvailable ?? details?.seats ?? details?.capacity ?? '—'}</Text></View>
              </View>

              <View style={{ marginTop: 8 }}>
                <Text style={styles.detailLabel}>Description</Text>
                <Text style={[styles.detailValue, { marginTop: 4 }]}>{details?.description || '—'}</Text>
              </View>

              <View style={{ flexDirection: 'row', justifyContent: 'center', marginTop: 12, gap: 12 }}>
                <View style={{ flex: 0.3 }}>
                  <Button title="Close" onPress={() => setShowModal(false)} />
                </View>
                {details && details.__scheduleDate && new Date(details.__scheduleDate).getTime() < Date.now() ? (
                  <View style={{ flex: 0.4 }}>
                    <Button title="View Reviews" onPress={async () => {
                      try {
                        setReviewsLoading(true);
                        setReviewsModalVisible(true);
                        const res = await api.get('/reviews', { params: { tourId: details._id || details.id } });
                        const list = Array.isArray(res.data?.reviews) ? res.data.reviews : (res.data?.reviews || []);
                        setReviewsList(list);
                      } catch (e) {
                        console.warn('load reviews', e?.response?.data || e?.message || e);
                        setReviewsList([]);
                      } finally { setReviewsLoading(false); }
                    }} />
                  </View>
                ) : (
                  <View style={{ flex: 0.4 }}>
                    <Button title="Book" onPress={openBooking} />
                  </View>
                )}
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>

      <Modal visible={bookingModal} animationType="slide" transparent>
        <View style={styles.modalWrap}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Book this tour</Text>
            <Text style={styles.detailValue}>Tour: {details?.title}</Text>
            <Text style={[styles.detailValue, { marginTop: 6 }]}>Provider: {provider?.name || '—'}</Text>
            <Text style={[styles.detailValue, { marginTop: 6 }]}>Price: ${details?.price ?? 0}</Text>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 12 }}>
              <Button title="Cancel" onPress={() => setBookingModal(false)} />
              <Button title={submitting ? 'Booking...' : 'Confirm'} onPress={createBooking} disabled={submitting} />
            </View>
          </View>
        </View>
      </Modal>
      {/* Reviews modal */}
      <Modal visible={reviewsModalVisible} animationType="slide" transparent>
        <View style={styles.modalWrap}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Reviews</Text>
            {reviewsLoading ? <ActivityIndicator /> : (
              <ScrollView>
                {Array.isArray(reviewsList) && reviewsList.length ? reviewsList.map(rv => (
                  <View key={rv._id || rv.id} style={{ marginBottom: 10, padding: 8, borderWidth: 1, borderColor: '#E5E7EB', borderRadius: 8 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      {rv.from?.profilePicture ? <Image source={{ uri: rv.from.profilePicture }} style={{ width: 36, height: 36, borderRadius: 18 }} /> : <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: '#F3F4F6', alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: '#6B7280' }}>{(rv.from?.name || '?').slice(0,1).toUpperCase()}</Text></View>}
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
  avatar: { width: 72, height: 72, borderRadius: 36, overflow: 'hidden', borderWidth: 2, borderColor: '#0B6FFD', backgroundColor: '#FFFFFF' },
  profileHeader: { alignItems: 'center', justifyContent: 'center', padding: 16 },
  name: { color: '#111827', fontSize: 18, fontWeight: '800', marginTop: 8 },
  bio: { color: '#6B7280', marginTop: 6, textAlign: 'center' },
  chatBtn: { marginTop: 12, flexDirection: 'row', alignItems: 'center', backgroundColor: '#0B6FFD', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999 },
  chatBtnText: { color: '#fff', fontWeight: '700', marginLeft: 6 },

  card: { flexDirection: 'row', backgroundColor: '#FFFFFF', padding: 12, borderRadius: 12, borderWidth: 1, borderColor: '#E5E7EB' },
  imageWrap: { width: 96, marginRight: 12 },
  thumb: { width: 96, height: 96, borderRadius: 10, backgroundColor: '#0b1220' },
  thumbPlaceholder: { alignItems: 'center', justifyContent: 'center' },
  info: { flex: 1, gap: 4 },
  title: { color: '#111827', fontWeight: '800', fontSize: 14 },
  metaRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 },
  meta: { color: '#6B7280', fontSize: 12 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 },
  price: { color: '#34D399', fontWeight: '800' },

  modalWrap: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center', padding: 12 },
  modalCard: { backgroundColor: '#FFFFFF', padding: 16, borderRadius: 12, width: '100%', maxHeight: '90%' },
  modalTitle: { color: '#111827', fontSize: 18, fontWeight: '800', marginBottom: 8 },
  modalImage: { width: '100%', height: 180, borderRadius: 10, marginBottom: 12, backgroundColor: '#F3F4F6' },
  detailsRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 },
  detailsCol: { flex: 1, marginRight: 10 },
  detailLabel: { color: '#6B7280', fontSize: 12 },
  detailValue: { color: '#111827', fontWeight: '700', marginTop: 2 },
});
