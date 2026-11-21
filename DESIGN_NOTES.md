# Sosial İş Design Notes

Derived from UI/UX Pro Max searches (color, typography, landing, ux domains), adapted to the existing React 19, Tailwind 4 and token system.

## Direction
- Institutional and academic: Trust and Authority hero (mission, proof, clear paths), forest green brand kept, serif display type for headings.
- Skill note: the "Educational App" style match is Claymorphism for children, which does not suit a college; it was not used. The skill's Academic pairing inspired Crimson Pro for headings.
- Type: Crimson Pro (headings) and Manrope (body). Both cover latin-ext, so Azerbaijani letters render natively.

## Changes
- Tokens (`src/index.css`): placeholder, accent and input border colors raised to WCAG contrast (placeholder 4.97:1, accent 5.02:1, input border 3.04:1); new warm `warn` tone for important announcements; hero pattern, rise animation and eyebrow utilities; reduced motion still respected.
- Home: new hero with institution chip, real-data proof counts (specialties, groups, materials, upcoming events, hidden in sample mode), quick access tiles, stronger section headers.
- Layout: institution strip above the header on large screens, 44px menu button, footer with brand rule.
- Components: touch-size small buttons on coarse pointers, 44px modal close and bookmark buttons, calmer primary hover, `warn` badge.
- No Supabase, routing, auth, data or business logic was changed.
