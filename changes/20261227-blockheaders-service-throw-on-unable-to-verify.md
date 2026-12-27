---
release:
  '@bsv/sdk': minor
---

Adds the opt-in `throwOnUnableToVerify` option to `BlockHeadersService`. When it is set, `isValidRootForHeight` rejects instead of resolving `false` when the service answers `UNABLE_TO_VERIFY`, which it sends for a height just above its synced tip, so a caller can retry later instead of treating a genuine merkle proof for a recent block as invalid. Without the option, every answer is handled as before.

## Migration

No consumer migration is required. The default is unchanged.
