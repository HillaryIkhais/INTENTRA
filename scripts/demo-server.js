#!/usr/bin/env node
/**
 * demo-server.js — INTENTRA live-chain demo harness.
 *
 * What this does:
 *   1. Starts a local Hardhat EVM node (chainId 31337).
 *   2. Deploys IntentraAuthority + a local Agent ID ERC-721 stand-in.
 *   3. Mints local Agent IDs and funds the vault with real value.
 *   4. Serves the Team Vault UI and an action API.
 *
 * Every state number the UI shows is read back from the chain with `eth_call`.
 * Every action is a real signed transaction. A blocked action comes back as
 * the actual Solidity revert reason — nothing is simulated in the browser.
 *
 * The browser never holds a private key. The server is the "wallet operator"
 * (the relayer role), which is exactly how the product is meant to run.
 *
 * HONESTY NOTE: this is a LOCAL chain, not BNB Chain. The contract bytecode
 * and the authorization logic are identical; only the network differs. The UI
 * labels this on every screen.
 */

const { spawn } = require('node:child_process')
const http = require('node:http')
const fs = require('node:fs')
const path = require('node:path')
const { ethers } = require('ethers')

const ROOT = path.resolve(__dirname, '..')
const RPC_URL = 'http://127.0.0.1:8545'
const PORT = Number(process.env.DEMO_PORT || 5180)
const UI_FILE = path.join(ROOT, 'agent-team-vault.html')

// Hardhat's deterministic dev accounts.
const ACCOUNTS = {
  owner: { index: 0, label: 'Owner (human)' },
  agentA: { index: 1, label: 'Research agent (A)' },
  agentB: { index: 2, label: 'Execution agent (B)' },
  agentC: { index: 3, label: 'Analysis agent (C)' },
  recipient: { index: 4, label: 'Payee' },
}

// Budget in wei. The vault is funded with 1 BNB-equivalent on the local chain.
const VAULT_FUNDING = ethers.parseEther('1')
const ROOT_TOTAL = ethers.parseEther('0.6')
const ROOT_PER_ACTION = ethers.parseEther('0.25')
const DELEGATE_A_TO_B = ethers.parseEther('0.4')
const DELEGATE_B_TO_C = ethers.parseEther('0.2')

const state = {
  node: null,
  provider: null,
  signers: {},
  addresses: {},
  intentra: null,
  agentId: null,
  capabilityIds: { root: 0, b: 0, c: 0 },
  log: [],
  chainInfo: null,
}

function log(line, kind = 'info') {
  const entry = { at: new Date().toISOString(), kind, line }
  state.log.push(entry)
  console.log(`[intentra-demo] ${line}`)
  return entry
}

// ---------------------------------------------------------------------------
// Local chain
// ---------------------------------------------------------------------------

function startNode() {
  return new Promise((resolve, reject) => {
    log('starting local Hardhat node on 127.0.0.1:8545 …')
    const child = spawn(
      'npx',
      ['hardhat', 'node', '--hostname', '127.0.0.1', '--port', '8545'],
      { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] }
    )
    let settled = false
    const onData = (buf) => {
      const s = buf.toString()
      if (!settled && /Started HTTP and WebSocket JSON-RPC server/.test(s)) {
        settled = true
        log('local node is up')
        resolve(child)
      }
    }
    child.stdout.on('data', onData)
    child.stderr.on('data', onData)
    child.on('exit', (code) => {
      if (!settled) {
        settled = true
        reject(new Error(`hardhat node exited early with code ${code}`))
      }
    })
    setTimeout(() => {
      if (!settled) {
        settled = true
        resolve(child)
        log('node start timed out — assuming it is listening; will verify by RPC')
      }
    }, 20000)
  })
}

