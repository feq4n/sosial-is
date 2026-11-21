# Sosial İş Design Notes

Derived from UI/UX Pro Max searches (color, typography, landing, ux domains), adapted to the existing React 19, Tailwind 4 and token system.

## Typography
- Original fonts kept: Bricolage Grotesque (headings) and Manrope (body).

## Public site
- Tokens (`src/index.css`): placeholder, accent and input border colors raised to WCAG contrast; warm `warn` tone for important announcements.
- Home: hero with institution chip, real-data proof counts (materials and upcoming events only, hidden in sample mode), quick access tiles, stronger section headers.
- Layout: institution strip above the header on large screens, footer with brand rule, 44px touch targets.

## Panel (student cabinet and admin), Supabase Studio inspired
- Scoped `.studio` tokens in `src/index.css`: neutral light and dark surfaces, green accent, tighter radii, flat cards. Contrast checked: light brand #14754c (5.71:1 on white), dark brand #3ecf8e (8.54:1 on #1c1c1c).
- `src/layouts/AppShell.tsx`: icon rail on desktop that expands on hover or keyboard focus, slim top bar with breadcrumb, bottom menu on mobile (first four items plus a "Menyu" sheet with the rest, badges included).
- Chat button and toasts move above the bottom menu on mobile.
- No Supabase, routing, auth, data or business logic was changed.
