import React, { useEffect, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import QRCode from 'react-native-qrcode-svg';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../theme/theme';
import { apiRequest } from '../services/api';

type ScanMode = 'attendance' | 'borrow' | 'return' | 'create_qr';

export const ScannerScreen: React.FC = () => {
  const { user, hasPerm } = useAuth();
  const { palette } = useTheme();
  const [permission, requestPermission] = useCameraPermissions();
  const [mode, setMode] = useState<ScanMode>('attendance');
  const [locked, setLocked] = useState(false);

  // Yönetici 5 dakikalık toplantı QR oluşturma state'i
  const [meetingTitle, setMeetingTitle] = useState('');
  const [activeSession, setActiveSession] = useState<{ title: string; qrToken: string; expiresAt: string } | null>(null);
  const [remainingSec, setRemainingSec] = useState(0);

  const canCreateQr = hasPerm('MANAGE_ATTENDANCE') || (user?.role.level ?? 0) >= 40;

  useEffect(() => {
    if (!activeSession) return;
    const timer = setInterval(() => {
      const diff = Math.max(0, Math.floor((new Date(activeSession.expiresAt).getTime() - Date.now()) / 1000));
      setRemainingSec(diff);
      if (diff === 0) clearInterval(timer);
    }, 1000);
    return () => clearInterval(timer);
  }, [activeSession]);

  const handleCreateMeetingQr = async () => {
    if (!meetingTitle.trim()) {
      Alert.alert('Başlık Gerekli', 'Örn: Haftalık Vorion Teknik Toplantısı');
      return;
    }
    try {
      const res = await apiRequest<{ session: { title: string; qrToken: string; expiresAt: string } }>('/attendance', {
        method: 'POST',
        body: { title: meetingTitle.trim(), clubWide: true, pointsReward: 10 },
      });
      setActiveSession(res.session);
      setRemainingSec(300);
      setMeetingTitle('');
    } catch (err: any) {
      Alert.alert('QR Oluşturulamadı', err.message);
    }
  };

  const handleBarcode = async ({ data }: { data: string }) => {
    if (locked) return;
    setLocked(true);
    try {
      if (mode === 'attendance') {
        const res = await apiRequest<{ message: string }>('/attendance', {
          method: 'PUT',
          body: { qrToken: data },
        });
        Alert.alert('Yoklama Başarılı ✅', res.message);
      } else {
        const res = await apiRequest<{ message: string }>('/inventory/scan', {
          method: 'POST',
          body: { qrCode: data, action: mode === 'borrow' ? 'BORROW' : 'RETURN', quantity: 1 },
        });
        Alert.alert('Zimmet İşlemi', res.message);
      }
    } catch (err: any) {
      Alert.alert('QR İşlem Hatası', err.message || 'QR kod okunamadı.');
    } finally {
      setTimeout(() => setLocked(false), 2500);
    }
  };

  const modes: { id: ScanMode; label: string; visible: boolean }[] = [
    { id: 'attendance', label: '📍 Yoklama Okut', visible: true },
    { id: 'borrow', label: '📥 Zimmet Al', visible: true },
    { id: 'return', label: '📤 İade Et', visible: true },
    { id: 'create_qr', label: '🎯 Toplantı QR Oluştur', visible: canCreateQr },
  ];

  return (
    <View style={[styles.root, { backgroundColor: palette.bg }]}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ maxHeight: 46, marginBottom: 12 }}>
        {modes.filter((m) => m.visible).map((m) => (
          <TouchableOpacity
            key={m.id}
            style={[
              styles.modeBtn,
              {
                borderColor: mode === m.id ? palette.primary : palette.cardBorder,
                backgroundColor: mode === m.id ? palette.primarySoft : palette.card,
              },
            ]}
            onPress={() => setMode(m.id)}
          >
            <Text style={{ color: mode === m.id ? palette.primary : palette.textMuted, fontWeight: '700', fontSize: 12 }}>
              {m.label}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {mode === 'create_qr' ? (
        <ScrollView contentContainerStyle={{ paddingBottom: 32 }}>
          <View style={[styles.card, { backgroundColor: palette.card, borderColor: palette.primary }]}>
            <Text style={{ color: palette.text, fontSize: 16, fontWeight: '800', marginBottom: 6 }}>
              🎯 5 Dakikalık Toplantı / Atölye QR Oluştur
            </Text>
            <Text style={{ color: palette.textMuted, fontSize: 13, marginBottom: 12 }}>
              Üyeler bu QR kodu okuttuğunda yoklamaları otomatik alınır ve +10 aktiflik puanı kazanırlar.
            </Text>
            <TextInput
              style={[styles.input, { backgroundColor: palette.inputBg, color: palette.text, borderColor: palette.cardBorder }]}
              placeholder="Toplantı Başlığı (Örn: Haftalık Genel Toplantı)"
              placeholderTextColor={palette.textMuted}
              value={meetingTitle}
              onChangeText={setMeetingTitle}
            />
            <TouchableOpacity style={[styles.primaryBtn, { backgroundColor: palette.primary }]} onPress={handleCreateMeetingQr}>
              <Text style={{ color: '#fff', fontWeight: '700', fontSize: 14 }}>QR Kod Üret (5 Dakika Geçerli)</Text>
            </TouchableOpacity>
          </View>

          {activeSession && (
            <View style={[styles.card, { backgroundColor: palette.card, borderColor: palette.success, alignItems: 'center' }]}>
              <Text style={{ color: palette.text, fontSize: 16, fontWeight: '800', marginBottom: 4 }}>
                {activeSession.title}
              </Text>
              <Text style={{ color: remainingSec > 0 ? palette.success : palette.danger, fontWeight: '800', marginBottom: 14 }}>
                {remainingSec > 0
                  ? `⏱️ Kalan Süre: ${Math.floor(remainingSec / 60)}:${String(remainingSec % 60).padStart(2, '0')}`
                  : 'Süre Doldu — Yeni QR Oluşturun'}
              </Text>
              <View style={{ backgroundColor: '#fff', padding: 16, borderRadius: 16 }}>
                <QRCode value={activeSession.qrToken} size={210} />
              </View>
            </View>
          )}
        </ScrollView>
      ) : !permission?.granted ? (
        <View style={styles.center}>
          <Text style={{ color: palette.text, fontSize: 16, fontWeight: '700', marginBottom: 12, textAlign: 'center' }}>
            QR Zimmet ve Yoklama için Kamera İzni Gerekli
          </Text>
          <TouchableOpacity style={[styles.primaryBtn, { backgroundColor: palette.primary, paddingHorizontal: 22 }]} onPress={requestPermission}>
            <Text style={{ color: '#fff', fontWeight: '700' }}>Kamera İzni Ver</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <>
          <View style={styles.cameraWrap}>
            <CameraView
              style={StyleSheet.absoluteFillObject}
              barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
              onBarcodeScanned={handleBarcode}
            />
            <View style={[styles.frame, { borderColor: palette.primary }]} />
          </View>
          <Text style={[styles.hint, { color: palette.textMuted }]}>
            {mode === 'attendance'
              ? 'Yöneticinin açtığı 5 dakikalık toplantı/atölye QR kodunu okutun.'
              : 'Envanter parçasının üzerindeki QR etiketi kameraya gösterin.'}
          </Text>
        </>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, padding: 16 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  modeBtn: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: 11, borderWidth: 1, marginRight: 8, alignItems: 'center' },
  card: { borderRadius: 16, borderWidth: 1, padding: 16, marginBottom: 14 },
  input: { borderRadius: 10, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 11, fontSize: 14, marginBottom: 12 },
  primaryBtn: { borderRadius: 11, paddingVertical: 13, alignItems: 'center' },
  cameraWrap: { flex: 1, borderRadius: 20, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  frame: { width: 220, height: 220, borderWidth: 3, borderRadius: 20 },
  hint: { textAlign: 'center', marginTop: 14, fontSize: 13 },
});
