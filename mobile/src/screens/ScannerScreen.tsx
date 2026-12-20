import React, { useState } from 'react';
import { Alert, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useTheme } from '../theme/theme';
import { apiRequest } from '../services/api';

type ScanMode = 'attendance' | 'borrow' | 'return';

export const ScannerScreen: React.FC = () => {
  const { palette } = useTheme();
  const [permission, requestPermission] = useCameraPermissions();
  const [mode, setMode] = useState<ScanMode>('attendance');
  const [locked, setLocked] = useState(false);

  const handleBarcode = async ({ data }: { data: string }) => {
    if (locked) return;
    setLocked(true);
    try {
      if (mode === 'attendance') {
        const res = await apiRequest<{ message: string }>('/attendance', {
          method: 'PUT',
          body: { qrToken: data },
        });
        Alert.alert('Yoklama Başarılı', res.message);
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

  if (!permission) {
    return <View style={[styles.center, { backgroundColor: palette.bg }]} />;
  }

  if (!permission.granted) {
    return (
      <View style={[styles.center, { backgroundColor: palette.bg }]}>
        <Text style={{ color: palette.text, fontSize: 16, fontWeight: '700', marginBottom: 12, textAlign: 'center' }}>
          QR Zimmet ve Yoklama için Kamera İzni Gerekli
        </Text>
        <TouchableOpacity style={[styles.btn, { backgroundColor: palette.primary }]} onPress={requestPermission}>
          <Text style={{ color: '#fff', fontWeight: '700' }}>Kamera İzni Ver</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={[styles.root, { backgroundColor: palette.bg }]}>
      <View style={styles.modeRow}>
        {[
          { id: 'attendance', label: '📍 Yoklama QR' },
          { id: 'borrow', label: '📥 Zimmet Al' },
          { id: 'return', label: '📤 İade Et' },
        ].map((m) => (
          <TouchableOpacity
            key={m.id}
            style={[
              styles.modeBtn,
              {
                borderColor: mode === m.id ? palette.primary : palette.cardBorder,
                backgroundColor: mode === m.id ? palette.primarySoft : palette.card,
              },
            ]}
            onPress={() => setMode(m.id as ScanMode)}
          >
            <Text style={{ color: mode === m.id ? palette.primary : palette.textMuted, fontWeight: '700', fontSize: 12 }}>
              {m.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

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
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, padding: 16 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  btn: { paddingHorizontal: 20, paddingVertical: 12, borderRadius: 12 },
  modeRow: { flexDirection: 'row', gap: 8, marginBottom: 14 },
  modeBtn: { flex: 1, paddingVertical: 10, borderRadius: 11, borderWidth: 1, alignItems: 'center' },
  cameraWrap: { flex: 1, borderRadius: 20, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  frame: { width: 220, height: 220, borderWidth: 3, borderRadius: 20 },
  hint: { textAlign: 'center', marginTop: 14, fontSize: 13 },
});
