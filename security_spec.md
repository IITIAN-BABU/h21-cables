# Security Specification — H21 Cable Factory Wholesale Catalog

## 1. Data Invariants
1. **Admin-Only Mutations**: Only an authenticated user with verified email matching the owner (`rjmathematician0007@gmail.com`) or listed in `/admins/{uid}` may create, update, or delete categories, products, banners, or business settings.
2. **Public Catalog Reads**: Categories, products, banners, and `/settings/business` are intentionally public B2B catalog resources (no buyer PII is stored in Firestore — WhatsApp checkout opens directly on the buyer's device).
3. **Referential Integrity**: Every newly created product must reference an existing document in `/categories/{categoryId}`.
4. **Strict Schema & Size Bounds**: Every document enforces exact allowed/required keys (`hasAll` + `hasOnly` on create, `affectedKeys().hasOnly()` on update), strict types, numeric bounds (`price >= 0`, `moq >= 1`, `latitude` in `[-90, 90]`, `longitude` in `[-180, 180]`), bounded arrays (`specs.size() <= 6`, `bulkTiers.size() <= 5`), and server-enforced timestamps (`updatedAt == request.time`).
5. **Path Hardening**: Single-document operations validate `isValidId(id)` (`^[a-zA-Z0-9_\\-]+$`, max 128 chars).
6. **Admin List Protection**: `/admins` cannot be listed or written by clients; users may only read their own `/admins/{request.auth.uid}` document.

## 2. Dirty Dozen Payloads (Must All Yield PERMISSION_DENIED)
1. Unauthenticated write to `/products/prod-1`.
2. Spoofed admin token (`email: 'rjmathematician0007@gmail.com'`, `email_verified: false`) writing to `/settings/business`.
3. Non-admin authenticated user writing to `/categories/cat-hack`.
4. Admin writing to `/products/prod-bad` with shadow field `isVerified: true`.
5. Admin creating a product with `price: -10` or `moq: 0`.
6. Admin creating a product referencing non-existent `categoryId: "ghost-cat"`.
7. Admin creating a product with 10 items in `specs` (exceeds max 6).
8. Admin creating a category with client-forged `updatedAt` timestamp instead of `request.time`.
9. Client attempting to create or overwrite `/admins/{uid}`.
10. Client attempting to `list` `/admins`.
11. Admin updating `/settings/business` with `latitude: 999` (out of GPS range).
12. Client using malformed document ID `bad$id!@#` on `/products/{productId}`.
