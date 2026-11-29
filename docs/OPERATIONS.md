# Operations

## Keyed Hash Pepper Rotation (`HASH_PEPPERS`, `HASH_PEPPER_ACTIVE_KID`)

OfferTrust hashes identifiers and issuer codes using versioned HMAC-SHA-256 keys (`kid` matching `^k[0-9]{1,4}$`, secrets decoding to at least 32 bytes).

### Rotation procedure

1. **Generate a new secret:** Create a new 32-byte random secret (`base64` / `base64url` / 64-char `hex`) and assign the next `kid` (for example `k2`).
2. **Add without removing the old key:** Update `HASH_PEPPERS` to include both the existing key (`k1`) and the new key (`k2`), while keeping `HASH_PEPPER_ACTIVE_KID=k1` during rollout if multiple instances are restarting.
3. **Switch active writes to `k2`:** Set `HASH_PEPPER_ACTIVE_KID=k2` and deploy.
   - New hashes (`hashIdentifier`) are written with `kid: "k2"`.
   - Lookups (`lookupDigests`) compute digests for every `kid` present in `HASH_PEPPERS` (`k1` and `k2`), so existing records continue to match without downtime.
4. **Retire `k1` only after migration or expiry:** Do not remove `k1` from `HASH_PEPPERS` while active records still reference `kid: "k1"`. Any lookup or verification referencing a missing `kid` returns an explicit `pepper_retired` error rather than failing silently.
5. **Emergency compromise rotation:** If a key is compromised, generate a new `kid`, switch `HASH_PEPPER_ACTIVE_KID` immediately, re-hash stored records from authorized sources or mark legacy `k1` records for re-verification, and remove the compromised key once re-hashing completes.
