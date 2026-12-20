import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../theme/theme';
import { apiRequest } from '../services/api';

type Section = 'inventory' | 'workshop' | 'tasks';
const SUB_TEAMS = ['ALL', 'MEKANIK', 'ELEKTRONIK', 'YAZILIM', 'MEDYA'] as const;
const HOURS = ['09:00', '10:00', '11:00', '12:00', '13:00', '14:00', '15:00', '16:00', '17:00', '18:00', '19:00', '20:00'];

export const OperationsScreen: React.FC = () => {
  const { user, selectedTeamId, availableTeams, setSelectedTeamId, hasPerm } = useAuth();
  const { palette } = useTheme();
  const [section, setSection] = useState<Section>('inventory');
  const [subTeam, setSubTeam] = useState<string>('ALL');
  const [loading, setLoading] = useState(false);

  const [inventory, setInventory] = useState<any[]>([]);
  const [workshop, setWorkshop] = useState<{ equipment: any[]; reservations: any[] }>({
    equipment: [],
    reservations: [],
  });
  const [tasks, setTasks] = useState<any[]>([]);

  // Inventory form
  const [showInvForm, setShowInvForm] = useState(false);
  const [invName, setInvName] = useState('');
  const [invCat, setInvCat] = useState('Elektronik');
  const [invQty, setInvQty] = useState('1');
  const [invLoc, setInvLoc] = useState('');

  // Workshop Custom Date/Time Reservation form
  const [selectedEqId, setSelectedEqId] = useState<string | null>(null);
  const [dayOffset, setDayOffset] = useState<number>(0); // 0=Bugün, 1=Yarın, 2=+2 Gün, 3=+3 Gün
  const [startHour, setStartHour] = useState<string>('14:00');
  const [durationHours, setDurationHours] = useState<number>(2);
  const [resPurpose, setResPurpose] = useState<string>('');

  // Task form
  const [showTaskForm, setShowTaskForm] = useState(false);
  const [taskTitle, setTaskTitle] = useState('');
  const [taskSub, setTaskSub] = useState('YAZILIM');
  const [taskPrio, setTaskPrio] = useState('MEDIUM');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      if (section === 'inventory') {
        const res = await apiRequest<{ items: any[] }>('/inventory', {
          cacheKey: `inv_${selectedTeamId || 'd'}`,
        });
        setInventory(res.items || []);
      } else if (section === 'workshop') {
        const res = await apiRequest<{ equipment: any[]; reservations: any[] }>('/reservations', {
          cacheKey: 'workshop',
        });
        const eqs = res.equipment || [];
        setWorkshop({ equipment: eqs, reservations: res.reservations || [] });
        if (!selectedEqId && eqs.length > 0) setSelectedEqId(eqs[0].id);
      } else {
        const q = subTeam !== 'ALL' ? `?subTeam=${subTeam}` : '';
        const res = await apiRequest<{ tasks: any[] }>(`/tasks${q}`, {
          cacheKey: `tasks_${selectedTeamId || 'd'}_${subTeam}`,
        });
        setTasks(res.tasks || []);
      }
    } catch {
      // offline fallback handled in apiRequest
    } finally {
      setLoading(false);
    }
  }, [section, subTeam, selectedTeamId]);

  useEffect(() => {
    load();
  }, [load]);

  const ensureTeamForWrite = (): boolean => {
    if (user?.role.canSwitchTeams && !selectedTeamId && availableTeams.length > 0) {
      Alert.alert(
        'Takım Seçin',
        'Yeni kayıt eklemek için üstten bir takım (Vorion Team veya A2 Stardust) seçmelisiniz.'
      );
      return false;
    }
    return true;
  };

  const handleAddInventory = async () => {
    if (!invName.trim() || !ensureTeamForWrite()) return;
    try {
      await apiRequest('/inventory', {
        method: 'POST',
        body: {
          name: invName.trim(),
          category: invCat.trim() || 'Genel',
          quantity: Math.max(0, parseInt(invQty, 10) || 1),
          location: invLoc.trim() || undefined,
        },
      });
      setInvName('');
      setInvQty('1');
      setInvLoc('');
      setShowInvForm(false);
      Alert.alert('Başarılı', 'Malzeme envantere eklendi ve QR kodu üretildi.');
      load();
    } catch (err: any) {
      Alert.alert('Hata', err.message);
    }
  };

  const handleCreateReservation = async () => {
    if (!selectedEqId) {
      Alert.alert('Ekipman Seçin', 'Lütfen rezerve edilecek atölye ekipmanını seçin.');
      return;
    }
    const [hh, mm] = startHour.split(':').map(Number);
    const start = new Date();
    start.setDate(start.getDate() + dayOffset);
    start.setHours(hh || 14, mm || 0, 0, 0);
    const end = new Date(start.getTime() + durationHours * 3600000);

    try {
      await apiRequest('/reservations', {
        method: 'POST',
        body: {
          equipmentId: selectedEqId,
          startTime: start.toISOString(),
          endTime: end.toISOString(),
          purpose: resPurpose.trim() || 'Atölye Çalışması',
        },
      });
      setResPurpose('');
      Alert.alert(
        'Rezervasyon Onaylandı ✅',
        `${start.toLocaleDateString('tr-TR')} ${startHour} (${durationHours} saat) için rezerve edildi. Kurucu ve Başkana bildirim gönderildi.`
      );
      load();
    } catch (err: any) {
      Alert.alert('Çakışma / Hata', err.message);
    }
  };

  const handleAddTask = async () => {
    if (!taskTitle.trim() || !ensureTeamForWrite()) return;
    try {
      await apiRequest('/tasks', {
        method: 'POST',
        body: {
          title: taskTitle.trim(),
          subTeam: taskSub,
          priority: taskPrio,
        },
      });
      setTaskTitle('');
      setShowTaskForm(false);
      Alert.alert('Başarılı', 'Görev oluşturuldu.');
      load();
    } catch (err: any) {
      Alert.alert('Hata', err.message);
    }
  };

  const toggleTaskDone = async (task: any) => {
    const nextStatus = task.status === 'DONE' ? 'IN_PROGRESS' : 'DONE';
    try {
      await apiRequest('/tasks', {
        method: 'PATCH',
        body: { id: task.id, status: nextStatus },
        queueIfOffline: true,
      });
      load();
    } catch (err: any) {
      Alert.alert('Hata', err.message);
    }
  };

  const getDayLabel = (offset: number) => {
    if (offset === 0) return 'Bugün';
    if (offset === 1) return 'Yarın';
    const d = new Date();
    d.setDate(d.getDate() + offset);
    return d.toLocaleDateString('tr-TR', { day: '2-digit', month: 'short' });
  };

  return (
    <ScrollView
      style={[styles.root, { backgroundColor: palette.bg }]}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={load} tintColor={palette.primary} />}
    >
      {/* Üst Yönetim Takım Seçici */}
      {user?.role.canSwitchTeams && availableTeams.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 10 }}>
          <TouchableOpacity
            style={[
              styles.chip,
              {
                borderColor: !selectedTeamId ? palette.primary : palette.cardBorder,
                backgroundColor: !selectedTeamId ? palette.primarySoft : palette.card,
              },
            ]}
            onPress={() => setSelectedTeamId(null)}
          >
            <Text style={{ color: !selectedTeamId ? palette.primary : palette.textMuted, fontSize: 12, fontWeight: '700' }}>
              Tümü
            </Text>
          </TouchableOpacity>
          {availableTeams.map((t) => (
            <TouchableOpacity
              key={t.id}
              style={[
                styles.chip,
                {
                  borderColor: selectedTeamId === t.id ? palette.primary : palette.cardBorder,
                  backgroundColor: selectedTeamId === t.id ? palette.primarySoft : palette.card,
                },
              ]}
              onPress={() => setSelectedTeamId(t.id)}
            >
              <Text style={{ color: selectedTeamId === t.id ? palette.primary : palette.textMuted, fontSize: 12, fontWeight: '700' }}>
                {t.name}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      )}

      {/* Modül Seçici */}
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

      {loading && <ActivityIndicator color={palette.primary} style={{ marginVertical: 10 }} />}

      {/* ================= ENVANTER ================= */}
      {section === 'inventory' && (
        <>
          {hasPerm('MANAGE_INVENTORY') && (
            <TouchableOpacity
              style={[styles.addBtn, { backgroundColor: palette.primary }]}
              onPress={() => setShowInvForm(!showInvForm)}
            >
              <Text style={styles.addBtnText}>{showInvForm ? '✕ Formu Kapat' : '+ Yeni Envanter Malzemesi Ekle'}</Text>
            </TouchableOpacity>
          )}

          {showInvForm && (
            <View style={[styles.card, { backgroundColor: palette.card, borderColor: palette.primary }]}>
              <Text style={[styles.subHead, { color: palette.text }]}>Yeni Malzeme Kaydı</Text>
              <TextInput
                style={[styles.input, { backgroundColor: palette.inputBg, color: palette.text, borderColor: palette.cardBorder }]}
                placeholder="Malzeme Adı (Örn: Pixhawk 6C / 4S LiPo)"
                placeholderTextColor={palette.textMuted}
                value={invName}
                onChangeText={setInvName}
              />
              <TextInput
                style={[styles.input, { backgroundColor: palette.inputBg, color: palette.text, borderColor: palette.cardBorder }]}
                placeholder="Kategori (Elektronik, Mekanik, Motor/ESC...)"
                placeholderTextColor={palette.textMuted}
                value={invCat}
                onChangeText={setInvCat}
              />
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <TextInput
                  style={[styles.input, { flex: 1, backgroundColor: palette.inputBg, color: palette.text, borderColor: palette.cardBorder }]}
                  placeholder="Adet"
                  placeholderTextColor={palette.textMuted}
                  keyboardType="number-pad"
                  value={invQty}
                  onChangeText={setInvQty}
                />
                <TextInput
                  style={[styles.input, { flex: 2, backgroundColor: palette.inputBg, color: palette.text, borderColor: palette.cardBorder }]}
                  placeholder="Raf / Dolap (Opsiyonel)"
                  placeholderTextColor={palette.textMuted}
                  value={invLoc}
                  onChangeText={setInvLoc}
                />
              </View>
              <TouchableOpacity style={[styles.addBtn, { backgroundColor: palette.success, marginBottom: 0 }]} onPress={handleAddInventory}>
                <Text style={styles.addBtnText}>Kaydet &amp; QR Üret</Text>
              </TouchableOpacity>
            </View>
          )}

          {inventory.length === 0 ? (
            <View style={[styles.emptyCard, { backgroundColor: palette.card, borderColor: palette.cardBorder }]}>
              <Text style={{ fontSize: 28, marginBottom: 6 }}>📦</Text>
              <Text style={{ color: palette.text, fontWeight: '700', fontSize: 15 }}>Henüz envanter kaydı yok</Text>
              <Text style={{ color: palette.textMuted, fontSize: 13, textAlign: 'center', marginTop: 4 }}>
                Yukarıdaki "+ Yeni Envanter Malzemesi Ekle" butonundan takımınıza ilk malzemeyi ekleyebilirsiniz.
              </Text>
            </View>
          ) : (
            inventory.map((item) => (
              <View key={item.id} style={[styles.card, { backgroundColor: palette.card, borderColor: palette.cardBorder }]}>
                <View style={styles.rowBetween}>
                  <Text style={[styles.cardTitle, { color: palette.text }]}>{item.name}</Text>
                  <Text style={{ color: item.isLowStock ? palette.danger : palette.success, fontWeight: '800', fontSize: 12 }}>
                    {item.isLowStock ? '⚠️ KRİTİK STOK' : item.status}
                  </Text>
                </View>
                <Text style={{ color: palette.textMuted, fontSize: 13, marginTop: 4 }}>
                  {item.category} · Stok: {item.quantity} · Raf: {item.location || '-'}
                </Text>
                <Text style={{ color: palette.primary, fontSize: 11, marginTop: 4 }}>QR Kodu: {item.qrCode}</Text>
              </View>
            ))
          )}
        </>
      )}

      {/* ================= ATÖLYE REZERVASYONU ================= */}
      {section === 'workshop' && (
        <>
          <View style={[styles.card, { backgroundColor: palette.card, borderColor: palette.primary }]}>
            <Text style={[styles.subHead, { color: palette.text }]}>📅 Gün &amp; Saat Seçerek Atölye Rezerve Et</Text>
            <Text style={{ color: palette.textMuted, fontSize: 12, marginBottom: 10 }}>
              Rezervasyon yapıldığında Uygulama Kurucusu ve Başkana anlık bildirim gider.
            </Text>

            <Text style={[styles.fieldLabel, { color: palette.textMuted }]}>1. Ekipman Seçin</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 10 }}>
              {workshop.equipment.map((eq) => (
                <TouchableOpacity
                  key={eq.id}
                  style={[
                    styles.chip,
                    {
                      borderColor: selectedEqId === eq.id ? palette.primary : palette.cardBorder,
                      backgroundColor: selectedEqId === eq.id ? palette.primarySoft : palette.inputBg,
                    },
                  ]}
                  onPress={() => setSelectedEqId(eq.id)}
                >
                  <Text style={{ color: selectedEqId === eq.id ? palette.primary : palette.text, fontSize: 12, fontWeight: '700' }}>
                    {eq.name}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            <Text style={[styles.fieldLabel, { color: palette.textMuted }]}>2. Gün Seçin</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 10 }}>
              {[0, 1, 2, 3, 4, 5].map((d) => (
                <TouchableOpacity
                  key={d}
                  style={[
                    styles.chip,
                    {
                      borderColor: dayOffset === d ? palette.primary : palette.cardBorder,
                      backgroundColor: dayOffset === d ? palette.primarySoft : palette.inputBg,
                    },
                  ]}
                  onPress={() => setDayOffset(d)}
                >
                  <Text style={{ color: dayOffset === d ? palette.primary : palette.text, fontSize: 12, fontWeight: '700' }}>
                    {getDayLabel(d)}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            <Text style={[styles.fieldLabel, { color: palette.textMuted }]}>3. Başlangıç Saati</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 10 }}>
              {HOURS.map((h) => (
                <TouchableOpacity
                  key={h}
                  style={[
                    styles.chip,
                    {
                      borderColor: startHour === h ? palette.primary : palette.cardBorder,
                      backgroundColor: startHour === h ? palette.primarySoft : palette.inputBg,
                    },
                  ]}
                  onPress={() => setStartHour(h)}
                >
                  <Text style={{ color: startHour === h ? palette.primary : palette.text, fontSize: 12, fontWeight: '700' }}>
                    {h}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            <Text style={[styles.fieldLabel, { color: palette.textMuted }]}>4. Süre</Text>
            <View style={{ flexDirection: 'row', gap: 8, marginBottom: 10 }}>
              {[1, 2, 3, 4].map((dur) => (
                <TouchableOpacity
                  key={dur}
                  style={[
                    styles.segBtn,
                    {
                      borderColor: durationHours === dur ? palette.primary : palette.cardBorder,
                      backgroundColor: durationHours === dur ? palette.primarySoft : palette.inputBg,
                    },
                  ]}
                  onPress={() => setDurationHours(dur)}
                >
                  <Text style={{ color: durationHours === dur ? palette.primary : palette.text, fontWeight: '700', fontSize: 12 }}>
                    {dur} Saat
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <TextInput
              style={[styles.input, { backgroundColor: palette.inputBg, color: palette.text, borderColor: palette.cardBorder }]}
              placeholder="Kullanım Amacı (Örn: İHA kanat baskısı / ESC lehimleme)"
              placeholderTextColor={palette.textMuted}
              value={resPurpose}
              onChangeText={setResPurpose}
            />

            <TouchableOpacity style={[styles.addBtn, { backgroundColor: palette.primary, marginBottom: 0 }]} onPress={handleCreateReservation}>
              <Text style={styles.addBtnText}>Rezervasyonu Onayla &amp; Bildir</Text>
            </TouchableOpacity>
          </View>

          <Text style={[styles.subHead, { color: palette.text, marginTop: 4 }]}>Aktif Rezervasyon Takvimi</Text>
          {workshop.reservations.length === 0 ? (
            <View style={[styles.emptyCard, { backgroundColor: palette.card, borderColor: palette.cardBorder }]}>
              <Text style={{ color: palette.textMuted, fontSize: 13 }}>Şu an aktif rezervasyon yok — tüm ekipmanlar müsait.</Text>
            </View>
          ) : (
            workshop.reservations.map((r) => (
              <View key={r.id} style={[styles.card, { backgroundColor: palette.card, borderColor: palette.cardBorder }]}>
                <Text style={{ color: palette.text, fontWeight: '700' }}>{r.equipment?.name}</Text>
                <Text style={{ color: palette.primary, fontSize: 12, fontWeight: '700', marginTop: 2 }}>
                  {new Date(r.startTime).toLocaleDateString('tr-TR')} ·{' '}
                  {new Date(r.startTime).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })} –{' '}
                  {new Date(r.endTime).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}
                </Text>
                <Text style={{ color: palette.textMuted, fontSize: 12, marginTop: 2 }}>
                  {r.user?.fullName} ({r.team?.name || 'Kulüp'}) · {r.purpose || 'Atölye Çalışması'}
                </Text>
              </View>
            ))
          )}
        </>
      )}

      {/* ================= GÖREVLER ================= */}
      {section === 'tasks' && (
        <>
          {hasPerm('MANAGE_TASKS') && (
            <TouchableOpacity
              style={[styles.addBtn, { backgroundColor: palette.primary }]}
              onPress={() => setShowTaskForm(!showTaskForm)}
            >
              <Text style={styles.addBtnText}>{showTaskForm ? '✕ Formu Kapat' : '+ Yeni Görev Oluştur'}</Text>
            </TouchableOpacity>
          )}

          {showTaskForm && (
            <View style={[styles.card, { backgroundColor: palette.card, borderColor: palette.primary }]}>
              <Text style={[styles.subHead, { color: palette.text }]}>Yeni Takım Görevi</Text>
              <TextInput
                style={[styles.input, { backgroundColor: palette.inputBg, color: palette.text, borderColor: palette.cardBorder }]}
                placeholder="Görev Başlığı (Örn: ÖTR Raporu Aerodinamik Bölümü)"
                placeholderTextColor={palette.textMuted}
                value={taskTitle}
                onChangeText={setTaskTitle}
              />
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 10 }}>
                {['MEKANIK', 'ELEKTRONIK', 'YAZILIM', 'MEDYA', 'GENEL'].map((st) => (
                  <TouchableOpacity
                    key={st}
                    style={[
                      styles.chip,
                      {
                        borderColor: taskSub === st ? palette.primary : palette.cardBorder,
                        backgroundColor: taskSub === st ? palette.primarySoft : palette.inputBg,
                      },
                    ]}
                    onPress={() => setTaskSub(st)}
                  >
                    <Text style={{ color: taskSub === st ? palette.primary : palette.textMuted, fontSize: 11, fontWeight: '700' }}>
                      {st}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
              <TouchableOpacity style={[styles.addBtn, { backgroundColor: palette.success, marginBottom: 0 }]} onPress={handleAddTask}>
                <Text style={styles.addBtnText}>Görevi Kaydet</Text>
              </TouchableOpacity>
            </View>
          )}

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

          {tasks.length === 0 ? (
            <View style={[styles.emptyCard, { backgroundColor: palette.card, borderColor: palette.cardBorder }]}>
              <Text style={{ fontSize: 28, marginBottom: 6 }}>✅</Text>
              <Text style={{ color: palette.text, fontWeight: '700', fontSize: 15 }}>Açık görev bulunmuyor</Text>
              <Text style={{ color: palette.textMuted, fontSize: 13, textAlign: 'center', marginTop: 4 }}>
                Yeni görev ekleyerek Mekanik, Elektronik, Yazılım veya Medya alt ekiplerine atayabilirsiniz.
              </Text>
            </View>
          ) : (
            tasks.map((t) => (
              <TouchableOpacity
                key={t.id}
                style={[styles.card, { backgroundColor: palette.card, borderColor: palette.cardBorder }]}
                onPress={() => toggleTaskDone(t)}
              >
                <View style={styles.rowBetween}>
                  <Text
                    style={[
                      styles.cardTitle,
                      { color: palette.text, flex: 1, textDecorationLine: t.status === 'DONE' ? 'line-through' : 'none' },
                    ]}
                  >
                    {t.status === 'DONE' ? '✅ ' : '⬜ '}
                    {t.title}
                  </Text>
                  <Text style={{ color: palette.primary, fontSize: 11, fontWeight: '700' }}>{t.subTeam}</Text>
                </View>
                <Text style={{ color: palette.textMuted, fontSize: 12, marginTop: 4 }}>
                  Atanan: {t.assignee?.fullName || 'Atanmadı'} · Öncelik: {t.priority}
                </Text>
              </TouchableOpacity>
            ))
          )}
        </>
      )}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { padding: 16, paddingBottom: 40 },
  segmentRow: { flexDirection: 'row', gap: 8, marginBottom: 14 },
  segBtn: { flex: 1, paddingVertical: 10, borderRadius: 12, borderWidth: 1, alignItems: 'center' },
  card: { borderRadius: 14, borderWidth: 1, padding: 14, marginBottom: 10 },
  emptyCard: { borderRadius: 16, borderWidth: 1, padding: 24, alignItems: 'center', marginTop: 6 },
  cardTitle: { fontSize: 15, fontWeight: '700' },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  subHead: { fontSize: 14, fontWeight: '800', marginBottom: 8 },
  fieldLabel: { fontSize: 11, fontWeight: '700', marginBottom: 6, textTransform: 'uppercase' },
  chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, borderWidth: 1, marginRight: 8 },
  input: { borderRadius: 10, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, marginBottom: 10 },
  addBtn: { borderRadius: 11, paddingVertical: 12, alignItems: 'center', marginBottom: 12 },
  addBtnText: { color: '#fff', fontWeight: '700', fontSize: 14 },
});
