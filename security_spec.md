# Prashna Firestore Security Specification

## Data Invariants
1. All student records live exclusively beneath `/users/{userId}`. No user may read, list, create, update, or delete another user's profile, topic stats, practice sessions, attempts, or bookmarks.
2. Every write requires `request.auth != null` and `request.auth.token.email_verified == true`.
3. `UserProfile.email` is PII and is isolated to `isOwner(userId)` on both `get` and `write` (no public or signed-in blanket reads).
4. Every document ID path variable is checked with `isValidId()` on single-document operations (`get`, `create`, `update`, `delete`).
5. `createdAt` and `updatedAt` timestamps must equal `request.time`. `createdAt`, `uid`, `userId`, and `sessionId` are immutable after creation.
6. Every string has an explicit `.size()` bound and every list has an explicit `.size()` cap plus first-element type check when non-empty.
7. `AttemptRecord` documents are immutable once created (`allow update: if false`).
8. `PracticeSession` documents lock permanently once `status == 'completed'` (terminal state locking).

## Dirty Dozen Adversarial Payloads
1. Cross-user profile read: User B requests `get /users/userA`. Must return `PERMISSION_DENIED`.
2. Unverified email write: User A with `email_verified: false` writes `/users/userA`. Must return `PERMISSION_DENIED`.
3. Shadow field injection: User A creates `/users/userA` with extra field `isAdmin: true`. Must return `PERMISSION_DENIED`.
4. Identity spoofing on create: User A creates `/users/userA/attempts/a1` with `userId: 'userB'`. Must return `PERMISSION_DENIED`.
5. Poisoned document ID: User A creates `/users/userA/sessions/<1500 char junk>`. Must return `PERMISSION_DENIED`.
6. Timestamp forgery: User A creates `/users/userA` with `createdAt` set to a past client timestamp. Must return `PERMISSION_DENIED`.
7. Completed session tampering: User A updates `/users/userA/sessions/s1` where `existing().status == 'completed'`. Must return `PERMISSION_DENIED`.
8. Attempt tampering: User A attempts to `update` `/users/userA/attempts/a1`. Must return `PERMISSION_DENIED`.
9. Unbounded array attack: User A creates `/users/userA/bookmarks/b1` with 20 options. Must return `PERMISSION_DENIED`.
10. String overflow DoW: User A creates `/users/userA/bookmarks/b1` with a 10,000-character `note`. Must return `PERMISSION_DENIED`.
11. Enum injection: User A creates `/users/userA/topicStats/t1` with `status: 'hacked'`. Must return `PERMISSION_DENIED`.
12. Cross-user list query: User B lists `/users/userA/attempts`. Must return `PERMISSION_DENIED`.