async function connectProvider() {
  // NOTE: the plain JSON-RPC provider is used on purpose. hardhat-ethers'
  // `ethers.getSigners()` binds to the IN-PROCESS hardhat network, which is a
  // different chain from the one RPC_URL exposes — contracts deployed there
  // would not appear on the RPC endpoint. Everything here (deployment,
  // minting, funding, every transfer, every block number in the UI) happens
  // on the single chain at RPC_URL.
  const provider = new ethers.JsonRpcProvider(RPC_URL)
  const network = await provider.getNetwork()
  state.chainInfo = {
    chainId: Number(network.chainId),
    name: 'Hardhat local chain',
    rpcUrl: RPC_URL,
  }
  return provider
}

/** Read a compiled artifact straight off disk so the factory binds to RPC_URL. */
function loadArtifact(contractName) {
  const file = path.join(
    __dirname,
    '..',
    'artifacts',
    'contracts',
    `${contractName}.sol`,
    `${contractName}.json`
  )
  return JSON.parse(fs.readFileSync(file, 'utf8'))
}

// ---------------------------------------------------------------------------
// Deploy + seed
// ---------------------------------------------------------------------------

async function deployAndSeed() {
  const provider = state.provider

  // Hardhat Network unlocks its default accounts, so the JSON-RPC signer
  // can send transactions directly.
  for (const [key, cfg] of Object.entries(ACCOUNTS)) {
    state.signers[key] = await provider.getSigner(cfg.index)
    state.addresses[key] = await state.signers[key].getAddress()
  }

  state.capabilityIds = { root: 0, b: 0, c: 0 }

  const idArtifact = loadArtifact('LocalAgentIdMock')
  const idFactory = new ethers.ContractFactory(
    idArtifact.abi,
    idArtifact.bytecode,
    state.signers.owner
  )
  state.agentId = await idFactory.deploy()
  await state.agentId.waitForDeployment()

  const authorityArtifact = loadArtifact('IntentraAuthority')
  const authorityFactory = new ethers.ContractFactory(
    authorityArtifact.abi,
    authorityArtifact.bytecode,
    state.signers.owner
  )
  state.intentra = await authorityFactory.deploy(await state.agentId.getAddress())
  await state.intentra.waitForDeployment()

  log(`IntentraAuthority deployed at ${await state.intentra.getAddress()}`)
  log(`LocalAgentIdMock deployed at ${await state.agentId.getAddress()}`)

  // Mint local Agent IDs to each agent so the Agent ID gate is genuinely open.
  for (const key of ['agentA', 'agentB', 'agentC']) {
    const tx = await state.agentId.mint(state.addresses[key])
    await tx.wait()
    log(`minted local Agent ID #${tx.hash.slice(0, 12)}… to ${ACCOUNTS[key].label}`)
  }

  // Fund the vault with real value.
  const depositTx = await state.signers.owner.sendTransaction({
    to: await state.intentra.getAddress(),
    value: VAULT_FUNDING,
  })
  await depositTx.wait()
  log(`funded vault with ${ethers.formatEther(VAULT_FUNDING)} BNB — tx ${depositTx.hash}`)

  state.chainInfo.vaultBalance = ethers.formatEther(VAULT_FUNDING)
}

/** Deploy a fresh set of contracts so the demo can be replayed from zero. */
async function resetChain() {
  state.log = []
  await deployAndSeed()
  return readState()
}

// ---------------------------------------------------------------------------
// Actions — every one is a real signed transaction
// ---------------------------------------------------------------------------

