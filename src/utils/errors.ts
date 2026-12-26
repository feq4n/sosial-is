import { NotConfiguredError } from '@/lib/supabase';
import { UploadError } from '@/utils/upload';

/** Formlar (supabase/migrations/20261004000003_native_forms.sql) sabit kodlu xəta mesajları qaytarır. */
const FORM_ERRORS: Record<string, string> = {
  'form-unavailable': 'Bu form tapılmadı, bağlanıb və ya sizin üçün açıq deyil.',
  'form-closed': 'Bu formun qəbul müddəti bitib.',
  'form-not-allowed': 'Bu form sizin ixtisas və ya qrupunuz üçün nəzərdə tutulmayıb.',
  'form-already-submitted': 'Siz bu formu artıq doldurmusunuz.',
  'invalid-answers': 'Cavablar düzgün deyil. Sahələri yoxlayıb yenidən göndərin.',
  'invalid-form': 'Formun sualları düzgün deyil. Sual mətnlərini və variantları yoxlayın.',
  'invalid-audience': 'Seçilmiş ixtisas və ya qrup tapılmadı.',
  'login-required': 'Bu form yalnız daxil olmuş tələbələr üçündür. Zəhmət olmasa daxil olun.',
  // Əməkdaşlara mesajlar (supabase/migrations/20261007000001_staff_messages.sql)
  'invalid-recipient': 'Bu əməkdaşa hazırda mesaj göndərmək mümkün deyil.',
  'message-self': 'Özünüzə mesaj göndərə bilməzsiniz.',
  'message-rate-limit': 'Qısa müddətdə çox mesaj göndərdiniz. Bir az gözləyib yenidən cəhd edin.',
  'message-immutable': 'Göndərilmiş mesajı dəyişmək mümkün deyil.',
  'invalid-staff-account': 'Seçilən hesab admin və ya redaktor olmalıdır.',
  'invalid-message': 'Ad, qrup, mövzu və mesaj düzgün doldurulmalıdır.',
  'invalid-sender-name': 'Ad və soyadı düzgün daxil edin.',
  'invalid-sender-group': 'Qrupu düzgün daxil edin.',
  'captcha-failed': 'Təhlükəsizlik yoxlaması (CAPTCHA) uğursuz oldu. Yenidən cəhd edin.',
  'student-not-in-roster': 'Bu ad, soyad və qrup üzrə tələbə siyahıda tapılmadı. Soyad və adı (məs. Əliyeva Aysun) və qrupu yoxlayın. Səhv olduğunu düşünürsünüzsə, şöbəyə müraciət edin.',
  'identity-locked': 'Ad, soyad və qrup rəsmi siyahı ilə bağlıdır. Dəyişiklik üçün şöbəyə müraciət edin.',
  'roster-not-found': 'Siyahı qeydi tapılmadı. Siyahını yeniləyin.',
  'invalid-roster-entry': 'Ad və qrup düzgün yazılmayıb.',
  'registration-rejected': 'Qeydiyyat mümkün olmadı. Ad, soyad və qrupu yoxlayın.',
  'email-domain-not-allowed': 'Qeydiyyat yalnız icazə verilmiş e-poçt domenləri üçün açıqdır.',
  'guest-no-reply': 'Bu mesajı hesabsız istifadəçi göndərib, ona cavab vermək mümkün deyil.',
  // Kollokvium (supabase/migrations/20261123000001_colloquium.sql)
  'invalid-colloquium': 'Kollokvium cədvəli düzgün deyil: ad, fənn, qrup, tarix və saatları yoxlayın.',
  'session-not-found': 'Kollokvium sessiyası tapılmadı və ya aktivdir (aktiv sessiya silinə bilməz).',
  'student-not-found': 'Bu tələbə aktiv kollokvium cədvəlində tapılmadı. Axtarışı təzələyib yenidən seçin.',
  'invalid-exams': 'İmtahan cədvəli düzgün deyil: ad, fənn, qrup, tarix və saatları yoxlayın.',
  'exam-session-not-found': 'İmtahan sessiyası tapılmadı və ya aktivdir.',
  'exam-entry-not-found': 'İmtahan sətri tapılmadı. Siyahını yeniləyin.',
  'exam-student-not-found': 'Tələbə aktiv imtahan cədvəlində tapılmadı.',
  'exam-account-not-found': 'Bu e-poçt ilə hesab tapılmadı.',
  'entry-not-found': 'Sətir tapılmadı: başqa admin silmiş ola bilər. Siyahını yeniləyin.',
  'colloquium-locked': 'Seçiminiz təsdiqlənib və onu yalnız admin dəyişə bilər. Səhv olduğunu düşünürsünüzsə, şöbəyə müraciət edin.',
  'reply-not-allowed': 'Bu mesaja cavab vermək icazəniz yoxdur.',
};

