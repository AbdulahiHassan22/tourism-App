import React, { useState, useEffect, useContext } from "react";
import {
  View,
  Text,
  FlatList,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Modal,
  ActivityIndicator,
  Alert,
  Image,
  Platform
} from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import api from "../../api/client";
import { AuthContext } from "../../context/AuthContext";
import * as ImagePicker from "expo-image-picker";
import TouristBase from "../Tourist/TouristBase";
import { useTheme } from "../../context/ThemeContext";

export default function Users({ navigation }) {
  const { auth } = useContext(AuthContext);
  const { colors } = useTheme();
  const styles = createStyles(colors);

  const [q, setQ] = useState("");
  const [list, setList] = useState([]);
  const [original, setOriginal] = useState([]);
  const [loading, setLoading] = useState(true);

  const [createVisible, setCreateVisible] = useState(false);
  const [detailVisible, setDetailVisible] = useState(false);
  const [selectedUser, setSelectedUser] = useState(null);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    if (auth?.token) fetchUsers();
  }, [auth?.token]);

  function applySearch(base, text) {
    if (!text) return base;
    return base.filter((u) =>
      (u.name || "").toLowerCase().includes(text.toLowerCase()) ||
      (u.email || "").toLowerCase().includes(text.toLowerCase())
    );
  }

  async function fetchUsers() {
    setLoading(true);
    try {
      // admin users endpoint (protected)
      const res = await api.get("/users", {
        headers: { Authorization: `Bearer ${auth?.token}` }
      });

      const users = Array.isArray(res.data) ? res.data : (res.data?.users || []);
      // sort newest first by createdAt if present, fallback to _id
      users.sort((a, b) => {
        const da = new Date(a.createdAt || a._id || 0).getTime();
        const db = new Date(b.createdAt || b._id || 0).getTime();
        return db - da;
      });

      setOriginal(users);
      setList(applySearch(users, q));
    } catch (err) {
      console.warn("fetchUsers error", err?.response?.data || err?.message);
      Alert.alert("Error", "Failed to load users");
      setList([]);
      setOriginal([]);
    } finally {
      setLoading(false);
    }
  }

  function onSearch(text) {
    setQ(text);
    setList(applySearch(original, text));
  }

  function openDetail(user) {
    setSelectedUser(user);
    setDetailVisible(true);
  }
  async function handleCreate({
    name,
    email,
    password,
    role = "tourist",
    phone = "",
    location = "",
    profileUri = ""
  }) {
    if (!email || !password)
      return Alert.alert("Validation", "Email and password required");

    setCreating(true);
    try {
      const form = new FormData();
      const cleanRole = (role && typeof role === 'string') ? role : 'tourist';
      form.append("name", name || "");
      form.append("email", email);
      form.append("password", password);
      form.append("role", cleanRole);
      form.append("phone", phone || "");
      form.append("location", location || "");

      if (profileUri) {
        if (profileUri.startsWith("file") || profileUri.startsWith("content")) {
          const parts = profileUri.split(".");
          const ext = parts[parts.length - 1] || "jpg";
          const mime = ext.toLowerCase() === "png" ? "image/png" : "image/jpeg";
          form.append("profilePicture", { uri: profileUri, name: `profile.${ext}`, type: mime });
        } else if (profileUri.startsWith("http") || profileUri.startsWith("/uploads/")) {
          form.append("profilePicture", profileUri);
        } else {
          form.append("profilePicture", profileUri);
        }
      }

      const base = api.defaults?.baseURL || "";
      const token = auth?.token ? `Bearer ${auth.token}` : undefined;
      const headers = token ? { Authorization: token } : {};
      const resp = await fetch(`${base}/admin/create-user`, { method: 'POST', headers, body: form });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) throw new Error(data?.error || `Request failed (${resp.status})`);

      Alert.alert("Success", "User created");
      setCreateVisible(false); 
      fetchUsers();
    } catch (err) {
      console.warn("create user error", err?.response?.data || err?.message);
      Alert.alert("Error", err?.response?.data?.error || "Failed to create user");
    } finally {
      setCreating(false);
    }
  }

  function renderUser({ item }) {
    return (
      <TouchableOpacity style={styles.card} onPress={() => openDetail(item)}>
        <View style={styles.left}>
          {/* Avatar / profile image */}
          {(() => {
            let avatarUri = item?.profilePicture || '';
            const base = api.defaults?.baseURL || '';
            if (avatarUri && !avatarUri.startsWith('http') && !avatarUri.startsWith('file') && !avatarUri.startsWith('content')) {
              avatarUri = `${base}${avatarUri.startsWith('/') ? '' : '/'}${avatarUri}`;
            }
            if (avatarUri) {
              return (
                <Image source={{ uri: avatarUri }} style={styles.avatarImg} />
              );
            }
            return (
              <View style={styles.avatar}>
                <Text style={styles.avatarTxt}>{(item.name || item.email || 'U').toUpperCase()[0]}</Text>
              </View>
            );
          })()}

          <View style={{ marginLeft: 12 }}>
            <Text style={styles.name}>{item.name || item.email}</Text>
            <Text style={styles.email}>{item.email}</Text>
          </View>
        </View>

        <View style={styles.right}>
          <Text
            style={[
              styles.status,
              item.role === "provider"
                ? { color: "#F59E0B" }
                : item.role === "admin"
                ? { color: "#60A5FA" }
                : { color: "#34D399" }
            ]}
          >
            {item.role}
          </Text>
          <MaterialCommunityIcons
            name="chevron-right"
            size={18}
            color={colors.muted}
          />
        </View>
      </TouchableOpacity>
    );
  }

  const menuBtn = (
    <TouchableOpacity onPress={() => navigation.openDrawer?.()} style={styles.menuBtn}>
      <MaterialCommunityIcons name="menu" size={22} color={colors.text} />
    </TouchableOpacity>
  );

  return (
    <TouristBase title="Users" left={menuBtn}>
      {/* SEARCH BAR */}
      <View style={styles.search}>
        <MaterialCommunityIcons name="magnify" size={18} color={colors.muted} />
        <TextInput
          placeholder="Search users"
          placeholderTextColor={colors.muted}
          style={styles.searchInput}
          value={q}
          onChangeText={onSearch}
        />

        <TouchableOpacity
          onPress={() => setCreateVisible(true)}
          style={styles.addBtn}
        >
          <MaterialCommunityIcons name="plus" size={18} color="#fff" />
        </TouchableOpacity>
      </View>

      {/* REFRESH BUTTON */}
      <View style={styles.refreshRow}>
        <TouchableOpacity onPress={fetchUsers} style={styles.refreshBtn}>
          <Text style={styles.refreshTxt}>Refresh</Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <ActivityIndicator style={{ marginTop: 20 }} color={colors.primary} />
      ) : (
        <FlatList
          data={list}
          keyExtractor={(i) => i._id || i.id || i.email}
          renderItem={renderUser}
          contentContainerStyle={{ paddingBottom: 20 }}
          ListEmptyComponent={
            <Text style={styles.empty}>No users</Text>
          }
        />
      )}

      {/* CREATE USER MODAL */}
      <Modal visible={createVisible} animationType="slide" transparent>
        <View style={styles.modalWrap}>
          <View style={styles.modalCard}>
            <CreateUserForm
              onCancel={() => setCreateVisible(false)}
              onCreate={handleCreate}
              loading={creating}
            />
          </View>
        </View>
      </Modal>

      {/* USER DETAIL MODAL */}
      <Modal visible={detailVisible} animationType="slide" transparent>
        <View style={styles.modalWrap}>
          <View style={styles.modalCard}>
            {selectedUser ? (
              <UserDetailEditor user={selectedUser} onClose={() => setDetailVisible(false)} onSaved={fetchUsers} token={auth?.token} />
            ) : (
              <ActivityIndicator />
            )}
          </View>
        </View>
      </Modal>
    </TouristBase>
  );
}

