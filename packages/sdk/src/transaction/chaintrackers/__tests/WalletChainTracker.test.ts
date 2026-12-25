import { jest } from '@jest/globals'
import { WalletChainTracker } from '../WalletChainTracker.js'
import MerklePath from '../../MerklePath.js'
import { isChainTracker } from '../../ChainTracker.js'

// Mainnet block 1: a single coinbase transaction, so its txid is the block's merkle root.
const BLOCK_1_HEADER =
  '010000006fe28c0ab6f1b372c1a6a246ae63f74f931e8365e15a089c68d6190000000000982051fd1e4ba744bbbe680e1fee14677ba1a3c3540bf7b1cdb606e857233e0e61bc6649ffff001d01e36299'
const BLOCK_1_ROOT = '0e3e2357e806b6cdb1f70b54c3a3a17b6714ee1f0e68bebb44a74b1efd512098'

function headerWallet(header: unknown = BLOCK_1_HEADER, height: unknown = 900_000) {
  return {
    getHeaderForHeight: jest.fn(async (_args: { height: number }, _originator?: string) => ({
      header: header as string
    })),
    getHeight: jest.fn(async (_args: object, _originator?: string) => ({
      height: height as number
    }))
  }
}

describe('WalletChainTracker', () => {
  it('is a ChainTracker', () => {
    expect(isChainTracker(new WalletChainTracker(headerWallet()))).toBe(true)
  })

  it('confirms the merkle root of the header the wallet returns for that height', async () => {
    const wallet = headerWallet()
    const tracker = new WalletChainTracker(wallet, 'app.example')

    await expect(tracker.isValidRootForHeight(BLOCK_1_ROOT, 1)).resolves.toBe(true)
    await expect(tracker.isValidRootForHeight(BLOCK_1_ROOT.toUpperCase(), 1)).resolves.toBe(true)
    expect(wallet.getHeaderForHeight).toHaveBeenCalledWith({ height: 1 }, 'app.example')
  })

  it('reads an upper-case header', async () => {
    const tracker = new WalletChainTracker(headerWallet(BLOCK_1_HEADER.toUpperCase()))
    await expect(tracker.isValidRootForHeight(BLOCK_1_ROOT, 1)).resolves.toBe(true)
  })

  it('answers false for a different root', async () => {
    const tracker = new WalletChainTracker(headerWallet())
    await expect(tracker.isValidRootForHeight('00'.repeat(32), 1)).resolves.toBe(false)
    // The root in internal byte order is not the display-order root.
    const internalOrder = BLOCK_1_ROOT.match(/../g)!.reverse().join('')
    await expect(tracker.isValidRootForHeight(internalOrder, 1)).resolves.toBe(false)
  })

  it('verifies a merkle path against the wallet', async () => {
    const path = new MerklePath(1, [[{ offset: 0, hash: BLOCK_1_ROOT, txid: true }]])
    const tracker = new WalletChainTracker(headerWallet())
    await expect(path.verify(BLOCK_1_ROOT, tracker)).resolves.toBe(true)
  })

  it('reports the wallet height', async () => {
    const wallet = headerWallet()
    await expect(new WalletChainTracker(wallet, 'app.example').currentHeight()).resolves.toBe(
      900_000
    )
    expect(wallet.getHeight).toHaveBeenCalledWith({}, 'app.example')
  })

  it.each([
    ['a short header', BLOCK_1_HEADER.slice(2)],
    ['a long header', BLOCK_1_HEADER + '00'],
    ['a non-hex header', 'zz' + BLOCK_1_HEADER.slice(2)],
    ['a null header', null]
  ])('throws, rather than answering false, for %s', async (_case, header) => {
    const tracker = new WalletChainTracker(headerWallet(header))
    await expect(tracker.isValidRootForHeight(BLOCK_1_ROOT, 1)).rejects.toThrow(
      'Invalid getHeaderForHeight result header'
    )
  })

  it('throws, rather than answering false, for an answer with no header', async () => {
    const wallet = headerWallet()
    wallet.getHeaderForHeight.mockResolvedValueOnce({} as { header: string })
    await expect(
      new WalletChainTracker(wallet).isValidRootForHeight(BLOCK_1_ROOT, 1)
    ).rejects.toThrow('Invalid getHeaderForHeight result header')
  })

  it('passes a wallet error through rather than answering false', async () => {
    const wallet = headerWallet()
    wallet.getHeaderForHeight.mockRejectedValueOnce(new Error('header not found'))
    await expect(
      new WalletChainTracker(wallet).isValidRootForHeight(BLOCK_1_ROOT, 1)
    ).rejects.toThrow('header not found')
  })

  it.each([0, -1, 1.5, 2 ** 32, '900000', null])(
    'throws for a wallet height of %p',
    async height => {
      await expect(
        new WalletChainTracker(headerWallet(BLOCK_1_HEADER, height)).currentHeight()
      ).rejects.toThrow('Invalid getHeight result height')
    }
  )

  it('refuses a malformed query before asking the wallet', async () => {
    const wallet = headerWallet()
    const tracker = new WalletChainTracker(wallet)
    await expect(tracker.isValidRootForHeight('abc', 1)).rejects.toThrow(TypeError)
    await expect(tracker.isValidRootForHeight(BLOCK_1_ROOT, 0)).rejects.toThrow(TypeError)
    await expect(tracker.isValidRootForHeight(BLOCK_1_ROOT, 2 ** 32)).rejects.toThrow(TypeError)
    expect(wallet.getHeaderForHeight).not.toHaveBeenCalled()
  })

  it('does not ask the wallet once the signal has aborted', async () => {
    const wallet = headerWallet()
    const tracker = new WalletChainTracker(wallet)
    const controller = new AbortController()
    controller.abort(new Error('stop'))

    await expect(tracker.isValidRootForHeight(BLOCK_1_ROOT, 1, controller.signal)).rejects.toThrow(
      'stop'
    )
    await expect(tracker.currentHeight(controller.signal)).rejects.toThrow('stop')
    expect(wallet.getHeaderForHeight).not.toHaveBeenCalled()
    expect(wallet.getHeight).not.toHaveBeenCalled()
  })

  it('rejects with an AbortError when the signal aborts without a reason', async () => {
    const wallet = headerWallet()
    const tracker = new WalletChainTracker(wallet)
    // Node's AbortController always sets a reason; some signal implementations do not.
    const bare = { aborted: true } as unknown as AbortSignal
    const abortError = { name: 'AbortError', message: 'The operation was aborted.' }

    await expect(tracker.isValidRootForHeight(BLOCK_1_ROOT, 1, bare)).rejects.toMatchObject(
      abortError
    )
    await expect(tracker.currentHeight(bare)).rejects.toMatchObject(abortError)
    expect(wallet.getHeaderForHeight).not.toHaveBeenCalled()
    expect(wallet.getHeight).not.toHaveBeenCalled()
  })
})
