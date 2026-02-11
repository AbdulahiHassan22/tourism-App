import React, { useEffect, useMemo, useState, useContext } from "react";
import { View, Text, FlatList, TouchableOpacity, StyleSheet, ActivityIndicator, Alert, Platform } from "react-native";
import DateTimePicker, { DateTimePickerAndroid } from "@react-native-community/datetimepicker";
import * as FileSystem from "expo-file-system/legacy";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import TouristBase from "../Tourist/TouristBase";
import api from "../../api/client";
import { AuthContext } from "../../context/AuthContext";
import { useNavigation } from "@react-navigation/native";

export default function Reports() {
  const { auth } = useContext(AuthContext);
  const navigation = useNavigation();
  const [loading, setLoading] = useState(true);
  const [list, setList] = useState([]);
  const [fromDate, setFromDate] = useState(null);
  const [toDate, setToDate] = useState(null);
  const [pickerMode, setPickerMode] = useState(null); // 'from' | 'to'
  const [range, setRange] = useState(null); // 'week' | 'month' | 'year' | null

  async function load() {
    setLoading(true);
    try {
      const providerId = auth?.user?.id || auth?.user?._id;
      if (!providerId) { setList([]); setLoading(false); return; }
      const res = await api.get(`/bookings?providerId=${providerId}`, {
        headers: auth?.token ? { Authorization: `Bearer ${auth.token}` } : {}
      });
      setList(Array.isArray(res.data) ? res.data : []);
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
    if (!confirmed) return 0;
    return Number(b.amount) || 0;
  }

  const data = useMemo(() => {
    const rows = (list || []).filter(b => !!b.paymentRef);
    return rows.sort((a, b) => paidTimestamp(b) - paidTimestamp(a));
  }, [list]);

  const filterActive = (!!fromDate && !!toDate) || !!range;
  const filtered = useMemo(() => {
    if (!filterActive) return data;
    const now = Date.now();
    let fromMs = 0;
    let toMs = now;
    if (fromDate && toDate) {
      const from = new Date(fromDate); from.setHours(0,0,0,0);
      const to = new Date(toDate); to.setHours(23,59,59,999);
      fromMs = from.getTime();
      toMs = to.getTime();
    } else if (range) {
      const dayMs = 24*3600*1000;
      if (range === 'week') fromMs = now - 7*dayMs;
      if (range === 'month') fromMs = now - 30*dayMs;
      if (range === 'year') fromMs = now - 365*dayMs;
    }
    return data.filter(b => {
      const ts = paidTimestamp(b);
      return ts >= fromMs && ts <= toMs;
    });
  }, [data, filterActive, fromDate, toDate]);

  const totals = useMemo(() => {
    const now = Date.now();
    const dayMs = 24*3600*1000;
    const weekFrom = now - 7*dayMs;
    const monthFrom = now - 30*dayMs;
    const yearFrom = now - 365*dayMs;

    const sumRange = (fromMs, toMs) => data.reduce((sum, b) => {
      const ts = paidTimestamp(b);
      if (ts >= fromMs && ts <= toMs) return sum + confirmedAmount(b);
      return sum;
    }, 0);

    const week = sumRange(weekFrom, now);
    const month = sumRange(monthFrom, now);
    const year = sumRange(yearFrom, now);

    const prevWeek = sumRange(weekFrom - 7*dayMs, weekFrom - 1);
    const prevMonth = sumRange(monthFrom - 30*dayMs, monthFrom - 1);
    const prevYear = sumRange(yearFrom - 365*dayMs, yearFrom - 1);

    return { week, month, year, prevWeek, prevMonth, prevYear };
  }, [data]);

  const filteredTotal = useMemo(() => filtered.reduce((sum, b) => sum + confirmedAmount(b), 0), [filtered]);

  function showPicker(target) {
    if (Platform.OS === 'android' && DateTimePickerAndroid?.open) {
      DateTimePickerAndroid.open({
        value: target === 'from' ? (fromDate || new Date()) : (toDate || new Date()),
        mode: 'date',
        onChange: (event, selected) => {
          if (event?.type === 'dismissed' || !selected) return;
          target === 'from' ? setFromDate(selected) : setToDate(selected);
        }
      });
      return;
    }
    setPickerMode(target);
  }

  function onChangeInline(event, selected) {
    if (event?.type === 'dismissed') { setPickerMode(null); return; }
    if (!selected) { setPickerMode(null); return; }
    if (pickerMode === 'from') setFromDate(selected);
    if (pickerMode === 'to') setToDate(selected);
    if (Platform.OS === 'ios') setPickerMode(null);
  }

  async function exportCSV() {
    try {
      const rows = filtered.map(b => {
        const t = b.tourist || {};
        const date = new Date(paidTimestamp(b)).toLocaleDateString();
        return [date, t.name || '', t.email || '', confirmedAmount(b), b.status || '', b.paymentRef || ''].join(',');
      });
      const header = 'Date,Name,Email,Amount,Status,Reference\n';
      const csv = header + rows.join('\n');
      const fileUri = FileSystem.documentDirectory + `report-${Date.now()}.csv`;
      await FileSystem.writeAsStringAsync(fileUri, csv);
      Alert.alert('Exported', `Saved to: ${fileUri}`);
    } catch (e) {
      Alert.alert('Export failed', e?.message || 'Could not export CSV');
    }
  }

  async function exportPDF() {
    try {
      Alert.alert('Export unavailable', 'PDF export requires a custom dev client (Expo Sharing/Print native modules). Use CSV export instead.');
    } catch (e) {
      Alert.alert('Export failed', e?.message || 'Could not export PDF');
    }
  }

  function sectionCard(title, amount, prevAmount) {
    const up = amount >= prevAmount;
    const max = Math.max(totals.week, totals.month, totals.year, 1);
    const barPct = Math.min(1, amount / max) * 100;
    return (
      <View style={styles.sectionCard}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>{title}</Text>
          <View style={styles.sectionTrend}>
            <MaterialCommunityIcons name={up ? 'trending-up' : 'trending-down'} size={18} color={up ? '#10B981' : '#EF4444'} />
            <Text style={[styles.sectionAmount, { color: up ? '#10B981' : '#EF4444' }]}>${amount}</Text>
          </View>
        </View>
        <View style={styles.barWrap}>
          <View style={[styles.barFill, { width: `${barPct}%` }]} />
        </View>
      </View>
    );
  }

  if (loading) return <TouristBase title="Reports" showBack onBack={() => navigation.goBack()}><ActivityIndicator color="#4F46E5" /></TouristBase>;

  return (
    <TouristBase title="Reports" showBack onBack={() => navigation.goBack()}>
      <View style={styles.filterRow}>
        <TouchableOpacity style={styles.dateBtn} onPress={() => showPicker('from')}>
          <Text style={styles.dateTxt}>{fromDate ? new Date(fromDate).toLocaleDateString() : 'From date'}</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.dateBtn} onPress={() => showPicker('to')}>
          <Text style={styles.dateTxt}>{toDate ? new Date(toDate).toLocaleDateString() : 'To date'}</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.clearBtn} onPress={() => { setFromDate(null); setToDate(null); }}>
          <Text style={styles.clearTxt}>Clear</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.rangeRow}>
        {['week','month','year'].map(r => (
          <TouchableOpacity key={r} style={[styles.rangeBtn, range === r && styles.rangeBtnActive]} onPress={() => { setRange(prev => prev === r ? null : r); setFromDate(null); setToDate(null); }}>
            <Text style={range === r ? styles.rangeTxtActive : styles.rangeTxt}>{r === 'week' ? 'Last week' : r === 'month' ? 'Last month' : 'Last year'}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {pickerMode && Platform.OS === 'ios' && (
        <DateTimePicker
          value={pickerMode === 'from' ? (fromDate || new Date()) : (toDate || new Date())}
          mode="date"
          display="spinner"
          onChange={onChangeInline}
        />
      )}

      {!filterActive ? (
        <View>
          {sectionCard('Last week', totals.week, totals.prevWeek)}
          {sectionCard('Last month', totals.month, totals.prevMonth)}
          {sectionCard('Last year', totals.year, totals.prevYear)}
        </View>
      ) : (
        <View style={styles.sectionCard}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Filtered results</Text>
            <Text style={styles.sectionAmount}>${filteredTotal}</Text>
          </View>
          <View style={styles.barWrap}>
            <View style={[styles.barFill, { width: '100%' }]} />
          </View>
        </View>
      )}

      <View style={styles.exportRow}>
        <TouchableOpacity style={styles.exportBtn} onPress={exportCSV}><Text style={styles.exportTxt}>Export Excel (CSV)</Text></TouchableOpacity>
        <TouchableOpacity style={styles.exportBtn} onPress={exportPDF}><Text style={styles.exportTxt}>Export PDF</Text></TouchableOpacity>
      </View>

      <View style={styles.tableHeader}>
        <Text style={[styles.headCell, { flex: 1 }]}>Date</Text>
        <Text style={[styles.headCell, { flex: 1.2 }]}>Name</Text>
        <Text style={[styles.headCell, { flex: 1.2 }]}>Email</Text>
        <Text style={[styles.headCell, { flex: 0.7, textAlign: 'right' }]}>Amount</Text>
      </View>
      <FlatList
        data={filtered}
        keyExtractor={(b) => String(b._id || b.id)}
        ListEmptyComponent={<Text style={styles.empty}>No data</Text>}
        renderItem={({ item }) => {
          const t = item.tourist || {};
          const date = new Date(paidTimestamp(item)).toLocaleDateString();
          return (
            <View style={styles.row}>
              <Text style={[styles.cell, { flex: 1 }]}>{date}</Text>
              <Text style={[styles.cell, { flex: 1.2 }]} numberOfLines={1}>{t.name || '—'}</Text>
              <Text style={[styles.cell, { flex: 1.2 }]} numberOfLines={1}>{t.email || '—'}</Text>
              <Text style={[styles.cell, { flex: 0.7, textAlign: 'right' }]}>${confirmedAmount(item)}</Text>
            </View>
          );
        }}
      />
    </TouristBase>
  );
}

const styles = StyleSheet.create({
  filterRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dateBtn: { flex: 1, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E5E7EB', borderRadius: 8, padding: 10 },
  dateTxt: { color: '#111827' },
  clearBtn: { paddingHorizontal: 10, paddingVertical: 10, backgroundColor: '#F3F4F6', borderRadius: 8, borderWidth: 1, borderColor: '#E5E7EB' },
  clearTxt: { color: '#111827', fontWeight: '700' },
  rangeRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', marginTop: 8, gap: 8 },
  rangeBtn: { paddingVertical: 8, paddingHorizontal: 12, borderRadius: 8, borderWidth: 1, borderColor: '#E5E7EB', backgroundColor: '#FFFFFF' },
  rangeBtnActive: { backgroundColor: '#4F46E5', borderColor: '#4F46E5' },
  rangeTxt: { color: '#111827' },
  rangeTxtActive: { color: '#FFFFFF' },

  sectionCard: { backgroundColor: '#FFFFFF', borderRadius: 12, padding: 12, borderWidth: 1, borderColor: '#E5E7EB', marginTop: 12 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionTitle: { color: '#111827', fontWeight: '700' },
  sectionTrend: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  sectionAmount: { color: '#111827', fontWeight: '800' },
  barWrap: { height: 8, backgroundColor: '#F3F4F6', borderRadius: 6, overflow: 'hidden', marginTop: 8 },
  barFill: { height: '100%', backgroundColor: '#4F46E5' },

  exportRow: { flexDirection: 'row', gap: 8, marginTop: 12 },
  exportBtn: { flex: 1, backgroundColor: '#4F46E5', paddingVertical: 10, borderRadius: 8, alignItems: 'center' },
  exportTxt: { color: '#FFFFFF', fontWeight: '700' },

  tableHeader: { flexDirection: 'row', marginTop: 12 },
  headCell: { color: '#6B7280', fontSize: 12 },
  row: { flexDirection: 'row', paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#E5E7EB' },
  cell: { color: '#111827', fontSize: 12 },
  empty: { color: '#6B7280', textAlign: 'center', marginTop: 12 }
});
