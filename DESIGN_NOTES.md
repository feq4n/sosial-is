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
- `src/layouts/AppShell.tsx`: floating pill dock (Supabase style round icon buttons, tooltips on desktop) on every screen size: first 4 items on mobile, 6 on wider screens, plus a "Menyu" popover with the rest, account and logout. Slim top bar with breadcrumb.
- Chat button (mobile) and toasts sit above the dock.
- No Supabase, routing, auth, data or business logic was changed.
