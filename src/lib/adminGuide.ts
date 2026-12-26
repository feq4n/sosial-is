import type { Role } from '@/types';

export interface GuideStep {
  id: string;
  title: string;
  summary: string;
  points: string[];
  to?: string;
  adminOnly?: boolean;
}

export const GUIDE_STEPS: GuideStep[] = [
  {
    id: 'start',
    title: 'Panelə giriş və menyu',
    summary: 'Panelin necə qurulduğunu və bölmələr arasında necə keçid ediləcəyini öyrənin.',
    points: [
      'Aşağıdakı yuvarlaq düymələr əsas bölmələrdir. Qalan bölmələr üç nöqtəli “Menyu” düyməsinin içindədir.',
      'Yuxarıdakı yol xətti hansı bölmədə olduğunuzu göstərir. Loqo və “Sayta qayıt” sizi ictimai saytın ana səhifəsinə aparır.',
      'Rolunuz Admin və ya Redaktordur. Redaktor yalnız elan, material, tədbir və öz mesajları ilə işləyir. Digər bölmələr yalnız adminə açıqdır.',
      'Menyuda “Bələdçi” bölməsi həmişə qalır, istədiyiniz vaxt qayıdıb oxuya bilərsiniz.',
    ],
    to: '/admin',
  },
  {
    id: 'announcements',
    title: 'Elanlar',
    summary: 'Elan yaradın, qaralama kimi saxlayın və yayımlayın.',
    points: [
      'Elan əlavə edin, redaktə edin və ya silin. Qaralama elanlar yalnız paneldə görünür, ictimai saytda göstərilmir.',
      'Kateqoriyanı düzgün seçin: ümumi, tədris, imtahan, tələbə həyatı və ya təcrübə.',
      'Vacib elanlar ictimai səhifədə siyahının başında göstərilir, ona görə bu seçimi yalnız həqiqətən vacib olanlar üçün işlədin.',
      'Yayımladıqdan sonra elanın ictimai səhifədə düzgün göründüyünü yoxlayın.',
    ],
    to: '/admin/announcements',
  },
  {
    id: 'materials',
    title: 'Tədris materialları',
    summary: 'Fayl yükləyin və ya xarici keçid əlavə edin.',
    points: [
      'Faylı birbaşa yükləyə bilərsiniz: PDF, Word, PowerPoint, Excel, TXT və ZIP dəstəklənir. Video və ya xarici resurs üçün keçid əlavə edin.',
      'Hər materialın başlığını, fənnini və növünü düzgün yazın, tələbələr axtarışı bu məlumatlara görə edir.',
      'Köhnəlmiş və ya səhv yüklənmiş materialı silin ki, tələbələr yanlış fayl açmasın.',
    ],
    to: '/admin/materials',
  },
  {
    id: 'events',
    title: 'Tədbirlər',
    summary: 'Seminar, konfrans və digər tədbirləri planlaşdırın.',
    points: [
      'Tədbirin başlığını, kateqoriyasını, tarixini və yerini doldurun.',
      'Yalnız tarixi gələcəkdə olan tədbirlər “Yaxın tədbir” sayına düşür və ana səhifədə göstərilir.',
      'Tarix və ya yer dəyişdikdə tədbiri dərhal yeniləyin, çünki giriş etmiş tələbələr qeydiyyatdan keçə bilir.',
    ],
    to: '/admin/events',
  },
  {
    id: 'inbox',
    title: 'Mesajlarım',
    summary: 'Tələbələrin və qonaqların sizə göndərdiyi müraciətlərə cavab verin.',
    points: [
      'Əlaqə və əməkdaşlar səhifəsindən sizə ünvanlanan mesajlar burada görünür. Oxunmamış mesaj sayı menyuda göstərilir.',
      'Qonaqlar da giriş etmədən mesaj göndərə bilir, mesajda göndərənin adı və qrupu saxlanılır.',
      'Mesajı açdıqda göndərən oxunduğunu görür, cavab yazdıqda isə bildiriş alır.',
    ],
    to: '/admin/inbox',
  },
  {
    id: 'specialties',
    title: 'İxtisaslar',
    summary: 'İxtisasların kodu, təsviri, müddəti, krediti və qəbul məlumatları.',
    points: [
      'Mövcud ixtisasların adını, təsvirini və qəbul məlumatlarını redaktə edə bilərsiniz.',
      'Yeni ixtisas qrup cədvəlinə bağlı olduğu üçün yalnız SQL ilə əlavə olunur. Panelden əlavə etmək mümkün deyil.',
      'Qəbul ballarını yalnız rəsmi mənbə ilə təsdiqlənmiş məlumatla yeniləyin.',
    ],
    to: '/admin/specialties',
    adminOnly: true,
  },
  {
    id: 'timetable',
    title: 'Dərs cədvəli',
    summary: 'Cədvəli Excel faylı ilə yeniləyin.',
    points: [
      'Excel (.xlsx) faylını yükləyin. Sistem faylı yoxlayır və tapdığı problemləri siyahı ilə göstərir.',
      'Xəta yoxdursa cədvəli saytda dərc edə bilərsiniz. Xəta varsa əvvəlcə faylı düzəldin.',
      'Dərc etməzdən əvvəl qrupların və günlərin düzgün oxunduğunu yoxlayın, çünki tələbələrin şəxsi cədvəli bu məlumata əsaslanır.',
    ],
    to: '/admin/timetable',
    adminOnly: true,
  },
  {
    id: 'colloquium',
    title: 'Kollokvium',
    summary: 'Kollokvium cədvəlini ayrıca Excel faylı ilə idarə edin.',
    points: [
      'Cədvəl Excel (.xlsx) ilə yüklənir. Hər tələbə yalnız öz fənn, tarix və saatını görür.',
      'Bu bölmə dərs cədvəlindən ayrıdır və onu dəyişmir.',
      'Eyni ad-soyadlı tələbələr qarışmasın deyin, hər tələbə ata adı ilə ayrıca yazılır. Faylda ata adı sütununu boş buraxmayın.',
    ],
    to: '/admin/colloquium',
    adminOnly: true,
  },
  {
    id: 'exams',
    title: 'İmtahan cədvəli',
    summary: 'İmtahan cədvəlini Excel faylı ilə idarə edin.',
    points: [
      'Faylı yükləyin, xəbərdarlıqları oxuyun və yalnız bundan sonra dərc edin.',
      'Tələbə yalnız rəsmi siyahı ilə təsdiqlənmiş və ya adminin bağladığı hesabla öz imtahanlarını görür.',
      'Eyni ad-soyadlı tələbələrin hesabını “Tələbələr” bölməsində e-poçtla bağlayın.',
    ],
    to: '/admin/exams',
    adminOnly: true,
  },
  {
    id: 'forms',
    title: 'Formlar',
    summary: 'Sorğu və qeydiyyat formları qurun, cavabları yükləyin.',
    points: [
      'Sualları özünüz qurur, formu ixtisas və ya qrup üzrə kimlərin görəcəyini seçirsiniz.',
      'Tələbələr yalnız “Dərc olunub” statusunda olan və özlərinə aid formları görür. Qaralamanı hazır olana qədər dərc etməyin.',
      'Cavablara baxa və CSV kimi yükləyə bilərsiniz. Giriş etmiş istifadəçinin cavabında ad və e-poçt görünür, qonaq cavabları isə anonimdir.',
      'Formun paylaşım linki giriş tələb etmir, məhdud auditoriyalı formlar isə yenə də giriş istəyir.',
    ],
    to: '/admin/forms',
    adminOnly: true,
  },
  {
    id: 'team',
    title: 'Şöbə əməkdaşları',
    summary: 'Rəhbərlik, müəllim və əməkdaşların siyahısı.',
    points: [
      'Əməkdaşı əlavə edin, sıralayın, gizləyin və ya silin. Gizlədilmiş əməkdaş ictimai səhifədə görünmür.',
      'Əməkdaşlara mesaj göndərmə bu siyahıya bağlıdır, ona görə əlaqə məlumatları aktual olmalıdır.',
    ],
    to: '/admin/team',
    adminOnly: true,
  },
  {
    id: 'faq-footer',
    title: 'SSS və Footer',
    summary: 'Tez-tez verilən suallar və saytın alt hissəsi.',
    points: [
      'SSS bölməsində sual və cavabları əlavə edin. Sualların sırası ictimai səhifədə də belə görünür.',
      'Footer bölməsində saytın alt hissəsindəki keçidləri və mətnləri idarə edin.',
    ],
    to: '/admin/faq',
    adminOnly: true,
  },
  {
    id: 'appearance',
    title: 'Görünüş və tənzimləmələr',
    summary: 'Rənglər, mətnlər, menyu, ana səhifə və funksiyalar.',
    points: [
      'Dəyişikliklər saxlamazdan əvvəl bütün saytda canlı önizləmə kimi göstərilir. Səhifədən çıxdıqda və ya saxladıqda önizləmə söndürülür.',
      'Dəyişiklikləri yalnız “Saxla” düyməsi ilə tətbiq edin. Hər saxlama tarixçəyə yazılır.',
      'Bölmələr: Rənglər, Şrift və forma, Mətnlər, Menyu, Ana səhifə, Funksiyalar, Brend, SEO, Kateqoriya və zəng, Qeydiyyat, Bildirişlər, Sosial İş AI, CSS və ehtiyat, Tarixçə.',
      'Tarixçədə köhnə versiyaya qayıda bilərsiniz. Seçmə bərpa ilə yalnız lazım olan bölmələri qaytarmaq olur.',
      'Önizləmə linki saxlanmamış qaralamanı 48 saat müddətinə başqasına göstərməyə imkan verir.',
      'Funksiyalar bölməsində texniki iş rejimini işə salsanız, admin və redaktordan başqa hamı növbə səhifəsi görür.',
    ],
    to: '/admin/appearance',
    adminOnly: true,
  },
  {
    id: 'pages',
    title: 'Əlavə səhifələr',
    summary: 'Kod yazmadan yeni səhifə yaradın.',
    points: [
      'Qəbul qaydaları, əlaqə qrafiki kimi səhifələri burada yaradın. Səhifə /p/ünvan şəklində açılır.',
      'Səhifəni menyuya əlavə etmək üçün Görünüş və tənzimləmələr, Menyu bölməsində /p/ünvan keçidini yazın.',
    ],
    to: '/admin/pages',
    adminOnly: true,
  },
  {
    id: 'site',
    title: 'Sayt parametrləri',
    summary: 'Saytın adı, əlaqə məlumatları və ana səhifə mətnləri.',
    points: [
      'Saytın adı, ana səhifə mətnləri, əlaqə məlumatları və footer mətni kodu dəyişmədən buradan yenilənir.',
      'Dəyişikliklər dərhal saytda görünür, ona görə saxlamazdan əvvəl yazını yoxlayın.',
    ],
    to: '/admin/site',
    adminOnly: true,
  },
  {
    id: 'users',
    title: 'İstifadəçilər və rollar',
    summary: 'Hesabları və rolları idarə edin.',
    points: [
      'Hər yeni hesab Tələbə rolu ilə açılır. Rolu yalnız admin dəyişə bilər.',
      'Admin rolunu yalnız tam etibar etdiyiniz şəxsə verin, çünki admin bütün sayta və istifadəçilərə çıxış əldə edir.',
      'Rol dəyişiklikləri hərəkət jurnalına yazılır.',
    ],
    to: '/admin/users',
    adminOnly: true,
  },
  {
    id: 'roster',
    title: 'Tələbə siyahısı',
    summary: 'Qeydiyyat üçün rəsmi siyahı və rədd edilən cəhdlər.',
    points: [
      'Qeydiyyat rəsmi siyahı ilə yoxlanılır. Siyahıda olmayan şəxs hesab aça bilmir.',
      'Burada qeydiyyat vəziyyətini və rədd edilən cəhdləri izləyə bilərsiniz.',
      'Tələbə qeydiyyatdan keçə bilmirsə, əvvəlcə onun siyahıda düzgün yazıldığını yoxlayın.',
    ],
    to: '/admin/roster',
    adminOnly: true,
  },
  {
    id: 'messages',
    title: 'Əlaqə mesajları',
    summary: 'Əlaqə formasından gələn mesajlar.',
    points: [
      'Əlaqə formasından gələn bütün mesajlar burada toplanır və oxunmamış sayı menyuda göstərilir.',
      'Bu bölmə yalnız adminə görünür. Əməkdaşa ünvanlanan mesajlar isə həmin əməkdaşın “Mesajlarım” bölməsinə düşür.',
    ],
    to: '/admin/messages',
    adminOnly: true,
  },
  {
    id: 'activity',
    title: 'Hərəkət jurnalı',
    summary: 'Kim, nə vaxt, nəyi dəyişib.',
    points: [
      'Jurnalda sayt tənzimləmələri və məzmun əməliyyatları (elan, material, tədbir, form, əməkdaş, ixtisas, əlavə səhifə, rol) ayrıca göstərilir.',
      'Sayt tənzimləmələrində hər dəyişikliyin fərqini və iki versiyanın müqayisəsini görə bilərsiniz.',
      'Məzmun jurnalını bazadakı tətiklər yazır, müştəri tərəfdən dəyişdirmək olmur. Son 5000 sətir saxlanılır.',
      'Nəsə səhv getdikdə əvvəlcə jurnala baxın, kimin nəyi dəyişdiyini oradan tapacaqsınız.',
    ],
    to: '/admin/activity',
    adminOnly: true,
  },
];

export const guideSteps = (role: Role): GuideStep[] => GUIDE_STEPS.filter((s) => !s.adminOnly || role === 'admin');

export interface GuideProgress { done: number; total: number; percent: number; complete: boolean }

export function computeProgress(steps: GuideStep[], read: ReadonlySet<string>): GuideProgress {
  const total = steps.length;
  const done = steps.reduce((n, s) => n + (read.has(s.id) ? 1 : 0), 0);
  const percent = total === 0 ? 0 : Math.floor((done / total) * 100);
  return { done, total, percent, complete: total > 0 && done === total };
}

export const guideStorageKey = (uid: string) => `sosial-is:admin-guide:${uid}`;

export function parseRead(raw: string): Set<string> {
  if (!raw) return new Set();
  try {
    const v: unknown = JSON.parse(raw);
    return new Set(Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
  } catch {
    return new Set();
  }
}
