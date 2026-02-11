import React, { useEffect, useState, useContext } from "react";
import {
  View,
  Text,
  FlatList,
  ActivityIndicator,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  Modal,
  Alert,
  Linking
} from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Platform } from 'react-native';
import TouristBase from "../Tourist/TouristBase";
import api from "../../api/client";
import { AuthContext } from "../../context/AuthContext";
import { useNavigation } from "@react-navigation/native";
import * as Notifications from 'expo-notifications';
import { useTheme } from "../../context/ThemeContext";

function parseDate(val) {
  if (!val) return null;
  const d = new Date(val);
  return isNaN(d.getTime()) ? null : d;
}

// choose the most meaningful date for filtering/sorting:
// 1) bookingDate or createdAt (when the booking was made)
// 2) tour.scheduleDate (when the tour happens, fallback only so filters still work if bookingDate is missing)
// 3) ObjectId timestamp fallback
function getBookingDate(b) {
  const booked = parseDate(b?.bookingDate || b?.date || b?.createdAt);
  if (booked) return booked;

  const schedule = parseDate(b?.tour?.scheduleDate);
  if (schedule) return schedule;

  // fallback: try to decode mongo ObjectId timestamp
  try {
    const id = b?._id || b?.id || "";
    if (id && id.length >= 8) {
      const ts = parseInt(id.substring(0, 8), 16) * 1000;
      const fromId = new Date(ts);
      if (!isNaN(fromId.getTime())) return fromId;
    }
  } catch (e) {}
  return new Date(0);
}

function buildTourStartDate(tour) {
  if (!tour?.scheduleDate) return null;
  const date = new Date(tour.scheduleDate);
  if (isNaN(date.getTime())) return null;
  const timeStr = String(tour.scheduleTime || '').trim();
  if (timeStr) {
    const match = timeStr.match(/^(\d{1,2})(?::(\d{1,2}))?$/);
    if (match) {
      const hours = Number(match[1]);
      const minutes = Number(match[2] || 0);
      if (Number.isFinite(hours) && Number.isFinite(minutes)) {
        date.setHours(hours, minutes, 0, 0);
      }
    }
  }
  return date;
}

function buildCancelPolicyText(tourStart) {
  const hourMs = 60 * 60 * 1000;
  const fullRefundHours = 48;
  const partialRefundHours = 24;
  if (!tourStart) {
    return "Refund policy: 48+ hours → 100% refund, 48–24 hours → 50% refund, <24 hours → 0% refund.";
  }
  const fullRefundBefore = new Date(tourStart.getTime() - fullRefundHours * hourMs);
  const partialRefundBefore = new Date(tourStart.getTime() - partialRefundHours * hourMs);
  const fmt = (d) => d.toLocaleString();
  return `Refund policy:\n• Cancel by ${fmt(fullRefundBefore)} → 100% refund\n• Cancel between ${fmt(fullRefundBefore)} and ${fmt(partialRefundBefore)} → 50% refund\n• Cancel after ${fmt(partialRefundBefore)} → 0% refund`;
}

