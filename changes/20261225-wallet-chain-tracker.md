---
release:
  '@bsv/sdk': minor
---

Adds WalletChainTracker, a ChainTracker over a BRC-100 wallet's getHeaderForHeight and getHeight, so an application that holds a wallet can pass it to Transaction.verify, MerklePath.verify or Beef.verify without a separate header service. A root is valid when it is the merkle root of the 80-byte header the wallet returns for that height. The tracker trusts the wallet's header chain and checks neither proof of work nor chain linkage. A wallet error or a malformed wallet answer throws instead of answering false.

## Migration

No consumer migration is required: additive only. Existing chain trackers and exports are unchanged.