/** İstifadəçiyə texniki detalları göstərmədən, Azərbaycan dilində aydın mesaj qaytarır. */
export function friendlyError(err: unknown): string {
  if (err instanceof NotConfiguredError) {
    return 'Xidmət hələ qoşulmayıb. Sayt sahibi Supabase konfiqurasiyasını tamamlamalıdır.';
  }
  if (err instanceof UploadError) return err.message;
  const e = (typeof err === 'object' && err ? err : {}) as { code?: unknown; name?: unknown; message?: unknown; status?: unknown };
  const code = e.code ? String(e.code) : '';
  const name = e.name ? String(e.name) : '';
  const message = e.message ? String(e.message) : '';

  const formMsg = FORM_ERRORS[message];
  if (formMsg) return formMsg;

  if (code === 'invalid-placement' || message === 'invalid-placement') return 'Seçilmiş qrup bu ixtisasa aid deyil. İxtisası və qrupu yenidən seçin.';

  if (name === 'AuthRetryableFetchError' || /failed to fetch|networkerror|load failed/i.test(message)) {
    return 'Şəbəkə xətası. İnternet bağlantınızı yoxlayıb yenidən cəhd edin.';
  }

  if (message === 'super-admin-protected') return 'Developer hesabı dəyişdirilə, silinə və ya deaktiv edilə bilməz.';
  if (message === 'file-missing') return 'Fayl serverdə tapılmadı. Yenidən yükləyin.';
  if (message === 'file-too-large') return 'Fayl 25 MB-dan böyük ola bilməz.';
  if (message === 'file-type-mismatch') return 'Faylın tipi uzantısına uyğun gəlmir.';

  switch (code) {
    // ---- Supabase Auth
    case 'invalid_credentials':
    case 'user_not_found':
      return 'E-poçt və ya şifrə yanlışdır.';
    case 'email_not_confirmed':
      return 'E-poçt ünvanı hələ təsdiqlənməyib. Poçtunuza göndərilən keçidə baxın.';
    case 'user_already_exists':
    case 'email_exists':
      return 'Bu e-poçt ünvanı ilə artıq qeydiyyatdan keçilib.';
    case 'otp_invalid':
      return 'Kod 6 rəqəmdən ibarət olmalıdır.';
    case 'otp_expired':
    case 'otp_disabled':
      return 'Kod yanlışdır və ya müddəti bitib. Yeni kod istəyin.';
    case 'captcha_failed':
      return 'Təhlükəsizlik yoxlaması (CAPTCHA) uğursuz oldu. Yenidən cəhd edin.';
    case 'weak_password':
      return 'Şifrə çox zəifdir. Ən azı 8 simvoldan istifadə edin.';
    case 'same_password':
      return 'Yeni şifrə köhnə şifrədən fərqli olmalıdır.';
    case 'over_request_rate_limit':
    case 'over_email_send_rate_limit':
    case 'over_sms_send_rate_limit':
    case '429':
      return 'Çox sayda cəhd edildi. Bir az gözləyib yenidən yoxlayın.';
    case 'session_expired':
    case 'session_not_found':
    case 'bad_jwt':
    case 'PGRST301':
      return 'Sessiyanın müddəti bitib. Yenidən daxil olun.';
    // ---- Postgres / PostgREST
    case '42501':
    case 'no-rows':
      return 'Bu əməliyyat üçün icazəniz yoxdur və ya qeyd tapılmadı.';
    case 'PGRST116':
    case '22P02':
      return 'Axtarılan məlumat tapılmadı.';
    case '23503':
      return 'Seçilmiş qrup bu ixtisasa aid deyil. İxtisası və qrupu yenidən seçin.';
    case '23505':
      return 'Bu qeyd artıq mövcuddur.';
    case 'validation_failed':
    case '23514':
    case '23502':
      return 'Daxil edilən məlumatlar düzgün deyil. Sahələri yoxlayın.';
    case '57014':
      return 'Sorğu limiti aşıldı. Bir az sonra yenidən cəhd edin.';
    default:
      return 'Gözlənilməz xəta baş verdi. Bir az sonra yenidən cəhd edin.';
  }
}
