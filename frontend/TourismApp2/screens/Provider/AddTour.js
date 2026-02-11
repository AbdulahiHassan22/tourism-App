import React, { useState, useContext, useEffect } from "react";
import {
  View, Text, TextInput, TouchableOpacity, ActivityIndicator, Alert,
  StyleSheet, ScrollView, Image, Platform
} from "react-native";
import * as ImagePicker from "expo-image-picker";
import DateTimePicker, { DateTimePickerAndroid } from "@react-native-community/datetimepicker";
import { Picker } from "@react-native-picker/picker";
import TouristBase from "../Tourist/TouristBase";
import api from "../../api/client";
import { AuthContext } from "../../context/AuthContext";

const DURATION_OPTIONS = [
  "half day", "day", "1 days", "2days", "3days", "4days", "5days",
  "1 week", "2weeks", "3 weeks", "1month", "2 month"
];

// Compatibility: some expo-image-picker versions export MediaType, others MediaTypeOptions.
const MEDIA_IMAGES = (ImagePicker && ImagePicker.MediaType && ImagePicker.MediaType.Images)
  || (ImagePicker && ImagePicker.MediaTypeOptions && ImagePicker.MediaTypeOptions.Images)
  || 'Images';

export default function AddTour({ navigation, route }) {
  const { auth } = useContext(AuthContext);
  const editing = !!route?.params?.tour;
  const initial = route?.params?.tour || {};

  const [title, setTitle] = useState(initial.title || "");
  const [description, setDescription] = useState(initial.description || "");
  const [price, setPrice] = useState(initial.price ? String(initial.price) : "");
  const [location, setLocation] = useState(initial.location || "");
  const [seats, setSeats] = useState(initial.seatsAvailable ? String(initial.seatsAvailable) : "");
  const [imageUri, setImageUri] = useState(initial.image || "");
  const [loading, setLoading] = useState(false);

  function parseDate(val) {
    if (!val) return null;
    const d = new Date(val);
    return isNaN(d.getTime()) ? null : d;
  }

  // separate date and time state
  const initialDate = parseDate(initial.scheduleDate) || parseDate(initial.createdAt);
  const [dateOnly, setDateOnly] = useState(initialDate || new Date());
  // timeOnly holds time part; initialize from scheduleDate or scheduleTime if present
  const initTime = parseDate(initial.scheduleDate) || (initial.scheduleTime ? parseTimeToDate(initial.scheduleTime) : null);
  const [timeOnly, setTimeOnly] = useState(initTime || new Date());

  const [showPickerMode, setShowPickerMode] = useState(null); // 'date' | 'time' | null
  const [duration, setDuration] = useState(initial.duration || DURATION_OPTIONS[0]);

  useEffect(() => {
    if (initial) {
      setTitle(initial.title || "");
      setDescription(initial.description || "");
      setPrice(initial.price ? String(initial.price) : "");
      setLocation(initial.location || "");
      setSeats(initial.seatsAvailable ? String(initial.seatsAvailable) : "");
      setImageUri(initial.image || "");
      setDuration(initial.duration || DURATION_OPTIONS[0]);
      const dbDate = parseDate(initial.scheduleDate) || parseDate(initial.createdAt);
      setDateOnly(dbDate || new Date());
      setTimeOnly(parseDate(initial.scheduleDate) || (initial.scheduleTime ? parseTimeToDate(initial.scheduleTime) : (dbDate || new Date())));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route?.params?.tour]);

  async function pickImage() {
    try {
      console.log('[AddTour] pickImage called');
      // request permission (works across SDK versions)
      const permRes = await ImagePicker.requestMediaLibraryPermissionsAsync();
      // newer SDKs return { status } ('granted'|'denied'), older may include 'granted' boolean
      const status = permRes?.status ?? (permRes?.granted ? 'granted' : 'denied');
      console.log('[AddTour] media permission status:', status, permRes);
      if (status !== 'granted') {
        Alert.alert('Permission required', 'Allow access to photos.');
        return;
      }

      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: MEDIA_IMAGES,
        allowsEditing: true,
        quality: 0.8
      });

      // handle both old and new response shapes
      if (res) {
        // newest SDK: { canceled, assets: [{ uri }] }
        if (res.canceled === false && Array.isArray(res.assets) && res.assets.length) {
          console.log('[AddTour] picked asset:', res.assets[0]);
          setImageUri(res.assets[0].uri);
          return;
        }
        // older SDK: { cancelled, uri }
        if (res.cancelled === false && res.uri) {
          console.log('[AddTour] picked uri:', res.uri);
          setImageUri(res.uri);
          return;
        }
      }
    } catch (err) {
      console.warn('[AddTour] pickImage error', err?.message || err);
      Alert.alert('Image error', err?.message || 'Failed to pick image');
    }
  }

  function parseTimeToDate(timeStr) {
    try {
      // expected "HH:MM" or "HH:MM:SS"
      const parts = (timeStr || "").split(":");
      const d = new Date();
      d.setHours(Number(parts[0] || 0), Number(parts[1] || 0), 0, 0);
      return d;
    } catch (e) {
      return new Date();
    }
  }

  function showPicker(mode) {
    // Android: use DateTimePickerAndroid
    if (Platform.OS === "android" && DateTimePickerAndroid && DateTimePickerAndroid.open) {
      try {
        DateTimePickerAndroid.open({
          value: mode === "date" ? dateOnly : timeOnly,
          onChange: (event, selected) => {
            if (event?.type === "dismissed") return;
            if (selected) {
              if (mode === "date") setDateOnly(selected);
              else setTimeOnly(selected);
            }
          },
          mode: mode,
          is24Hour: false
        });
      } catch (e) {
        // fallback to inline
        setShowPickerMode(mode);
      }
      return;
    }
    // iOS fallback: render inline picker
    setShowPickerMode(mode);
  }

  function onChangeInline(event, selected) {
    if (event?.type === "dismissed") {
      setShowPickerMode(null);
      return;
    }
    const current = selected;
    if (!current) { setShowPickerMode(null); return; }
    if (showPickerMode === "date") setDateOnly(current);
    else setTimeOnly(current);
    // close inline after selection on iOS
    if (Platform.OS === "ios") setShowPickerMode(null);
  }

  async function submit() {
    if (!title.trim() || !price) {
      Alert.alert("Validation", "Title and price are required");
      return;
    }
    setLoading(true);
    try {
  const form = new FormData();
      form.append("title", title);
      form.append("description", description);
      form.append("price", String(price));
      form.append("location", location);
      form.append("seatsAvailable", String(seats || "0"));

      // combine dateOnly and timeOnly into scheduled Date
      const scheduled = new Date(dateOnly);
      scheduled.setHours(timeOnly.getHours(), timeOnly.getMinutes(), 0, 0);
      const scheduleTime = `${pad(timeOnly.getHours())}:${pad(timeOnly.getMinutes())}`;
      form.append("scheduleDate", scheduled.toISOString());
      form.append("scheduleTime", scheduleTime);
      form.append("duration", duration);

      // If the image is a local file (file:// or content://) append as file.
      // If it's a remote URL (http/https or /uploads/) send as string so backend can keep it.
      if (imageUri) {
        if (imageUri.startsWith("file") || imageUri.startsWith("content")) {
          const parts = imageUri.split(".");
          const ext = parts[parts.length - 1] || "jpg";
          const mime = ext.toLowerCase() === "png" ? "image/png" : "image/jpeg";
          form.append("image", { uri: imageUri, name: `tour.${ext}`, type: mime });
        } else if (imageUri.startsWith("http") || imageUri.startsWith("/uploads/")) {
          // backend accepts image URL/path in "image" field
          form.append("image", imageUri);
        } else {
          // fallback: send as string
          form.append("image", imageUri);
        }
      }

  // Let axios set Content-Type (including boundary) for FormData; only attach Authorization here
  const headers = { Authorization: auth?.token ? `Bearer ${auth.token}` : undefined };

      // Use fetch for multipart uploads in React Native to avoid axios "Network Error" on FormData
      const base = api.defaults?.baseURL || '';
      const id = initial._id || initial.id;
      const url = editing ? `${base}/tours/${id}` : `${base}/tours`;
      const method = editing ? 'PATCH' : 'POST';

      // fetch will let the native layer set the Content-Type (with boundary)
      const token = auth?.token ? `Bearer ${auth.token}` : undefined;
      const fetchHeaders = token ? { Authorization: token } : {};

      const resp = await fetch(url, { method, headers: fetchHeaders, body: form });
      const respData = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        // Throw an error similar shape to axios error handling
        throw new Error(respData.error || `Request failed with status ${resp.status}`);
      }

      if (editing) Alert.alert('Updated', 'Tour updated successfully');
      else Alert.alert('Created', 'Tour created successfully');

      navigation.goBack();
    } catch (err) {
      console.warn("create/update tour", err?.response?.data || err?.message);
      Alert.alert("Error", err?.response?.data?.error || "Failed to save tour");
    } finally {
      setLoading(false);
    }
  }

  async function deleteTour() {
    const id = initial._id || initial.id;
    try {
      setLoading(true);
      const headers = { Authorization: auth?.token ? `Bearer ${auth.token}` : undefined };
      await api.delete(`/tours/${id}`, { headers });
      Alert.alert('Deleted', 'Tour deleted');
      navigation.goBack();
    } catch (err) {
      console.warn('delete tour', err?.response?.data || err?.message);
      Alert.alert('Error', err?.response?.data?.error || 'Delete failed');
    } finally {
      setLoading(false);
    }
  }

  function pad(n) { return String(n).padStart(2, "0"); }

  // compute display URI for image (prefix backend baseURL for relative paths)
  let displayImage = imageUri;
  const base = api.defaults?.baseURL || "";
  if (displayImage && !displayImage.startsWith("http") && !displayImage.startsWith("file") && !displayImage.startsWith("content")) {
    displayImage = `${base}${displayImage.startsWith("/") ? "" : "/"}${displayImage}`;
  }

  return (
    <TouristBase title={editing ? "Edit Tour" : "Add Tour"}>
      <ScrollView contentContainerStyle={styles.container}>
        <TouchableOpacity
          style={styles.imageWrap}
          onPress={() => { console.log('[AddTour] image pressed'); pickImage(); }}
          accessible={true}
          accessibilityRole="button"
        >
          {displayImage ? <Image source={{ uri: displayImage }} style={styles.image} /> : <Text style={styles.imagePlaceholder}>Tap to add cover image</Text>}
        </TouchableOpacity>

        <Text style={styles.label}>Title</Text>
        <TextInput style={styles.input} value={title} onChangeText={setTitle} placeholder="Tour title" placeholderTextColor="#6B7280" />

        <Text style={styles.label}>Location</Text>
        <TextInput style={styles.input} value={location} onChangeText={setLocation} placeholder="Location" placeholderTextColor="#6B7280" />

        <Text style={styles.label}>Price</Text>
        <TextInput style={styles.input} value={price} onChangeText={setPrice} placeholder="Price (numbers)" placeholderTextColor="#6B7280" keyboardType="numeric" />

        <Text style={styles.label}>Seats available</Text>
        <TextInput style={styles.input} value={seats} onChangeText={setSeats} placeholder="Seats" placeholderTextColor="#6B7280" keyboardType="numeric" />

        <Text style={styles.label}>Schedule date & time</Text>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <TouchableOpacity style={[styles.dateBtn, { flex: 1 }]} onPress={() => showPicker("date")}>
            <Text style={styles.dateTxt}>{dateOnly.toLocaleDateString()}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.dateBtn, { width: 130 }]} onPress={() => showPicker("time")}>
            <Text style={styles.dateTxt}>{timeOnly.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</Text>
          </TouchableOpacity>
        </View>

        {showPickerMode && Platform.OS === "ios" && (
          <DateTimePicker
            value={showPickerMode === "date" ? dateOnly : timeOnly}
            mode={showPickerMode}
            display="spinner"
            onChange={onChangeInline}
            minimumDate={new Date(2000, 0, 1)}
            maximumDate={new Date(2100, 0, 1)}
          />
        )}

        <Text style={styles.label}>Duration</Text>
        <View style={styles.pickerWrap}>
          <Picker selectedValue={duration} onValueChange={setDuration} style={styles.picker} itemStyle={{ color: "#E6EEF8" }}>
            {DURATION_OPTIONS.map(opt => <Picker.Item key={opt} label={opt} value={opt} />)}
          </Picker>
        </View>

        <Text style={styles.label}>Description</Text>
        <TextInput style={[styles.input, { height: 120 }]} value={description} onChangeText={setDescription} placeholder="Description" placeholderTextColor="#6B7280" multiline />

        <View style={styles.buttonsRow}>
          <TouchableOpacity onPress={submit} style={[styles.saveBtn, { flex: 1, marginRight: 8 }]} disabled={loading}>
            {loading ? <ActivityIndicator color="#071032" /> : <Text style={styles.saveTxt}>{editing ? "Update tour" : "Create tour"}</Text>}
          </TouchableOpacity>

          {editing && (
            <TouchableOpacity onPress={() => Alert.alert('Delete tour', 'Are you sure you want to delete this tour?', [
              { text: 'Cancel', style: 'cancel' },
              { text: 'Delete', style: 'destructive', onPress: deleteTour }
            ])} style={[styles.deleteBtn, { flex: 1 , marginRight: 8 }]} disabled={loading}>
              {loading ? <ActivityIndicator color="#fff" /> : <Text style={[styles.saveTxt, { color: '#fff' }]}>Delete</Text>}
            </TouchableOpacity>
          )}
        </View>
      </ScrollView>
    </TouristBase>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, paddingBottom: 40 },
  imageWrap: { height: 160, borderRadius: 10, backgroundColor: "#F3F4F6", alignItems: "center", justifyContent: "center", marginBottom: 12, overflow: "hidden" },
  image: { width: "100%", height: "100%" },
  imagePlaceholder: { color: "#6B7280" },

  label: { color: "#111827", marginBottom: 6, marginTop: 8 },
  input: { backgroundColor: "#FFFFFF", color: "#111827", padding: 12, borderRadius: 8, marginBottom: 6, borderWidth: 1, borderColor: "#E5E7EB" },

  dateBtn: { backgroundColor: "#FFFFFF", padding: 12, borderRadius: 8, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "#E5E7EB" },
  dateTxt: { color: "#111827" },

  pickerWrap: { backgroundColor: "#FFFFFF", borderRadius: 8, marginBottom: 6, borderWidth: 1, borderColor: "#E5E7EB" },
  picker: { color: "#111827" },

  saveBtn: { backgroundColor: "#4F46E5", padding: 12, borderRadius: 10, alignItems: "center", marginTop: 12 },
  saveTxt: { color: "#071032", fontWeight: "800" }
  ,
  buttonsRow: { flexDirection: 'row', marginTop: 12 },
  deleteBtn: { backgroundColor: '#EF4444', padding: 12, borderRadius: 10, alignItems: 'center', justifyContent: 'center' }
});