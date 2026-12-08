# Security Specification & Payload-First Verification

## Data Invariants
1. **Verified Auth Required**: All reads/writes require `request.auth != null` and `request.auth.token.email_verified == true`.
2. **Admin Identity**: Only `strangeworldsh@gmail.com` (with `email_verified == true`) holds admin privileges.
3. **No Self-Promotion**: Users creating `/users/{userId}` MUST set `role: "user"` and cannot modify `role`, `uid`, `email`, or `createdAt` later.
4. **Client Request Integrity**: Clients can create `/requests/{requestId}` ONLY with `userId == request.auth.uid`, `status == "pendiente"`, `deliveryLink == ""`, and `customHtml == ""`. Clients CANNOT change `status`, `deliveryLink`, `customHtml`, or prices after creation.
5. **Confirmed Link Requirement**: Admin changing a request's `status` to `"confirmado"` MUST include a non-empty `http://` or `https://` `deliveryLink`.
6. **Client Messaging Gate**: Clients CANNOT create a `/conversations/{conversationId}` document or send a message in `/conversations/{conversationId}/messages/{messageId}` unless the conversation already exists with `adminInitiated == true`.
7. **PII Isolation**: Only the owner (`userId == request.auth.uid`) or Admin can read `/users/{userId}`, `/requests/{requestId}`, or `/conversations/{conversationId}`.

## Dirty Dozen Payloads (Expected: PERMISSION_DENIED)
1. Unverified email user creating `/users/{uid}` -> DENIED (`email_verified == false`).
2. User creating `/users/{uid}` with `role: "admin"` -> DENIED (role escalation).
3. User updating `/users/{uid}` with extra ghost field `isVerified: true` -> DENIED (`hasOnly` check).
4. User reading another user's `/users/{otherUid}` -> DENIED (PII isolation).
5. Client creating `/requests/{id}` with `status: "confirmado"` -> DENIED (initial state lock).
6. Client creating `/requests/{id}` with `userId: "otherUid"` -> DENIED (identity spoofing).
7. Client creating `/requests/{id}` with `customHtml: "<script>..."` -> DENIED (admin-only field).
8. Client updating `/requests/{id}` to set `status: "confirmado"` -> DENIED (admin-only status transitions).
9. Admin updating `/requests/{id}` to `status: "confirmado"` with `deliveryLink: ""` -> DENIED (confirmed requires link).
10. Client updating `/settings/pricing` -> DENIED (admin-only).
11. Non-admin listing `/discountCodes` -> DENIED (prevents code scraping).
12. Client creating `/conversations/{uid}/messages/{msgId}` when `adminInitiated == false` or conversation does not exist -> DENIED (admin must initiate messaging first).
