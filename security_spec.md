# Security Specification — এমব্রয়ডারি হিসাব (Embroidery Hisab)

## 1. Data Invariants
1. Default-deny catch-all at `/databases/{database}/documents/{document=**}`.
2. PII Isolation: `users/{userId}` documents contain user email addresses and can only be read (`get`) by the document owner (`request.auth.uid == userId`) or a verified factory `owner`. Listing `users` is restricted exclusively to `owner`.
3. Anti-Privilege Escalation: Users cannot self-assign `'owner'` unless they are the verified bootstrapped admin (`maraju923@gmail.com` with `email_verified == true`) or atomically initializing `/meta/factory` when no factory owner exists yet. Users cannot modify their own `role` field on update; only an existing `owner` can change user roles.
4. RBAC Enforcement:
   - `owner`: Full read/create/update/delete across `incomes`, `expenses`, `threads`, `staff`, `payroll`, and role updates on `users`.
   - `manager`: Can read and create operational entries (`incomes`, `expenses`, `threads`), collect party dues / pay supplier dues (restricted via `affectedKeys().hasOnly(...)`), and add overtime/advance in `payroll`, but CANNOT delete any financial record, CANNOT edit staff base salaries, and CANNOT change user roles.
5. Temporal & Identity Integrity: Every created financial record enforces `createdBy == request.auth.uid`, immutable `createdBy` and `createdAt`, valid date/month formats (`YYYY-MM-DD`, `YYYY-MM`), non-negative numeric invariants, and bounded string/array lengths.

## 2. The "Dirty Dozen" Adversarial Payloads (All Must Return PERMISSION_DENIED)
1. **Unauthenticated Read**: `GET /incomes/inc1` with `auth == null`.
2. **Shadow Field Injection**: `CREATE /incomes/inc1` with extra field `isAdminApproved: true`.
3. **Self-Role Escalation on Create**: Non-first user creating `/users/{uid}` with `role: "owner"`.
4. **Self-Role Escalation on Update**: Manager updating `/users/{uid}` changing `role` to `"owner"`.
5. **Email Spoofing**: `auth.token.email == "maraju923@gmail.com"` with `email_verified == false` attempting admin write.
6. **PII Leak**: Manager attempting `GET /users/otherUid` or `LIST /users`.
7. **Manager Deleting Financial Record**: Manager calling `DELETE /incomes/inc1` or `DELETE /expenses/exp1`.
8. **Identity Spoofing on Create**: User `uidA` creating `/expenses/exp1` with `createdBy: "uidB"`.
9. **Immutable Field Tampering**: Updating `/incomes/inc1` to mutate `createdBy` or `createdAt`.
10. **ID Poisoning**: Creating `/incomes/../../../etc/passwd` or 500-char document ID.
11. **Array Exhaustion**: Creating `/incomes/inc1` with `paymentHistory` exceeding 50 items.
12. **Terminal Payroll Tampering**: Manager modifying an already `'paid'` payroll record or altering `baseSalary`.
