---
release:
  '@bsv/message-box-client': minor
---

Adds the `socketAuthenticationTimeoutMs` option, so a client whose wallet signs slowly, or whose host answers slowly, can wait longer than the default 5 seconds for the live socket's BRC-103 authentication. Invalid values throw `RangeError` at construction.

## Migration

No consumer migration is required. The default stays 5 seconds.