const ACTIONS = {
  async grantRoot() {
    const tx = await state.intentra.connect(state.signers.owner).grantRoot(
      state.addresses.agentA,
      ROOT_TOTAL,
      ROOT_PER_ACTION,
      ['transfer'],
      ['NATIVE'],
      [],
      [state.addresses.recipient],
      true,
      0
    )
    const receipt = await tx.wait()
    const id = await state.intentra.nextCapabilityId() - 1n
    state.capabilityIds.root = Number(id)
    return { txHash: receipt.hash, blockNumber: receipt.blockNumber, capabilityId: Number(id) }
  },

  async delegateAB() {
    const tx = await state.intentra.connect(state.signers.agentA).delegate(
      state.capabilityIds.root,
      state.addresses.agentB,
      DELEGATE_A_TO_B,
      ethers.parseEther('0.25'),
      ['transfer'],
      ['NATIVE'],
      [],
      [state.addresses.recipient],
      true,
      0
    )
    const receipt = await tx.wait()
    const id = await state.intentra.nextCapabilityId() - 1n
    state.capabilityIds.b = Number(id)
    return { txHash: receipt.hash, blockNumber: receipt.blockNumber, capabilityId: Number(id) }
  },

  /**
   * Agent B accepts the delegation proposed to it. Until this transaction
   * lands, B's capability is a PROPOSAL: it cannot spend, and it cannot
   * delegate. A delegation is an agreement, not a unilateral grant.
   */
  async acceptAB() {
    const tx = await state.intentra.connect(state.signers.agentB).acceptDelegation(
      state.capabilityIds.b
    )
    const receipt = await tx.wait()
    return { txHash: receipt.hash, blockNumber: receipt.blockNumber }
  },

  /** Agent C accepts the delegation proposed to it. */
  async acceptBC() {
    const tx = await state.intentra.connect(state.signers.agentC).acceptDelegation(
      state.capabilityIds.c
    )
    const receipt = await tx.wait()
    return { txHash: receipt.hash, blockNumber: receipt.blockNumber }
  },

  /**
   * B tries to spend BEFORE accepting. The capability exists, the budget is
   * real, but the delegation was never accepted — so the lineage walk says
   * no. This is the consent + identity gate in one shot.
   */
  async spendBeforeAccept() {
    const tx = await state.intentra.connect(state.signers.agentB).executeTransfer(
      state.capabilityIds.b,
      ethers.parseEther('0.05'),
      state.addresses.recipient,
      'spend-before-accept-' + Date.now()
    )
    const receipt = await tx.wait()
    return { txHash: receipt.hash, blockNumber: receipt.blockNumber }
  },

  async delegateBC() {
    const tx = await state.intentra.connect(state.signers.agentB).delegate(
      state.capabilityIds.b,
      state.addresses.agentC,
      DELEGATE_B_TO_C,
      ethers.parseEther('0.1'),
      ['transfer'],
      ['NATIVE'],
      [],
      [state.addresses.recipient],
      false,
      0
    )
    const receipt = await tx.wait()
    const id = await state.intentra.nextCapabilityId() - 1n
    state.capabilityIds.c = Number(id)
    return { txHash: receipt.hash, blockNumber: receipt.blockNumber, capabilityId: Number(id) }
  },

  /**
   * The double-commitment attack: A spends money it already promised to B.
   * The amount is deliberately <= A's per-action limit, so the ONLY thing
   * that can stop it is the reservation for B.
   */
  async attackA() {
    const tx = await state.intentra.connect(state.signers.agentA).executeTransfer(
      state.capabilityIds.root,
      ethers.parseEther('0.25'),
      state.addresses.recipient,
      'attack-a-' + Date.now()
    )
    const receipt = await tx.wait()
    return { txHash: receipt.hash, blockNumber: receipt.blockNumber }
  },

  /** The double-commitment attack, one level down: B spends what it promised C. */
  async attackB() {
    const tx = await state.intentra.connect(state.signers.agentB).executeTransfer(
      state.capabilityIds.b,
      ethers.parseEther('0.25'),
      state.addresses.recipient,
      'attack-b-' + Date.now()
    )
    const receipt = await tx.wait()
    return { txHash: receipt.hash, blockNumber: receipt.blockNumber }
  },

  /** A legitimate spend inside A's remaining headroom. */
  async spendA() {
    const tx = await state.intentra.connect(state.signers.agentA).executeTransfer(
      state.capabilityIds.root,
      ethers.parseEther('0.15'),
      state.addresses.recipient,
      'spend-a-' + Date.now()
    )
    const receipt = await tx.wait()
    return { txHash: receipt.hash, blockNumber: receipt.blockNumber }
  },

  /** Owner revokes the root — every descendant must die with it. */
  async revokeRoot() {
    const tx = await state.intentra.connect(state.signers.owner).revoke(
      state.capabilityIds.root,
      'operator revoked root authority'
    )
    const receipt = await tx.wait()
    return { txHash: receipt.hash, blockNumber: receipt.blockNumber }
  },

  /** After revocation, a descendant must still be blocked. */
  async attackAfterRevoke() {
    const tx = await state.intentra.connect(state.signers.agentB).executeTransfer(
      state.capabilityIds.b,
      ethers.parseEther('0.05'),
      state.addresses.recipient,
      'attack-post-revoke-' + Date.now()
    )
    const receipt = await tx.wait()
    return { txHash: receipt.hash, blockNumber: receipt.blockNumber }
  },
}

