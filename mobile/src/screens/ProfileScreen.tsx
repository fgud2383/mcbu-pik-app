import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Image, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { useAuth } from '../context/AuthContext';
import { ThemeMode, useTheme } from '../theme/theme';
import { apiRequest } from '../services/api';
import { scheduleLocalNoteAlarm } from '../services/notifications';

export const ProfileScreen: React.FC = () => {
  const { user, logout } = useAuth();
  const { palette, themeMode, setThemeMode } = useTheme();
  const [notes, setNotes] = useState<any[]>([]);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [alarmMinutes, setAlarmMinutes] = useState('');

  const loadNotes = useCallback(async () => {
    try {
      const res = await apiRequest<{ notes: any[] }>('/notes', { cacheKey: `private_notes_${user?.id}` });
      setNotes(res.notes || []);
    } catch {
      // handled by offline cache
    }
  }, [user?.id]);

  useEffect(() => {
    loadNotes();
  }, [loadNotes]);

  const addPrivateNote = async () => {
    if (!title.trim()) return;
    let alarmDate: Date | null = null;
    const mins = parseInt(alarmMinutes, 10);
    if (!Number.isNaN(mins) && mins > 0) {
      alarmDate = new Date(Date.now() + mins * 60000);
      await scheduleLocalNoteAlarm(title.trim(), content.trim() || 'Hatırlatıcı zamanı geldi.', alarmDate);
    }

    try {
      await apiRequest('/notes', {
        method: 'POST',
        body: {
          title: title.trim(),
          content: content.trim(),
          alarmAt: alarmDate ? alarmDate.toISOString() : null,
          isAlarmEnabled: Boolean(alarmDate),
        },
        queueIfOffline: true,
      });
      setTitle('');
      setContent('');
      setAlarmMinutes('');
      loadNotes();
      if (alarmDate) Alert.alert('Alarm Kuruldu', `${mins} dakika sonra cihazınızdan bildirim alacaksınız.`);
    } catch (err: any) {
      Alert.alert('Hata', err.message);
    }
  };

  return (
    <ScrollView style={[styles.root, { backgroundColor: palette.bg }]} contentContainerStyle={styles.content}>
      {/* Modül 2: Dijital Kulüp Kimlik Kartı (Çevrimdışı Açılabilir) */}
      <View style={[styles.idCard, { backgroundColor: palette.surface, borderColor: palette.primary }]}>
        <View style={styles.idHeader}>
          <Image source={require('../../assets/club-logo.png')} style={styles.idLogo} />
          <View style={{ flex: 1 }}>
            <Text style={[styles.idClub, { color: palette.primary }]}>MCBÜ PROJE VE İNOVASYON KULÜBÜ</Text>
            <Text style={[styles.idName, { color: palette.text }]}>{user?.fullName}</Text>
            <View style={[styles.badge, { backgroundColor: user?.role.badgeColor || palette.primary }]}>
              <Text style={styles.badgeText}>{user?.role.name}</Text>
            </View>
          </View>
        </View>

        <View style={styles.idBody}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: palette.textMuted, fontSize: 12 }}>Takım</Text>
            <Text style={{ color: palette.text, fontWeight: '700', marginBottom: 8 }}>
              {user?.team?.name || 'Tüm Takımlar (Yönetim)'}
            </Text>
            <Text style={{ color: palette.textMuted, fontSize: 12 }}>Alt Ekip · Aktiflik</Text>
            <Text style={{ color: palette.text, fontWeight: '700' }}>
              {user?.subTeam} · {user?.activityPoints ?? 0} Puan
            </Text>
          </View>
          <View style={styles.qrBox}>
            <QRCode value={user?.memberQrCode || 'mcbu-pik-member'} size={86} />
          </View>
        </View>
      </View>

      {/* Tema Seçici: Karanlık / Aydınlık / Sistem */}
      <View style={[styles.card, { backgroundColor: palette.card, borderColor: palette.cardBorder }]}>
        <Text style={[styles.sectionTitle, { color: palette.text }]}>🎨 Görünüm &amp; Tema</Text>
        <View style={styles.themeRow}>
          {(['SYSTEM', 'DARK', 'LIGHT'] as ThemeMode[]).map((m) => (
            <TouchableOpacity
              key={m}
              style={[
                styles.themeBtn,
                {
                  borderColor: themeMode === m ? palette.primary : palette.cardBorder,
                  backgroundColor: themeMode === m ? palette.primarySoft : palette.inputBg,
                },
              ]}
              onPress={() => setThemeMode(m)}
            >
              <Text style={{ color: themeMode === m ? palette.primary : palette.textMuted, fontWeight: '700', fontSize: 12 }}>
                {m === 'SYSTEM' ? 'Sistem' : m === 'DARK' ? '🌙 Karanlık' : '☀️ Aydınlık'}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {/* Modül 13: Kişisel Gizli Notlar ve Yerel Alarm (100% Özel) */}
      <View style={[styles.card, { backgroundColor: palette.card, borderColor: palette.cardBorder }]}>
        <Text style={[styles.sectionTitle, { color: palette.text }]}>🔒 Kişisel Gizli Notlar &amp; Alarm</Text>
        <Text style={{ color: palette.textMuted, fontSize: 12, marginBottom: 10 }}>
          Bu notları Kurucu dâhil sizden başka kimse göremez.
        </Text>
        <TextInput
          style={[styles.input, { backgroundColor: palette.inputBg, color: palette.text, borderColor: palette.cardBorder }]}
          placeholder="Not başlığı"
          placeholderTextColor={palette.textMuted}
          value={title}
          onChangeText={setTitle}
        />
        <TextInput
          style={[styles.input, { backgroundColor: palette.inputBg, color: palette.text, borderColor: palette.cardBorder, height: 70 }]}
          placeholder="Kişisel notunuz..."
          placeholderTextColor={palette.textMuted}
          multiline
          value={content}
          onChangeText={setContent}
        />
        <TextInput
          style={[styles.input, { backgroundColor: palette.inputBg, color: palette.text, borderColor: palette.cardBorder }]}
          placeholder="Yerel Alarm: Kaç dakika sonra hatırlatsın? (Opsiyonel)"
          placeholderTextColor={palette.textMuted}
          keyboardType="number-pad"
          value={alarmMinutes}
          onChangeText={setAlarmMinutes}
        />
        <TouchableOpacity style={[styles.primaryBtn, { backgroundColor: palette.primary }]} onPress={addPrivateNote}>
          <Text style={{ color: '#fff', fontWeight: '700' }}>+ Gizli Not Kaydet</Text>
        </TouchableOpacity>

        {notes.map((n) => (
          <View key={n.id} style={[styles.noteItem, { borderColor: palette.cardBorder }]}>
            <Text style={{ color: palette.text, fontWeight: '700' }}>{n.title}</Text>
            <Text style={{ color: palette.textMuted, fontSize: 13, marginTop: 2 }}>{n.content}</Text>
            {n.alarmAt && (
              <Text style={{ color: palette.primary, fontSize: 11, marginTop: 4 }}>
                ⏰ Alarm: {new Date(n.alarmAt).toLocaleString('tr-TR')}
              </Text>
            )}
          </View>
        ))}
      </View>

      <TouchableOpacity style={[styles.logoutBtn, { borderColor: palette.danger }]} onPress={logout}>
        <Text style={{ color: palette.danger, fontWeight: '700' }}>Oturumu Kapat</Text>
      </TouchableOpacity>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { padding: 16, paddingBottom: 36 },
  idCard: { borderRadius: 20, borderWidth: 1.5, padding: 18, marginBottom: 16 },
  idHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 14 },
  idLogo: { width: 54, height: 54, borderRadius: 14 },
  idClub: { fontSize: 11, fontWeight: '800', letterSpacing: 0.6 },
  idName: { fontSize: 18, fontWeight: '800', marginTop: 2 },
  badge: { alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999, marginTop: 4 },
  badgeText: { color: '#fff', fontSize: 11, fontWeight: '700' },
  idBody: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  qrBox: { backgroundColor: '#fff', padding: 8, borderRadius: 12 },
  card: { borderRadius: 16, borderWidth: 1, padding: 16, marginBottom: 14 },
  sectionTitle: { fontSize: 15, fontWeight: '800', marginBottom: 10 },
  themeRow: { flexDirection: 'row', gap: 8 },
  themeBtn: { flex: 1, paddingVertical: 10, borderRadius: 10, borderWidth: 1, alignItems: 'center' },
  input: { borderRadius: 10, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, marginBottom: 10 },
  primaryBtn: { borderRadius: 10, paddingVertical: 12, alignItems: 'center', marginBottom: 12 },
  noteItem: { borderTopWidth: 1, paddingTop: 10, marginTop: 8 },
  logoutBtn: { borderWidth: 1, borderRadius: 12, paddingVertical: 13, alignItems: 'center', marginTop: 4 },
});
