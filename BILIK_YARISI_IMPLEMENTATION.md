# Bilik Yarışı

Added an authenticated multiplayer race at `/dashboard/race`.

## Database
Apply `supabase/migrations/20261230000005_bilik_yarisi.sql` after the existing migrations.

## Current implementation
- Selects an existing quiz bank with at least 20 questions.
- Creates/join six-character rooms, 2–8 authenticated players.
- All players receive the same 20 questions.
- 15-second question windows, server-side correctness and distance scoring.
- Difficulty distances: 100/200/350m; first correct answer gets +25m.
- CSS-only perspective-styled race UI and responsive car movement.
- State refresh/polling supports reconnecting to an active room.

## Notes
- Supabase migration must be applied before the feature can work.
- This implementation uses authenticated dashboard accounts, not guest sessions.
- State synchronization currently polls the authoritative RPC every 900ms rather than using Supabase Realtime broadcasts.
- Nitro, sound, selectable car skins, XP rewards, and persisted race history are not included in this first pass.