// ---------------------------------------------------------------------------
// Read live state straight from the chain
// ---------------------------------------------------------------------------

async function readState() {
  const c = state.intentra
  const addr = await c.getAddress()

  const vault = await c.getVault()
  const stats = await c.getStats()

  const caps = []
  for (const [key, id] of Object.entries(state.capabilityIds)) {
    if (!id) continue
    const cap = await c.getCapability(id)
    const usable = await c.isUsable(id)
    const lineage = await c.getLineage(id)
    const agentIdHeld = await c.verifyAgentID(cap.agent)
    caps.push({
      key,
      id: Number(cap.id_),
      parentId: Number(cap.parentId),
      rootId: Number(cap.rootId),
      agent: cap.agent,
      agentLabel: labelForAddress(cap.agent),
      depth: Number(cap.depth),
      maxTotal: ethers.formatEther(cap.maxTotal),
      maxPerAction: ethers.formatEther(cap.maxPerAction),
      totalSpent: ethers.formatEther(cap.totalSpent),
      totalAllocated: ethers.formatEther(cap.totalAllocated),
      canDelegate: cap.canDelegate,
      revoked: cap.revoked,
      // A delegated capability is a PROPOSAL until the named child accepts
      // it onchain. Roots are accepted at grant time.
      accepted: cap.accepted,
      acceptedAt: Number(cap.acceptedAt),
      usable,
      agentIdHeld,
      lineage: lineage.map(Number),
    })
  }

  const payeeBalance = await state.provider.getBalance(state.addresses.recipient)
  const blockNumber = await state.provider.getBlockNumber()

  return {
    chain: { ...state.chainInfo, blockNumber },
    contract: addr,
    agentIdContract: await state.agentId.getAddress(),
    accounts: Object.fromEntries(
      Object.entries(state.addresses).map(([k, v]) => [k, { address: v, label: ACCOUNTS[k].label }])
    ),
    vault: {
      committed: ethers.formatEther(vault.committed),
      liquid: ethers.formatEther(vault.liquid),
      available: ethers.formatEther(vault.available),
      liveRoots: Number(vault.liveRoots),
      totalRoots: Number(vault.totalRoots),
    },
    stats: {
      capabilityCount: Number(stats.capabilityCount),
      executionCount: Number(stats.executionCount),
      treasuryBalance: ethers.formatEther(stats.treasuryBalance),
    },
    capabilities: caps,
    payeeBalance: ethers.formatEther(payeeBalance),
    log: state.log.slice(-40),
  }
}

function labelForAddress(address) {
  for (const [key, cfg] of Object.entries(ACCOUNTS)) {
    if (state.addresses[key] && state.addresses[key].toLowerCase() === address.toLowerCase()) {
      return cfg.label
    }
  }
  return address
}

// ---------------------------------------------------------------------------
// HTTP server
// ---------------------------------------------------------------------------

function json(res, code, body) {
  const payload = JSON.stringify(body)
  res.writeHead(code, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'access-control-allow-origin': '*',
    'access-control-allow-headers': 'content-type',
    'access-control-allow-methods': 'GET,POST,OPTIONS',
  })
  res.end(payload)
}

