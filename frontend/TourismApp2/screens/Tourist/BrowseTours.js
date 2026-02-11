import React, { useEffect, useState, useContext } from "react";
import {
  View, Text, FlatList, Pressable, Image, Modal, TextInput, Button,
  ActivityIndicator, StyleSheet, Alert, ScrollView
} from "react-native";
import { Picker } from "@react-native-picker/picker";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Platform } from "react-native";
import TouristBase from "./TouristBase";
import api from "../../api/client";
import { AuthContext } from "../../context/AuthContext";
import { useNavigation, useRoute } from "@react-navigation/native";
import { useTheme } from "../../context/ThemeContext";

export default function BrowseTours() {
  const { auth } = useContext(AuthContext);
  const navigation = useNavigation();
  const route = useRoute();
  const { colors } = useTheme();
  const styles = createStyles(colors);
  const [tours, setTours] = useState([]);
  const [loading, setLoading] = useState(true);
  const [bookedIds, setBookedIds] = useState([]); // tour ids already booked by this tourist
  const [myBookings, setMyBookings] = useState([]);

  const [selectedTour, setSelectedTour] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [reviewsModalVisible, setReviewsModalVisible] = useState(false);
  const [reviewsLoading, setReviewsLoading] = useState(false);
  const [reviewsList, setReviewsList] = useState([]);
  const [writeReviewVisible, setWriteReviewVisible] = useState(false);
  const [writeReviewRating, setWriteReviewRating] = useState(5);
  const [writeReviewText, setWriteReviewText] = useState('');
  const [writeReviewIntention, setWriteReviewIntention] = useState('recommend');
  const [writeReviewBookingId, setWriteReviewBookingId] = useState(null);
  const [showBookingForm, setShowBookingForm] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  // replaced nationalId field with dynamic price (computed below)
  const [nationalId, setNationalId] = useState("");
  const [maleCount, setMaleCount] = useState(1);
  const [femaleCount, setFemaleCount] = useState(0);
  const [note, setNote] = useState("");
  const [isMulti, setIsMulti] = useState(false);
  const [includeSelf, setIncludeSelf] = useState(true);
  const [passengers, setPassengers] = useState([]); // { name, phone, sex }
  const [pName, setPName] = useState("");
  const [pPhone, setPPhone] = useState("");
  const [pSex, setPSex] = useState("male");
  const [submitting, setSubmitting] = useState(false);

  const touristId = auth?.user?.id || auth?.user?._id;

  async function load() {
    setLoading(true);
    try {
      const res = await api.get("/tours");
      let list = Array.isArray(res.data) ? res.data : [];
      const base = api.defaults?.baseURL || '';
      const now = Date.now();
      list = list.map(t => {
        const sd = t.scheduleDate ? new Date(t.scheduleDate) : (t._id ? new Date(parseInt((t._id || "").substring(0,8),16)*1000) : new Date());
        let img = t.image || (t.images && t.images[0]) || null;
        if (img && typeof img === 'string' && !img.startsWith('http') && !img.startsWith('file') && !img.startsWith('content')) {
          img = `${base}${img.startsWith('/') ? '' : '/'}${img}`;
        }
        // normalize provider avatar/name fields if present on tour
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

        return { ...t, image: img, __scheduleDate: sd, provider: providerNormalized };
      });
      // sort newest-first (descending) by parsed schedule date
      list.sort((a, b) => b.__scheduleDate - a.__scheduleDate);
      setTours(list);
    } catch (err) {
      console.warn("BrowseTours load error", err);
      Alert.alert("Error", "Could not load tours");
      setTours([]);
    } finally { setLoading(false); }
  }

  useEffect(() => { load(); }, []);

  useEffect(() => {
    const openId = route?.params?.openTourId;
    if (!openId || !tours?.length) return;
    const found = tours.find(t => String(t._id || t.id) === String(openId));
    if (found) {
      setSelectedTour(found);
      setShowModal(true);
      navigation.setParams({ openTourId: undefined });
    }
  }, [route?.params?.openTourId, tours]);

  

  useEffect(() => {
    async function loadMyBookings() {
      if (!touristId) return;
      try {
        const res = await api.get('/bookings', { params: { touristId }, headers: auth?.token ? { Authorization: `Bearer ${auth.token}` } : {} });
        const bookingsArr = Array.isArray(res.data) ? res.data : [];
        const ids = bookingsArr.map(b => String(b.tour?._id || b.tour || ''));
        setBookedIds(ids.filter(Boolean));
        setMyBookings(bookingsArr);
      } catch (err) {
        console.warn('loadMyBookings failed', err?.response?.data || err?.message);
      }
    }
    loadMyBookings();
  }, [touristId, auth?.token]);

  const openRequest = (tour) => {
    // Always open the tour modal; booking detection happens in the modal's Book/Review actions
    setSelectedTour(tour);
    setShowBookingForm(false);
    setName(auth?.user?.name || auth?.user?.email || "");
    setPhone(auth?.user?.phone || "");
    setNationalId(auth?.user?.nationalId || "");
    setMaleCount(1);
    setFemaleCount(0);
    setNote("");
    setIsMulti(false);
    setIncludeSelf(true);
    setPassengers([]);
    setPName("");
    setPPhone("");
    setPSex(auth?.user?.sex || auth?.user?.gender || "male");
    setShowModal(true);
  };

  // when user presses provider name/icon
  const onProviderPress = (prov) => {
    if (!prov) return;
    navigation.navigate('ProviderProfile', { provider: prov });
  };

  // full submit from booking form (if profile missing or user fills details)
  const submitRequest = async () => {
    if (!selectedTour) return;
    if (!name || !phone) { Alert.alert('Validation', 'Please provide your name and phone'); return; }
    setSubmitting(true);
    try {
      const seatCount = isMulti ? passengers.length + (includeSelf ? 1 : 0) : (includeSelf ? 1 : 0);
      if (seatCount < 1) { Alert.alert('Validation', 'Add at least one passenger'); return; }
      const composedNote = note?.trim() ? note.trim() : '';
      const payload = {
        tour: selectedTour._id ?? selectedTour.id,
        touristName: name,
        touristPhone: phone,
        seatsBooked: seatCount,
        passengers: [ ...(includeSelf ? [{ name, phone, sex: pSex || 'unknown' }] : []), ...(isMulti ? passengers : []) ],
        note: composedNote,
        amount: (selectedTour.price || 0) * seatCount,
        bookingDate: new Date().toISOString(),
        paymentRef: ''
      };
        const tid = String(selectedTour._id ?? selectedTour.id ?? '');
      await api.post('/bookings', payload, { headers: auth?.token ? { Authorization: `Bearer ${auth.token}` } : {} });
      if (tid) setBookedIds(prev => prev.includes(tid) ? prev : [...prev, tid]);
      setShowModal(false);
      Alert.alert('Request sent', 'Your booking request has been created. Check My Bookings.');
      navigation.navigate('Bookings');
    } catch (err) {
      console.warn('Submit booking error', err?.response?.data || err?.message || err);
      Alert.alert('Error', err?.response?.data?.error || err?.message || 'Failed to submit request');
    } finally { setSubmitting(false); }
  };

  // Quick booking: create booking using authenticated user's profile without extra form
  const quickBook = async () => {
    if (!selectedTour) return;
    // require at least a name and phone in user profile
    const touristName = auth?.user?.name || name;
    const touristPhone = auth?.user?.phone || phone;
    if (!touristName || !touristPhone) {
      // fallback to showing the booking form if profile missing
      Alert.alert('Profile needed', 'Please complete your profile (name and phone) to make a booking.');
      return;
    }
    // offer quick seat choices (1 or 2) and fallback to full form for Other
    Alert.alert(
      'Choose seats',
      `How many seats for "${selectedTour.title || 'this tour'}"?`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: '1', onPress: () => createBooking(1) },
        { text: '2', onPress: () => createBooking(2) },
        { text: 'Other', onPress: () => setShowBookingForm(true) }
      ]
    );
  };

  async function createBooking(seatsCount) {
    if (!selectedTour) return;
    const tid = String(selectedTour._id ?? selectedTour.id ?? '');
    if (tid && bookedIds.includes(tid)) { Alert.alert('Already booked', 'You already have a booking for this tour.'); return; }
    const touristName = auth?.user?.name || name;
    const touristPhone = auth?.user?.phone || phone;
    setSubmitting(true);
    try {
      const payload = {
        tour: selectedTour._id ?? selectedTour.id,
        touristName,
        touristPhone,
        seatsBooked: Number(seatsCount) || 1,
        passengers: [],
        note: '',
        amount: (selectedTour.price || 0) * (Number(seatsCount) || 1),
        bookingDate: new Date().toISOString(),
        paymentRef: ''
      };
      await api.post('/bookings', payload, { headers: auth?.token ? { Authorization: `Bearer ${auth.token}` } : {} });
      if (tid) setBookedIds(prev => prev.includes(tid) ? prev : [...prev, tid]);
      setShowModal(false);
      Alert.alert('Request sent', 'Your booking request has been created. Check My Bookings.');
      navigation.navigate('Bookings');
    } catch (err) {
      console.warn('createBooking error', err?.response?.data || err?.message || err);
      Alert.alert('Error', err?.response?.data?.error || err?.message || 'Failed to create booking');
    } finally {
      setSubmitting(false);
    }
  }

  const renderItem = ({ item }) => {
    const dateStr = item.__scheduleDate ? item.__scheduleDate.toLocaleDateString() : '—';
    const timeStr = item.scheduleTime || (item.__scheduleDate ? item.__scheduleDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '');
    const occupied = item.seatsBooked ?? item.bookedSeats ?? item.seatsTaken ?? 0;
    const totalSeats = item.seatsAvailable ?? item.capacity ?? item.seats ?? item.totalSeats ?? 0;
    return (
      <View style={styles.cardWrapper}>
        <Pressable style={styles.card} onPress={() => openRequest(item)}>
          <View style={styles.imageWrap}>
            {item?.image ? (
              <Image source={{ uri: item.image }} style={styles.thumb} resizeMode="cover" />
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
                <Text style={[styles.meta, { marginRight: 8 }]} numberOfLines={1}>{item.location || "Location unknown"}</Text>
              </View>

              <Pressable onPress={() => onProviderPress(item.provider || item.providerName ? (item.provider || { name: item.providerName, profileImage: item.providerImage }) : null)} style={{ flex: 0.4, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end' }}>
                {item.provider?.avatarUrl ? (
                  <Image source={{ uri: item.provider.avatarUrl }} style={styles.providerIcon} />
                ) : item.provider?.profileImage ? (
                  <Image source={{ uri: item.provider.profileImage }} style={styles.providerIcon} />
                ) : (
                  <View style={[styles.providerIcon, { backgroundColor: colors.glass, alignItems: 'center', justifyContent: 'center' }]}>
                    <Text style={{ color: colors.muted, fontSize: 12 }}>{(item.provider?.name || item.providerName || '?').slice(0,1).toUpperCase()}</Text>
                  </View>
                )}
                <Text style={[styles.meta, { marginLeft: 8, color: colors.accent }]} numberOfLines={1}>{item.provider?.name || item.providerName || 'Provider'}</Text>
              </Pressable>
            </View>

            <View style={styles.rowBetween}>
              <View style={{ flex: 0.7, flexDirection: 'row', alignItems: 'center' }}>
                <MaterialCommunityIcons name="calendar" size={14} color={colors.muted} style={{ marginRight: 6 }} />
                <Text style={styles.meta}>{dateStr}{timeStr ? ` • ${timeStr}` : ''}</Text>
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
        </Pressable>
      </View>
    );
  };

  return (
    <TouristBase title="Browse Tours">
      {loading ? <ActivityIndicator size="large" color={colors.primary} /> : (
        <>
          <FlatList
            data={Array.isArray(tours) ? tours : []}
            keyExtractor={(t, i) => String(t._id ?? t.id ?? i)}
            renderItem={renderItem}
            numColumns={1}
            contentContainerStyle={{ paddingVertical: 12, paddingBottom: 32 }}
            ItemSeparatorComponent={() => <View style={{ height: 10 }} />}
          />

          <Modal visible={showModal} animationType="slide" transparent>
            <View style={styles.modalWrap}>
              <View style={styles.modal}>
                <ScrollView>
                  {/* Details view */}
                  {!showBookingForm ? (
                    <>
                      <Text style={styles.modalTitle}>{selectedTour?.title || "Tour details"}</Text>
                      {selectedTour?.image ? (
                        <Image source={{ uri: selectedTour.image }} style={styles.modalImage} />
                      ) : null}

                      <View style={{ marginTop: 8 }}>
                        {/* Two-column rows for key fields */}
                        <View style={styles.detailsRow}>
                          <View style={styles.detailsCol}><Text style={styles.detailLabel}>Location</Text><Text style={styles.detailValue}>{selectedTour?.location || '—'}</Text></View>
                          <View style={styles.detailsCol}><Text style={styles.detailLabel}>Provider</Text><Text style={styles.detailValue}>{selectedTour?.provider?.name || selectedTour?.providerName || '—'}</Text></View>
                        </View>

                        <View style={styles.detailsRow}>
                          <View style={styles.detailsCol}><Text style={styles.detailLabel}>Date</Text><Text style={styles.detailValue}>{selectedTour?.scheduleDate ? new Date(selectedTour.scheduleDate).toLocaleDateString() : (selectedTour?.__scheduleDate ? selectedTour.__scheduleDate.toLocaleDateString() : '—')}</Text></View>
                          <View style={styles.detailsCol}><Text style={styles.detailLabel}>Time</Text><Text style={styles.detailValue}>{selectedTour?.scheduleTime || (selectedTour?.__scheduleDate ? selectedTour.__scheduleDate.toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'}) : '—')}</Text></View>
                        </View>

                        <View style={styles.detailsRow}>
                          <View style={styles.detailsCol}><Text style={styles.detailLabel}>Price</Text><Text style={styles.detailValue}>${selectedTour?.price ?? 0}</Text></View>
                          <View style={styles.detailsCol}><Text style={styles.detailLabel}>Seats</Text><Text style={styles.detailValue}>{(selectedTour?.seatsBooked ?? selectedTour?.bookedSeats ?? selectedTour?.seatsTaken ?? 0)}/{selectedTour?.seatsAvailable ?? selectedTour?.seats ?? selectedTour?.capacity ?? selectedTour?.totalSeats ?? '—'}</Text></View>
                        </View>

                        <View style={styles.detailsRow}>
                          <View style={styles.detailsCol}><Text style={styles.detailLabel}>Duration</Text><Text style={styles.detailValue}>{selectedTour?.duration ?? selectedTour?.durationText ?? '—'}</Text></View>
                          <View style={styles.detailsCol}><Text style={styles.detailLabel}>Capacity</Text><Text style={styles.detailValue}>{selectedTour?.seatsAvailable ?? selectedTour?.seats ?? selectedTour?.capacity ?? '—'}</Text></View>
                        </View>

                        <View style={{ marginTop: 8 }}>
                          <Text style={styles.detailLabel}>Description</Text>
                          <Text style={[styles.detailValue, { marginTop: 4 }]}>{selectedTour?.description || '—'}</Text>
                        </View>
                        
                      </View>

                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 12, gap: 8 }}>
                        <Button title="Cancel" onPress={() => { setShowModal(false); }} />
                        <View style={{ flex: 1, marginLeft: 8 }}>
                          {(() => {
                            const closed = selectedTour && selectedTour.__scheduleDate && new Date(selectedTour.__scheduleDate).getTime() < Date.now();
                            const tid = selectedTour?._id || selectedTour?.id;
                            const myBooking = myBookings.find(b => String((b.tour && (b.tour._id || b.tour)) || b.tour) === String(tid));
                            if (closed) {
                              if (myBooking) {
                                return (
                                  <Button title={myBooking.reviewed ? "Reviewed" : "Review"} onPress={() => {
                                    if (!auth?.token) { Alert.alert('Login required', 'Please log in to review'); return navigation.navigate('Auth'); }
                                    if (!myBooking) return Alert.alert('No booking', 'You must have a booking to leave a review');
                                    if (myBooking.reviewed) return Alert.alert('Reviewed', 'You have already reviewed this booking');
                                    setWriteReviewBookingId(myBooking._id || myBooking.id);
                                    setWriteReviewRating(5);
                                    setWriteReviewText('');
                                    setWriteReviewIntention('recommend');
                                    setWriteReviewVisible(true);
                                  }} />
                                );
                              }
                              return (
                                <Button title="View Reviews" onPress={async () => {
                                  try {
                                    setReviewsLoading(true);
                                    setReviewsModalVisible(true);
                                    const res = await api.get('/reviews', { params: { tourId: tid } });
                                    setReviewsList(Array.isArray(res.data?.reviews) ? res.data.reviews : (res.data?.reviews || []));
                                  } catch (e) { console.warn('load reviews', e?.response?.data || e?.message || e); setReviewsList([]); } finally { setReviewsLoading(false); }
                                }} />
                              );
                            }
                            // not closed: show Book button but prevent double-book
                            return (
                              <Button title="Book" onPress={() => {
                                const tid2 = selectedTour?._id || selectedTour?.id;
                                if (tid2 && bookedIds.includes(String(tid2))) { Alert.alert('Already booked', 'You already have a booking for this tour.'); return; }
                                setShowBookingForm(true);
                              }} />
                            );
                          })()}
                        </View>
                      </View>
                    </>
                  ) : (
                    /* Booking form (existing) */
                    <>
                      <Text style={styles.modalTitle}>{selectedTour?.title || "Request booking"}</Text>
                      <Text style={styles.modalSub}>Provider: {selectedTour?.provider?.name || "—"}</Text>

                      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                        <Text style={styles.sectionLabel}>Include me</Text>
                        <Pressable onPress={() => setIncludeSelf(v => !v)} style={[styles.toggle, includeSelf && styles.toggleOn]}>
                          <View style={[styles.toggleThumb, includeSelf && styles.toggleThumbOn]} />
                        </Pressable>
                      </View>
                      {includeSelf && (
                        <>
                          <TextInput placeholder="Your name" value={name} onChangeText={setName} style={styles.input} editable={false} />
                          <TextInput placeholder="Phone" value={phone} onChangeText={setPhone} keyboardType="phone-pad" style={styles.input} editable={false} />
                          <TextInput placeholder="Sex" value={pSex} onChangeText={setPSex} style={styles.input} editable={false} />
                        </>
                      )}

                      <View style={{ flexDirection: 'row', alignItems: 'center', marginVertical: 8 }}>
                        <Text style={[styles.sectionLabel, { marginTop: 0, marginBottom: 0, fontWeight: '700', flex: 1 }]}>Book multiple</Text>
                        <Pressable onPress={() => setIsMulti(v => !v)} style={[styles.toggle, isMulti && styles.toggleOn]}>
                          <View style={[styles.toggleThumb, isMulti && styles.toggleThumbOn]} />
                        </Pressable>
                      </View>

                      {isMulti && (
                        <View style={{ marginBottom: 10 }}>
                          <Text style={styles.sectionLabel}>Add traveler</Text>
                          <View style={styles.rowInputs}>
                            <TextInput placeholder="Name" placeholderTextColor={colors.muted} value={pName} onChangeText={setPName} style={[styles.input, styles.halfInput]} />
                            <TextInput placeholder="Number" placeholderTextColor={colors.muted} value={pPhone} onChangeText={setPPhone} keyboardType="phone-pad" style={[styles.input, styles.halfInput]} />
                          </View>
                          <View style={styles.rowInputs}>
                            <View style={[styles.input, styles.halfInput, styles.pickerWrap]}> 
                              <Picker
                                selectedValue={pSex}
                                onValueChange={(v) => setPSex(v)}
                                prompt="Sex"
                                dropdownIconColor={colors.muted}
                                style={{ color: pSex ? colors.text : colors.muted }}
                              >
                                <Picker.Item label="Sex" value="" />
                                <Picker.Item label="Male" value="male" />
                                <Picker.Item label="Female" value="female" />
                              </Picker>
                            </View>
                            <Pressable style={[styles.addBtn]} onPress={() => {
                              if (!pName || !pPhone) { Alert.alert('Validation', 'Enter name and phone'); return; }
                              const next = [...passengers, { name: pName, phone: pPhone, sex: pSex || 'unknown' }];
                              setPassengers(next);
                              setPName(''); setPPhone('');
                            }}>
                              <Text style={styles.addBtnText}>Add seat</Text>
                            </Pressable>
                          </View>

                          {passengers.length > 0 && (
                            <View style={styles.passengerList}>
                              {passengers.map((p, idx) => (
                                <View key={`${p.name}-${idx}`} style={styles.passengerRow}>
                                  <Text style={styles.detailValue}>{idx + 1}. {p.name} ({p.sex})</Text>
                                  <Text style={[styles.detailValue, { color: colors.muted }]}>{p.phone}</Text>
                                </View>
                              ))}
                            </View>
                          )}
                        </View>
                      )}

                      <View style={{ marginBottom: 8 }}>
                        <Text style={styles.sectionLabel}>Total price</Text>
                        <View style={[styles.input, { justifyContent: 'center' }]}> 
                          <Text style={styles.detailValue}>${(isMulti ? passengers.length + (includeSelf ? 1 : 0) : (includeSelf ? 1 : 0)) * (selectedTour?.price || 0)}</Text>
                        </View>
                      </View>

                      <TextInput placeholder="Note (optional)" value={note} onChangeText={setNote} style={[styles.input, { height: 80 }]} multiline />

                      <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 8 }}>
                        <Button title="Cancel" onPress={() => { setShowBookingForm(false); }} />
                        <Button title={submitting ? "Sending..." : "Send request"} onPress={submitRequest} disabled={submitting} />
                      </View>
                    </>
                  )}
                </ScrollView>
              </View>
            </View>
          </Modal>
          {/* Reviews viewer modal */}
          <Modal visible={reviewsModalVisible} animationType="slide" transparent>
            <View style={styles.modalWrap}>
              <View style={styles.modal}>
                <Text style={styles.modalTitle}>Reviews</Text>
                {reviewsLoading ? <ActivityIndicator /> : (
                  <ScrollView>
                    {Array.isArray(reviewsList) && reviewsList.length ? reviewsList.map(rv => (
                      <View key={rv._id || rv.id} style={{ marginBottom: 10, padding: 8, borderWidth: 1, borderColor: colors.border, borderRadius: 8 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                          {rv.from?.profilePicture ? <Image source={{ uri: rv.from.profilePicture }} style={{ width: 36, height: 36, borderRadius: 18 }} /> : <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: colors.glass, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: colors.muted }}>{(rv.from?.name || '?').slice(0,1).toUpperCase()}</Text></View>}
                          <View style={{ flex: 1 }}>
                            <Text style={{ fontWeight: '700', color: colors.text }}>{rv.from?.name || rv.from?.email || 'User'}</Text>
                            <Text style={{ color: colors.muted }}>{rv.intention}</Text>
                          </View>
                          <Text style={{ color: colors.accent, fontWeight: '800' }}>{'★'.repeat(Math.max(0, Math.min(5, rv.rating || 0)))}</Text>
                        </View>
                        {rv.text ? <Text style={{ marginTop: 8, color: colors.text }}>{rv.text}</Text> : null}
                        {(rv.blockchainStatus || rv.txHash) ? (
                          <View style={{ marginTop: 8, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 8 }}>
                            <Text style={{ color: colors.muted, fontSize: 12 }}>On-chain: {rv.blockchainStatus || 'none'}</Text>
                            {rv.txHash ? <Text style={{ color: colors.accent, fontSize: 12, marginTop: 4 }}>{(rv.txHash || '').slice(0,8)}…{(rv.txHash || '').slice(-6)}</Text> : null}
                            {rv.minedAt ? <Text style={{ color: colors.muted, fontSize: 11, marginTop: 4 }}>Mined: {new Date(rv.minedAt).toLocaleString()}</Text> : null}
                          </View>
                        ) : null}
                      </View>
                    )) : <Text style={{ color: colors.muted }}>No reviews yet</Text>}
                  </ScrollView>
                )}
                <View style={{ flexDirection: 'row', justifyContent: 'center', marginTop: 12 }}>
                  <Button title="Close" onPress={() => setReviewsModalVisible(false)} />
                </View>
              </View>
            </View>
          </Modal>

          {/* Write review modal */}
          <Modal visible={writeReviewVisible} animationType="slide" transparent>
            <View style={styles.modalWrap}>
              <View style={styles.modal}>
                <Text style={styles.modalTitle}>Write a review</Text>
                {selectedTour?.image ? <Image source={{ uri: selectedTour.image }} style={{ width: '100%', height: 140, borderRadius: 8, marginBottom: 8 }} /> : null}
                <Text style={[styles.modalSub, { marginBottom: 8 }]}>{selectedTour?.title}</Text>
                <Text style={styles.sectionLabel}>Rating</Text>
                <View style={{ flexDirection: 'row', gap: 8, marginBottom: 8 }}>
                  {[1,2,3,4,5].map(n => (
                    <Pressable key={n} onPress={() => setWriteReviewRating(n)} style={{ padding: 8, backgroundColor: writeReviewRating === n ? colors.accent : colors.glass, borderRadius: 8 }}>
                      <Text style={{ color: writeReviewRating === n ? '#fff' : colors.text }}>{n}★</Text>
                    </Pressable>
                  ))}
                </View>
                <Text style={styles.sectionLabel}>Intention</Text>
                <View style={{ flexDirection: 'row', gap: 8, marginBottom: 8 }}>
                  {['recommend','maybe','not_recommend','repeat'].map(opt => (
                    <Pressable key={opt} onPress={() => setWriteReviewIntention(opt)} style={{ padding: 8, backgroundColor: writeReviewIntention === opt ? colors.accent : colors.glass, borderRadius: 8 }}>
                      <Text style={{ color: writeReviewIntention === opt ? '#fff' : colors.text }}>{opt}</Text>
                    </Pressable>
                  ))}
                </View>
                <TextInput placeholder="Write a comment (optional)" value={writeReviewText} onChangeText={setWriteReviewText} style={[styles.input, { height: 120 }]} multiline />
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 }}>
                  <Button title="Cancel" onPress={() => setWriteReviewVisible(false)} />
                  <Button title="Submit" onPress={async () => {
                    try {
                      if (!writeReviewBookingId) return Alert.alert('Missing booking', 'Booking id not found');
                      const payload = {
                        bookingId: writeReviewBookingId,
                        tourId: selectedTour._id || selectedTour.id,
                        to: selectedTour?.provider?._id || selectedTour?.providerId || selectedTour?.provider,
                        rating: writeReviewRating,
                        text: writeReviewText,
                        intention: writeReviewIntention
                      };
                      await api.post('/reviews', payload, { headers: auth?.token ? { Authorization: `Bearer ${auth.token}` } : {} });
                      Alert.alert('Thanks', 'Your review has been submitted');
                      setWriteReviewVisible(false);
                      setShowModal(false);
                      // refresh booked ids and tours
                      load();
                    } catch (e) {
                      console.warn('submit review', e?.response?.data || e?.message || e);
                      Alert.alert('Submit failed', e?.response?.data?.error || e?.message || 'Failed to submit review');
                    }
                  }} />
                </View>
              </View>
            </View>
          </Modal>
        </>
      )}
    </TouristBase>
  );
}

