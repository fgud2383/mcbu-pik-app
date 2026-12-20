import { PrismaClient, PermissionKey, UserStatus, SubTeam } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

const ALL_PERMISSIONS: PermissionKey[] = Object.values(PermissionKey);

async function main() {
  console.log('🚀 MCBÜ Proje ve İnovasyon Kulübü veritabanı seed işlemi başlatılıyor...');

  // 1. Takımları oluştur (Kesin Multi-Tenant İzolasyon)
  const vorionTeam = await prisma.team.upsert({
    where: { slug: 'vorion-team' },
    update: {
      name: 'Vorion Team',
      accentColor: '#2563EB',
      description: 'MCBÜ Proje ve İnovasyon Kulübü İHA, Robotik ve Yapay Zekâ Takımı',
    },
    create: {
      slug: 'vorion-team',
      name: 'Vorion Team',
      accentColor: '#2563EB',
      description: 'MCBÜ Proje ve İnovasyon Kulübü İHA, Robotik ve Yapay Zekâ Takımı',
    },
  });

  const stardustTeam = await prisma.team.upsert({
    where: { slug: 'a2-stardust' },
    update: {
      name: 'A2 Stardust Roket Takımı',
      accentColor: '#1D4ED8',
      description: 'MCBÜ Proje ve İnovasyon Kulübü Yüksek İrtifa Roket ve Aviyonik Takımı',
    },
    create: {
      slug: 'a2-stardust',
      name: 'A2 Stardust Roket Takımı',
      accentColor: '#1D4ED8',
      description: 'MCBÜ Proje ve İnovasyon Kulübü Yüksek İrtifa Roket ve Aviyonik Takımı',
    },
  });

  console.log(`✅ Takımlar hazır: ${vorionTeam.name}, ${stardustTeam.name}`);

  // 2. 5 Kademeli Hiyerarşi + Onay Bekliyor (Misafir) Rollerini Oluştur
  const rolesData = [
    {
      slug: 'founder',
      name: 'Uygulama Kurucusu',
      level: 100,
      badgeColor: '#2563EB', // Kulüp logosu ana kobalt mavi
      isImmutable: true,     // Değiştirilemez / yetkisi düşürülemez
      canSwitchTeams: true,  // Her iki takım + kulüp geneli erişimi
      defaultPermissions: ALL_PERMISSIONS,
    },
    {
      slug: 'president',
      name: 'Başkan',
      level: 80,
      badgeColor: '#1D4ED8',
      isImmutable: false,
      canSwitchTeams: true,
      defaultPermissions: ALL_PERMISSIONS,
    },
    {
      slug: 'vice_president',
      name: 'Başkan Yardımcısı',
      level: 60,
      badgeColor: '#0284C7',
      isImmutable: false,
      canSwitchTeams: true,
      defaultPermissions: [
        PermissionKey.APPROVE_USERS,
        PermissionKey.MANAGE_ROLES,
        PermissionKey.MANAGE_INVENTORY,
        PermissionKey.VIEW_BUDGET,
        PermissionKey.MANAGE_BUDGET,
        PermissionKey.ACCESS_TECH_LIBRARY,
        PermissionKey.MANAGE_TECH_LIBRARY,
        PermissionKey.CREATE_EVENT,
        PermissionKey.CREATE_POLL,
        PermissionKey.MANAGE_ATTENDANCE,
        PermissionKey.MANAGE_SPONSORS,
        PermissionKey.MANAGE_TASKS,
        PermissionKey.MANAGE_EQUIPMENT,
        PermissionKey.SEND_ANNOUNCEMENTS,
      ],
    },
    {
      slug: 'board',
      name: 'Yönetim Ekibi',
      level: 40,
      badgeColor: '#7C3AED',
      isImmutable: false,
      canSwitchTeams: false,
      defaultPermissions: [
        PermissionKey.MANAGE_INVENTORY,
        PermissionKey.VIEW_BUDGET,
        PermissionKey.ACCESS_TECH_LIBRARY,
        PermissionKey.CREATE_EVENT,
        PermissionKey.CREATE_POLL,
        PermissionKey.MANAGE_ATTENDANCE,
        PermissionKey.MANAGE_SPONSORS,
        PermissionKey.MANAGE_TASKS,
        PermissionKey.SEND_ANNOUNCEMENTS,
      ],
    },
    {
      slug: 'member',
      name: 'Takım Üyesi',
      level: 20,
      badgeColor: '#10B981',
      isImmutable: false,
      canSwitchTeams: false,
      defaultPermissions: [], // Varsayılan: sadece kendi takım modülleri (Teknik Kütüphane ve Bütçe gizli)
    },
    {
      slug: 'guest',
      name: 'Onay Bekliyor / Misafir',
      level: 0,
      badgeColor: '#64748B',
      isImmutable: false,
      canSwitchTeams: false,
      defaultPermissions: [],
    },
  ];

  const roleMap: Record<string, { id: string }> = {};
  for (const r of rolesData) {
    const role = await prisma.role.upsert({
      where: { slug: r.slug },
      update: {
        name: r.name,
        level: r.level,
        badgeColor: r.badgeColor,
        isImmutable: r.isImmutable,
        canSwitchTeams: r.canSwitchTeams,
        defaultPermissions: r.defaultPermissions,
      },
      create: r,
    });
    roleMap[r.slug] = role;
  }
  console.log('✅ 5 Kademeli Hiyerarşi + Misafir rolleri oluşturuldu.');

  // 3. Değiştirilemez "Uygulama Kurucusu" Hesabını Oluştur
  const founderEmail = (process.env.FOUNDER_EMAIL || 'projeveinovasyonkulubu@gmail.com').trim().toLowerCase();
  const founderName = process.env.FOUNDER_NAME || 'MCBÜ PİK Kurucusu';
  const founderPassword = process.env.FOUNDER_INITIAL_PASSWORD || 'ChangeMeOnFirstLogin2026!';
  const passwordHash = await bcrypt.hash(founderPassword, 12);

  const founder = await prisma.user.upsert({
    where: { email: founderEmail },
    update: {
      roleId: roleMap['founder'].id,
      status: UserStatus.APPROVED,
      teamId: null, // null + canSwitchTeams=true => Her iki takıma ve kulüp geneline tam erişim
    },
    create: {
      email: founderEmail,
      passwordHash,
      fullName: founderName,
      status: UserStatus.APPROVED,
      roleId: roleMap['founder'].id,
      teamId: null,
      subTeam: SubTeam.YONETIM,
      customPermissions: ALL_PERMISSIONS,
      approvedAt: new Date(),
    },
  });

  console.log(`✅ Uygulama Kurucusu tanımlandı: ${founder.email} (Değiştirilemez · Tüm Takımlara Erişimli)`);

  // 4. Ortak Atölye Ekipmanlarını (Modül 4) Varsayılan Olarak Ekle
  const defaultEquipment = [
    { name: '3D Yazıcı #1 (Bambu Lab P1S)', category: '3D Yazıcı', location: 'Atölye Masa A1', description: 'Yüksek hızlı FDM yazıcı (PLA/PETG/ASA/PA-CF)' },
    { name: '3D Yazıcı #2 (Bambu Lab A1)', category: '3D Yazıcı', location: 'Atölye Masa A2', description: 'Prototip ve genel amaçlı 3D baskı' },
    { name: 'Sıcak Hava & SMD Lehim İstasyonu', category: 'Lehim', location: 'Elektronik Tezgahı B1', description: 'PCB montaj, konnektör ve mikro-lehimleme' },
    { name: 'Ayarlı DC Güç Kaynağı & Osiloskop', category: 'Test / Ölçüm', location: 'Elektronik Tezgahı B2', description: '0-30V 10A güç kaynağı ve 4 kanallı dijital osiloskop' },
  ];

  for (const eq of defaultEquipment) {
    await prisma.workshopEquipment.upsert({
      where: { name: eq.name },
      update: eq,
      create: eq,
    });
  }
  console.log('✅ Ortak atölye ekipmanları eklendi.');

  // 5. Hoş Geldiniz Kulüp Duyurusu (Modül 1)
  const existingWelcome = await prisma.announcement.findFirst({
    where: { title: 'MCBÜ Proje ve İnovasyon Kulübü Mobil Uygulaması Yayında!' },
  });
  if (!existingWelcome) {
    await prisma.announcement.create({
      data: {
        title: 'MCBÜ Proje ve İnovasyon Kulübü Mobil Uygulaması Yayında!',
        body: 'Vorion Team ve A2 Stardust Roket Takımı için envanter, atölye rezervasyonu, görev, etkinlik RSVP ve QR yoklama sistemlerimiz aktif edilmiştir.',
        isPinned: true,
        teamId: null,
        createdById: founder.id,
      },
    });
  }

  console.log('🎉 Seed işlemi başarıyla tamamlandı.');
}

main()
  .catch((e) => {
    console.error('❌ Seed hatası:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
