import React, { useCallback, useEffect, useState } from 'react';
import { Image, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../theme/theme';
import { apiRequest } from '../services/api';

export const DashboardScreen: React.FC = () => {
  const { user, availableTeams, selectedTeamId, setSelectedTeamId } = useAuth();
  const { palette, toggleTheme, isDark } = useTheme();
  const [data, setData] = useState<any>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setRefreshing(true);
    try {
      const res = await apiRequest('/dashboard', { cacheKey: `dashboard_${selectedTeamId || 'default'}` });
      setData(res);
    } catch {
      // Offline fallback already handled in apiRequest
    } finally {
      setRefreshing(false);
    }
  }, [selectedTeamId]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <ScrollView
      style={[styles.root, { backgroundColor: palette.bg }]}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={load} tintColor={palette.primary} />}
    >
      {/* Top Club Bar */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Image source={require('../../assets/club-logo.png')} style={styles.miniLogo} />
          <View>
            <Text style={[styles.greeting, { color: palette.text }]}>Merhaba, {user?.fullName.split(' ')[0]}</Text>
            <View style={[styles.rolePill, { backgroundColor: user?.role.badgeColor || palette.primary }]}>
              <Text style={styles.rolePillText}>
                {user?.role.name} · {user?.team?.name || 'Tüm Kulüp'}
              </Text>
            </View>
          </View>
        </View>
        <TouchableOpacity style={[styles.iconBtn, { borderColor: palette.cardBorder }]} onPress={toggleTheme}>
          <Text style={{ fontSize: 16 }}>{isDark ? '☀️' : '🌙'}</Text>
        </TouchableOpacity>
      </View>

      {/* Üst Yönetim Takım Seçici (Team Switcher) */}
      {user?.role.canSwitchTeams && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.switcherRow}>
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
            <Text style={{ color: !selectedTeamId ? palette.primary : palette.textMuted, fontWeight: '700', fontSize: 12 }}>
              Kulüp Geneli
            </Text>
          </TouchableOpacity>
          {availableTeams.map((t) => {
            const active = selectedTeamId === t.id;
            return (
              <TouchableOpacity
                key={t.id}
                style={[
                  styles.chip,
                  {
                    borderColor: active ? palette.primary : palette.cardBorder,
                    backgroundColor: active ? palette.primarySoft : palette.card,
                  },
                ]}
                onPress={() => setSelectedTeamId(t.id)}
              >
                <Text style={{ color: active ? palette.primary : palette.textMuted, fontWeight: '700', fontSize: 12 }}>
                  {t.name}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      )}

      {data?._fromCache && (
        <View style={[styles.banner, { backgroundColor: 'rgba(245,158,11,0.16)', borderColor: palette.warning }]}>
          <Text style={{ color: palette.warning, fontSize: 12, fontWeight: '600' }}>
            Çevrimdışı Mod: Önbellekteki son veriler gösteriliyor.
          </Text>
        </View>
      )}

      {/* KPI Kartları */}
      <View style={styles.kpiGrid}>
        {[
          { label: 'Aktif Zimmet', value: data?.kpis?.activeLoansCount ?? 0, color: palette.primary },
          { label: 'Kritik Stok', value: data?.kpis?.lowStockCount ?? 0, color: palette.danger },
          { label: 'Açık Görev', value: data?.kpis?.pendingTasksCount ?? 0, color: palette.warning },
          { label: 'Aktiflik Puanı', value: data?.kpis?.activityPoints ?? user?.activityPoints ?? 0, color: palette.success },
        ].map((k) => (
          <View key={k.label} style={[styles.kpiCard, { backgroundColor: palette.card, borderColor: palette.cardBorder }]}>
            <Text style={[styles.kpiLabel, { color: palette.textMuted }]}>{k.label}</Text>
            <Text style={[styles.kpiVal, { color: k.color }]}>{k.value}</Text>
          </View>
        ))}
      </View>

      {/* Yaklaşan Rapor / Yarışma Geri Sayımları */}
      <View style={[styles.card, { backgroundColor: palette.card, borderColor: palette.cardBorder }]}>
        <Text style={[styles.sectionTitle, { color: palette.text }]}>⏳ Yaklaşan Yarışma &amp; Rapor Tarihleri</Text>
        {(data?.upcomingMilestones || []).length === 0 ? (
          <Text style={{ color: palette.textMuted, fontSize: 13 }}>Yaklaşan kritik tarih bulunmuyor.</Text>
        ) : (
          data.upcomingMilestones.map((m: any) => {
            const days = Math.max(0, Math.ceil((new Date(m.deadline).getTime() - Date.now()) / 86400000));
            return (
              <View key={m.id} style={styles.rowItem}>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: palette.text, fontWeight: '700' }}>{m.title}</Text>
                  <Text style={{ color: palette.textMuted, fontSize: 12 }}>{m.competitionName}</Text>
                </View>
                <Text style={{ color: days <= 7 ? palette.danger : palette.primary, fontWeight: '800' }}>
                  {days} gün
                </Text>
              </View>
            );
          })
        )}
      </View>

      {/* Kulüp Duyuruları */}
      <View style={[styles.card, { backgroundColor: palette.card, borderColor: palette.cardBorder }]}>
        <Text style={[styles.sectionTitle, { color: palette.text }]}>📢 Kulüp &amp; Takım Duyuruları</Text>
        {(data?.announcements || []).map((a: any) => (
          <View key={a.id} style={[styles.announcement, { borderColor: palette.cardBorder }]}>
            <Text style={{ color: palette.text, fontWeight: '700', marginBottom: 4 }}>
              {a.isPinned ? '📌 ' : ''}{a.title}
            </Text>
            <Text style={{ color: palette.textMuted, fontSize: 13 }}>{a.body}</Text>
          </View>
        ))}
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { padding: 16, paddingBottom: 32 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  miniLogo: { width: 42, height: 42, borderRadius: 12 },
  greeting: { fontSize: 17, fontWeight: '800' },
  rolePill: { alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, marginTop: 3 },
  rolePillText: { color: '#fff', fontSize: 11, fontWeight: '700' },
  iconBtn: { width: 38, height: 38, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  switcherRow: { marginBottom: 14 },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, borderWidth: 1, marginRight: 8 },
  banner: { padding: 10, borderRadius: 10, borderWidth: 1, marginBottom: 12 },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 16 },
  kpiCard: { width: '48%', borderRadius: 14, borderWidth: 1, padding: 14 },
  kpiLabel: { fontSize: 12, fontWeight: '600' },
  kpiVal: { fontSize: 26, fontWeight: '800', marginTop: 4 },
  card: { borderRadius: 16, borderWidth: 1, padding: 16, marginBottom: 14 },
  sectionTitle: { fontSize: 15, fontWeight: '800', marginBottom: 12 },
  rowItem: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8 },
  announcement: { borderTopWidth: 1, paddingTop: 10, marginTop: 8 },
});
