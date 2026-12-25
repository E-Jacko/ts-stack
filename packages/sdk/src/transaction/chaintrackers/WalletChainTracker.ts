import ChainTracker from '../ChainTracker.js'
import type {
  OriginatorDomainNameStringUnder250Bytes,
  WalletInterface
} from '../../wallet/Wallet.interfaces.js'
import { validateWalletResult } from '../../wallet/WalletResultValidation.js'
import { toArray, toHex } from '../../primitives/utils.js'

const HASH = /^[0-9a-f]{64}$/i
const MAX_WALLET_HEIGHT = 0xffffffff

// Not every AbortSignal implementation sets a reason, and not every runtime has DOMException.
function abortReason(signal: AbortSignal): unknown {
  if (signal.reason !== undefined) return signal.reason
  const error = new Error('The operation was aborted.')
  error.name = 'AbortError'
  return error
}

/**
 * A ChainTracker over a BRC-100 wallet's block headers, so an application that
 * holds a wallet can verify merkle proofs without a separate header service.
 *
 * A root is valid when it is the merkle root of the 80-byte header that the
 * wallet's `getHeaderForHeight` returns for that height. The wallet's header
 * chain is trusted as it is: this tracker checks neither proof of work nor
 * chain linkage. A wallet error or a malformed answer throws rather than
 * answering `false`, so "cannot verify" is never read as "invalid". The
 * optional abort signals are checked before the wallet is asked; a wallet call
 * that has started cannot be cancelled.
 *
 * @example
 * ```typescript
 * const tracker = new WalletChainTracker(wallet)
 * const verified = await transaction.verify(tracker)
 * ```
 */
export class WalletChainTracker implements ChainTracker {
  readonly #wallet: Pick<WalletInterface, 'getHeaderForHeight' | 'getHeight'>
  readonly #originator?: OriginatorDomainNameStringUnder250Bytes

  /**
   * @param wallet - The wallet to read headers from. Only `getHeaderForHeight` and
   *   `getHeight` are called.
   * @param originator - The originator passed to the wallet on each call.
   */
  constructor(
    wallet: Pick<WalletInterface, 'getHeaderForHeight' | 'getHeight'>,
    originator?: OriginatorDomainNameStringUnder250Bytes
  ) {
    this.#wallet = wallet
    this.#originator = originator
  }

  /**
   * Verifies a merkle root against the wallet's header for a block height.
   *
   * @param root - The merkle root in display (big-endian) hex.
   * @param height - The block height, from 1 to 2^32 - 1: the wallet interface has no
   *   header query for height 0.
   * @param signal - Checked before the wallet is asked.
   * @returns True when the root is the merkle root of the wallet's header for that height.
   */
  async isValidRootForHeight(root: string, height: number, signal?: AbortSignal): Promise<boolean> {
    if (typeof root !== 'string' || !HASH.test(root)) {
      throw new TypeError('Merkle root must be a 64-character hexadecimal string.')
    }
    if (!Number.isSafeInteger(height) || height < 1 || height > MAX_WALLET_HEIGHT) {
      throw new TypeError('Block height must be a positive integer of at most 32 bits.')
    }
    if (signal?.aborted === true) throw abortReason(signal)
    const args = { height }
    const { header } = validateWalletResult(
      'getHeaderForHeight',
      await this.#wallet.getHeaderForHeight(args, this.#originator),
      args
    )
    // Header bytes 36 to 68 hold the merkle root in internal byte order.
    return toHex(toArray(header, 'hex').slice(36, 68).reverse()) === root.toLowerCase()
  }

  /**
   * Gets the wallet's current block height.
   *
   * @param signal - Checked before the wallet is asked.
   * @returns The height the wallet's `getHeight` reports.
   */
  async currentHeight(signal?: AbortSignal): Promise<number> {
    if (signal?.aborted === true) throw abortReason(signal)
    const { height } = validateWalletResult(
      'getHeight',
      await this.#wallet.getHeight({}, this.#originator),
      {}
    )
    return height
  }
}
