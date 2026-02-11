import React, { useEffect, useMemo, useState, useContext } from "react";
import { View, Text, FlatList, TouchableOpacity, TextInput, StyleSheet, ActivityIndicator, Image, Alert, KeyboardAvoidingView, Platform, Modal } from "react-native";
import * as ImagePicker from "expo-image-picker";
import TouristBase from "./TouristBase";
import api from "../../api/client";
import { AuthContext } from "../../context/AuthContext";
import { useNavigation } from "@react-navigation/native";
import { useTheme } from "../../context/ThemeContext";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";

const MEDIA_IMAGES = (ImagePicker && ImagePicker.MediaType && ImagePicker.MediaType.Images)
  || (ImagePicker && ImagePicker.MediaTypeOptions && ImagePicker.MediaTypeOptions.Images)
  || 'Images';

export default function Chats() {
  const { auth } = useContext(AuthContext);
  const navigation = useNavigation();
  const { colors } = useTheme();
  const styles = createStyles(colors);
  const [loading, setLoading] = useState(true);
  const [users, setUsers] = useState([]);
  const [lastMessages, setLastMessages] = useState({});
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [selected, setSelected] = useState(null);
  const [message, setMessage] = useState("");
  const [messages, setMessages] = useState([]);
  const [pendingAttachment, setPendingAttachment] = useState(null);
  const [lastActivity, setLastActivity] = useState({});

  useEffect(() => {
    (async () => {
      const saved = await AsyncStorage.getItem('chatActivityTourist');
      if (saved) {
        try { setLastActivity(JSON.parse(saved)); } catch (_) {}
      }
    })();
  }, []);

  async function load() {
    setLoading(true);
    try {
      const res = await api.get('/users/all', {
        headers: auth?.token ? { Authorization: `Bearer ${auth.token}` } : {}
      });
      const list = Array.isArray(res.data) ? res.data : [];
      const me = String(auth?.user?.id || auth?.user?._id || '');
      const others = list.filter(u => String(u._id || u.id) !== me);
      setUsers(others);
      // fetch last message preview for each user (parallel requests)
      try {
        const mapping = {};
        await Promise.all(others.map(async (u) => {
          try {
            const withId = String(u._id || u.id);
            const resMsgs = await api.get(`/messages?withId=${withId}`, { headers: auth?.token ? { Authorization: `Bearer ${auth.token}` } : {} });
            const msgs = Array.isArray(resMsgs.data) ? resMsgs.data : [];
            const last = msgs && msgs.length ? msgs[msgs.length - 1] : null;
            mapping[withId] = last ? (last.text || (last.attachmentType ? `[${last.attachmentType}]` : '')) : '';
          } catch (e) {
            // ignore per-user failures
          }
        }));
        setLastMessages(mapping);
      } catch (e) {
        // ignore
      }
    } catch (err) {
      console.warn('Chats load', err?.response?.data || err?.message);
      setUsers([]);
    } finally { setLoading(false); }
  }

  useEffect(() => { load(); }, [auth?.user]);

  const allUsers = useMemo(() => {
    const base = api.defaults?.baseURL || '';
    const list = users.filter(u => String(u.role) !== 'admin').map(u => {
      let avatar = u.profilePicture || u.profileImage || u.avatar || null;
      if (avatar && typeof avatar === 'string' && !avatar.startsWith('http') && !avatar.startsWith('file') && !avatar.startsWith('content')) {
        avatar = `${base}${avatar.startsWith('/') ? '' : '/'}${avatar}`;
      }
      return { ...u, avatar };
    });
    return list.sort((a, b) => {
      const da = new Date(lastActivity[a._id || a.id] || a.lastMessageAt || a.updatedAt || a.createdAt || 0).getTime();
      const db = new Date(lastActivity[b._id || b.id] || b.lastMessageAt || b.updatedAt || b.createdAt || 0).getTime();
      return db - da;
    });
  }, [users, lastActivity]);

  const filteredUsers = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = roleFilter === 'all' ? allUsers : allUsers.filter(u => String(u.role) === roleFilter);
    if (!q) return list;
    return list.filter((u) => (u.name || u.email || "").toLowerCase().includes(q));
  }, [allUsers, query, roleFilter]);

  const selectedId = selected?._id || selected?.id;

  async function loadMessages() {
    if (!selectedId) { setMessages([]); return; }
    try {
      const res = await api.get(`/messages?withId=${selectedId}`, {
        headers: auth?.token ? { Authorization: `Bearer ${auth.token}` } : {}
      });
      setMessages(Array.isArray(res.data) ? res.data : []);
    } catch (e) {
      console.warn('load messages', e?.response?.data || e?.message);
      setMessages([]);
    }
  }

  useEffect(() => { loadMessages(); }, [selectedId]);

  useEffect(() => {
    if (!selectedId) return;
    const t = setInterval(() => {
      loadMessages();
    }, 5000);
    return () => clearInterval(t);
  }, [selectedId]);

  useEffect(() => {
    if (messages.length && selectedId) {
      const last = messages[messages.length - 1];
      if (last?.createdAt) {
        const next = { ...lastActivity, [selectedId]: last.createdAt };
        setLastActivity(next);
        AsyncStorage.setItem('chatActivityTourist', JSON.stringify(next)).catch(() => {});
      }
    }
  }, [messages, selectedId]);

  useEffect(() => {
    if (selected || !allUsers.length) return;
    (async () => {
      const pending = await AsyncStorage.getItem('pendingChatWith');
      if (!pending) return;
      const match = allUsers.find(u => String(u._id || u.id) === String(pending));
      if (match) {
        setSelected(match);
        await AsyncStorage.removeItem('pendingChatWith');
      }
    })();
  }, [selected, allUsers]);

  async function sendText() {
    const text = (message || '').trim();
    if (!selectedId || (!text && !pendingAttachment)) return;
    try {
      let attachmentUrl = null;
      let attachmentType = null;

      if (pendingAttachment?.uri) {
        const uri = pendingAttachment.uri;
        const form = new FormData();
        form.append('file', { uri, name: `chat-${Date.now()}.jpg`, type: 'image/jpeg' });
        const upload = await fetch(`${api.defaults?.baseURL || ''}/chat-attachments`, {
          method: 'POST',
          headers: auth?.token ? { Authorization: `Bearer ${auth.token}` } : {},
          body: form
        });
        const upData = await upload.json();
        if (!upload.ok) throw new Error(upData.error || 'Upload failed');
        attachmentUrl = upData.url;
        attachmentType = 'image';
      }

      const payload = { to: selectedId };
      if (text) payload.text = text;
      if (attachmentUrl) {
        payload.attachmentUrl = attachmentUrl;
        payload.attachmentType = attachmentType;
      }

      const res = await api.post('/messages', payload, { headers: auth?.token ? { Authorization: `Bearer ${auth.token}` } : {} });
      setMessages(prev => [...prev, res.data]);
      setLastActivity(prev => ({ ...prev, [selectedId]: new Date().toISOString() }));
      setMessage('');
      setPendingAttachment(null);
    } catch (e) {
      Alert.alert('Send failed', e?.response?.data?.error || e?.message || 'Message failed');
    }
  }

  async function attachFile() {
    try {
      const permRes = await ImagePicker.requestMediaLibraryPermissionsAsync();
      const status = permRes?.status ?? (permRes?.granted ? 'granted' : 'denied');
      if (status !== 'granted') {
        Alert.alert('Permission required', 'Allow access to photos.');
        return;
      }
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: MEDIA_IMAGES,
        allowsEditing: false,
        quality: 0.8
      });
      if (res && res.canceled === false && Array.isArray(res.assets) && res.assets[0]?.uri) {
        setPendingAttachment({ uri: res.assets[0].uri });
      }
    } catch (e) {
      Alert.alert('File error', e?.message || 'Failed to pick file');
    }
  }

  const menuBtn = (
    <TouchableOpacity onPress={() => navigation.openDrawer?.()} style={styles.backIcon}>
      <MaterialCommunityIcons name="menu" size={22} color={colors.text} />
    </TouchableOpacity>
  );

  const headerTitle = selected ? (selected.name || selected.email || 'Chat') : "Chats";
  const headerLeft = selected ? null : menuBtn;

  if (loading) return <TouristBase title={headerTitle} showBack onBack={() => navigation.goBack()}><ActivityIndicator color={colors.primary} /></TouristBase>;

  return (
    <TouristBase
      title={headerTitle}
      left={headerLeft}
      showBack={!selected}
      onBack={() => navigation.goBack()}
    >
      {!selected ? (
        <View style={{ flex: 1 }}>
          <View style={styles.searchRow}>
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Search by name"
              placeholderTextColor={colors.muted}
              style={styles.searchInput}
            />
          </View>
          <View style={styles.filterRow}>
            <TouchableOpacity onPress={() => setRoleFilter('all')} style={[styles.filterBtn, roleFilter === 'all' && styles.filterBtnActive]}>
              <Text style={roleFilter === 'all' ? styles.filterTxtActive : styles.filterTxt}>All</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setRoleFilter('tourist')} style={[styles.filterBtn, roleFilter === 'tourist' && styles.filterBtnActive]}>
              <Text style={roleFilter === 'tourist' ? styles.filterTxtActive : styles.filterTxt}>Tourists</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setRoleFilter('provider')} style={[styles.filterBtn, roleFilter === 'provider' && styles.filterBtnActive]}>
              <Text style={roleFilter === 'provider' ? styles.filterTxtActive : styles.filterTxt}>Providers</Text>
            </TouchableOpacity>
          </View>
            {/* selected chat header: avatar + name (clickable to open profile) */}
            <View style={styles.chatHeaderRow}>
                <TouchableOpacity onPress={() => setSelected(null)} style={{ paddingRight: 10 }}>
                  <MaterialCommunityIcons name="arrow-left" size={22} color={colors.text} />
                </TouchableOpacity>
              {selected?.avatar ? (
                <Image source={{ uri: selected.avatar }} style={styles.chatHeaderAvatar} />
              ) : (
                <View style={styles.chatHeaderAvatarPlaceholder}><Text style={styles.avatarTxt}>{(selected?.name || '?').slice(0,1).toUpperCase()}</Text></View>
              )}
              <TouchableOpacity onPress={() => setShowProfileModal(true)} style={{ marginLeft: 12, justifyContent: 'center' }}>
                <Text style={styles.chatHeaderName}>{selected?.name || selected?.email || 'User'}</Text>
                <Text style={styles.chatHeaderSub}>{selected?.role || ''}</Text>
              </TouchableOpacity>
            </View>

            <FlatList
            data={filteredUsers}
            keyExtractor={(u) => String(u._id || u.id)}
            ListEmptyComponent={<Text style={styles.empty}>No users</Text>}
            renderItem={({ item }) => (
              <TouchableOpacity style={styles.userRow} onPress={() => setSelected(item)}>
                {item.avatar ? (
                  <Image source={{ uri: item.avatar }} style={styles.avatar} />
                ) : (
                  <View style={styles.avatarPlaceholder}><Text style={styles.avatarTxt}>{(item.name || item.email || '?').slice(0,1).toUpperCase()}</Text></View>
                )}
                <View style={{ flex: 1 }}>
                  <Text style={styles.userName}>{item.name || 'User'}</Text>
                  <Text style={styles.userPreview}>{lastMessages[String(item._id || item.id)] || 'No messages yet'}</Text>
                </View>
              </TouchableOpacity>
            )}
          />
        </View>
      ) : (
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          keyboardVerticalOffset={Platform.OS === "ios" ? 64 : 80}
        >
          <FlatList
            data={messages}
            keyExtractor={(m) => String(m._id || m.id)}
            contentContainerStyle={{ paddingBottom: 120 }}
            keyboardShouldPersistTaps="handled"
            ListEmptyComponent={<Text style={styles.empty}>No messages yet</Text>}
            renderItem={({ item }) => (
              <TouchableOpacity
                activeOpacity={0.8}
                onLongPress={async () => {
                  if (String(item.sender) !== String(auth?.user?.id || auth?.user?._id)) return;
                  Alert.alert('Delete message', 'Delete this message?', [
                    { text: 'Cancel', style: 'cancel' },
                    { text: 'Delete', style: 'destructive', onPress: async () => {
                      try {
                        await api.delete(`/messages/${item._id || item.id}`);
                        setMessages(prev => prev.filter(m => String(m._id || m.id) !== String(item._id || item.id)));
                      } catch (e) {
                        Alert.alert('Error', e?.response?.data?.error || e?.message || 'Failed to delete');
                      }
                    } }
                  ]);
                }}
                style={[styles.msgBubble, String(item.sender) === String(auth?.user?.id || auth?.user?._id) ? styles.msgMe : styles.msgThem]}
              >
                {item.attachmentUrl ? (
                  <Image source={{ uri: item.attachmentUrl.startsWith('http') ? item.attachmentUrl : `${api.defaults?.baseURL || ''}${item.attachmentUrl}` }} style={styles.msgImage} />
                ) : (
                  <Text style={styles.msgText}>{item.text}</Text>
                )}
                {String(item.sender) === String(auth?.user?.id || auth?.user?._id) ? (
                  <View style={styles.tickRow}>
                    <MaterialCommunityIcons
                      name={item.readAt ? "check-all" : "check-all"}
                      size={14}
                      color={item.readAt ? "#3B82F6" : "#E5E7EB"}
                    />
                  </View>
                ) : null}
              </TouchableOpacity>
            )}
          />

          <View style={styles.inputRow}>
            <TouchableOpacity onPress={attachFile} style={styles.attachBtn}><Text style={styles.attachTxt}>＋</Text></TouchableOpacity>
            {pendingAttachment?.uri ? (
              <View style={styles.previewWrap}>
                <Image source={{ uri: pendingAttachment.uri }} style={styles.previewImg} />
                <TouchableOpacity onPress={() => setPendingAttachment(null)} style={styles.previewRemove}>
                  <Text style={styles.previewRemoveTxt}>✕</Text>
                </TouchableOpacity>
              </View>
            ) : null}
            <TextInput
              value={message}
              onChangeText={setMessage}
              placeholder="Type a message"
              placeholderTextColor={colors.muted}
              style={styles.input}
            />
            <TouchableOpacity
              onPress={sendText}
              disabled={!message.trim() && !pendingAttachment}
              style={[styles.sendBtn, (!message.trim() && !pendingAttachment) && styles.sendBtnDisabled]}
            >
              <Text style={styles.sendTxt}>Send</Text>
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      )}
      {/* Profile modal for selected user */}
      <Modal visible={showProfileModal} transparent animationType="fade">
        <View style={styles.modalWrapAlt}>
          <View style={[styles.modalCardAlt, { backgroundColor: colors.cardBg }] }>
            {selected && (
              <>
                <View style={{ alignItems: 'center', marginBottom: 12 }}>
                  {selected.avatar ? <Image source={{ uri: selected.avatar }} style={styles.profileAvatarLarge} /> : <View style={styles.profileAvatarLarge}><Text style={styles.avatarTxt}>{(selected.name||'?').slice(0,1).toUpperCase()}</Text></View>}
                </View>
                <Text style={[styles.modalTitleAlt, { color: colors.text }]}>{selected.name || selected.email || 'User'}</Text>
                <Text style={[styles.modalMetaAlt, { color: colors.muted }]}>Email: {selected.email || '-'}</Text>
                <Text style={[styles.modalMetaAlt, { color: colors.muted }]}>Phone: {selected.phone || '-'}</Text>
                <Text style={[styles.modalMetaAlt, { color: colors.muted }]}>Role: {selected.role || '-'}</Text>
                <View style={{ marginTop: 12 }}>
                  <TouchableOpacity onPress={() => setShowProfileModal(false)} style={{ padding: 10 }}>
                    <Text style={{ color: colors.primary, textAlign: 'center' }}>Close</Text>
                  </TouchableOpacity>
                </View>
              </>
            )}
          </View>
        </View>
      </Modal>
    </TouristBase>
  );
}

