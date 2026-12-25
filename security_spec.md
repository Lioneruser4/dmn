# DOMINO 101 — Security Specification (Payload-First TDD)

## 1. Data Invariants
1. A `players/{uid}` document can only be created by the matching verified Firebase Auth UID (`request.auth.uid == uid`), starting at `elo: 0`, `level: "1"`, `wins: 0`, `losses: 0`, `draws: 0`, `totalGames: 0`, `winStreak: 0`, `bestWinStreak: 0`, `banned: false`.
2. PII (`email`) is strictly isolated in `users_private/{uid}` and readable only by the owner or verified admin.
3. No client can create or modify `admins/{uid}` documents. Admin privileges require either `request.auth.token.email == 'xaliqua@gmail.com' && request.auth.token.email_verified == true` or an existing `/admins/{uid}` marker document.
4. Players can only adjust their own match stats by at most `±25` ELO and `totalGames + 1` per write; banned players cannot update their own profile or stats.
5. `matches/{matchId}` records require `ownerId == request.auth.uid`, valid bounded strings, and server timestamp `request.time`.
6. `broadcasts/{broadcastId}` can only be created/deleted by admins. Non-admin verified users may increment `viewCount` by exactly `1` only atomically with creating their own `broadcasts/{broadcastId}/views/{uid}` marker document (`existsAfter`).
7. `reports` and `bug_reports` are readable only by their submitter or admin.
8. `bans/{targetId}` are writable only by admins and readable by the target user or admin.
9. `app_config/server` holds the Render WebSocket server URL, readable by signed-in players and writable only by admins.

## 2. The "Dirty Dozen" Attack Payloads
1. **Self-Assigned Admin / Role Field** (`players/{uid}` create with `{ ..., isAdmin: true }`) -> `PERMISSION_DENIED` (`hasOnly`).
2. **Initial ELO Inflation** (`players/{uid}` create with `{ ..., elo: 9999, level: "PRO" }`) -> `PERMISSION_DENIED`.
3. **Spoofed Owner ID** (`players/{alice}` create with `{ ownerId: "bob" }`) -> `PERMISSION_DENIED`.
4. **Shadow Field Update** (`players/{uid}` update with `{ username: "Hack", vip: true, updatedAt: serverTimestamp() }`) -> `PERMISSION_DENIED`.
5. **ELO Cheat Jump** (`players/{uid}` update with `{ elo: 5000, totalGames: 2, updatedAt: serverTimestamp() }`) -> `PERMISSION_DENIED` (`elo <= existing.elo + 25`).
6. **PII Read Leak** (User A reading `users_private/{userB}`) -> `PERMISSION_DENIED`.
7. **Unverified Admin Email Spoof** (`email: "xaliqua@gmail.com"`, `email_verified: false` writing `bans/{target}`) -> `PERMISSION_DENIED`.
8. **ID Poisoning** (`players/{1500_char_string}` create) -> `PERMISSION_DENIED` (`isValidId`).
9. **Broadcast View Desync** (updating `broadcasts/{id}.viewCount` without atomically creating `views/{uid}`) -> `PERMISSION_DENIED` (`existsAfter`).
10. **Fake Timestamp Injection** (`reports/{id}` create with `createdAt: "2020-01-01"`) -> `PERMISSION_DENIED` (`createdAt == request.time`).
11. **Banned Player Self-Unban** (`players/{uid}` update with `{ banned: false }`) -> `PERMISSION_DENIED`.
12. **Blanket List Scraping** (non-admin querying `players` without `where('banned', '==', false)` or listing `users_private`) -> `PERMISSION_DENIED`.