export default function MyBookings() {
  const { auth } = useContext(AuthContext);
  const navigation = useNavigation();
  const { colors } = useTheme();
  const styles = createStyles(colors);
  const touristId = auth?.user?.id || auth?.user?._id;
  const [list, setList] = useState([]);
  const [filtered, setFiltered] = useState([]);
  const [loading, setLoading] = useState(true);

  const [query, setQuery] = useState("");
  const [dateRange, setDateRange] = useState(null); // 'today' | 'week' | 'month' | 'year' | null

  // modals
  const [payModalVisible, setPayModalVisible] = useState(false);
  const [selectedBooking, setSelectedBooking] = useState(null);
  const [txModalVisible, setTxModalVisible] = useState(false);
  const [txNumber, setTxNumber] = useState("");
  const [notifGranted, setNotifGranted] = useState(false);
  const [pendingBookingId, setPendingBookingId] = useState(null); // set when a notification tap arrives
  const [reviewModalVisible, setReviewModalVisible] = useState(false);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewText, setReviewText] = useState('');
  const [reviewIntention, setReviewIntention] = useState('recommend');
  const [reviewBooking, setReviewBooking] = useState(null);

  async function load() {
    setLoading(true);
    try {
      const res = await api.get("/bookings", {
        params: { touristId },
        headers: auth?.token ? { Authorization: `Bearer ${auth.token}` } : {}
      });
      let bookings = Array.isArray(res.data) ? res.data : [];

      // client-side filter to ensure only owner's bookings (fallback)
      bookings = bookings.filter(b => {
        const t = b.tourist;
        if (!t) return false;
        const tid = (t._id || t.id || t).toString();
        return tid === String(touristId);
      });

      // attach parsed date field for sorting/filtering
      bookings = bookings.map(b => {
        const d = getBookingDate(b);
        return { ...b, __date: d, __dateMs: d?.getTime ? d.getTime() : 0 };
      });

      // sort newest-first
      bookings.sort((a, b) => b.__date - a.__date);

      setList(bookings);
      setFiltered(bookings);
      // if any booking is past schedule and not reviewed show modal for first such booking
      try {
        const now = Date.now();
        const need = bookings.find(b => {
          const sched = b.tour?.scheduleDate ? new Date(b.tour.scheduleDate).getTime() : 0;
          return sched && sched < now && !b.reviewed;
        });
        if (need) {
          setReviewBooking(need);
          setTimeout(() => setReviewModalVisible(true), 600);
        }
      } catch (e) {}
    } catch (err) {
      console.warn("MyBookings load", err?.response?.data || err?.message);
      setList([]);
      setFiltered([]);
    } finally {
      setLoading(false);
    }
  }

  async function submitReview() {
    try {
      if (!reviewBooking) return Alert.alert('No booking', 'No booking selected');
      const payload = {
        bookingId: reviewBooking._id || reviewBooking.id,
        tourId: reviewBooking.tour?._id || reviewBooking.tour?.id || reviewBooking.tour,
        to: reviewBooking.tour?.provider || reviewBooking.tour?.providerId || reviewBooking.tour?.provider || reviewBooking.provider || null,
        rating: reviewRating,
        text: reviewText,
        intention: reviewIntention
      };
      if (!payload.to) return Alert.alert('Missing provider', 'Cannot find provider id for this tour');
      await api.post('/reviews', payload, { headers: auth?.token ? { Authorization: `Bearer ${auth.token}` } : {} });
      Alert.alert('Thanks', 'Your review has been submitted');
      setReviewModalVisible(false);
      // refresh bookings to mark reviewed
      load();
    } catch (e) {
      console.warn('submit review', e?.response?.data || e?.message || e);
      Alert.alert('Submit failed', e?.response?.data?.error || e?.message || 'Failed to submit review');
    }
  }

  useEffect(() => { load(); }, [auth?.user]);

  // configure how notifications are shown when app is foregrounded
  useEffect(() => {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({ shouldShowAlert: true, shouldPlaySound: true, shouldSetBadge: false })
    });

    // request notification permission upfront so scheduling later is clearer
    (async () => {
      try {
        const { status } = await Notifications.getPermissionsAsync();
        let finalStatus = status;
        if (finalStatus !== 'granted') {
          const perm = await Notifications.requestPermissionsAsync();
          finalStatus = perm.status;
        }
        setNotifGranted(finalStatus === 'granted');
        if (finalStatus !== 'granted') {
          console.warn('Notifications permission not granted');
        }
      } catch (e) {
        console.warn('request notification permission failed', e);
      }
    })();

    // open the tx input modal when user taps our reminder notification
    const responseSub = Notifications.addNotificationResponseReceivedListener(res => {
      try {
        const bid = res?.notification?.request?.content?.data?.bookingId;
        if (bid) setPendingBookingId(String(bid));
      } catch (e) { console.warn('notification response parse failed', e); }
    });

    return () => {
      responseSub?.remove && responseSub.remove();
    };
  }, []);

  // create Android notification channel for reminders
  useEffect(() => {
    async function ensureChannel() {
      if (Platform.OS === 'android') {
        try {
          await Notifications.setNotificationChannelAsync('payment-reminders', {
            name: 'Payment Reminders',
            importance: Notifications.AndroidImportance.MAX,
            sound: 'default',
            vibrationPattern: [0, 250, 250, 250]
          });
        } catch (e) { console.warn('create notification channel failed', e); }
      }
    }
    ensureChannel();
  }, []);

  // when a notification tap provided a booking id, open the tx modal for that booking once data is loaded
  useEffect(() => {
    if (!pendingBookingId || !list?.length) return;
    const found = list.find(b => String(b._id || b.id) === String(pendingBookingId));
    if (found) {
      setSelectedBooking(found);
      setTxNumber("");
      setTxModalVisible(true);
      setPendingBookingId(null);
    }
  }, [pendingBookingId, list]);

  // search + date-range filtering
  useEffect(() => {
    let out = [...list];
    const q = (query || "").trim().toLowerCase();
    if (q) {
      out = out.filter(b => {
        const title = (b.tour?.title || "").toLowerCase();
        const providerName =
          (b.tour?.provider?.name) ||
          (b.tour?.providerName) ||
          (b.provider?.name) ||
          (b.providerName) ||
          (String(b.tour?.provider || "") || "");
        const prov = (providerName || "").toString().toLowerCase();
        return title.includes(q) || prov.includes(q);
      });
    }

    if (dateRange) {
      const dayMs = 24 * 3600 * 1000;
      const startOfDay = (ms) => {
        if (!ms) return 0;
        const d = new Date(ms);
        d.setHours(0, 0, 0, 0);
        return d.getTime();
      };
      const todayStart = startOfDay(Date.now());
      const rollingWeekCutoff = todayStart - 6 * dayMs; // include today + previous 6 days
      const startOfMonth = (() => { const d = new Date(); d.setDate(1); d.setHours(0,0,0,0); return d.getTime(); })();
      const startOfYear = (() => { const d = new Date(); d.setMonth(0,1); d.setHours(0,0,0,0); return d.getTime(); })();

      out = out.filter(b => {
        const ms = b.__dateMs || (b.__date?.getTime?.() || 0);
        if (!ms) return false;
        const day = startOfDay(ms);
        if (dateRange === 'today') return day === todayStart;
        if (dateRange === 'week') return day >= rollingWeekCutoff;
        if (dateRange === 'month') return day >= startOfMonth;
        if (dateRange === 'year') return day >= startOfYear;
        return true;
      });
    }

    // ensure descending by date
    out.sort((a, b) => (b.__dateMs || 0) - (a.__dateMs || 0));
    setFiltered(out);
  }, [query, dateRange, list]);

  function onDateRangePress(range) {
    setDateRange(prev => (prev === range ? null : range));
  }

  function openPayModal(booking) {
    setSelectedBooking(booking);
    setPayModalVisible(true);
  }

  function openTxModal(booking) {
    setSelectedBooking(booking);
    setTxNumber("");
    setTxModalVisible(true);
  }

  async function handleCancel(booking) {
    const tourStart = buildTourStartDate(booking?.tour);
    const policyText = buildCancelPolicyText(tourStart);
    Alert.alert("Cancel booking", `Are you sure you want to cancel this booking?\n\n${policyText}`, [
      { text: "No", style: "cancel" },
      {
        text: "Yes",
        onPress: async () => {
          try {
            // attempt delete or cancel endpoint
            const resp = await api.delete(`/bookings/${booking._id || booking.id}`, {
              headers: auth?.token ? { Authorization: `Bearer ${auth.token}` } : {}
            });
            const refund = resp?.data?.refund;
            const percent = refund?.percent;
            const amount = refund?.amount;
            const refundMsg = (percent !== undefined && amount !== undefined)
              ? `Refund: ${percent}% (${amount})`
              : "Refund details will be provided by support.";
            Alert.alert("Cancelled", `Booking cancelled.\n${refundMsg}`);
            load();
          } catch (err) {
            console.warn("cancel booking", err?.response?.data || err?.message);
            Alert.alert("Error", err?.response?.data?.error || "Cancel failed");
          }
        },
        style: "destructive"
      }
    ]);
  }

  function handlePayOption(option) {
    // compose USSD-style string and open the phone dialer
    setPayModalVisible(false);
    const booking = selectedBooking;
    if (!booking) {
      Alert.alert('Error', 'No booking selected');
      return;
    }

    const tour = booking.tour || {};
    const provider = tour.provider || booking.provider || {};

    // recursive extractor: search object/arrays for a 9-digit sequence starting with 6
    function findPhoneIn(value, depth = 0) {
      if (!value || depth > 4) return null;
      if (typeof value === 'string') {
        const m = value.match(/6\d{8}/g);
        if (m && m.length) return m[m.length - 1];
        const digits = value.replace(/\D/g, '');
        const last9 = digits.slice(-9);
        if (last9 && last9.length === 9 && last9.startsWith('6')) return last9;
        return null;
      }
      if (typeof value === 'number') {
        const s = String(value);
        const m = s.match(/6\d{8}/g);
        if (m && m.length) return m[m.length - 1];
        const last9 = s.slice(-9);
        if (last9 && last9.length === 9 && last9.startsWith('6')) return last9;
        return null;
      }
      if (Array.isArray(value)) {
        for (let i = value.length - 1; i >= 0; i--) {
          const res = findPhoneIn(value[i], depth + 1);
          if (res) return res;
        }
        return null;
      }
      if (typeof value === 'object') {
        // search keys in reverse to prefer recent values
        const keys = Object.keys(value).reverse();
        for (const k of keys) {
          try {
            const res = findPhoneIn(value[k], depth + 1);
            if (res) return res;
          } catch (e) {}
        }
        return null;
      }
      return null;
    }

    // prefer explicit providerInfo fields when present
    let providerNumber = '';
    try {
      const info = provider && provider.providerInfo ? provider.providerInfo : (provider && provider.providerInfo === undefined ? provider : null);
      if (option === 'evc-plus') {
        providerNumber = (info && (info.hormuud || info.hormud || info.hormuudNumber)) || provider.hormuud || provider.phone || '';
      } else if (option === 'jeeb') {
        providerNumber = (info && (info.somnet || info.somnetNumber)) || provider.somnet || provider.phone || '';
      } else if (option === 'e-dahab' || option === 'e-dahab' || option === 'edahab') {
        providerNumber = (info && (info.somtel || info.somtelNumber)) || provider.somtel || provider.phone || '';
      }
    } catch (e) { providerNumber = ''; }

    // fallback: attempt generic extraction from provider or booking
    if (!providerNumber) providerNumber = findPhoneIn(provider) || findPhoneIn(booking) || '';

    if (!providerNumber) {
      // debug: show provider object preview to help troubleshooting
      const preview = JSON.stringify(provider, Object.keys(provider).slice(0, 10), 2);
      Alert.alert('Phone not found', `Could not extract provider phone. Provider preview:\n${preview}`);
      return;
    }

    const priceVal = Math.round(Number(tour.price ?? booking.amount ?? booking.price ?? 0) || 0);
    const opt = String(option || '').toLowerCase();
    let ussd = '';
    if (opt === 'evc-plus') {
      ussd = `*712*${providerNumber}*${priceVal}#`;
    } else if (opt === 'jeeb') {
      ussd = `*812*${providerNumber}*${priceVal}#`;
    } else if (opt === 'e-dahab' || opt === 'edahab') {
      ussd = `*110*${providerNumber}*${priceVal}#`;
    } else {
      ussd = `*712*${providerNumber}*${priceVal}#`;
    }
    const encoded = encodeURIComponent(ussd);
    const url = `tel:${encoded}`;
    Linking.canOpenURL(url).then(async supported => {
      if (supported) {
        try {
          await Linking.openURL(url);
        } catch (e) {
          Alert.alert('Error', 'Could not open dialer');
        }
      } else Alert.alert('Error', 'Dialer not supported on this device');

      // schedule a local notification 10 seconds from now reminding the user
      try {
        const { status } = await Notifications.getPermissionsAsync();
        let finalStatus = status;
        if (finalStatus !== 'granted') {
          const perm = await Notifications.requestPermissionsAsync();
          finalStatus = perm.status;
        }
        if (finalStatus === 'granted' || notifGranted) {
          const providerName = provider?.name || providerName || 'Provider';
          const title = 'Payment reminder';
          const body = `Reminder: pay ${priceVal} to ${providerName} (${providerNumber}) via ${option}. Tap to submit the payment number.`;
          const content = {
            title,
            body,
            sound: 'default',
            data: { bookingId: booking._id || booking.id }
          };
          if (Platform.OS === 'android') content.android = { channelId: 'payment-reminders', sound: 'default' };

          try {
            // Android EAS builds require explicit trigger type/channel
            const trigger = Platform.OS === 'android'
              ? { seconds: 10, repeats: false, channelId: 'payment-reminders', type: 'timeInterval' }
              : { seconds: 10, repeats: false };
            const id = await Notifications.scheduleNotificationAsync({ content, trigger });
            Alert.alert('Reminder scheduled', 'We will remind you in 10 seconds');
            console.log('scheduled notification id', id);
          } catch (e) {
            console.warn('schedule notification failed', e);
            Alert.alert('Reminder failed', 'Could not schedule reminder (see console)');
            // fallback for Expo Go / when notifications fail: show in-app alert after 10s
            setTimeout(() => {
              Alert.alert('Payment reminder', `Reminder: pay ${priceVal} to ${provider?.name || 'provider'} (${providerNumber}) via ${option}`);
            }, 10000);
          }
        }
        else {
          // permission not granted or not supported — provide in-app fallback for testing in Expo Go
          setTimeout(() => {
            Alert.alert('Payment reminder', `Reminder: pay ${priceVal} to ${provider?.name || 'provider'} (${providerNumber}) via ${option}`);
          }, 10000);
        }
      } catch (e) {
        console.warn('schedule notification failed', e);
        Alert.alert('Reminder failed', 'Could not schedule reminder (see console)');
        // fallback: in-app alert after 10s
        setTimeout(() => {
          Alert.alert('Payment reminder', `Reminder: pay ${priceVal} to ${provider?.name || 'provider'} (${providerNumber}) via ${option}`);
        }, 10000);
      }
    }).catch(() => Alert.alert('Error', 'Could not open dialer'));
  }

  function handleSendTx() {
    if (!selectedBooking) { setTxModalVisible(false); return; }
    const id = selectedBooking._id || selectedBooking.id;
    if (!txNumber || txNumber.trim() === '') { Alert.alert('Validation', 'Enter payment reference/number'); return; }
    // call backend to update booking paymentRef
    (async () => {
      try {
        await api.patch(`/bookings/${id}`, { paymentRef: txNumber }, { headers: auth?.token ? { Authorization: `Bearer ${auth.token}` } : {} });
        setTxModalVisible(false);
        Alert.alert('Saved', 'Payment reference saved. The provider will see this.');
        // refresh booking list
        load();
      } catch (err) {
        console.warn('save paymentRef', err?.response?.data || err?.message || err);
        Alert.alert('Error', err?.response?.data?.error || err?.message || 'Failed to save payment reference');
      }
    })();
  }

  function renderItem({ item }) {
    const tour = item.tour || {};
    const providerObj = tour?.provider && typeof tour.provider === 'object' ? tour.provider : null;
    const providerId =
      providerObj?._id || providerObj?.id ||
      tour?.providerId || item?.providerId ||
      (typeof tour.provider === 'string' ? tour.provider : null);
    const providerName =
      providerObj?.name ||
      tour?.providerName ||
      item?.providerName ||
      (typeof tour.provider === "string" ? tour.provider : "") ||
      "Provider";
    const providerPayload = providerObj || (providerId ? { _id: providerId, id: providerId, name: providerName } : null);
    // provider avatar normalization
    const base = api.defaults?.baseURL || '';
    let providerAvatar = providerObj?.avatarUrl || providerObj?.profileImage || providerObj?.profilePicture || null;
    if (providerAvatar && typeof providerAvatar === 'string' && !providerAvatar.startsWith('http') && !providerAvatar.startsWith('file') && !providerAvatar.startsWith('content')) {
      providerAvatar = `${base}${providerAvatar.startsWith('/') ? '' : '/'}${providerAvatar}`;
    }
    const img = tour.image || tour.images?.[0] || tour.cover || null;
    // normalize relative image paths to absolute using API base URL (like other lists)
    let imgUri = img;
    if (imgUri && typeof imgUri === 'string' && !imgUri.startsWith('http') && !imgUri.startsWith('file') && !imgUri.startsWith('content')) {
      imgUri = `${base}${imgUri.startsWith('/') ? '' : '/'}${imgUri}`;
    }
    const sched = tour?.scheduleDate ? new Date(tour.scheduleDate) : null;
    const dateStr = sched ? sched.toLocaleDateString() : '';
    const timeStr = tour?.scheduleTime || (sched ? sched.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '');
    const statusText = (item.status || "Pending").toString();
    const statusLower = statusText.toLowerCase();
    const statusColor = statusLower.includes('confirm') ? colors.success
      : (statusLower.includes('cancel') || statusLower.includes('reject')) ? colors.danger
      : colors.warning;
    return (
      <TouchableOpacity style={styles.card} onPress={() => openTxModal(item)}>
        <View style={styles.mainRow}>
          <View style={styles.cardLeft}>
            {imgUri ? (
              <View style={styles.thumbWrap}>
                <ImageFallback uri={imgUri} style={styles.thumb} />
              </View>
            ) : (
              <View style={[styles.thumbWrap, { backgroundColor: colors.glass, alignItems: "center", justifyContent: "center" }]}> 
                <MaterialCommunityIcons name="image-off-outline" size={28} color={colors.muted} />
              </View>
            )}
          </View>

          <View style={styles.cardBody}>
            <Text style={styles.title} numberOfLines={1}>{tour.title || "Untitled tour"}</Text>

            <View style={styles.infoRow}>
              <MaterialCommunityIcons name="map-marker-outline" size={14} color={colors.muted} />
              <Text style={styles.infoText} numberOfLines={1}>{tour.location || 'Location unknown'}</Text>
            </View>

            <View style={styles.infoRow}>
              <MaterialCommunityIcons name="calendar-month" size={14} color={colors.muted} />
              <Text style={styles.infoText}>{dateStr ? `${dateStr}${timeStr ? ` • ${timeStr}` : ''}` : '—'}</Text>
            </View>
          </View>

          <View style={styles.cardActions}>
            <TouchableOpacity style={styles.actionBtn} onPress={() => openPayModal(item)}>
              <Text style={styles.actionTxt}>Pay</Text>
            </TouchableOpacity>

            <TouchableOpacity style={[styles.actionBtn, styles.cancelBtn]} onPress={() => handleCancel(item)}>
              <MaterialCommunityIcons name="cancel" size={18} color="#fff" />
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.bottomRow}>
          <View style={[styles.infoRow, { flex: 1 }]}> 
            <MaterialCommunityIcons name="currency-usd" size={14} color={colors.success} />
            <Text style={[styles.moneyText]} numberOfLines={1}>${tour.price ?? item.amount ?? 0}</Text>
          </View>

          <View style={[styles.infoRow, { flex: 1, justifyContent: 'center', paddingLeft: 4 }]}> 
            {providerAvatar ? (
              <View style={styles.providerAvatarBorder}>
                <ImageFallback uri={providerAvatar} style={styles.providerAvatarImg} />
              </View>
            ) : (
              <View style={[styles.providerAvatar, { backgroundColor: colors.primary, borderWidth: 1, borderColor: colors.primary }]}> 
                <Text style={{ color: colors.text, fontWeight: '800', fontSize: 11 }}>
                  {(providerName || '?').slice(0,1).toUpperCase()}
                </Text>
              </View>
            )}
            <TouchableOpacity
              disabled={!providerPayload}
              onPress={() => providerPayload && navigation.navigate('ProviderProfile', { provider: providerPayload })}
            >
              <Text style={[styles.infoText, { marginLeft: 8, textAlign: 'center', textDecorationLine: providerPayload ? 'underline' : 'none', color: colors.accent }]} numberOfLines={1} ellipsizeMode="tail">{providerName}</Text>
            </TouchableOpacity>
          </View>

          <View style={[styles.infoRow, { flex: 1, justifyContent: 'flex-end' }]}> 
            <MaterialCommunityIcons name="check-circle-outline" size={14} color={statusColor} />
            <Text style={[styles.status, { color: statusColor }]} numberOfLines={1}>{statusText}</Text>
          </View>
        </View>
      </TouchableOpacity>
    );
  }

  if (loading) return <TouristBase title="My bookings" showBack onBack={() => navigation.goBack()}><ActivityIndicator color={colors.primary} /></TouristBase>;

  return (
    <TouristBase title="My bookings" showBack onBack={() => navigation.goBack()}>
      <View style={styles.controlsRow}>
        <View style={styles.searchRow}>
          <TextInput
            placeholder="Search by title or provider"
            placeholderTextColor={colors.muted}
            style={styles.searchInput}
            value={query}
            onChangeText={setQuery}
          />
          <TouchableOpacity style={styles.searchBtn} onPress={() => { /* search is live */ }}>
            <MaterialCommunityIcons name="magnify" size={20} color="#fff" />
          </TouchableOpacity>
        </View>

        <View style={styles.rangeRow}>
          <TouchableOpacity style={[styles.rangeBtn, dateRange === "today" && styles.rangeBtnActive]} onPress={() => onDateRangePress("today")}>
            <Text style={dateRange === "today" ? styles.rangeTxtActive : styles.rangeTxt}>Today</Text>
          </TouchableOpacity>

          <TouchableOpacity style={[styles.rangeBtn, dateRange === "week" && styles.rangeBtnActive]} onPress={() => onDateRangePress("week")}>
            <Text style={dateRange === "week" ? styles.rangeTxtActive : styles.rangeTxt}>Last week</Text>
          </TouchableOpacity>

          <TouchableOpacity style={[styles.rangeBtn, dateRange === "month" && styles.rangeBtnActive]} onPress={() => onDateRangePress("month")}>
            <Text style={dateRange === "month" ? styles.rangeTxtActive : styles.rangeTxt}>Last month</Text>
          </TouchableOpacity>

          <TouchableOpacity style={[styles.rangeBtn, dateRange === "year" && styles.rangeBtnActive]} onPress={() => onDateRangePress("year")}>
            <Text style={dateRange === "year" ? styles.rangeTxtActive : styles.rangeTxt}>Last year</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.refreshBtn} onPress={load}>
            <Text style={styles.refreshTxt}>Refresh</Text>
          </TouchableOpacity>
        </View>

      </View>

      <FlatList
        data={filtered}
        keyExtractor={b => b._id || b.id}
        renderItem={renderItem}
        contentContainerStyle={{ paddingBottom: 40 }}
        ListEmptyComponent={<Text style={{ color: colors.muted, textAlign: "center", marginTop: 40 }}>No bookings</Text>}
      />

      {/* Pay modal */}
      <Modal visible={payModalVisible} animationType="slide" transparent>
        <View style={styles.modalWrap}>
          <View style={styles.modalCard}>
            <Text style={{ color: colors.text, fontWeight: "700", marginBottom: 12 }}>Choose payment</Text>
              {["evc-plus", "jeeb", "e-dahab"].map(opt => (
                <TouchableOpacity key={opt} style={styles.payRow} onPress={() => handlePayOption(opt)}>
                  <Text style={{ color: colors.text }}>{opt}</Text>
                </TouchableOpacity>
              ))}
            <TouchableOpacity onPress={() => setPayModalVisible(false)} style={[styles.cancelAction, { marginTop: 12 }]}>
              <Text style={{ color: colors.muted }}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Tx input modal */}
      <Modal visible={txModalVisible} animationType="slide" transparent>
        <View style={styles.modalWrap}>
          <View style={styles.modalCard}>
            <Text style={{ color: colors.text, fontWeight: "700", marginBottom: 8 }}>Enter the number you send the money</Text>
            <TextInput
              placeholder="e.g. 12345678"
              placeholderTextColor={colors.muted}
              keyboardType="number-pad"
              value={txNumber}
              onChangeText={setTxNumber}
              style={[styles.formInput, { marginBottom: 12 }]}
            />
            <View style={{ flexDirection: "row", justifyContent: "flex-end" }}>
              <TouchableOpacity onPress={() => setTxModalVisible(false)} style={{ padding: 10, marginRight: 8 }}>
                <Text style={{ color: colors.muted }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={handleSendTx} style={[styles.saveBtn]}>
                <Text style={{ color: colors.text, fontWeight: "800" }}>Send</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Review modal shown after tour completion */}
      <Modal visible={reviewModalVisible} animationType="slide" transparent>
        <View style={styles.modalWrap}>
          <View style={styles.modalCard}>
            <Text style={{ color: colors.text, fontWeight: '800', fontSize: 16, marginBottom: 8 }}>Rate your tour</Text>
            <Text style={{ color: colors.muted, marginBottom: 8 }}>How was your experience?</Text>
            <View style={{ flexDirection: 'row', justifyContent: 'center', marginBottom: 12 }}>
              {[1,2,3,4,5].map(n => (
                <TouchableOpacity key={n} onPress={() => setReviewRating(n)} style={{ padding: 8 }}>
                  <Text style={{ fontSize: 24, color: reviewRating >= n ? colors.primary : colors.muted }}>{'★'}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <TextInput
              placeholder="Write a short review"
              placeholderTextColor={colors.muted}
              value={reviewText}
              onChangeText={setReviewText}
              multiline
              style={[styles.formInput, { height: 90, marginBottom: 12 }]}
            />
            <Text style={{ color: colors.muted, marginBottom: 6 }}>Would you recommend this tour?</Text>
            <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
              {[
                { key: 'recommend', label: 'Recommend' },
                { key: 'maybe', label: 'Maybe' },
                { key: 'not_recommend', label: 'Not recommend' },
                { key: 'repeat', label: 'Would repeat' }
              ].map(opt => (
                <TouchableOpacity key={opt.key} onPress={() => setReviewIntention(opt.key)} style={{ padding: 8, borderRadius: 8, borderWidth: 1, borderColor: reviewIntention === opt.key ? colors.primary : colors.border }}>
                  <Text style={{ color: reviewIntention === opt.key ? colors.primary : colors.muted }}>{opt.label}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <View style={{ flexDirection: 'row', justifyContent: 'flex-end' }}>
              <TouchableOpacity onPress={() => setReviewModalVisible(false)} style={{ padding: 10, marginRight: 8 }}>
                <Text style={{ color: colors.muted }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={submitReview} style={[styles.saveBtn]}>
                <Text style={{ color: colors.text, fontWeight: '800' }}>Submit</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </TouristBase>
  );
}

// small Image fallback component to avoid importing Image above repeatedly
function ImageFallback({ uri, style }) {
  // use native Image
  const { Image } = require("react-native");
  return <Image source={{ uri }} style={style} />;
}

const createStyles = (colors) => StyleSheet.create({
  controlsRow: { paddingHorizontal: 16, marginBottom: 8 },
  searchRow: { flexDirection: "row", alignItems: "center", marginTop: 6 },
  searchInput: { flex: 1, backgroundColor: colors.cardBg, color: colors.text, padding: 10, borderRadius: 8, borderWidth: 1, borderColor: colors.border },
  searchBtn: { backgroundColor: colors.primary, padding: 10, marginLeft: 8, borderRadius: 8 },

  rangeRow: { flexDirection: "row", alignItems: "center", marginTop: 8, flexWrap: "wrap" },
  rangeBtn: { paddingVertical: 8, paddingHorizontal: 12, borderRadius: 8, backgroundColor: colors.cardBg, borderWidth: 1, borderColor: colors.border, marginRight: 8, marginTop: 6 },
  rangeBtnActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  rangeTxt: { color: colors.muted },
  rangeTxtActive: { color: "#fff" },

  refreshBtn: { marginLeft: 8, backgroundColor: colors.success, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8, marginTop: 6 },
  refreshTxt: { color: colors.text, fontWeight: "800" },

  card: { padding: 12, backgroundColor: colors.cardBg, borderRadius: 12, marginHorizontal: 10, marginVertical: 8, borderWidth: 1, borderColor: colors.border,
    shadowColor: colors.shadow, shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.12, shadowRadius: 6, elevation: 4 },
  mainRow: { flexDirection: "row", alignItems: "center" },
  cardLeft: { width: 96, marginRight: 12 },
  thumbWrap: { width: 96, height: 96, borderRadius: 10, overflow: "hidden", backgroundColor: colors.glass },
  thumb: { width: "100%", height: "100%" },
  cardBody: { flex: 1, gap: 4 },
  title: { color: colors.text, fontWeight: "800", fontSize: 14 },
  status: { color: colors.text, fontWeight: "700", fontSize: 12, marginLeft: 6 },
  infoRow: { flexDirection: 'row', alignItems: 'center', marginTop: 2, marginRight: 10 },
  infoText: { color: colors.muted, marginLeft: 6, fontSize: 11 },

  cardActions: { width: 96, alignItems: "flex-end", justifyContent: "space-between" },
  actionBtn: { backgroundColor: colors.primary, paddingVertical: 8, paddingHorizontal: 10, borderRadius: 8, marginBottom: 6, minWidth: 72, alignItems: "center" },
  cancelBtn: { backgroundColor: colors.danger },
  actionTxt: { color: "#fff", fontWeight: "700" },

  bottomRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 10 },
  moneyText: { color: colors.success, fontWeight: '800', marginLeft: 6, fontSize: 12 },
  providerAvatar: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginRight: 6 },
  providerAvatarImg: { width: 22, height: 22, borderRadius: 11 },
  providerAvatarBorder: { width: 26, height: 26, borderRadius: 13, borderWidth: 1, borderColor: colors.primary, alignItems: 'center', justifyContent: 'center', marginRight: 6, backgroundColor: colors.cardBg },

  modalWrap: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "center", alignItems: "center" },
  modalCard: { width: "92%", backgroundColor: colors.cardBg, padding: 16, borderRadius: 10, borderWidth: 1, borderColor: colors.border },
  payRow: { paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.border },
  formInput: { backgroundColor: colors.cardBg, color: colors.text, padding: 12, borderRadius: 8, borderWidth: 1, borderColor: colors.border },
  saveBtn: { backgroundColor: colors.success, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 8 }
});