import React, { useCallback, useEffect, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../theme/theme';
import { apiRequest } from '../services/api';

type Section = 'inventory' | 'workshop' | 'tasks';
const SUB_TEAMS = ['ALL', 'MEKANIK', 'ELEKTRONIK', 'YAZILIM', 'MEDYA'] as const;

export const OperationsScreen: React.FC = () => {
  const { selectedTeamId } = useAuth();
  const { palette } = useTheme();
  const [section, setSection] = useState<Section>('inventory');
  const [subTeam, setSubTeam] = useState<string>('ALL');
  const [inventory, setInventory] = useState<any[]>([]);
  const [workshop, setWorkshop] = useState<{ equipment: any[]; reservations: any[] }>({ equipment: [], reservations: [] });
  const [tasks, setTasks] = useState<any[]>([]);

  const load = useCallback(async () => {
    try {
      if (section === 'inventory') {
        const res = await apiRequest<{ items: any[] }>('/inventory', { cacheKey: `inv_${selectedTeamId || 'd'}` });
        setInventory(res.items || []);
      } else if (section === 'workshop') {
        const res = await apiRequest<{ equipment: any[]; reservations: any[] }>('/reservations', { cacheKey: 'workshop' });
        setWorkshop({ equipment: res.equipment || [], reservations: res.reservations || [] });
      } else {
        const q = subTeam !== 'ALL' ? `?subTeam=${subTeam}` : '';
        const res = await apiRequest<{ tasks: any[] }>(`/tasks${q}`, { cacheKey: `tasks_${selectedTeamId || 'd'}_${subTeam}` });
        setTasks(res.tasks || []);
      }
    } catch {
      // handled offline
    }
  }, [section, subTeam, selectedTeamId]);

  useEffect(() => {
    load();
  }, [load]);

  const quickReserve = async (equipmentId: string, name: string) => {
    const start = new Date(Date.now() + 5 * 60000);
    const end = new Date(start.getTime() + 60 * 60000);
    try {
      await apiRequest('/reservations', {
        method: 'POST',
        body: { equipmentId, startTime: start.toISOString(), endTime: end.toISOString(), purpose: 'Atölye Çalışması' },
      });
      Alert.alert('Rezerve Edildi', `${name} 1 saatliğine adınıza ayrıldı.`);
      load();
    } catch (err: any) {
      Alert.alert('Çakışma / Hata', err.message);
    }
  };

  const toggleTaskDone = async (task: any) => {
    const nextStatus = task.status === 'DONE' ? 'IN_PROGRESS' : 'DONE';
    try {
      await apiRequest('/tasks', { method: 'PATCH', body: { id: task.id, status: nextStatus }, queueIfOffline: true });
      load();
    } catch (err: any) {
      Alert.alert('Hata', err.message);
    }
  };

  return (
    <ScrollView style={[styles.root, { backgroundColor: palette.bg }]} contentContainerStyle={styles.content}>
      <View style={styles.segmentRow}>
        {[
          { id: 'inventory', label: '📦 Envanter' },
          { id: 'workshop', label: '🛠️ Atölye' },
          { id: 'tasks', label: '✅ Görevler' },
        ].map((s) => (
          <TouchableOpacity
            key={s.id}
            style={[
              styles.segBtn,
              {
                borderColor: section === s.id ? palette.primary : palette.cardBorder,
                backgroundColor: section === s.id ? palette.primarySoft : palette.card,
              },
            ]}
            onPress={() => setSection(s.id as Section)}
          >
            <Text style={{ color: section === s.id ? palette.primary : palette.textMuted, fontWeight: '700', fontSize: 13 }}>
              {s.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {section === 'inventory' &&
        inventory.map((item) => (
          <View key={item.id} style={[styles.card, { backgroundColor: palette.card, borderColor: palette.cardBorder }]}>
            <View style={styles.rowBetween}>
              <Text style={[styles.cardTitle, { color: palette.text }]}>{item.name}</Text>
              <Text style={{ color: item.isLowStock ? palette.danger : palette.success, fontWeight: '800', fontSize: 12 }}>
                {item.isLowStock ? '⚠️ KRİTİK STOK' : item.status}
              </Text>
            </View>
            <Text style={{ color: palette.textMuted, fontSize: 13, marginTop: 4 }}>
              Kategori: {item.category} · Stok: {item.quantity} · Raf: {item.location || '-'}
            </Text>
          </View>
        ))}

      {section === 'workshop' && (
        <>
          <Text style={[styles.subHead, { color: palette.text }]}>Ortak Atölye Ekipmanları (Hızlı 1 Saat Rezerve Et)</Text>
          {workshop.equipment.map((eq) => (
            <View key={eq.id} style={[styles.card, { backgroundColor: palette.card, borderColor: palette.cardBorder }]}>
              <View style={styles.rowBetween}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.cardTitle, { color: palette.text }]}>{eq.name}</Text>
                  <Text style={{ color: palette.textMuted, fontSize: 12 }}>{eq.category} · {eq.location}</Text>
                </View>
                <TouchableOpacity
                  style={[styles.smallBtn, { backgroundColor: palette.primary }]}
                  onPress={() => quickReserve(eq.id, eq.name)}
                >
                  <Text style={{ color: '#fff', fontWeight: '700', fontSize: 12 }}>Rezerve Et</Text>
                </TouchableOpacity>
              </View>
            </View>
          ))}
          <Text style={[styles.subHead, { color: palette.text, marginTop: 12 }]}>Aktif Rezervasyon Takvimi</Text>
          {workshop.reservations.map((r) => (
            <View key={r.id} style={[styles.card, { backgroundColor: palette.card, borderColor: palette.cardBorder }]}>
              <Text style={{ color: palette.text, fontWeight: '700' }}>{r.equipment?.name}</Text>
              <Text style={{ color: palette.textMuted, fontSize: 12 }}>
                {r.user?.fullName} ({r.team?.name || 'Kulüp'}) · {new Date(r.startTime).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })} – {new Date(r.endTime).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}
              </Text>
            </View>
          ))}
        </>
      )}

      {section === 'tasks' && (
        <>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
            {SUB_TEAMS.map((st) => (
              <TouchableOpacity
                key={st}
                style={[
                  styles.chip,
                  {
                    borderColor: subTeam === st ? palette.primary : palette.cardBorder,
                    backgroundColor: subTeam === st ? palette.primarySoft : palette.card,
                  },
                ]}
                onPress={() => setSubTeam(st)}
              >
                <Text style={{ color: subTeam === st ? palette.primary : palette.textMuted, fontSize: 12, fontWeight: '700' }}>
                  {st === 'ALL' ? 'Tüm Alt Ekipler' : st}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
          {tasks.map((t) => (
            <TouchableOpacity
              key={t.id}
              style={[styles.card, { backgroundColor: palette.card, borderColor: palette.cardBorder }]}
              onPress={() => toggleTaskDone(t)}
            >
              <View style={styles.rowBetween}>
                <Text style={[styles.cardTitle, { color: palette.text, textDecorationLine: t.status === 'DONE' ? 'line-through' : 'none' }]}>
                  {t.status === 'DONE' ? '✅ ' : '⬜ '}{t.title}
                </Text>
                <Text style={{ color: palette.primary, fontSize: 11, fontWeight: '700' }}>{t.subTeam}</Text>
              </View>
              <Text style={{ color: palette.textMuted, fontSize: 12, marginTop: 4 }}>
                Atanan: {t.assignee?.fullName || 'Atanmadı'} · Öncelik: {t.priority}
              </Text>
            </TouchableOpacity>
          ))}
        </>
      )}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { padding: 16, paddingBottom: 32 },
  segmentRow: { flexDirection: 'row', gap: 8, marginBottom: 14 },
  segBtn: { flex: 1, paddingVertical: 10, borderRadius: 12, borderWidth: 1, alignItems: 'center' },
  card: { borderRadius: 14, borderWidth: 1, padding: 14, marginBottom: 10 },
  cardTitle: { fontSize: 15, fontWeight: '700' },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  subHead: { fontSize: 14, fontWeight: '800', marginBottom: 8 },
  smallBtn: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 9 },
  chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, borderWidth: 1, marginRight: 8 },
});
