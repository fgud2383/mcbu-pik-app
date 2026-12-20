import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Linking, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../theme/theme';
import { API_BASE_URL, apiRequest, getAccessToken } from '../services/api';

type HubTab = 'events' | 'sponsors' | 'polls' | 'budget' | 'docs' | 'admin' | 'audit';

export const ClubHubScreen: React.FC = () => {
  const { user, selectedTeamId, hasPerm } = useAuth();
  const { palette } = useTheme();
  const [tab, setTab] = useState<HubTab>('events');
  const [items, setItems] = useState<any[]>([]);
  const [budgetSummary, setBudgetSummary] = useState<any>(null);

  const tabs: { id: HubTab; label: string; visible: boolean }[] = [
    { id: 'events', label: '🚌 Etkinlikler', visible: true },
    { id: 'sponsors', label: '🤝 Sponsorluk', visible: true },
    { id: 'polls', label: '📊 Anketler', visible: true },
    { id: 'budget', label: '💰 Bütçe', visible: hasPerm('VIEW_BUDGET') },
    { id: 'docs', label: '📚 Teknik Kütüphane', visible: hasPerm('ACCESS_TECH_LIBRARY') },
    { id: 'admin', label: '🛡️ Roller & Onay', visible: (user?.role.level ?? 0) >= 60 },
    { id: 'audit', label: '📜 Audit Log', visible: (user?.role.level ?? 0) >= 80 },
  ];

  const load = useCallback(async () => {
    try {
      if (tab === 'events') {
        const res = await apiRequest<{ events: any[] }>('/events');
        setItems(res.events || []);
      } else if (tab === 'sponsors') {
        const res = await apiRequest<{ sponsors: any[] }>('/sponsors');
        setItems(res.sponsors || []);
      } else if (tab === 'polls') {
        const res = await apiRequest<{ polls: any[] }>('/polls');
        setItems(res.polls || []);
      } else if (tab === 'budget') {
        const res = await apiRequest<{ summary: any; transactions: any[] }>('/budget');
        setBudgetSummary(res.summary);
        setItems(res.transactions || []);
      } else if (tab === 'docs') {
        const res = await apiRequest<{ documents: any[] }>('/tech-docs');
        setItems(res.documents || []);
      } else if (tab === 'admin') {
        const res = await apiRequest<{ users: any[] }>('/admin/users');
        setItems(res.users || []);
      } else if (tab === 'audit') {
        const res = await apiRequest<{ logs: any[] }>('/audit-logs');
        setItems(res.logs || []);
      }
    } catch (err: any) {
      Alert.alert('Erişim / Veri Hatası', err.message);
    }
  }, [tab, selectedTeamId]);

  useEffect(() => {
    load();
  }, [load]);

  const sendRsvp = async (eventId: string, status: 'GOING' | 'NOT_GOING') => {
    try {
      await apiRequest('/events', { method: 'PUT', body: { eventId, status } });
      load();
    } catch (err: any) {
      Alert.alert('RSVP Hatası', err.message);
    }
  };

  const exportEventList = async (eventId: string, format: 'xlsx' | 'pdf') => {
    try {
      const token = await getAccessToken();
      const targetUri = `${FileSystem.documentDirectory}etkinlik-${eventId}.${format}`;
      const result = await FileSystem.downloadAsync(
        `${API_BASE_URL}/events/${eventId}/export?format=${format}`,
        targetUri,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(result.uri);
      } else {
        Alert.alert('İndirildi', `Dosya kaydedildi: ${result.uri}`);
      }
    } catch (err: any) {
      Alert.alert('Dışa Aktarma Hatası', err.message);
    }
  };

  const castVote = async (pollId: string, optionId: string) => {
    try {
      await apiRequest('/polls', { method: 'PUT', body: { pollId, optionId } });
      load();
    } catch (err: any) {
      Alert.alert('Oylama Hatası', err.message);
    }
  };

  return (
    <ScrollView style={[styles.root, { backgroundColor: palette.bg }]} contentContainerStyle={styles.content}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 14 }}>
        {tabs.filter((t) => t.visible).map((t) => (
          <TouchableOpacity
            key={t.id}
            style={[
              styles.chip,
              {
                borderColor: tab === t.id ? palette.primary : palette.cardBorder,
                backgroundColor: tab === t.id ? palette.primarySoft : palette.card,
              },
            ]}
            onPress={() => setTab(t.id)}
          >
            <Text style={{ color: tab === t.id ? palette.primary : palette.textMuted, fontWeight: '700', fontSize: 12 }}>
              {t.label}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {tab === 'events' &&
        items.map((ev) => (
          <View key={ev.id} style={[styles.card, { backgroundColor: palette.card, borderColor: palette.cardBorder }]}>
            <Text style={[styles.title, { color: palette.text }]}>{ev.title}</Text>
            <Text style={{ color: palette.textMuted, fontSize: 12, marginTop: 3 }}>
              {new Date(ev.startDate).toLocaleString('tr-TR')} · {ev.location || 'Belirtilmedi'} · Katılımcı: {ev.goingCount}
              {ev.capacity ? ` / ${ev.capacity}` : ''}
            </Text>
            <View style={styles.btnRow}>
              <TouchableOpacity
                style={[styles.btn, { backgroundColor: ev.myRsvp === 'GOING' ? palette.success : palette.primarySoft }]}
                onPress={() => sendRsvp(ev.id, 'GOING')}
              >
                <Text style={{ color: ev.myRsvp === 'GOING' ? '#fff' : palette.primary, fontWeight: '700', fontSize: 12 }}>
                  Katılıyorum
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.btn, { backgroundColor: ev.myRsvp === 'NOT_GOING' ? palette.danger : palette.inputBg }]}
                onPress={() => sendRsvp(ev.id, 'NOT_GOING')}
              >
                <Text style={{ color: ev.myRsvp === 'NOT_GOING' ? '#fff' : palette.textMuted, fontWeight: '700', fontSize: 12 }}>
                  Katılamıyorum
                </Text>
              </TouchableOpacity>
              {hasPerm('CREATE_EVENT') && (
                <>
                  <TouchableOpacity style={[styles.btn, { backgroundColor: palette.primary }]} onPress={() => exportEventList(ev.id, 'xlsx')}>
                    <Text style={{ color: '#fff', fontWeight: '700', fontSize: 12 }}>Excel</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={[styles.btn, { backgroundColor: '#1E293B' }]} onPress={() => exportEventList(ev.id, 'pdf')}>
                    <Text style={{ color: '#fff', fontWeight: '700', fontSize: 12 }}>PDF</Text>
                  </TouchableOpacity>
                </>
              )}
            </View>
          </View>
        ))}

      {tab === 'sponsors' &&
        items.map((sp) => (
          <View key={sp.id} style={[styles.card, { backgroundColor: palette.card, borderColor: sp.needsFollowUp ? palette.warning : palette.cardBorder }]}>
            <View style={styles.rowBetween}>
              <Text style={[styles.title, { color: palette.text }]}>{sp.companyName}</Text>
              <Text style={{ color: palette.primary, fontWeight: '700', fontSize: 11 }}>{sp.stage}</Text>
            </View>
            <Text style={{ color: palette.textMuted, fontSize: 12, marginTop: 4 }}>
              Yetkili: {sp.contactName || '-'} · Destek: {sp.supportType}
            </Text>
            {sp.needsFollowUp && (
              <Text style={{ color: palette.warning, fontWeight: '700', fontSize: 12, marginTop: 6 }}>
                ⚠️ {sp.daysSinceContact} gündür dönüş yok — Takip Et!
              </Text>
            )}
          </View>
        ))}

      {tab === 'polls' &&
        items.map((p) => (
          <View key={p.id} style={[styles.card, { backgroundColor: palette.card, borderColor: palette.cardBorder }]}>
            <Text style={[styles.title, { color: palette.text, marginBottom: 10 }]}>{p.question}</Text>
            {(p.options || []).map((opt: any) => (
              <TouchableOpacity
                key={opt.id}
                style={[styles.pollOpt, { borderColor: palette.cardBorder, backgroundColor: palette.inputBg }]}
                onPress={() => castVote(p.id, opt.id)}
              >
                <Text style={{ color: palette.text, fontWeight: '600' }}>{opt.label}</Text>
                <Text style={{ color: palette.primary, fontWeight: '800' }}>%{opt.percent} ({opt.votes})</Text>
              </TouchableOpacity>
            ))}
          </View>
        ))}

      {tab === 'budget' && (
        <>
          {budgetSummary && (
            <View style={[styles.card, { backgroundColor: palette.card, borderColor: palette.primary }]}>
              <Text style={{ color: palette.textMuted, fontSize: 12 }}>Takım Net Bakiye</Text>
              <Text style={{ color: palette.text, fontSize: 24, fontWeight: '800', marginTop: 2 }}>
                ₺{Number(budgetSummary.balance).toLocaleString('tr-TR')}
              </Text>
              <Text style={{ color: palette.warning, fontSize: 12, marginTop: 4 }}>
                Geri Ödeme Bekleyen: ₺{Number(budgetSummary.pendingReimbursements).toLocaleString('tr-TR')}
              </Text>
            </View>
          )}
          {items.map((tx) => (
            <View key={tx.id} style={[styles.card, { backgroundColor: palette.card, borderColor: palette.cardBorder }]}>
              <View style={styles.rowBetween}>
                <Text style={[styles.title, { color: palette.text }]}>{tx.description}</Text>
                <Text style={{ color: tx.type === 'INCOME' ? palette.success : palette.danger, fontWeight: '800' }}>
                  {tx.type === 'INCOME' ? '+' : '-'}₺{Number(tx.amount).toLocaleString('tr-TR')}
                </Text>
              </View>
              <Text style={{ color: palette.textMuted, fontSize: 12, marginTop: 3 }}>
                {tx.category} · Geri Ödeme: {tx.reimbursementStatus}
              </Text>
            </View>
          ))}
        </>
      )}

      {tab === 'docs' &&
        items.map((doc) => (
          <TouchableOpacity
            key={doc.id}
            style={[styles.card, { backgroundColor: palette.card, borderColor: palette.cardBorder }]}
            onPress={() => Linking.openURL(doc.url)}
          >
            <Text style={[styles.title, { color: palette.primary }]}>📎 {doc.title}</Text>
            <Text style={{ color: palette.textMuted, fontSize: 12, marginTop: 3 }}>
              {doc.category} · {doc.team?.name || 'Kulüp Geneli'}
            </Text>
          </TouchableOpacity>
        ))}

      {tab === 'admin' &&
        items.map((u) => (
          <View key={u.id} style={[styles.card, { backgroundColor: palette.card, borderColor: u.status === 'PENDING' ? palette.warning : palette.cardBorder }]}>
            <View style={styles.rowBetween}>
              <Text style={[styles.title, { color: palette.text }]}>{u.fullName}</Text>
              <Text style={{ color: u.role?.badgeColor || palette.primary, fontWeight: '800', fontSize: 12 }}>
                {u.role?.name}
              </Text>
            </View>
            <Text style={{ color: palette.textMuted, fontSize: 12, marginTop: 3 }}>
              {u.email} · {u.team?.name || 'Takım Atanmadı'} · Durum: {u.status}
            </Text>
          </View>
        ))}

      {tab === 'audit' &&
        items.map((log) => (
          <View key={log.id} style={[styles.card, { backgroundColor: palette.card, borderColor: palette.cardBorder }]}>
            <Text style={{ color: palette.primary, fontWeight: '800', fontSize: 12 }}>{log.action}</Text>
            <Text style={{ color: palette.text, fontSize: 13, marginTop: 2 }}>
              {log.actor?.fullName || 'Sistem'} · {log.entityType}
            </Text>
            <Text style={{ color: palette.textMuted, fontSize: 11, marginTop: 3 }}>
              {new Date(log.createdAt).toLocaleString('tr-TR')}
            </Text>
          </View>
        ))}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { padding: 16, paddingBottom: 32 },
  chip: { paddingHorizontal: 13, paddingVertical: 8, borderRadius: 999, borderWidth: 1, marginRight: 8 },
  card: { borderRadius: 14, borderWidth: 1, padding: 14, marginBottom: 10 },
  title: { fontSize: 15, fontWeight: '700' },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  btnRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  btn: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 9 },
  pollOpt: { flexDirection: 'row', justifyContent: 'space-between', padding: 10, borderRadius: 10, borderWidth: 1, marginBottom: 8 },
});