async function readBody(req) {
  const chunks = []
  for await (const chunk of req) chunks.push(chunk)
  if (!chunks.length) return {}
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } catch {
    return {}
  }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`)

  if (req.method === 'OPTIONS') return json(res, 204, {})

  if (url.pathname === '/') {
    const html = fs.readFileSync(UI_FILE, 'utf8')
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' })
    return res.end(html)
  }

  if (url.pathname === '/api/state') {
    try {
      return json(res, 200, await readState())
    } catch (err) {
      return json(res, 500, { error: err.message })
    }
  }

  if (url.pathname === '/api/reset' && req.method === 'POST') {
    try {
      const s = await resetChain()
      return json(res, 200, { ok: true, state: s })
    } catch (err) {
      return json(res, 500, { ok: false, error: err.message })
    }
  }

  // Static assets for the UI: the self-hosted webfonts (src/fonts.css and
  // src/fonts/*.woff2) are referenced by agent-team-vault.html. Nothing here
  // touches the contract logic or the action API.
  if (req.method === 'GET' && url.pathname.startsWith('/src/')) {
    const rel = decodeURIComponent(url.pathname.replace(/^\/+/, ''))
    const root = path.resolve(ROOT)
    const file = path.resolve(root, rel)
    if (file !== root && !file.startsWith(root + path.sep)) return json(res, 403, { error: 'forbidden' })
    const types = {
      '.css': 'text/css; charset=utf-8',
      '.woff2': 'font/woff2',
      '.woff': 'font/woff',
      '.svg': 'image/svg+xml',
      '.png': 'image/png',
      '.json': 'application/json; charset=utf-8',
    }
    const type = types[path.extname(file).toLowerCase()]
    if (!type) return json(res, 404, { error: 'not found' })
    try {
      const body = fs.readFileSync(file)
      res.writeHead(200, { 'content-type': type, 'cache-control': 'no-store' })
      return res.end(body)
    } catch {
      return json(res, 404, { error: 'not found' })
    }
  }

  if (url.pathname === '/api/act' && req.method === 'POST') {
    const body = await readBody(req)
    const action = body.action
    if (!ACTIONS[action]) return json(res, 400, { error: `unknown action: ${action}` })
    try {
      const result = await ACTIONS[action]()
      log(`${action}: tx ${result.txHash} (block ${result.blockNumber})`, 'tx')
      return json(res, 200, { ok: true, action, ...result })
    } catch (err) {
      const reason = extractRevertReason(err)
      log(`${action}: REVERTED — ${reason}`, 'revert')
      return json(res, 200, { ok: false, action, error: reason, raw: err.shortMessage || err.message })
    }
  }

  return json(res, 404, { error: 'not found' })
})

function extractRevertReason(err) {
  const candidates = [
    err?.reason,
    err?.info?.error?.message,
    err?.error?.message,
    err?.shortMessage,
    err?.message,
  ].filter(Boolean)
  for (const c of candidates) {
    const m = String(c).match(/([A-Z_]+:[^"'\n]*)/)
    if (m) return m[1]
    const m2 = String(c).match(/reverted with reason string ['"]([^'"]+)['"]/)
    if (m2) return m2[1]
  }
  return (err?.shortMessage || err?.message || 'unknown revert').toString()
}

// ---------------------------------------------------------------------------
// Boot
// ---------------------------------------------------------------------------

async function main() {
  state.node = await startNode()
  state.provider = await connectProvider()
  await deployAndSeed()

  server.listen(PORT, '127.0.0.1', () => {
    log(`Team Vault UI served at http://127.0.0.1:${PORT}/`)
    log('press Ctrl-C to stop')
  })
}

async function shutdown() {
  log('shutting down')
  try { server.close() } catch {}
  try { state.node?.kill('SIGTERM') } catch {}
  process.exit(0)
}

process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)

main().catch((err) => {
  console.error('[intentra-demo] fatal:', err)
  process.exit(1)
})
