# Supabase məktub şablonları

Hər faylı Supabase Dashboard → Authentication → Email Templates bölməsində uyğun şablona yapışdırın və mövzunu yazın:

- confirm-signup.html → mövzu: Sosial İş: e-poçt ünvanının təsdiqi
- recovery.html → mövzu: Sosial İş: şifrənin bərpası
- magic-link.html → mövzu: Sosial İş: giriş keçidi
- invite.html → mövzu: Sosial İş: dəvət
- email-change.html → mövzu: Sosial İş: e-poçt dəyişikliyinin təsdiqi
- reauthentication.html → mövzu: Sosial İş: təsdiq kodu

Bu şablonlar yalnız `api/auth-email.ts` (Send Email Hook) istifadə edilmədikdə lazımdır. Yenidən yaratmaq: `node scripts/build-email-templates.mjs`.
