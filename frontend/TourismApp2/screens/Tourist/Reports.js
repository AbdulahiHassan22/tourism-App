import React, { useEffect, useMemo, useState, useContext } from "react";
import { View, Text, FlatList, TouchableOpacity, StyleSheet, ActivityIndicator } from "react-native";
import TouristBase from "./TouristBase";
import api from "../../api/client";
import { AuthContext } from "../../context/AuthContext";
import { useNavigation } from "@react-navigation/native";

export default function Reports() {
  const { auth } = useContext(AuthContext);
  const navigation = useNavigation();
  const [loading, setLoading] = useState(true);
  const [list, setList] = useState([]);
  const [range, setRange] = useState(null); // 'week' | 'month' | 'year' | null

  async function load() {
    setLoading(true);
    try {
      const touristId = auth?.user?.id || auth?.user?._id;
      if (!touristId) { setList([]); setLoading(false); return; }
      const res = await api.get(`/bookings?touristId=${touristId}`, {
        headers: auth?.token ? { Authorization: `Bearer ${auth.token}` } : {}
      });
      const data = Array.isArray(res.data) ? res.data : [];
      setList(data);
    } catch (err) {
      console.warn('Reports load', err?.response?.data || err?.message);
      setList([]);
    } finally { setLoading(false); }
  }

  useEffect(() => { load(); }, [auth?.user]);

  function paidTimestamp(b) {
    const d = new Date(b?.updatedAt || b?.createdAt || null);
    return isNaN(d.getTime()) ? 0 : d.getTime();
  }

  function confirmedAmount(b) {
    const confirmed = String(b.status || '').toLowerCase().includes('confirm');
    return confirmed ? (Number(b.amount) || 0) : 0;
  }

  const filtered = useMemo(() => {
    const rows = (list || []).filter(b => String(b.status || '').toLowerCase().includes('confirm'));
    if (!range) return rows;
    const now = Date.now();
    const dayMs = 24*3600*1000;
    let fromMs = 0;
    if (range === 'week') fromMs = now - 7*dayMs;
    if (range === 'month') fromMs = now - 30*dayMs;
    if (range === 'year') fromMs = now - 365*dayMs;
    return rows.filter(b => {
      const ts = paidTimestamp(b);
      return ts >= fromMs && ts <= now;
    });
  }, [list, range]);

  const totalSpent = useMemo(() => filtered.reduce((sum, b) => sum + confirmedAmount(b), 0), [filtered]);

  if (loading) return <TouristBase title="Reports" showBack onBack={() => navigation.goBack()}><ActivityIndicator color="#4F46E5" /></TouristBase>;

  return (
    <TouristBase title="Reports" showBack onBack={() => navigation.goBack()}>
      <View style={styles.header}>
        <Text style={styles.totalLabel}>Total spent</Text>
        <Text style={styles.totalValue}>${totalSpent}</Text>
      </View>

      <View style={styles.rangeRow}>
        {['week','month','year'].map(r => (
          <TouchableOpacity key={r} style={[styles.rangeBtn, range === r && styles.rangeBtnActive]} onPress={() => setRange(prev => prev === r ? null : r)}>
            <Text style={range === r ? styles.rangeTxtActive : styles.rangeTxt}>{r === 'week' ? 'Last week' : r === 'month' ? 'Last month' : 'Last year'}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <View style={styles.tableHeader}>
        <Text style={[styles.headCell, { flex: 1.4 }]}>Tour</Text>
        <Text style={[styles.headCell, { flex: 0.9 }]}>Status</Text>
        <Text style={[styles.headCell, { flex: 0.7, textAlign: 'right' }]}>Amount</Text>
      </View>

      <FlatList
        data={filtered}
        keyExtractor={(b) => String(b._id || b.id)}
        ListEmptyComponent={<Text style={styles.empty}>No confirmed bookings</Text>}
        renderItem={({ item }) => (
          <View style={styles.row}>
            <Text style={[styles.cell, { flex: 1.4 }]} numberOfLines={1}>{item.tour?.title || 'Tour'}</Text>
            <Text style={[styles.cell, { flex: 0.9 }]} numberOfLines={1}>{item.status || '—'}</Text>
            <Text style={[styles.cell, { flex: 0.7, textAlign: 'right' }]}>${confirmedAmount(item)}</Text>
          </View>
        )}
      />
    </TouristBase>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', paddingHorizontal: 16, marginTop: 8 },
  totalLabel: { color: '#374151', fontSize: 14 },
  totalValue: { color: '#111827', fontWeight: '800', fontSize: 20 },
  rangeRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', paddingHorizontal: 16, marginTop: 8, gap: 8 },
  rangeBtn: { paddingVertical: 8, paddingHorizontal: 12, borderRadius: 8, borderWidth: 1, borderColor: '#E5E7EB', backgroundColor: '#FFFFFF' },
  rangeBtnActive: { backgroundColor: '#4F46E5', borderColor: '#4F46E5' },
  rangeTxt: { color: '#111827' },
  rangeTxtActive: { color: '#FFFFFF' },
  tableHeader: { flexDirection: 'row', paddingHorizontal: 16, marginTop: 12, backgroundColor: '#F9FAFB', borderTopWidth: 1, borderTopColor: '#E5E7EB', borderBottomWidth: 1, borderBottomColor: '#E5E7EB', paddingVertical: 10, borderRadius: 10 },
  headCell: { color: '#6B7280', fontWeight: '700' },
  row: { flexDirection: 'row', paddingHorizontal: 16, paddingVertical: 12, borderBottomColor: '#E5E7EB', borderBottomWidth: StyleSheet.hairlineWidth, backgroundColor: '#FFFFFF' },
  cell: { color: '#111827' },
  empty: { color: '#6B7280', textAlign: 'center', marginTop: 12 }
});
