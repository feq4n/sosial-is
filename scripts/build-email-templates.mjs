#!/usr/bin/env node
/**
 * Supabase Dashboard → Authentication → Email Templates üçün rəsmi HTML şablonları yaradır (supabase/email-templates/*.html).
 * Bu yol yalnız "Send Email Hook" (api/auth-email.ts) istifadə olunmayanda lazımdır: o halda məktubları Supabase-in SMTP-si
 * göndərir və Resend rotasiyası tətbiq olunmur. Dəyişənlər Supabase Go şablonudur ({{ .ConfirmationURL }} və s.).
 *
 *   node scripts/build-email-templates.mjs
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SITE_URL = 'https://sosial-is.info';
const LOGO_URL = `${SITE_URL}/email-logo.png`;
const ORG = 'ADPU-nun nəzdində Azərbaycan Dövlət Pedaqoji Kolleci';
const DEPT = 'Sosial İş şöbəsi';
const BRAND = '#087a50';
const IGNORE = 'Bu sorğunu siz göndərməmisinizsə, məktuba məhəl qoymayın.';

const page = ({ subject, kicker, title, paragraphs, action, code, note }) => {
  const solid = (c) => `background-color:${c};background-image:linear-gradient(${c},${c})`; // Gmail/Outlook qaranlıq rejimdə fonu çevirməsin
  const paras = paragraphs.map((p) => `<p class="lm-p" style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#2b3a34;white-space:pre-wrap">${p}</p>`).join('');
  const codeBlock = code
    ? `<table role="presentation" align="center" cellpadding="0" cellspacing="0" style="margin:10px auto 8px"><tr><td class="lm-code" align="center" bgcolor="#ecf7f1" style="padding:16px 22px 16px 32px;border:2px solid ${BRAND};border-radius:12px;${solid('#ecf7f1')}"><span class="lm-codetxt" style="display:block;font-family:Consolas,'SF Mono',Menlo,monospace;font-size:34px;line-height:1.2;font-weight:700;letter-spacing:10px;color:#075c40;white-space:nowrap;-webkit-user-select:all;user-select:all">${code}</span></td></tr></table>
<p style="margin:0 0 20px;text-align:center;font-size:12px;line-height:1.5;color:#6b7a73">Kodu kopyalamaq üçün üzərinə toxunun (və ya toxunub saxlayın), sonra saytda xanalara toxunun, kod avtomatik yapışacaq.</p>`
    : '';
  const button = action
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 18px"><tr><td class="lm-btn" bgcolor="${BRAND}" style="border-radius:8px;${solid(BRAND)}"><a href="${action.url}" target="_blank" style="display:inline-block;padding:13px 26px;font-size:15px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:8px">${action.label}</a></td></tr></table>
<p style="margin:0 0 16px;font-size:12px;line-height:1.5;color:#6b7a73">Düymə işləmirsə, bu ünvanı brauzerin ünvan sətrinə köçürün:<br><a href="${action.url}" style="color:${BRAND};word-break:break-all">${action.url}</a></p>`
    : '';
  const noteBlock = note
    ? `<p class="lm-note" style="margin:0 0 6px;padding:12px 14px;border-left:3px solid #c9d6cf;${solid('#f6f8f7')};font-size:13px;line-height:1.5;color:#4a5a53">${note}</p>`
    : '';
  return `<!doctype html>
<html lang="az"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light only"><style>:root{color-scheme:light only;supported-color-schemes:light only}body,.lm-page{background-color:#eef2f0!important}.lm-card{background-color:#ffffff!important}.lm-foot,.lm-note{background-color:#f6f8f7!important}.lm-code{background-color:#ecf7f1!important}.lm-h{color:#12201a!important}.lm-p{color:#2b3a34!important}.lm-codetxt{color:#075c40!important}.lm-btn{background-color:#087a50!important}.lm-btn a{color:#ffffff!important}@media (prefers-color-scheme:dark){body,.lm-page{background-color:#eef2f0!important}.lm-card{background-color:#ffffff!important}.lm-foot,.lm-note{background-color:#f6f8f7!important}.lm-code{background-color:#ecf7f1!important}.lm-h{color:#12201a!important}.lm-p{color:#2b3a34!important}.lm-codetxt{color:#075c40!important}.lm-btn{background-color:#087a50!important}.lm-btn a{color:#ffffff!important}}[data-ogsc] .lm-page{background-color:#eef2f0!important}[data-ogsc] .lm-card{background-color:#ffffff!important}[data-ogsc] .lm-h{color:#12201a!important}[data-ogsc] .lm-p{color:#2b3a34!important}</style><title>${subject}</title></head>
<body class="lm-page" bgcolor="#eef2f0" style="margin:0;padding:0;${solid('#eef2f0')};font-family:'Segoe UI',Roboto,Arial,sans-serif">
<table role="presentation" class="lm-page" width="100%" cellpadding="0" cellspacing="0" bgcolor="#eef2f0" style="${solid('#eef2f0')}"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" class="lm-card" width="600" cellpadding="0" cellspacing="0" bgcolor="#ffffff" style="width:100%;max-width:600px;${solid('#ffffff')};border:1px solid #d9e2dd;border-radius:12px;overflow:hidden">
<tr><td style="height:5px;background:${BRAND};font-size:0;line-height:0">&nbsp;</td></tr>
<tr><td style="padding:22px 32px 18px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
<td width="88" valign="middle"><img src="${LOGO_URL}" width="80" height="80" alt="${ORG}" style="display:block;width:80px;height:80px;border:0"></td>
<td valign="middle" style="padding-left:16px"><div style="font-size:13px;font-weight:700;line-height:1.4;color:#075c40">${ORG}</div><div style="margin-top:2px;font-size:12px;color:#6b7a73">${DEPT}</div></td>
</tr></table></td></tr>
<tr><td style="padding:0 32px"><div style="height:1px;background:#e3ebe6;line-height:1px;font-size:0">&nbsp;</div></td></tr>
<tr><td style="padding:24px 32px 12px">
<div style="margin:0 0 8px;font-size:11px;font-weight:700;letter-spacing:1.5px;color:${BRAND}">${kicker}</div>
<h1 class="lm-h" style="margin:0 0 16px;font-size:21px;line-height:1.35;color:#12201a">${title}</h1>
${paras}${codeBlock}${button}${noteBlock}
</td></tr>
<tr><td class="lm-foot" bgcolor="#f6f8f7" style="padding:18px 32px 24px;${solid('#f6f8f7')};border-top:1px solid #e3ebe6;font-size:12px;line-height:1.6;color:#6b7a73">
Bu məktub <a href="${SITE_URL}" style="color:${BRAND}">sosial-is.info</a> saytı tərəfindən avtomatik göndərilib. Zəhmət olmasa cavab yazmayın.<br>
<strong style="color:#4a5a53">${ORG}</strong><br>${DEPT}
</td></tr>
</table></td></tr></table></body></html>
`;
};

const link = '{{ .ConfirmationURL }}';
export const TEMPLATES = {
  'confirm-signup': { subject: 'Your Sosial İş verification code: {{ .Token }}', kicker: 'QEYDİYYATIN TƏSDİQİ', title: 'Təsdiq kodunuz',
    paragraphs: ['Sosial İş saytında qeydiyyatı tamamlamaq üçün aşağıdakı 6 rəqəmli kodu qeydiyyat səhifəsindəki sahəyə daxil edin.'], code: '{{ .Token }}',
    note: 'Bu kodu heç kimlə bölüşməyin. Qeydiyyat sizin tərəfinizdən edilməyibsə, məktuba məhəl qoymayın.' },
  recovery: { subject: 'Your Sosial İş verification code: {{ .Token }}', kicker: 'ŞİFRƏNİN BƏRPASI', title: 'Şifrənizi yeniləyin',
    paragraphs: ['Hesabınız üçün şifrənin yenilənməsi tələb olunub. Yeni şifrə təyin etmək üçün aşağıdakı 6 rəqəmli kodu şifrə bərpası səhifəsindəki sahəyə daxil edin.'], code: '{{ .Token }}',
    note: `Bu kodu heç kimlə bölüşməyin. ${IGNORE} Şifrəniz dəyişməyəcək.` },
  'magic-link': { subject: 'Sosial İş: giriş keçidi', kicker: 'GİRİŞ KEÇİDİ', title: 'Hesabınıza daxil olun',
    paragraphs: ['Sosial İş hesabınıza daxil olmaq üçün aşağıdakı düyməyə basın.'], action: { label: 'Daxil ol', url: link }, note: IGNORE },
  invite: { subject: 'Sosial İş: dəvət', kicker: 'DƏVƏT', title: 'Sosial İş saytına dəvət olunmusunuz',
    paragraphs: ['Dəvəti qəbul edib hesabınızı yaratmaq üçün aşağıdakı düyməyə basın.'], action: { label: 'Dəvəti qəbul et', url: link },
    note: 'Bu dəvət sizə aid deyilsə, məktuba məhəl qoymayın.' },
  'email-change': { subject: 'Sosial İş: e-poçt dəyişikliyinin təsdiqi', kicker: 'E-POÇT DƏYİŞİKLİYİ', title: 'E-poçt ünvanının dəyişdirilməsini təsdiqləyin',
    paragraphs: ['Sosial İş hesabının e-poçt ünvanı {{ .Email }} ünvanından {{ .NewEmail }} ünvanına dəyişdirilir. Dəyişikliyi təsdiqləmək üçün düyməyə basın.'],
    action: { label: 'Dəyişikliyi təsdiqlə', url: link }, note: `${IGNORE} E-poçt ünvanınız dəyişməyəcək.` },
  reauthentication: { subject: 'Your Sosial İş verification code: {{ .Token }}', kicker: 'TƏSDİQ KODU', title: 'Təsdiq kodunuz',
    paragraphs: ['Əməliyyatı təsdiqləmək üçün aşağıdakı kodu daxil edin.'], code: '{{ .Token }}',
    note: 'Bu kodu heç kimlə bölüşməyin. Siz tələb etməmisinizsə, məktuba məhəl qoymayın.' },
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'supabase', 'email-templates');
  mkdirSync(dir, { recursive: true });
  for (const [name, t] of Object.entries(TEMPLATES)) writeFileSync(join(dir, `${name}.html`), page(t));
  const list = Object.entries(TEMPLATES).map(([name, t]) => `- ${name}.html → mövzu: ${t.subject}`).join('\n');
  writeFileSync(join(dir, 'README.md'), `# Supabase məktub şablonları\n\nHər faylı Supabase Dashboard → Authentication → Email Templates bölməsində uyğun şablona yapışdırın və mövzunu yazın:\n\n${list}\n\nBu şablonlar yalnız \`api/auth-email.ts\` (Send Email Hook) istifadə edilmədikdə lazımdır. Yenidən yaratmaq: \`node scripts/build-email-templates.mjs\`.\n`);
  console.log(`${Object.keys(TEMPLATES).length} şablon yazıldı: ${dir}`);
}
