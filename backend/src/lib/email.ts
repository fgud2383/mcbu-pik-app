import { Resend } from 'resend';

const resend = process.env.RESEND_API_KEY ? new Resend(process.env.RESEND_API_KEY) : null;
const MAIL_FROM = process.env.MAIL_FROM || 'MCBÜ Proje ve İnovasyon Kulübü <bildirim@mcbupik.org>';

function wrapClubHtml(title: string, bodyHtml: string): string {
  return `
  <!DOCTYPE html>
  <html lang="tr">
  <head><meta charset="UTF-8" /></head>
  <body style="margin:0;padding:24px;background:#09090B;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#F8FAFC;">
    <div style="max-width:560px;margin:0 auto;background:#0F172A;border:1px solid #1E3A8A;border-radius:16px;overflow:hidden;">
      <div style="background:linear-gradient(135deg,#09090B 0%,#1D4ED8 100%);padding:26px 24px;text-align:center;">
        <div style="display:inline-block;background:#FFFFFF;color:#09090B;font-weight:800;font-size:13px;padding:6px 14px;border-radius:999px;letter-spacing:0.06em;">
          MCBÜ PROJE VE İNOVASYON KULÜBÜ · 2021
        </div>
        <h1 style="margin:14px 0 0;font-size:20px;color:#FFFFFF;">${title}</h1>
      </div>
      <div style="padding:24px;font-size:15px;line-height:1.65;color:#E2E8F0;">
        ${bodyHtml}
      </div>
      <div style="padding:16px 24px;border-top:1px solid #1E293B;font-size:12px;color:#94A3B8;text-align:center;">
        MCBÜ Proje ve İnovasyon Kulübü · Vorion Team &amp; A2 Stardust Roket Takımı
      </div>
    </div>
  </body>
  </html>`;
}

async function sendMail(to: string, subject: string, html: string) {
  if (!resend || process.env.RESEND_API_KEY === 're_xxxxxxxxxxxx') {
    console.log(`[MAIL-DEV] To: ${to} | Subject: ${subject}`);
    return;
  }
  await resend.emails.send({ from: MAIL_FROM, to, subject, html });
}

export async function sendWelcomeEmail(to: string, fullName: string) {
  const html = wrapClubHtml(
    "MCBÜ Proje ve İnovasyon Kulübü'ne Hoş Geldiniz!",
    `
    <p>Merhaba <strong>${fullName}</strong>,</p>
    <p>MCBÜ Proje ve İnovasyon Kulübü mobil uygulamasına kaydınız başarıyla alındı.</p>
    <p>Hesabınız şu anda <strong>Onay Bekliyor</strong> statüsündedir. Kulüp yönetimimiz rolünüzü ve takımınızı (<em>Vorion Team</em> veya <em>A2 Stardust Roket Takımı</em>) atadığında size anlık bildirim ve onay e-postası gönderilecektir.</p>
    `
  );
  await sendMail(to, "MCBÜ Proje ve İnovasyon Kulübü'ne Hoş Geldiniz", html);
}

export async function sendApprovalEmail(
  to: string,
  fullName: string,
  roleName: string,
  teamName: string
) {
  const html = wrapClubHtml(
    `Hesabınız Onaylandı · Takımınız: ${teamName}`,
    `
    <p>Merhaba <strong>${fullName}</strong>,</p>
    <p>Kulüp hesabınız yönetim tarafından onaylandı! Artık mobil uygulamaya giriş yaparak tüm modüllere erişebilirsiniz.</p>
    <div style="background:#09090B;border:1px solid #2563EB;border-radius:12px;padding:14px 16px;margin:16px 0;">
      <div><strong>Atanan Rol:</strong> <span style="color:#60A5FA;">${roleName}</span></div>
      <div style="margin-top:6px;"><strong>Takımınız:</strong> <span style="color:#34D399;">${teamName}</span></div>
    </div>
    <p>Başarılı projeler ve keyifli çalışmalar dileriz!</p>
    `
  );
  await sendMail(to, `Hesabınız Onaylandı, Takımınız: ${teamName}`, html);
}

export async function sendPasswordResetEmail(to: string, fullName: string, code: string) {
  const html = wrapClubHtml(
    'Şifre Sıfırlama Doğrulama Kodu',
    `
    <p>Merhaba <strong>${fullName}</strong>,</p>
    <p>Şifrenizi sıfırlamak için aşağıdaki <strong>6 haneli</strong> doğrulama kodunu 15 dakika içinde uygulamaya girin:</p>
    <div style="text-align:center;margin:22px 0;">
      <span style="display:inline-block;background:#1D4ED8;color:#FFFFFF;font-size:28px;font-weight:800;letter-spacing:0.25em;padding:12px 24px;border-radius:12px;">
        ${code}
      </span>
    </div>
    <p style="font-size:13px;color:#94A3B8;">Bu talebi siz oluşturmadıysanız bu e-postayı güvenle yok sayabilirsiniz.</p>
    `
  );
  await sendMail(to, 'Şifre Sıfırlama Kodunuz — MCBÜ PİK', html);
}
