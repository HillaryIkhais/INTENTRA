#!/usr/bin/env node
/**
 * agentid-census.js — a REAL census of Binance Agent ID holders.
 *
 * Why this exists: the Agent Application Innovation Award requires at least
 * 30 distinct Agent ID addresses to interact with the submitted contract.
 * That is a hard eligibility gate, so the first question is not "how do we
 * market it" but "does the population even exist, and who is in it".
 *
 * This script answers that from the chain itself:
 *   1. Find the registry's deployment block.
 *   2. Read every ERC-721 `Transfer` event the registry has ever emitted.
 *      A mint is a Transfer from the zero address; because Agent IDs are
 *      soulbound, a mint is also the ONLY way an address ever obtains one.
 *   3. Resolve each holder's human-readable handle with `handleOf`.
 *
 * Nothing here is sampled, estimated or fabricated. The output is a
 * verifiable list of on-chain addresses with their registration tx hashes.
 *
 * Usage:
 *   node scripts/agentid-census.js [--out census.json] [--rpc <url>]
 */

const fs = require('node:fs')
const path = require('node:path')

const REGISTRY = '0x60B9262456dE011F7d15a54CdD8c48bAaa8B022F'
const ZERO = '0x0000000000000000000000000000000000000000'
const ZERO_TOPIC =
  '0x0000000000000000000000000000000000000000000000000000000000000000'
const TRANSFER_TOPIC =
  '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef'

const args = process.argv.slice(2)
function arg(name, fallback) {
  const i = args.indexOf(name)
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback
}

const RPC = arg(
  '--rpc',
  process.env.BSC_RPC || 'https://bsc-rpc.publicnode.com'
)
const OUT = arg('--out', path.resolve(__dirname, '..', 'demo', 'agentid-census.json'))
const CHUNK = Number(arg('--chunk', '10000'))
const CONCURRENCY = Number(arg('--concurrency', '8'))

const TRANSFER_ABI = [
  'event Transfer(address indexed from, address indexed to, uint256 indexed tokenId)',
]
const VIEW_ABI = [
  'function handleOf(address owner) view returns (string)',
  'function balanceOf(address owner) view returns (uint256)',
]

async function main() {
  const { ethers } = require('ethers')
  const provider = new ethers.JsonRpcProvider(RPC, undefined, { staticNetwork: true })

  const net = await provider.getNetwork()
  const head = await provider.getBlockNumber()
  console.log(`census: chain ${net.chainId}, head block ${head}, rpc ${RPC}`)

  // ---------------------------------------------------------------------
  // 1. Find the registry's deployment block.
  //
  //    NOTE: we do NOT binary-search with getCode. Public BSC endpoints
  //    that serve recent blocks without archive data answer `getCode` for
  //    an old block with `0x` rather than an error, which makes a
  //    binary search converge on "deployed a few minutes ago" — silently
  //    truncating the census. Instead we walk the Transfer log history
  //    from a known-earliest block and let the logs tell us the truth.
  // ---------------------------------------------------------------------
  const deployBlock = Number(arg('--from', '127900000'))
  console.log(`census: scanning Transfer history from block ${deployBlock}`)

  // ---------------------------------------------------------------------
  // 2. Read every Transfer event.
  // ---------------------------------------------------------------------
  const iface = new ethers.Interface(TRANSFER_ABI)
  const topic = iface.getEvent('Transfer').topicHash

  const holders = new Map()
  const mints = []
  let scanned = deployBlock

  const ranges = []
  for (let start = deployBlock; start <= head; start += CHUNK) {
    ranges.push([start, Math.min(start + CHUNK - 1, head)])
  }
  console.log(`census: ${ranges.length} block ranges to scan`)

  let done = 0
  const failures = []

  async function scanRange([from, to]) {
    for (let attempt = 0; attempt < 4; attempt++) {
      try {
        // Only mints matter (Agent IDs are soulbound), but we read every
        // Transfer so the holder set is derived, never assumed.
        const logs = await provider.getLogs({
          address: REGISTRY,
          topics: [topic],
          fromBlock: from,
          toBlock: to,
        })
        for (const log of logs) {
          const parsed = iface.parseLog({ topics: log.topics, data: log.data })
          const fromAddr = parsed.args[0].toLowerCase()
          const toAddr = parsed.args[1].toLowerCase()
          if (fromAddr === ZERO) {
            holders.set(toAddr, {
              address: toAddr,
              mintTx: log.transactionHash,
              mintBlock: log.blockNumber,
              tokenId: parsed.args[2].toString(),
            })
            mints.push(log.transactionHash)
          } else {
            holders.delete(fromAddr)
            holders.set(toAddr, {
              address: toAddr,
              mintTx: log.transactionHash,
              mintBlock: log.blockNumber,
              tokenId: parsed.args[2].toString(),
              viaTransfer: true,
            })
          }
        }
        done++
        if (done % 50 === 0) {
          console.log(
            `census: ${done}/${ranges.length} ranges — ${holders.size} holders`
          )
        }
        return
      } catch (err) {
        const msg = err.shortMessage || err.message || String(err)
        if (attempt === 3) {
          failures.push({ from, to, error: msg })
          done++
          return
        }
        await new Promise((r) => setTimeout(r, 400 * (attempt + 1)))
      }
    }
  }

  // Simple concurrency pool.
  let cursor = 0
  async function worker() {
    while (cursor < ranges.length) {
      const idx = cursor++
      await scanRange(ranges[idx])
    }
  }
  await Promise.all(
    Array.from({ length: CONCURRENCY }, () => worker())
  )

  if (failures.length) {
    console.log(
      `census: ${failures.length} ranges failed after retries — first: ${failures[0].from}-${failures[0].to} (${failures[0].error})`
    )
  }
  console.log(`census: ${holders.size} distinct Agent ID holder addresses found`)

  // ---------------------------------------------------------------------
  // 3. Resolve handles.
  // ---------------------------------------------------------------------
  const view = new ethers.Contract(REGISTRY, VIEW_ABI, provider)
  const list = [...holders.values()].sort((a, b) => a.mintBlock - b.mintBlock)
  const enriched = []
  for (const h of list) {
    let handle = ''
    try {
      handle = await view.handleOf(h.address)
    } catch {
      handle = ''
    }
    enriched.push({ ...h, handle })
  }

  const census = {
    generatedAt: new Date().toISOString(),
    rpc: RPC,
    chainId: Number(net.chainId),
    registry: REGISTRY,
    registryName: 'SPACE ID Agent ID',
    registrySymbol: 'AI',
    deployBlock,
    headBlock: head,
    blocksScanned: head - deployBlock + 1,
    rangesFailed: failures,
    holderCount: enriched.length,
    distinctMints: new Set(mints).size,
    // Recent-activity profile: how fast the population is growing. The
    // award gate is a live target, so the growth rate matters as much as
    // the current total.
    mintedLast10000Blocks: enriched.filter((h) => h.mintBlock > head - 10000).length,
    mintedLast100000Blocks: enriched.filter((h) => h.mintBlock > head - 100000).length,
    holders: enriched,
  }

  fs.mkdirSync(path.dirname(OUT), { recursive: true })
  fs.writeFileSync(OUT, JSON.stringify(census, null, 2) + '\n')
  console.log(`census: wrote ${OUT} (${enriched.length} holders)`)
  for (const h of enriched.slice(0, 15)) {
    console.log(`  ${h.handle || '(no handle)'}  ${h.address}  mint@${h.mintBlock}`)
  }
}

main().catch((err) => {
  console.error('census failed:', err.shortMessage || err.message)
  process.exit(1)
})