const createStyles = (colors) => StyleSheet.create({
  counterRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.glass, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 10, justifyContent: 'space-between', borderWidth: 1, borderColor: colors.border },
  counterBtn: { backgroundColor: colors.cardBg, padding: 8, borderRadius: 8, borderWidth: 1, borderColor: colors.border },
  counterVal: { color: colors.text, fontWeight: '800', fontSize: 16 },
  cardWrapper: { paddingHorizontal: 12 },
  card: { backgroundColor: colors.cardBg, borderRadius: 14, overflow: 'hidden', aspectRatio: 1, justifyContent: 'space-between', borderWidth: 1, borderColor: colors.border,
    shadowColor: colors.shadow, shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.12, shadowRadius: 6, elevation: 4 },
  imageWrap: { flex: 0.58 },
  thumb: { width: '100%', height: '100%', backgroundColor: colors.glass },
  thumbPlaceholder: { alignItems: "center", justifyContent: "center" },
  placeholderText: { color: colors.muted, fontSize: 12 },
  providerIcon: { width: 28, height: 28, borderRadius: 14, overflow: 'hidden' },
  info: { flex: 0.42, padding: 12, justifyContent: 'space-between' },
  title: { fontSize: 18, fontWeight: "800", color: colors.text },
  metaRow: { flexDirection: 'row', alignItems: 'center', marginTop: 6 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 10 },
  meta: { color: colors.muted, fontSize: 12, flexShrink: 1 },
  price: { color: colors.success, fontWeight: "800", fontSize: 14 },
  actions: { marginTop: 8, alignItems: "flex-end" },
  actionText: { color: colors.accent, fontWeight: "600" },

  modalWrap: { flex: 1, backgroundColor: "rgba(0,0,0,0.45)", justifyContent: "center", padding: 16 },
  modal: { backgroundColor: colors.cardBg, borderRadius: 10, padding: 12, maxHeight: "90%", borderWidth: 1, borderColor: colors.border },
  modalTitle: { fontSize: 18, fontWeight: "700", marginBottom: 6, color: colors.text },
  modalSub: { color: colors.muted, marginBottom: 10 },
  modalImage: { width: '100%', height: 200, borderRadius: 8, backgroundColor: colors.glass, marginBottom: 10 },
  detailsRow: { flexDirection: 'row', marginBottom: 8 },
  detailsCol: { flex: 1, paddingRight: 8 },
  detailLabel: { color: colors.muted, fontSize: 12 },
  detailValue: { color: colors.text, marginTop: 4 },

  input: { borderWidth: 1, borderColor: colors.border, borderRadius: 8, padding: 10, marginBottom: 8, color: colors.text, backgroundColor: colors.cardBg },
  sectionLabel: { color: colors.muted, marginBottom: 6, marginTop: 8 },
  rowInputs: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  halfInput: { flex: 1 },
  pickerWrap: { padding: 0, justifyContent: 'center' },
  addBtn: { paddingVertical: 12, paddingHorizontal: 16, backgroundColor: colors.accent, borderRadius: 8, justifyContent: 'center', alignItems: 'center', flex: 1 },
  addBtnText: { color: colors.text, fontWeight: '800' },
  passengerList: { marginTop: 8, borderWidth: 1, borderColor: colors.border, borderRadius: 8, padding: 8, backgroundColor: colors.cardBg },
  passengerRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 },
  toggle: { width: 44, height: 26, borderRadius: 13, backgroundColor: colors.border, padding: 4, justifyContent: 'center' },
  toggleOn: { backgroundColor: colors.accent },
  toggleThumb: { width: 18, height: 18, borderRadius: 9, backgroundColor: colors.cardBg, alignSelf: 'flex-start' },
  toggleThumbOn: { alignSelf: 'flex-end' },
});