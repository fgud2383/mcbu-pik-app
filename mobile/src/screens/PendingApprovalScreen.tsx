import React from 'react';
import { Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../theme/theme';

export const PendingApprovalScreen: React.FC = () => {
  const { user, refreshProfile, logout } = useAuth();
  const { palette } = useTheme();

  return (
    <View style={[styles.root, { backgroundColor: palette.bg }]}>
      <View style={[styles.card, { backgroundColor: palette.card, borderColor: palette.cardBorder }]}>
        <Image source={require('../../assets/club-logo.png')} style={styles.logo} />
        <Text style={[styles.title, { color: palette.text }]}>Onay Bekleniyor</Text>
        <Text style={[styles.desc, { color: palette.textMuted }]}>
          Merhaba {user?.fullName}, kaydınız MCBÜ Proje ve İnovasyon Kulübü yönetimine iletildi.
          Rolünüz ve takımınız (Vorion Team / A2 Stardust) atandığında size onay e-postası ve bildirim gönderilecektir.
        </Text>
        <TouchableOpacity style={[styles.btn, { backgroundColor: palette.primary }]} onPress={refreshProfile}>
          <Text style={styles.btnText}>Durumu Yenile</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.btnOutline, { borderColor: palette.cardBorder }]} onPress={logout}>
          <Text style={{ color: palette.textMuted, fontWeight: '600' }}>Çıkış Yap</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'center', padding: 24 },
  card: { borderRadius: 20, borderWidth: 1, padding: 24, alignItems: 'center' },
  logo: { width: 84, height: 84, borderRadius: 20, marginBottom: 14 },
  title: { fontSize: 20, fontWeight: '800', marginBottom: 10 },
  desc: { fontSize: 14, textAlign: 'center', lineHeight: 21, marginBottom: 20 },
  btn: { width: '100%', paddingVertical: 13, borderRadius: 11, alignItems: 'center', marginBottom: 10 },
  btnText: { color: '#fff', fontWeight: '700' },
  btnOutline: { width: '100%', paddingVertical: 11, borderRadius: 11, alignItems: 'center', borderWidth: 1 },
});
