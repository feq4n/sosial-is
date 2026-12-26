/**
 * Admin panelindən dəyişdirilə bilən mətnlərin reyestri.
 * Açar kod tərəfindən sabitdir; admin yalnız dəyəri (mətni) dəyişir. Boş buraxılan mətn standart dəyərə qayıdır.
 * `{ad}` kimi yer tutucular cari dəyərlə əvəz olunur (məs. {org}, {academicYear}).
 */
export interface TextDef { key: string; group: string; label: string; default: string; multiline?: boolean; vars?: string[] }

const t = (key: string, group: string, label: string, def: string, extra: Partial<TextDef> = {}): TextDef => ({ key, group, label, default: def, ...extra });

export const TEXTS: TextDef[] = [
  // Ana səhifə
  t('home.hero.register', 'Ana səhifə', 'Qeydiyyat düyməsi', 'Qeydiyyatdan keç'),
  t('home.hero.login', 'Ana səhifə', 'Giriş düyməsi', 'Daxil ol'),
  t('home.hero.cabinet', 'Ana səhifə', 'Kabinet düyməsi (daxil olmuş istifadəçi)', 'Kabinet'),
  t('home.stats.materials', 'Ana səhifə', 'Statistika: material', 'Material'),
  t('home.stats.events', 'Ana səhifə', 'Statistika: yaxın tədbir', 'Yaxın tədbir'),
  t('home.today.label', 'Ana səhifə', '“Bu gün” kartının başlığı', 'Bu gün'),
  t('home.today.weekend', 'Ana səhifə', '“Bu gün” kartı: həftə sonu başlığı', 'Həftə sonu'),
  t('home.today.link', 'Ana səhifə', '“Bu gün” kartı: cədvələ keçid', 'Dərs cədvəlinə bax'),
  t('home.today.noGroup', 'Ana səhifə', '“Bu gün” kartı: qrup seçilməyib', 'Bugünkü dərslərinizi görmək üçün daxil olun və profilinizdə qrupu seçin.', { multiline: true }),
  t('home.today.weekendNote', 'Ana səhifə', '“Bu gün” kartı: həftə sonu qeydi', 'Bu gün həftə sonudur, cədvəldə dərs yoxdur.'),
  t('home.today.noLessons', 'Ana səhifə', '“Bu gün” kartı: dərs yoxdur', 'Bu gün üçün cədvəldə dərs görünmür.'),
  t('home.section.specialties', 'Ana səhifə', 'Bölmə başlığı: ixtisaslar', 'İxtisaslar'),
  t('home.section.announcements', 'Ana səhifə', 'Bölmə başlığı: elanlar', 'Son elanlar'),
  t('home.section.materials', 'Ana səhifə', 'Bölmə başlığı: materiallar', 'Son materiallar'),
  t('home.section.events', 'Ana səhifə', 'Bölmə başlığı: tədbirlər', 'Yaxın tədbirlər'),
  t('home.section.all', 'Ana səhifə', 'Bölmə keçidi (“Hamısı”)', 'Hamısı'),
  t('home.empty.announcements', 'Ana səhifə', 'Elan yoxdur: başlıq', 'Hələ elan yoxdur'),
  t('home.empty.announcementsText', 'Ana səhifə', 'Elan yoxdur: mətn', 'Yeni elanlar yayımlandıqda burada görünəcək.', { multiline: true }),
  t('home.empty.materials', 'Ana səhifə', 'Material yoxdur: başlıq', 'Material hələ əlavə olunmayıb'),
  t('home.empty.events', 'Ana səhifə', 'Tədbir yoxdur: başlıq', 'Yaxın tədbir planlaşdırılmayıb'),
  t('home.empty.eventsText', 'Ana səhifə', 'Tədbir yoxdur: mətn', 'Tədbir əlavə olunduqda burada görünəcək.', { multiline: true }),

  // Səhifə başlıqları
  t('page.announcements.title', 'Səhifə başlıqları', 'Elanlar: başlıq', 'Elanlar'),
  t('page.announcements.text', 'Səhifə başlıqları', 'Elanlar: alt mətn', 'Şöbədən gələn son məlumatlar. Vacib elanlar siyahının başında göstərilir.', { multiline: true }),
  t('page.materials.title', 'Səhifə başlıqları', 'Materiallar: başlıq', 'Tədris materialları'),
  t('page.materials.text', 'Səhifə başlıqları', 'Materiallar: alt mətn', 'Fənlər üzrə resurslar. Daxil olduqdan sonra materialları yadda saxlaya bilərsiniz.', { multiline: true }),
  t('page.schedule.title', 'Səhifə başlıqları', 'Dərs cədvəli: başlıq', 'Dərs cədvəli'),
  t('page.schedule.text', 'Səhifə başlıqları', 'Dərs cədvəli: alt mətn', '{academicYear} tədris ili, {semester} semestri. Rəsmi cədvəl üzrə günlər I gündən V günədək göstərilir.', { multiline: true, vars: ['academicYear', 'semester'] }),
  t('page.events.title', 'Səhifə başlıqları', 'Tədbirlər: başlıq', 'Tədbirlər'),
  t('page.events.text', 'Səhifə başlıqları', 'Tədbirlər: alt mətn', 'Qarşıdan gələn seminar, konfrans və digər fəaliyyətlər.', { multiline: true }),
  t('page.about.title', 'Səhifə başlıqları', 'İxtisaslar: başlıq', 'İxtisaslar haqqında'),
  t('page.about.text', 'Səhifə başlıqları', 'İxtisaslar: alt mətn', '{org} üzrə bu platformada təmsil olunan üç ixtisas. Qəbul balları ADPK-nın rəsmi saytında göstərilən məlumatdır (Azərbaycan bölməsi, əyani).', { multiline: true, vars: ['org'] }),
  t('page.staff.title', 'Səhifə başlıqları', 'Şöbə əməkdaşları: başlıq', 'Şöbə əməkdaşları'),
  t('page.staff.text', 'Səhifə başlıqları', 'Şöbə əməkdaşları: alt mətn', 'Şöbə rəhbərliyi, müəllimlər və əməkdaşlar.', { multiline: true }),
  t('page.contact.title', 'Səhifə başlıqları', 'Əlaqə: başlıq', 'Əlaqə'),
  t('page.contact.text', 'Səhifə başlıqları', 'Əlaqə: alt mətn', 'Şöbənin rəsmi əlaqə məlumatları.', { multiline: true }),
  t('page.contact.messageTitle', 'Səhifə başlıqları', 'Əlaqə: mesaj bölməsinin başlığı', 'Əməkdaşa mesaj göndərin'),
  t('page.contact.messageText', 'Səhifə başlıqları', 'Əlaqə: mesaj bölməsinin izahı', 'Qeydiyyat və ya giriş tələb olunmur. Əməkdaşı seçin, ad və qrupunuzu yazın.', { multiline: true }),

  // Yuxarı panel və footer
  t('layout.skip', 'Yuxarı panel və footer', '“Əsas məzmuna keç” keçidi', 'Əsas məzmuna keç'),
  t('layout.cabinet', 'Yuxarı panel və footer', 'Başlıqdakı “Kabinet” düyməsi', 'Kabinet'),
  t('layout.login', 'Yuxarı panel və footer', 'Başlıqdakı “Daxil ol” düyməsi', 'Daxil ol'),
  t('footer.links', 'Yuxarı panel və footer', 'Footer: keçidlər bölməsinin başlığı', 'Bölmələr'),
  t('footer.contact', 'Yuxarı panel və footer', 'Footer: əlaqə bölməsinin başlığı', 'Əlaqə'),

  // Giriş və qeydiyyat
  t('auth.login.title', 'Giriş və qeydiyyat', 'Giriş səhifəsi: başlıq', 'Daxil ol'),
  t('auth.login.text', 'Giriş və qeydiyyat', 'Giriş səhifəsi: alt mətn', 'Tələbə kabinetinə giriş üçün e-poçt və şifrənizi yazın.', { multiline: true }),
  t('auth.login.noAccount', 'Giriş və qeydiyyat', 'Giriş səhifəsi: “hesabınız yoxdur”', 'Hesabınız yoxdur?'),
  t('auth.login.registerLink', 'Giriş və qeydiyyat', 'Giriş səhifəsi: qeydiyyat keçidi', 'Qeydiyyatdan keçin'),
  t('auth.register.title', 'Giriş və qeydiyyat', 'Qeydiyyat səhifəsi: başlıq', 'Qeydiyyat'),
  t('auth.register.text', 'Giriş və qeydiyyat', 'Qeydiyyat səhifəsi: alt mətn', 'Tələbə hesabı yaradın. Hər yeni hesab “Tələbə” rolu ilə açılır.', { multiline: true }),
  t('auth.register.closed', 'Giriş və qeydiyyat', 'Qeydiyyat bağlı olduqda göstərilən mətn', 'Yeni hesabların qeydiyyatı hazırda bağlıdır. Sualınız varsa şöbəyə müraciət edin.', { multiline: true }),

  // Kabinet və admin paneli
  t('dash.title', 'Kabinet və admin paneli', 'Kabinetin başlığı', 'Tələbə kabineti'),
  t('dash.nav.overview', 'Kabinet və admin paneli', 'Kabinet menyusu: icmal', 'İcmal'),
  t('dash.nav.schedule', 'Kabinet və admin paneli', 'Kabinet menyusu: şəxsi cədvəl', 'Şəxsi cədvəl'),
  t('dash.nav.colloquium', 'Kabinet və admin paneli', 'Kabinet menyusu: kollokvium', 'Kollokvium'),
  t('dash.nav.exams', 'Kabinet və admin paneli', 'Kabinet menyusu: imtahan cədvəli', 'İmtahan cədvəli'),
  t('dash.nav.forms', 'Kabinet və admin paneli', 'Kabinet menyusu: formlar', 'Formlar və cavablarım'),
  t('dash.nav.messages', 'Kabinet və admin paneli', 'Kabinet menyusu: göndərdiyim mesajlar', 'Göndərdiyim mesajlar'),
  t('dash.nav.saved', 'Kabinet və admin paneli', 'Kabinet menyusu: saxlanılanlar', 'Saxlanılanlar'),
  t('dash.nav.notifications', 'Kabinet və admin paneli', 'Kabinet menyusu: bildirişlər', 'Bildirişlər'),
  t('dash.nav.profile', 'Kabinet və admin paneli', 'Kabinet menyusu: profil', 'Profil'),
  t('dash.nav.admin', 'Kabinet və admin paneli', 'Kabinet menyusu: idarəetmə paneli keçidi', 'İdarəetmə paneli'),
  t('admin.title', 'Kabinet və admin paneli', 'Admin panelinin başlığı', 'İdarəetmə paneli'),
  t('admin.nav.stats', 'Kabinet və admin paneli', 'Admin menyusu: statistika', 'Statistika'),
  t('admin.nav.announcements', 'Kabinet və admin paneli', 'Admin menyusu: elanlar', 'Elanlar'),
  t('admin.nav.materials', 'Kabinet və admin paneli', 'Admin menyusu: materiallar', 'Materiallar'),
  t('admin.nav.events', 'Kabinet və admin paneli', 'Admin menyusu: tədbirlər', 'Tədbirlər'),
  t('admin.nav.inbox', 'Kabinet və admin paneli', 'Admin menyusu: mesajlarım', 'Mesajlarım'),
  t('admin.nav.specialties', 'Kabinet və admin paneli', 'Admin menyusu: ixtisaslar', 'İxtisaslar'),
  t('admin.nav.timetable', 'Kabinet və admin paneli', 'Admin menyusu: dərs cədvəli', 'Dərs cədvəli'),
  t('admin.nav.colloquium', 'Kabinet və admin paneli', 'Admin menyusu: kollokvium', 'Kollokvium'),
  t('admin.nav.exams', 'Kabinet və admin paneli', 'Admin menyusu: imtahan cədvəli', 'İmtahan cədvəli'),
  t('admin.nav.forms', 'Kabinet və admin paneli', 'Admin menyusu: formlar', 'Formlar'),
  t('admin.nav.team', 'Kabinet və admin paneli', 'Admin menyusu: şöbə əməkdaşları', 'Şöbə əməkdaşları'),
  t('admin.nav.faq', 'Kabinet və admin paneli', 'Admin menyusu: SSS', 'SSS'),
  t('admin.nav.footer', 'Kabinet və admin paneli', 'Admin menyusu: footer', 'Footer'),
  t('admin.nav.appearance', 'Kabinet və admin paneli', 'Admin menyusu: görünüş', 'Görünüş və tənzimləmələr'),
  t('admin.nav.activity', 'Kabinet və admin paneli', 'Admin menyusu: hərəkət jurnalı', 'Hərəkət jurnalı'),
  t('admin.nav.pages', 'Kabinet və admin paneli', 'Admin menyusu: əlavə səhifələr', 'Əlavə səhifələr'),
  t('admin.nav.site', 'Kabinet və admin paneli', 'Admin menyusu: sayt parametrləri', 'Sayt parametrləri'),
  t('admin.nav.users', 'Kabinet və admin paneli', 'Admin menyusu: istifadəçilər', 'İstifadəçilər'),
  t('admin.nav.roster', 'Kabinet və admin paneli', 'Admin menyusu: tələbə siyahısı', 'Tələbə siyahısı'),
  t('admin.nav.messages', 'Kabinet və admin paneli', 'Admin menyusu: mesajlar', 'Mesajlar'),
  t('admin.nav.guide', 'Kabinet və admin paneli', 'Admin menyusu: bələdçi', 'Bələdçi'),
  t('shell.menu', 'Kabinet və admin paneli', 'Alt panel: “Menyu” düyməsi', 'Menyu'),
  t('shell.back', 'Kabinet və admin paneli', 'Yuxarı panel: ictimai sayta qayıt', 'İctimai sayta qayıt'),
];

export const TEXT_BY_KEY: ReadonlyMap<string, TextDef> = new Map(TEXTS.map((x) => [x.key, x]));
export const TEXT_DEFAULTS: Readonly<Record<string, string>> = Object.fromEntries(TEXTS.map((x) => [x.key, x.default]));
export const TEXT_GROUPS: string[] = [...new Set(TEXTS.map((x) => x.group))];

/** `{ad}` yer tutucularını əvəz edir; tapılmayan yer tutucu olduğu kimi qalır. */
export function fillVars(text: string, vars?: Record<string, string | number>): string {
  if (!vars) return text;
  return text.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
}
