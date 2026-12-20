import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../theme/theme';
import { API_BASE_URL, apiRequest, getAccessToken } from '../services/api';

type HubTab = 'events' | 'collections' | 'sponsors' | 'polls' | 'budget' | 'docs' | 'admin' | 'audit';

export const ClubHubScreen: React.FC = () => {
  const { user, selectedTeamId, availableTeams, hasPerm } = useAuth();
  const { palette } = useTheme();
  const [tab, setTab] = useState<HubTab>('events');
  const [loading, setLoading] = useState(false);
  const [items, setItems] = useState<any[]>([]);
  const [budgetSummary, setBudgetSummary] = useState<any>(null);

  // Admin metadata (roles & teams for approval/assignment)
  const [adminRoles, setAdminRoles] = useState<any[]>([]);
  const [adminTeams, setAdminTeams] = useState<any[]>([]);
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [editRoleId, setEditRoleId] = useState<string>('');
  const [editTeamId, setEditTeamId] = useState<string | null>(null);

  // Creation forms toggle & fields
  const [showForm, setShowForm] = useState(false);
  const [fTitle, setFTitle] = useState('');
  const [fSub1, setFSub1] = useState('');
  const [fSub2, setFSub2] = useState('');
  const [fSub3, setFSub3] = useState('');

  const tabs: { id: HubTab; label: string; visible: boolean }[] = [
    { id: 'events', label: '🚌 Etkinlikler', visible: true },
    { id: 'collections', label: '💸 Para Toplama', visible: true },
    { id: 'sponsors', label: '🤝 Sponsorluk', visible: true },
    { id: 'polls', label: '📊 Anketler', visible: true },
    { id: 'budget', label: '💰 Bütçe', visible: hasPerm('VIEW_BUDGET') },
    { id: 'docs', label: '📚 Teknik Kütüphane', visible: hasPerm('ACCESS_TECH_LIBRARY') },
    { id: 'admin', label: '🛡️ Üyeler & Onay', visible: (user?.role.level ?? 0) >= 60 },
    { id: 'audit', label: '📜 Audit Log', visible: (user?.role.level ?? 0) >= 80 },
  ];

  const load = useCallback(async () => {
    setLoading(true);
    try {
      if (tab === 'events') {
        const res = await apiRequest<{ events: any[] }>('/events');
        setItems(res.events || []);
      } else if (tab === 'collections') {
        const res = await apiRequest<{ collections: any[] }>('/collections');
        setItems(res.collections || []);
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
        const res = await apiRequest<{ users: any[]; roles: any[]; teams: any[] }>('/admin/users');
        setItems(res.users || []);
        setAdminRoles(res.roles || []);
        setAdminTeams(res.teams || []);
      } else if (tab === 'audit') {
        const res = await apiRequest<{ logs: any[] }>('/audit-logs');
        setItems(res.logs || []);
      }
    } catch (err: any) {
      Alert.alert('Erişim / Veri Hatası', err.message);
    } finally {
      setLoading(false);
    }
  }, [tab, selectedTeamId]);

  useEffect(() => {
    setShowForm(false);
    setFTitle('');
    setFSub1('');
    setFSub2('');
    setFSub3('');
    load();
  }, [load]);

  const handleCreate = async () => {
    if (!fTitle.trim()) return Alert.alert('Eksik Bilgi', 'Lütfen başlık/ad alanını doldurun.');
    try {
      if (tab === 'events') {
        const start = new Date(Date.now() + 3 * 86400000).toISOString();
        await apiRequest('/events', {
          method: 'POST',
          body: {
            title: fTitle.trim(),
            location: fSub1.trim() || 'MCBÜ Yerleşkesi',
            capacity: parseInt(fSub2, 10) || 45,
            startDate: start,
            clubWide: true,
          },
        });
      } else if (tab === 'collections') {
        const target = parseFloat(fSub1);
        if (!target || target <= 0) return Alert.alert('Hata', 'Geçerli toplam tutar (TL) girin.');
        await apiRequest('/collections', {
          method: 'POST',
          body: {
            title: fTitle.trim(),
            targetAmount: target,
            perPersonShare: parseFloat(fSub2) || undefined,
            receiverName: fSub3.trim() || user?.fullName || 'Alıcı',
            clubWide: !selectedTeamId,
          },
        });
      } else if (tab === 'sponsors') {
        if (user?.role.canSwitchTeams && !selectedTeamId && availableTeams.length > 0) {
          return Alert.alert('Takım Seçin', 'Sponsor eklemek için Genel Bakış ekranından bir takım seçin.');
        }
        await apiRequest('/sponsors', {
          method: 'POST',
          body: { companyName: fTitle.trim(), contactName: fSub1.trim() || undefined, notes: fSub2.trim() || undefined },
        });
      } else if (tab === 'polls') {
        const opts = fSub1
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
        if (opts.length < 2) return Alert.alert('Seçenek Gerekli', 'En az 2 seçeneği virgülle ayırarak yazın (Örn: Çarşamba, Cuma).');
        await apiRequest('/polls', { method: 'POST', body: { question: fTitle.trim(), options: opts, clubWide: true } });
      } else if (tab === 'budget') {
        if (user?.role.canSwitchTeams && !selectedTeamId && availableTeams.length > 0) {
          return Alert.alert('Takım Seçin', 'Bütçe kaydı için önce Genel Bakış ekranından bir takım seçin.');
        }
        const amount = parseFloat(fSub1);
        if (!amount || amount <= 0) return Alert.alert('Hata', 'Geçerli tutar girin.');
        await apiRequest('/budget', {
          method: 'POST',
          body: {
            type: 'EXPENSE',
            description: fTitle.trim(),
            amount,
            category: fSub2.trim() || 'Malzeme',
            paidByPersonal: true,
          },
        });
      } else if (tab === 'docs') {
        await apiRequest('/tech-docs', {
          method: 'POST',
          body: { title: fTitle.trim(), url: fSub1.trim(), category: 'KTR_DTR', clubWide: !selectedTeamId },
        });
      }
      setShowForm(false);
      setFTitle('');
      setFSub1('');
      setFSub2('');
      setFSub3('');
      Alert.alert('Başarılı ✅', 'Kayıt oluşturuldu.');
      load();
    } catch (err: any) {
      Alert.alert('Hata', err.message);
    }
  };

  const payShare = async (col: any) => {
    const share = col.perPersonShare || Math.max(50, Math.round(col.remainingAmount));
    try {
      await apiRequest('/collections', {
        method: 'PUT',
        body: { collectionId: col.id, amount: share, note: 'Uygulamadan ödendi işaretlendi' },
      });
      Alert.alert('Ödeme Kaydedildi ✅', `₺${share} ödemeniz listede işaretlendi.`);
      load();
    } catch (err: any) {
      Alert.alert('Hata', err.message);
    }
  };

  const approveOrUpdateUser = async (targetUser: any) => {
    try {
      await apiRequest('/admin/users', {
        method: 'PATCH',
        body: {
          targetUserId: targetUser.id,
          status: 'APPROVED',
          roleId: editRoleId || targetUser.role.id,
          teamId: editTeamId,
        },
      });
      setEditingUserId(null);
      Alert.alert('Güncellendi ✅', `${targetUser.fullName} onaylandı ve rol/takımı atandı.`);
      load();
    } catch (err: any) {
      Alert.alert('Yetki Hatası', err.message);
    }
  };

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

  const canAddInTab =
    (tab === 'events' && hasPerm('CREATE_EVENT')) ||
    tab === 'collections' ||
    (tab === 'sponsors' && hasPerm('MANAGE_SPONSORS')) ||
    (tab === 'polls' && hasPerm('CREATE_POLL')) ||
    (tab === 'budget' && hasPerm('MANAGE_BUDGET')) ||
    (tab === 'docs' && hasPerm('MANAGE_TECH_LIBRARY'));

  const addButtonLabels: Partial<Record<HubTab, string>> = {
    events: '+ Yeni Etkinlik / Teknik Gezi Aç',
    collections: '+ Yeni Ortak Para Toplama Başlat (Örn: 1000 TL Malzeme)',
    sponsors: '+ Yeni Sponsor Adayı Ekle',
    polls: '+ Yeni Hızlı Oylama Başlat',
    budget: '+ Yeni Harcama / Fiş Kaydı Ekle',
    docs: '+ Yeni Teknik Doküman / Link Ekle',
  };

  return (
    <ScrollView
      style={[styles.root, { backgroundColor: palette.bg }]}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={load} tintColor={palette.primary} />}
    >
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

      {canAddInTab && (
        <TouchableOpacity
          style={[styles.addBtn, { backgroundColor: palette.primary }]}
          onPress={() => setShowForm(!showForm)}
        >
          <Text style={styles.addBtnText}>{showForm ? '✕ Formu Kapat' : addButtonLabels[tab]}</Text>
        </TouchableOpacity>
      )}

      {/* Ortak Yeni Kayıt Formu */}
      {showForm && (
        <View style={[styles.card, { backgroundColor: palette.card, borderColor: palette.primary }]}>
          <TextInput
            style={[styles.input, { backgroundColor: palette.inputBg, color: palette.text, borderColor: palette.cardBorder }]}
            placeholder={
              tab === 'events'
                ? 'Etkinlik Adı (Örn: TUSAŞ Teknik Gezisi)'
                : tab === 'collections'
                  ? 'Alınan Malzeme / Konu (Örn: Karbon Fiber & Pervane)'
                  : tab === 'sponsors'
                    ? 'Firma Adı'
                    : tab === 'polls'
                      ? 'Anket Sorusu'
                      : tab === 'budget'
                        ? 'Harcama Açıklaması'
                        : 'Doküman Başlığı (Örn: KTR Rapor Şablonu)'
            }
            placeholderTextColor={palette.textMuted}
            value={fTitle}
            onChangeText={setFTitle}
          />
          <TextInput
            style={[styles.input, { backgroundColor: palette.inputBg, color: palette.text, borderColor: palette.cardBorder }]}
            placeholder={
              tab === 'events'
                ? 'Konum (Örn: Ankara / MCBÜ)'
                : tab === 'collections'
                  ? 'Toplam Tutar TL (Örn: 1000)'
                  : tab === 'sponsors'
                    ? 'Yetkili Kişi Adı'
                    : tab === 'polls'
                      ? 'Seçenekler (Virgülle ayır: Çarşamba, Cuma, Cumartesi)'
                      : tab === 'budget'
                        ? 'Tutar TL (Örn: 1000)'
                        : 'URL (https://...)'
            }
            placeholderTextColor={palette.textMuted}
            keyboardType={tab === 'collections' || tab === 'budget' ? 'numeric' : 'default'}
            value={fSub1}
            onChangeText={setFSub1}
          />
          {(tab === 'events' || tab === 'collections' || tab === 'sponsors' || tab === 'budget') && (
            <TextInput
              style={[styles.input, { backgroundColor: palette.inputBg, color: palette.text, borderColor: palette.cardBorder }]}
              placeholder={
                tab === 'events'
                  ? 'Kontenjan (Örn: 45)'
                  : tab === 'collections'
                    ? 'Kişi Başı Pay TL (Örn: 200 — opsiyonel)'
                    : tab === 'sponsors'
                      ? 'Görüşme Notu'
                      : 'Kategori (Elektronik, Mekanik, Kargo)'
              }
              placeholderTextColor={palette.textMuted}
              keyboardType={tab === 'events' || tab === 'collections' ? 'numeric' : 'default'}
              value={fSub2}
              onChangeText={setFSub2}
            />
          )}
          {tab === 'collections' && (
            <TextInput
              style={[styles.input, { backgroundColor: palette.inputBg, color: palette.text, borderColor: palette.cardBorder }]}
              placeholder="Parayı Ödeyen / Alıcı Adı & IBAN (Örn: Ahmet Yılmaz - TR...)"
              placeholderTextColor={palette.textMuted}
              value={fSub3}
              onChangeText={setFSub3}
            />
          )}
          <TouchableOpacity style={[styles.addBtn, { backgroundColor: palette.success, marginBottom: 0 }]} onPress={handleCreate}>
            <Text style={styles.addBtnText}>Kaydet &amp; Yayınla</Text>
          </TouchableOpacity>
        </View>
      )}

      {loading && <ActivityIndicator color={palette.primary} style={{ marginVertical: 12 }} />}

      {/* Boş Durum Kartı (Siyah Ekranı Tamamen Engeller) */}
      {!loading && items.length === 0 && (
        <View style={[styles.emptyCard, { backgroundColor: palette.card, borderColor: palette.cardBorder }]}>
          <Text style={{ fontSize: 28, marginBottom: 6 }}>📂</Text>
          <Text style={{ color: palette.text, fontWeight: '700', fontSize: 15 }}>Bu bölümde henüz kayıt yok</Text>
          <Text style={{ color: palette.textMuted, fontSize: 13, textAlign: 'center', marginTop: 4 }}>
            Yukarıdaki mavi butondan ilk kaydı hemen oluşturabilirsiniz.
          </Text>
        </View>
      )}

      {/* ================= ETKİNLİKLER ================= */}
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

      {/* ================= ORTAK PARA TOPLAMA (1000 TL MALZEME HAVUZU) ================= */}
      {tab === 'collections' &&
        items.map((col) => (
          <View key={col.id} style={[styles.card, { backgroundColor: palette.card, borderColor: col.percent >= 100 ? palette.success : palette.primary }]}>
            <View style={styles.rowBetween}>
              <Text style={[styles.title, { color: palette.text, flex: 1 }]}>{col.title}</Text>
              <Text style={{ color: col.percent >= 100 ? palette.success : palette.primary, fontWeight: '800' }}>
                %{col.percent}
              </Text>
            </View>
            <Text style={{ color: palette.textMuted, fontSize: 12, marginTop: 4 }}>
              Alıcı: {col.receiverName} {col.receiverIban ? `· ${col.receiverIban}` : ''}
            </Text>
            <Text style={{ color: palette.text, fontWeight: '700', fontSize: 13, marginTop: 6 }}>
              Toplanan: ₺{col.collectedAmount.toLocaleString('tr-TR')} / ₺{col.targetAmount.toLocaleString('tr-TR')}
              {col.perPersonShare ? ` · Kişi başı: ₺${col.perPersonShare}` : ''}
            </Text>
            <View style={{ height: 7, backgroundColor: palette.inputBg, borderRadius: 99, marginVertical: 8, overflow: 'hidden' }}>
              <View style={{ height: '100%', width: `${col.percent}%`, backgroundColor: col.percent >= 100 ? palette.success : palette.primary }} />
            </View>
            {(col.contributions || []).length > 0 && (
              <Text style={{ color: palette.textMuted, fontSize: 11, marginBottom: 8 }}>
                Ödeyenler: {col.contributions.map((c: any) => `${c.user?.fullName} (₺${Number(c.amount)})`).join(', ')}
              </Text>
            )}
            <TouchableOpacity
              style={[styles.btn, { backgroundColor: col.myPaid ? palette.success : palette.primary, alignSelf: 'flex-start' }]}
              onPress={() => payShare(col)}
            >
              <Text style={{ color: '#fff', fontWeight: '700', fontSize: 12 }}>
                {col.myPaid ? 'Ödediğiniz İşaretlendi ✓' : `Payımı Ödedim ✓ (${col.perPersonShare ? `₺${col.perPersonShare}` : 'Katkı Ekle'})`}
              </Text>
            </TouchableOpacity>
          </View>
        ))}

      {/* ================= SPONSORLUK ================= */}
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

      {/* ================= ANKETLER ================= */}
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

      {/* ================= BÜTÇE ================= */}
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

      {/* ================= TEKNİK KÜTÜPHANE ================= */}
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

      {/* ================= ÜYELER, ONAY & DİSCORD TARZI ROL ATAMA ================= */}
      {tab === 'admin' &&
        items.map((u) => {
          const isEditing = editingUserId === u.id;
          return (
            <View
              key={u.id}
              style={[
                styles.card,
                { backgroundColor: palette.card, borderColor: u.status === 'PENDING' ? palette.warning : palette.cardBorder },
              ]}
            >
              <View style={styles.rowBetween}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.title, { color: palette.text }]}>
                    {u.status === 'PENDING' ? '🟡 ' : '🟢 '}
                    {u.fullName}
                  </Text>
                  <Text style={{ color: palette.textMuted, fontSize: 12 }}>{u.email}</Text>
                </View>
                <Text style={{ color: u.role?.badgeColor || palette.primary, fontWeight: '800', fontSize: 12 }}>
                  {u.role?.name}
                </Text>
              </View>
              <Text style={{ color: palette.textMuted, fontSize: 12, marginTop: 4 }}>
                Takım: {u.team?.name || 'Atanmadı'} · Öğrenci No: {u.studentNo || '-'} · Durum: {u.status}
              </Text>

              {!u.role?.isImmutable && (
                <TouchableOpacity
                  style={[styles.btn, { backgroundColor: palette.primarySoft, alignSelf: 'flex-start', marginTop: 8 }]}
                  onPress={() => {
                    if (isEditing) {
                      setEditingUserId(null);
                    } else {
                      setEditingUserId(u.id);
                      const memberRole = adminRoles.find((r) => r.slug === 'member');
                      setEditRoleId(u.status === 'PENDING' && memberRole ? memberRole.id : u.role.id);
                      setEditTeamId(u.team?.id || adminTeams[0]?.id || null);
                    }
                  }}
                >
                  <Text style={{ color: palette.primary, fontWeight: '700', fontSize: 12 }}>
                    {isEditing ? 'Kapat' : u.status === 'PENDING' ? '✓ Onayla & Rol/Takım Ata' : '⚙️ Rol & Takım Düzenle'}
                  </Text>
                </TouchableOpacity>
              )}

              {isEditing && (
                <View style={{ marginTop: 10, borderTopWidth: 1, borderTopColor: palette.cardBorder, paddingTop: 10 }}>
                  <Text style={{ color: palette.textMuted, fontSize: 11, fontWeight: '700', marginBottom: 6 }}>ROL SEÇİN</Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 8 }}>
                    {adminRoles
                      .filter((r) => !r.isImmutable && r.level > 0 && r.level < (user?.role.level ?? 100))
                      .map((r) => (
                        <TouchableOpacity
                          key={r.id}
                          style={[
                            styles.chip,
                            {
                              borderColor: editRoleId === r.id ? r.badgeColor : palette.cardBorder,
                              backgroundColor: editRoleId === r.id ? palette.primarySoft : palette.inputBg,
                            },
                          ]}
                          onPress={() => setEditRoleId(r.id)}
                        >
                          <Text style={{ color: palette.text, fontSize: 11, fontWeight: '700' }}>{r.name}</Text>
                        </TouchableOpacity>
                      ))}
                  </ScrollView>

                  <Text style={{ color: palette.textMuted, fontSize: 11, fontWeight: '700', marginBottom: 6 }}>TAKIM SEÇİN</Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 10 }}>
                    {adminTeams.map((t) => (
                      <TouchableOpacity
                        key={t.id}
                        style={[
                          styles.chip,
                          {
                            borderColor: editTeamId === t.id ? palette.primary : palette.cardBorder,
                            backgroundColor: editTeamId === t.id ? palette.primarySoft : palette.inputBg,
                          },
                        ]}
                        onPress={() => setEditTeamId(t.id)}
                      >
                        <Text style={{ color: palette.text, fontSize: 11, fontWeight: '700' }}>{t.name}</Text>
                      </TouchableOpacity>
                    ))}
                  </ScrollView>

                  <TouchableOpacity
                    style={[styles.addBtn, { backgroundColor: palette.success, marginBottom: 0 }]}
                    onPress={() => approveOrUpdateUser(u)}
                  >
                    <Text style={styles.addBtnText}>Onayla &amp; Kaydet (E-posta Gönderilir)</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>
          );
        })}

      {/* ================= AUDIT LOG ================= */}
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
  content: { padding: 16, paddingBottom: 40 },
  chip: { paddingHorizontal: 13, paddingVertical: 8, borderRadius: 999, borderWidth: 1, marginRight: 8 },
  card: { borderRadius: 14, borderWidth: 1, padding: 14, marginBottom: 10 },
  emptyCard: { borderRadius: 16, borderWidth: 1, padding: 24, alignItems: 'center', marginTop: 6 },
  title: { fontSize: 15, fontWeight: '700' },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  btnRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  btn: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 9 },
  pollOpt: { flexDirection: 'row', justifyContent: 'space-between', padding: 10, borderRadius: 10, borderWidth: 1, marginBottom: 8 },
  input: { borderRadius: 10, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, marginBottom: 10 },
  addBtn: { borderRadius: 11, paddingVertical: 12, alignItems: 'center', marginBottom: 12 },
  addBtnText: { color: '#fff', fontWeight: '700', fontSize: 13 },
});
