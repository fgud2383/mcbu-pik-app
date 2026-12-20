import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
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

type AuthMode = 'login' | 'register' | 'forgot' | 'reset';

export const LoginScreen: React.FC = () => {
  const { login, register } = useAuth();
  const { palette, toggleTheme, isDark } = useTheme();
  const [mode, setMode] = useState<AuthMode>('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [studentNo, setStudentNo] = useState('');
  const [department, setDepartment] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSubmit = async () => {
    setBusy(true);
    try {
      if (mode === 'login') {
        await login(email.trim(), password);
      } else if (mode === 'register') {
        const msg = await register({ fullName, email: email.trim(), password, studentNo, department });
        Alert.alert('Kayıt Başarılı', msg);
        setMode('login');
      } else if (mode === 'forgot') {
        const res = await apiRequest<{ message: string }>('/auth/forgot-password', {
          method: 'POST',
          body: { email: email.trim() },
        });
        Alert.alert('Kod Gönderildi', res.message);
        setMode('reset');
      } else if (mode === 'reset') {
        const res = await apiRequest<{ message: string }>('/auth/reset-password', {
          method: 'POST',
          body: { email: email.trim(), code: resetCode.trim(), newPassword: password },
        });
        Alert.alert('Şifre Güncellendi', res.message);
        setMode('login');
      }
    } catch (err: any) {
      Alert.alert('Hata', err.message || 'İşlem başarısız.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={[styles.root, { backgroundColor: palette.bg }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <TouchableOpacity style={[styles.themeBtn, { borderColor: palette.cardBorder }]} onPress={toggleTheme}>
          <Text style={{ color: palette.text, fontWeight: '600', fontSize: 12 }}>
            {isDark ? '☀️ Aydınlık Mod' : '🌙 Karanlık Mod'}
          </Text>
        </TouchableOpacity>

        <View style={styles.logoWrap}>
          <Image source={require('../../assets/club-logo.png')} style={styles.logo} />
          <Text style={[styles.title, { color: palette.text }]}>MCBÜ PROJE VE İNOVASYON KULÜBÜ</Text>
          <Text style={[styles.subtitle, { color: palette.textMuted }]}>
            Vorion Team · A2 Stardust Roket Takımı
          </Text>
        </View>

        <View style={[styles.card, { backgroundColor: palette.card, borderColor: palette.cardBorder }]}>
          <Text style={[styles.cardTitle, { color: palette.text }]}>
            {mode === 'login'
              ? 'Üye Girişi'
              : mode === 'register'
                ? 'Yeni Kulüp Üyeliği'
                : mode === 'forgot'
                  ? 'Şifremi Unuttum'
                  : '6 Haneli Kod ile Şifre Sıfırla'}
          </Text>

          {mode === 'register' && (
            <>
              <TextInput
                style={[styles.input, { backgroundColor: palette.inputBg, color: palette.text, borderColor: palette.cardBorder }]}
                placeholder="Ad Soyad"
                placeholderTextColor={palette.textMuted}
                value={fullName}
                onChangeText={setFullName}
              />
              <TextInput
                style={[styles.input, { backgroundColor: palette.inputBg, color: palette.text, borderColor: palette.cardBorder }]}
                placeholder="Öğrenci No (Opsiyonel)"
                placeholderTextColor={palette.textMuted}
                value={studentNo}
                onChangeText={setStudentNo}
              />
              <TextInput
                style={[styles.input, { backgroundColor: palette.inputBg, color: palette.text, borderColor: palette.cardBorder }]}
                placeholder="Bölüm (Örn: Makine / Mekatronik)"
                placeholderTextColor={palette.textMuted}
                value={department}
                onChangeText={setDepartment}
              />
            </>
          )}

          <TextInput
            style={[styles.input, { backgroundColor: palette.inputBg, color: palette.text, borderColor: palette.cardBorder }]}
            placeholder="E-posta Adresi"
            placeholderTextColor={palette.textMuted}
            autoCapitalize="none"
            keyboardType="email-address"
            value={email}
            onChangeText={setEmail}
          />

          {mode === 'reset' && (
            <TextInput
              style={[styles.input, { backgroundColor: palette.inputBg, color: palette.text, borderColor: palette.cardBorder }]}
              placeholder="6 Haneli E-posta Kodu"
              placeholderTextColor={palette.textMuted}
              keyboardType="number-pad"
              maxLength={6}
              value={resetCode}
              onChangeText={setResetCode}
            />
          )}

          {mode !== 'forgot' && (
            <TextInput
              style={[styles.input, { backgroundColor: palette.inputBg, color: palette.text, borderColor: palette.cardBorder }]}
              placeholder={mode === 'reset' ? 'Yeni Şifre (En az 6 karakter)' : 'Şifre'}
              placeholderTextColor={palette.textMuted}
              secureTextEntry
              value={password}
              onChangeText={setPassword}
            />
          )}

          <TouchableOpacity
            style={[styles.primaryBtn, { backgroundColor: palette.primary }]}
            onPress={handleSubmit}
            disabled={busy}
          >
            {busy ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.primaryBtnText}>
                {mode === 'login'
                  ? 'Giriş Yap'
                  : mode === 'register'
                    ? 'Kayıt Ol'
                    : mode === 'forgot'
                      ? 'Sıfırlama Kodu Gönder'
                      : 'Şifremi Güncelle'}
              </Text>
            )}
          </TouchableOpacity>

          <View style={styles.linkRow}>
            {mode !== 'login' ? (
              <TouchableOpacity onPress={() => setMode('login')}>
                <Text style={{ color: palette.primary, fontWeight: '600' }}>← Giriş Ekranına Dön</Text>
              </TouchableOpacity>
            ) : (
              <>
                <TouchableOpacity onPress={() => setMode('register')}>
                  <Text style={{ color: palette.primary, fontWeight: '600' }}>Hesap Oluştur</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => setMode('forgot')}>
                  <Text style={{ color: palette.textMuted }}>Şifremi Unuttum</Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { flexGrow: 1, justifyContent: 'center', padding: 20 },
  themeBtn: { alignSelf: 'flex-end', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, borderWidth: 1, marginBottom: 14 },
  logoWrap: { alignItems: 'center', marginBottom: 24 },
  logo: { width: 96, height: 96, borderRadius: 24, marginBottom: 12 },
  title: { fontSize: 17, fontWeight: '800', letterSpacing: 0.5, textAlign: 'center' },
  subtitle: { fontSize: 13, marginTop: 4 },
  card: { borderRadius: 18, padding: 20, borderWidth: 1 },
  cardTitle: { fontSize: 18, fontWeight: '700', marginBottom: 16 },
  input: { borderRadius: 11, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 12, fontSize: 15, marginBottom: 12 },
  primaryBtn: { borderRadius: 11, paddingVertical: 14, alignItems: 'center', marginTop: 4 },
  primaryBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 15 },
  linkRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 16 },
});