const createStyles = (colors) => StyleSheet.create({
  searchRow: { paddingHorizontal: 4, paddingBottom: 8 },
  searchInput: { borderWidth: 1, borderColor: colors.border, backgroundColor: colors.cardBg, color: colors.text, paddingHorizontal: 10, paddingVertical: 8, borderRadius: 8 },
  backIcon: { padding: 6, marginRight: 6 },
  filterRow: { flexDirection: 'row', gap: 8, paddingHorizontal: 4, paddingBottom: 8 },
  filterBtn: { flex: 1, paddingVertical: 8, borderRadius: 8, borderWidth: 1, borderColor: colors.border, alignItems: 'center', backgroundColor: colors.cardBg },
  filterBtnActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  filterTxt: { color: colors.muted, fontWeight: '700' },
  filterTxtActive: { color: '#fff', fontWeight: '700' },
  userRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  avatar: { width: 44, height: 44, borderRadius: 22, marginRight: 12 },
  avatarPlaceholder: { width: 44, height: 44, borderRadius: 22, marginRight: 12, backgroundColor: colors.glass, alignItems: 'center', justifyContent: 'center' },
  avatarTxt: { color: colors.text, fontWeight: '800' },
  userName: { color: colors.text, fontWeight: '700' },
  userPreview: { color: colors.muted, fontSize: 12 },
  chatHeaderRow: { flexDirection: 'row', alignItems: 'center', padding: 12, borderBottomWidth: 1, borderBottomColor: colors.border },
  chatHeaderAvatar: { width: 44, height: 44, borderRadius: 22 },
  chatHeaderAvatarPlaceholder: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.glass, alignItems: 'center', justifyContent: 'center' },
  chatHeaderName: { color: colors.text, fontWeight: '800', fontSize: 16 },
  chatHeaderSub: { color: colors.muted, fontSize: 12 },
  profileAvatarLarge: { width: 96, height: 96, borderRadius: 48, backgroundColor: colors.glass, alignItems: 'center', justifyContent: 'center' },
  modalWrapAlt: { flex:1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent:'center', alignItems: 'center' },
  modalCardAlt: { width: '92%', padding: 16, borderRadius: 12 },
  modalTitleAlt: { fontSize: 18, fontWeight: '800', marginBottom: 6 },
  modalMetaAlt: { fontSize: 14, marginBottom: 4 },
  backBtn: { marginBottom: 8 },
  backTxt: { color: colors.primary, fontWeight: '700' },
  empty: { color: colors.muted, textAlign: 'center', marginTop: 20 },
  msgBubble: { padding: 10, borderRadius: 10, marginVertical: 6, maxWidth: '80%' },
  msgMe: { backgroundColor: colors.primary + "22", alignSelf: 'flex-end' },
  msgThem: { backgroundColor: colors.cardBg, alignSelf: 'flex-start' },
  msgText: { color: colors.text },
  msgImage: { width: 160, height: 160, borderRadius: 8 },
  tickRow: { marginTop: 6, alignItems: 'flex-end' },
  inputRow: { flexDirection: 'row', alignItems: 'center', borderTopWidth: 1, borderTopColor: colors.border, paddingVertical: 8, paddingBottom: Platform.OS === 'android' ? 32 : 16, gap: 8 },
  attachBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.glass, alignItems: 'center', justifyContent: 'center', marginRight: 8 },
  attachTxt: { fontSize: 20, color: colors.text },
  previewWrap: { width: 44, height: 44, borderRadius: 8, overflow: 'hidden', position: 'relative' },
  previewImg: { width: '100%', height: '100%' },
  previewRemove: { position: 'absolute', top: -6, right: -6, backgroundColor: colors.danger, width: 18, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  previewRemoveTxt: { color: '#fff', fontSize: 10, fontWeight: '800' },
  input: { flex: 1, borderWidth: 1, borderColor: colors.border, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8, color: colors.text, backgroundColor: colors.cardBg },
  sendBtn: { marginLeft: 8, backgroundColor: colors.primary, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 8 },
  sendBtnDisabled: { backgroundColor: '#93C5FD' },
  sendTxt: { color: '#FFFFFF', fontWeight: '700' }
});