// Detail editor inside modal
function UserDetailEditor({ user, onClose, onSaved, token }) {
  const { colors } = useTheme();
  const styles = createStyles(colors);
  const [name, setName] = useState(user?.name || '');
  const [email, setEmail] = useState(user?.email || '');
  const [role, setRole] = useState(user?.role || 'tourist');
  const [phone, setPhone] = useState(user?.phone || '');
  const [location, setLocation] = useState(user?.location || '');
  const [profileUri, setProfileUri] = useState(user?.profilePicture || '');
  const [isSuspended, setIsSuspended] = useState(!!user?.isSuspended);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [editMode, setEditMode] = useState(false);

  useEffect(() => {
    setName(user?.name || '');
    setEmail(user?.email || '');
    setRole(user?.role || 'tourist');
    setPhone(user?.phone || '');
    setLocation(user?.location || '');
    setProfileUri(user?.profilePicture || '');
    setIsSuspended(!!user?.isSuspended);
    setEditMode(false);
  }, [user?._id, user?.id]);

  // compute display URI for profile
  let displayProfile = profileUri;
  const base = api.defaults?.baseURL || '';
  if (displayProfile && !displayProfile.startsWith('http') && !displayProfile.startsWith('file') && !displayProfile.startsWith('content')) {
    displayProfile = `${base}${displayProfile.startsWith('/') ? '' : '/'}${displayProfile}`;
  }

  async function pickProfile() {
    try {
      if (Platform.OS === 'web') {
        Alert.alert('Not supported on web', 'Image picking is not available on web.');
        return;
      }
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      const status = perm?.status ?? (perm?.granted ? 'granted' : 'denied');
      if (status !== 'granted') {
        Alert.alert('Permission required', 'Allow access to photos.');
        return;
      }
      const mediaTypes = (ImagePicker.MediaType && ImagePicker.MediaType.Images)
        ? [ImagePicker.MediaType.Images]
        : (ImagePicker.MediaTypeOptions ? ImagePicker.MediaTypeOptions.Images : undefined);
      const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes, allowsEditing: true, quality: 0.8 });
      if (res?.canceled === false && Array.isArray(res.assets) && res.assets.length) setProfileUri(res.assets[0].uri);
      else if (res?.cancelled === false && res.uri) setProfileUri(res.uri);
    } catch (e) {
      Alert.alert('Image error', e?.message || 'Failed to pick image');
    }
  }

  async function save() {
    try {
      setSaving(true);
      const form = new FormData();
      form.append('name', name || '');
      // backend allows admin to change email
      if (email) form.append('email', String(email));
      if (role) form.append('role', String(role));
      form.append('isSuspended', String(isSuspended));
      form.append('phone', phone || '');
      form.append('location', location || '');

      if (profileUri) {
        if (profileUri.startsWith('file') || profileUri.startsWith('content')) {
          const ext = (profileUri.split('.').pop() || 'jpg').toLowerCase();
          const mime = ext === 'png' ? 'image/png' : 'image/jpeg';
          form.append('profilePicture', { uri: profileUri, name: `profile.${ext}`, type: mime });
        } else {
          form.append('profilePicture', profileUri);
        }
      }

      const base = api.defaults?.baseURL || '';
      const headers = token ? { Authorization: `Bearer ${token}` } : {};
      const resp = await fetch(`${base}/users/${user._id || user.id}`, { method: 'PATCH', headers, body: form });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) throw new Error(data?.error || `Request failed (${resp.status})`);
      Alert.alert('Saved', 'User updated');
      onSaved?.();
      setEditMode(false);
    } catch (e) {
      Alert.alert('Error', e?.message || 'Failed to update user');
    } finally {
      setSaving(false);
    }
  }

  async function toggleSuspend() {
    const next = !isSuspended;
    const title = next ? 'Pause user' : 'Unpause user';
    const msg = next
      ? 'This user will not be able to log in. Continue?'
      : 'Allow this user to log in again?';
    Alert.alert(title, msg, [
      { text: 'Cancel', style: 'cancel' },
      { text: next ? 'Pause' : 'Unpause', style: 'destructive', onPress: async () => {
        try {
          setSaving(true);
          const headers = token ? { Authorization: `Bearer ${token}` } : {};
          const resp = await api.patch(`/users/${user._id || user.id}`, null, { headers, params: { isSuspended: String(next) } });
          const updated = resp?.data?.user;
          setIsSuspended(updated?.isSuspended ?? next);
          Alert.alert('Updated', next ? 'User paused' : 'User unpaused');
          onSaved?.();
        } catch (e) {
          Alert.alert('Error', e?.response?.data?.error || e?.message || 'Failed to update');
        } finally {
          setSaving(false);
        }
      } }
    ]);
  }

  async function removeUser() {
    Alert.alert('Delete user', 'Are you sure?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: async () => {
        try {
          setDeleting(true);
          const headers = token ? { Authorization: `Bearer ${token}` } : {};
          await api.delete(`/users/${user._id || user.id}`, { headers });
          Alert.alert('Deleted', 'User removed');
          onSaved?.();
          onClose?.();
        } catch (e) {
          Alert.alert('Error', e?.response?.data?.error || e?.message || 'Failed to delete');
        } finally {
          setDeleting(false);
        }
      } }
    ]);
  }

  return (
    <View>
      <Text style={styles.sectionTitle}>User details</Text>
      {!editMode ? (
        <View>
          {displayProfile ? (
            <View style={{ alignItems: 'center', marginBottom: 10 }}>
              <Image source={{ uri: displayProfile }} style={{ width: 96, height: 96, borderRadius: 12 }} />
            </View>
          ) : null}

          <View style={styles.detailRow}><Text style={styles.detailLabel}>Name</Text><Text style={styles.detailValue}>{name || '—'}</Text></View>
          <View style={styles.detailRow}><Text style={styles.detailLabel}>Email</Text><Text style={styles.detailValue}>{email || '—'}</Text></View>
          <View style={styles.detailRow}><Text style={styles.detailLabel}>Role</Text><Text style={styles.detailValue}>{role || '—'}</Text></View>
          <View style={styles.detailRow}><Text style={styles.detailLabel}>Number</Text><Text style={styles.detailValue}>{phone || '—'}</Text></View>
          <View style={styles.detailRow}><Text style={styles.detailLabel}>Location</Text><Text style={styles.detailValue}>{location || '—'}</Text></View>
          <View style={styles.detailRow}><Text style={styles.detailLabel}>Status</Text><Text style={styles.detailValue}>{isSuspended ? 'Paused' : 'Active'}</Text></View>

          <View style={styles.actionRow}>
            <TouchableOpacity onPress={onClose} style={{ padding: 10 }}>
              <Text style={{ color: colors.muted }}>Close</Text>
            </TouchableOpacity>
            <View style={styles.actionGroup}>
              <TouchableOpacity onPress={toggleSuspend} disabled={saving || deleting} style={[styles.actionBtn, { backgroundColor: isSuspended ? '#10B981' : '#F59E0B' }]}>
                <Text style={styles.actionBtnText}>{isSuspended ? 'Unpause' : 'Pause'}</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={removeUser} disabled={deleting || saving} style={[styles.actionBtn, { backgroundColor: '#EF4444' }]}>
                <Text style={styles.actionBtnText}>{deleting ? 'Deleting...' : 'Delete'}</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => setEditMode(true)} disabled={saving || deleting} style={[styles.actionBtn, { backgroundColor: '#4F46E5' }]}>
                <Text style={styles.actionBtnText}>Update</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      ) : (
        <View>
          <Text style={styles.formLabel}>Profile picture</Text>
          <TouchableOpacity onPress={pickProfile} style={[styles.uploadBtn, { backgroundColor: colors.glass }]}>
            <Text style={{ color: colors.text }}>{profileUri ? 'Change image' : 'Pick image'}</Text>
          </TouchableOpacity>
          {displayProfile ? <View style={{ alignItems: 'center', marginBottom: 10 }}><Image source={{ uri: displayProfile }} style={{ width: 96, height: 96, borderRadius: 12 }} /></View> : null}

          <Text style={styles.formLabel}>Full name</Text>
          <TextInput style={styles.formInput} value={name} onChangeText={setName} placeholder="Name" placeholderTextColor={colors.muted} />

          <Text style={styles.formLabel}>Email</Text>
          <TextInput style={styles.formInput} value={email} onChangeText={setEmail} placeholder="email" autoCapitalize="none" placeholderTextColor={colors.muted} />

          <Text style={styles.formLabel}>Role</Text>
          <View style={{ flexDirection: 'row', marginBottom: 10 }}>
            {['tourist','provider','admin'].map(r => (
              <TouchableOpacity key={r} onPress={() => setRole(r)} style={[styles.roleBtn, role === r && styles.roleBtnActive]}>
                <Text style={{ color: role === r ? '#fff' : colors.muted }}>{r}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={styles.formLabel}>Number</Text>
          <TextInput style={styles.formInput} value={phone} onChangeText={setPhone} placeholder="phone number" placeholderTextColor={colors.muted} keyboardType="phone-pad" />

          <Text style={styles.formLabel}>Location</Text>
          <TextInput style={styles.formInput} value={location} onChangeText={setLocation} placeholder="location" placeholderTextColor={colors.muted} />

          <View style={styles.actionRow}>
            <TouchableOpacity onPress={() => setEditMode(false)} style={{ padding: 10 }}>
              <Text style={{ color: colors.muted }}>Back</Text>
            </TouchableOpacity>
            <View style={styles.actionGroup}>
              <TouchableOpacity onPress={removeUser} disabled={deleting || saving} style={[styles.actionBtn, { backgroundColor: '#EF4444' }]}>
                <Text style={styles.actionBtnText}>{deleting ? 'Deleting...' : 'Delete'}</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={save} disabled={saving || deleting} style={[styles.actionBtn, { backgroundColor: '#4F46E5' }]}>
                <Text style={styles.actionBtnText}>{saving ? 'Updating...' : 'Update'}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      )}
    </View>
  );
}

function CreateUserForm({ onCancel, onCreate, loading }) {
  const { colors } = useTheme();
  const styles = createStyles(colors);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState("tourist");
  const [phone, setPhone] = useState("");
  const [location, setLocation] = useState("");
  const [profileUri, setProfileUri] = useState("");

  async function pickProfile() {
    try {
      if (Platform.OS === 'web') {
        Alert.alert('Not supported on web', 'Image picking is not available on web. Please test on an Android/iOS device or simulator.');
        return;
      }
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      const status = perm?.status ?? (perm?.granted ? 'granted' : 'denied');
      if (status !== 'granted') {
        Alert.alert('Permission required', 'Allow access to photos.');
        return;
      }
      const mediaTypes = (ImagePicker.MediaType && ImagePicker.MediaType.Images)
        ? [ImagePicker.MediaType.Images]
        : (ImagePicker.MediaTypeOptions ? ImagePicker.MediaTypeOptions.Images : undefined);
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes,
        allowsEditing: true,
        quality: 0.8
      });
      if (res?.canceled === false && Array.isArray(res.assets) && res.assets.length) {
        setProfileUri(res.assets[0].uri);
      } else if (res?.cancelled === false && res.uri) {
        setProfileUri(res.uri);
      }
    } catch (e) {
      console.warn('[CreateUser] pick image', e?.message || e);
      Alert.alert('Image error', e?.message || 'Failed to pick image');
    }
  }

  // compute display for preview (prefix backend for relative path)
  let displayProfile = profileUri;
  const base = api.defaults?.baseURL || "";
  if (displayProfile && !displayProfile.startsWith("http") && !displayProfile.startsWith("file") && !displayProfile.startsWith("content")) {
    displayProfile = `${base}${displayProfile.startsWith("/") ? "" : "/"}${displayProfile}`;
  }

  return (
    <View>
      <Text style={styles.sectionTitle}>
        Create user
      </Text>

      <Text style={styles.formLabel}>Full name</Text>
      <TextInput
        style={styles.formInput}
        value={name}
        onChangeText={setName}
        placeholder="Name"
        placeholderTextColor={colors.muted}
      />

      <Text style={styles.formLabel}>Email</Text>
      <TextInput
        style={styles.formInput}
        value={email}
        onChangeText={setEmail}
        placeholder="email"
        autoCapitalize="none"
        placeholderTextColor={colors.muted}
      />

      <Text style={styles.formLabel}>Password</Text>
      <TextInput
        style={styles.formInput}
        value={password}
        onChangeText={setPassword}
        placeholder="password"
        secureTextEntry
        placeholderTextColor={colors.muted}
      />

      <Text style={styles.formLabel}>Number</Text>
      <TextInput
        style={styles.formInput}
        value={phone}
        onChangeText={setPhone}
        placeholder="phone number"
        placeholderTextColor={colors.muted}
        keyboardType="phone-pad"
      />

      <Text style={styles.formLabel}>Location</Text>
      <TextInput
        style={styles.formInput}
        value={location}
        onChangeText={setLocation}
        placeholder="location"
        placeholderTextColor={colors.muted}
      />

      <Text style={styles.formLabel}>Profile picture</Text>
      <TouchableOpacity
        style={[styles.uploadBtn, { backgroundColor: colors.glass }]}
        onPress={pickProfile}
      >
        <Text style={{ color: colors.text }}>{profileUri ? "Change image" : "Pick image"}</Text>
      </TouchableOpacity>
      {displayProfile ? (
        <View style={{ alignItems: 'center', marginBottom: 10 }}>
          <Image source={{ uri: displayProfile }} style={{ width: 96, height: 96, borderRadius: 12 }} />
        </View>
      ) : null}

      <Text style={styles.formLabel}>Role</Text>
      <View style={{ flexDirection: "row", marginBottom: 10 }}>
        {["tourist", "provider", "admin"].map((r) => (
          <TouchableOpacity
            key={r}
            onPress={() => setRole(r)}
            style={[
              styles.roleBtn,
              role === r && styles.roleBtnActive
            ]}
          >
            <Text style={{ color: role === r ? "#fff" : colors.muted }}>
              {r}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <View style={{ flexDirection: "row", justifyContent: "flex-end" }}>
        <TouchableOpacity
          onPress={onCancel}
          style={{ padding: 10, marginRight: 8 }}
        >
          <Text style={{ color: colors.muted }}>Cancel</Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => onCreate({ name, email, password, role, phone, location, profileUri })}
          style={{ backgroundColor: colors.primary, padding: 10, borderRadius: 8 }}
          disabled={loading}
        >
          <Text style={{ color: "#fff" }}>
            {loading ? "Creating..." : "Create"}
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const createStyles = (colors) => StyleSheet.create({
  menuBtn: { padding: 6, marginRight: 6 },

  search: {
    marginBottom: 12,
    padding: 10,
    backgroundColor: colors.cardBg,
    borderRadius: 12,
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: colors.border
  },
  searchInput: { marginLeft: 10, color: colors.text, flex: 1 },
  addBtn: {
    marginLeft: 8,
    backgroundColor: colors.primary,
    padding: 10,
    borderRadius: 10
  },

  refreshRow: { marginBottom: 8, flexDirection: "row", justifyContent: "flex-end" },
  refreshBtn: { backgroundColor: colors.success, paddingVertical: 8, paddingHorizontal: 12, borderRadius: 8 },
  refreshTxt: { color: "#FFFFFF", fontWeight: "800" },

  card: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 12,
    backgroundColor: colors.cardBg,
    borderRadius: 12,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: colors.border
  },

  left: { flexDirection: "row", alignItems: "center" },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.glass
  },
  avatarTxt: { color: colors.text, fontWeight: "700" },
  avatarImg: { width: 44, height: 44, borderRadius: 10, backgroundColor: colors.glass },
  name: { color: colors.text, fontWeight: "700" },
  email: { color: colors.muted, fontSize: 12 },

  right: { alignItems: "flex-end" },
  status: { fontWeight: "700", textTransform: "capitalize", marginBottom: 6 },

  modalWrap: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    alignItems: "center"
  },
  modalCard: {
    width: "92%",
    backgroundColor: colors.cardBg,
    padding: 14,
    borderRadius: 12,
    maxHeight: "85%"
  },

  sectionTitle: { fontWeight: "800", fontSize: 16, marginBottom: 8, color: colors.text },
  uploadBtn: { padding: 10, borderRadius: 8, alignItems: 'center', marginBottom: 10 },
  formLabel: { color: colors.muted, fontSize: 12, marginBottom: 6 },
  formInput: {
    backgroundColor: colors.cardBg,
    padding: 10,
    borderRadius: 8,
    color: colors.text,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: colors.border
  },

  roleBtn: {
    padding: 8,
    borderRadius: 8,
    marginRight: 8,
    backgroundColor: colors.glass
  },
  roleBtnActive: {
    backgroundColor: colors.primary
  },
  detailRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  detailLabel: { color: colors.muted, fontSize: 12 },
  detailValue: { color: colors.text, fontWeight: '700', maxWidth: '60%', textAlign: 'right' },
  actionRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 12, flexWrap: 'wrap', gap: 8 },
  actionGroup: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'flex-end', flex: 1 },
  actionBtn: { paddingVertical: 8, paddingHorizontal: 10, borderRadius: 8, minWidth: 80, alignItems: 'center' },
  actionBtnText: { color: '#fff', fontWeight: '700' },
  empty: { color: colors.muted, textAlign: "center", marginTop: 40 }
});
