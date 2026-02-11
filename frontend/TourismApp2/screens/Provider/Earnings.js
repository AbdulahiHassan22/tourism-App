import React, { useEffect, useState, useContext, useMemo } from "react";
import { View, Text, FlatList, ActivityIndicator, StyleSheet, TouchableOpacity, TextInput, ScrollView } from "react-native";
import TouristBase from "../Tourist/TouristBase";
import api from "../../api/client";
import { AuthContext } from "../../context/AuthContext";

export default function Earnings() {
  const { auth } = useContext(AuthContext);
  const [loading, setLoading] = useState(true);
  const [list, setList] = useState([]);
  const [range, setRange] = useState(null); // 'week' | 'month' | 'year' | null
  const [query, setQuery] = useState("");

  async function load() {
    setLoading(true);
    try {
      const providerId = auth?.user?.id || auth?.user?._id;
      if (!providerId) {
        setList([]);
        setLoading(false);
        return;
      }
      const res = await api.get(`/bookings?providerId=${providerId}`, {
        headers: auth?.token ? { Authorization: `Bearer ${auth.token}` } : {}
      });
      const bookings = Array.isArray(res.data) ? res.data : [];
      setList(bookings);
    } catch (err) {
      console.warn("Earnings load", err?.response?.data || err?.message);
      setList([]);
    } finally { setLoading(false); }
  }

  useEffect(() => { load(); }, [auth?.user]);

  function getPaidTimestamp(b) {
    // prefer updatedAt when paymentRef exists (tourist submitted reference), fallback to createdAt
    if (b?.paymentRef) {
      const d = new Date(b.updatedAt || b.createdAt || null);
      if (!isNaN(d.getTime())) return d.getTime();
    }
    const d = new Date(b?.createdAt || null);
    return isNaN(d.getTime()) ? 0 : d.getTime();
  }

  const filtered = useMemo(() => {
    const dayMs = 24*3600*1000;
    const startOfDay = (ms) => { const d = new Date(ms); d.setHours(0,0,0,0); return d.getTime(); };
    const todayStart = startOfDay(Date.now());
    const weekCutoff = todayStart - 6*dayMs;
    const startOfMonth = (() => { const d = new Date(); d.setDate(1); d.setHours(0,0,0,0); return d.getTime(); })();
    const startOfYear = (() => { const d = new Date(); d.setMonth(0,1); d.setHours(0,0,0,0); return d.getTime(); })();

    const q = (query || '').trim().toLowerCase();
    let rows = (list || []).filter(b => !!b.paymentRef);

    if (q) {
      rows = rows.filter(b => {
        const t = b.tourist || {};
        const name = String(t.name || '').toLowerCase();
        const email = String(t.email || '').toLowerCase();
        const ref = String(b.paymentRef || '').toLowerCase();
        return name.includes(q) || email.includes(q) || ref.includes(q);
      });
    }
    rows = rows.sort((a, b) => getPaidTimestamp(b) - getPaidTimestamp(a));
    if (!range) return rows;

    return rows.filter(b => {
      const ts = getPaidTimestamp(b);
      const day = startOfDay(ts);
      if (range === 'week') return day >= weekCutoff;
      if (range === 'month') return day >= startOfMonth;
      if (range === 'year') return day >= startOfYear;
      return true;
    });
  }, [list, range, query]);

  const earningsTotal = useMemo(() => {
    return filtered.reduce((sum, b) => {
      const isConfirmed = String(b.status || '').toLowerCase().includes('confirm');
      return isConfirmed ? sum + (Number(b.amount) || 0) : sum;
    }, 0);
  }, [filtered]);

  function renderRow({ item }) {
    const tourist = item.tourist || {};
    const name = tourist.name || tourist.email || '—';
    const email = tourist.email || '—';
    const ref = item.paymentRef || '—';
    const amount = Number(item.amount) || Number(item.tour?.price || 0) * (Number(item.seatsBooked || 1));
    return (
      <View style={styles.row}>
        <Text style={[styles.cell, styles.colName]} numberOfLines={1}>{name}</Text>
        <Text style={[styles.cell, styles.colEmail]} numberOfLines={1}>{email}</Text>
        <Text style={[styles.cell, styles.colRef]} numberOfLines={1}>{ref}</Text>
        <Text style={[styles.cell, styles.colAmount]} numberOfLines={1}>${amount}</Text>
      </View>
    );
  }

  if (loading) return <TouristBase title="Earnings"><ActivityIndicator color="#4F46E5" /></TouristBase>;

  return (
    <TouristBase title="Earnings">
      <View style={styles.header}>
        <Text style={styles.totalLabel}>Earnings</Text>
        <Text style={styles.totalValue}>${earningsTotal}</Text>
      </View>

      <View style={styles.filtersRow}>
        {['week','month','year'].map(r => (
          <TouchableOpacity key={r} style={[styles.rangeBtn, range === r && styles.rangeBtnActive]} onPress={() => setRange(prev => prev === r ? null : r)}>
            <Text style={range === r ? styles.rangeTxtActive : styles.rangeTxt}>{r === 'week' ? 'Last week' : r === 'month' ? 'Last month' : 'Last year'}</Text>
          </TouchableOpacity>
        ))}
        <TouchableOpacity style={styles.refreshBtn} onPress={load}><Text style={styles.refreshTxt}>Refresh</Text></TouchableOpacity>
      </View>

      <View style={styles.searchRow}>
        <TextInput
          placeholder="Search by name, email, or reference"
          placeholderTextColor="#6B7280"
          value={query}
          onChangeText={setQuery}
          style={styles.searchInput}
        />
      </View>

      <ScrollView horizontal contentContainerStyle={styles.tableScroll} showsHorizontalScrollIndicator>
        <View>
          <View style={styles.tableHeader}>
            <Text style={[styles.headCell, styles.colName]}>Name</Text>
            <Text style={[styles.headCell, styles.colEmail]}>Email</Text>
            <Text style={[styles.headCell, styles.colRef]}>Reference</Text>
            <Text style={[styles.headCell, styles.colAmount]}>Amount</Text>
          </View>

          <FlatList
            data={filtered}
            keyExtractor={b => String(b._id || b.id)}
            renderItem={renderRow}
            ListEmptyComponent={<Text style={{ color: '#6B7280', textAlign: 'center', marginTop: 16 }}>No payments found</Text>}
          />
        </View>
      </ScrollView>
    </TouristBase>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', paddingHorizontal: 16, marginTop: 8 },
  totalLabel: { color: '#374151', fontSize: 14 },
  totalValue: { color: '#111827', fontWeight: '800', fontSize: 20 },
  filtersRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, marginTop: 8, flexWrap: 'wrap' },
  rangeBtn: { paddingVertical: 8, paddingHorizontal: 12, borderRadius: 8, backgroundColor: 'rgba(255,255,255,0.02)', marginRight: 8, marginTop: 6 },
  rangeBtnActive: { backgroundColor: '#4F46E5' },
  rangeTxt: { color: '#374151' },
  rangeTxtActive: { color: '#fff' },
  refreshBtn: { marginLeft: 8, backgroundColor: '#34D399', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8, marginTop: 6 },
  refreshTxt: { color: '#071032', fontWeight: '800' },
  searchRow: { paddingHorizontal: 16, marginTop: 12 },
  searchInput: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E5E7EB', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, color: '#111827' },
  tableHeader: { flexDirection: 'row', paddingHorizontal: 16, marginTop: 12, backgroundColor: '#F9FAFB', borderTopWidth: 1, borderTopColor: '#E5E7EB', borderBottomWidth: 1, borderBottomColor: '#E5E7EB', paddingVertical: 10, borderRadius: 10 },
  headCell: { color: '#6B7280', fontWeight: '700' },
  row: { flexDirection: 'row', paddingHorizontal: 16, paddingVertical: 12, borderBottomColor: '#E5E7EB', borderBottomWidth: StyleSheet.hairlineWidth, backgroundColor: '#FFFFFF' },
  cell: { color: '#111827', marginRight: 8 },
  tableScroll: { paddingRight: 24 },
  colName: { width: 220 },
  colEmail: { width: 260 },
  colRef: { width: 220 },
  colAmount: { width: 100, textAlign: 'right' }
});
