/**
 * Read-only BNB EOA Paymaster preflight for INTENTRA contract creation.
 * It never signs or broadcasts. `pm_isSponsorable` is a provider query;
 * Sponsorable must be EXPLICITLY true before any separate deployment attempt.
 */
require("dotenv").config({ quiet: true });

const hre = require("hardhat");
const { ethers } = hre;

const DEFAULT_AGENT_ID_NFT = "0x60b9262456de011f7d15a54cdd8c48baaa8b022f";
const DEFAULT_PAYMASTER_URL = "https://bsc-megafuel.nodereal.io/";
const PROVIDER_NAME = process.env.PAYMASTER_PROVIDER || "NodeReal MegaFuel";
const PAYMASTER_RPC_URL = process.env.PAYMASTER_RPC_URL || process.env.MEGAFUEL_RPC_URL || DEFAULT_PAYMASTER_URL;

function hexQty(n) { return "0x" + BigInt(n).toString(16); }

async function rpc(url, method, params, timeoutMs = 20_000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const r = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "User-Agent": "intentra-paymaster-preflight/0.1" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
      signal: controller.signal,
    });
    const body = await r.json().catch(() => null);
    if (!r.ok) throw new Error(`HTTP ${r.status} from paymaster`);
    if (body?.error) throw new Error(body.error.message || JSON.stringify(body.error));
    if (!body || !("result" in body)) throw new Error("Malformed paymaster JSON-RPC response");
    return body.result;
  } finally { clearTimeout(timer); }
}

function safeEndpoint(url) {
  try {
    const u = new URL(url);
    // Do not print embedded API keys in hosted-paymaster URLs.
    u.username = ""; u.password = ""; u.search = ""; u.hash = "";
    const segments = u.pathname.split("/").filter(Boolean);
    if (segments.length && segments[segments.length - 1].length >= 16) segments[segments.length - 1] = "[redacted]";
    u.pathname = "/" + segments.join("/");
    return u.toString();
  } catch { return "[invalid paymaster URL]"; }
}

async function discoverDeployer() {
  if (process.env.DEPLOYER_ADDRESS) {
    if (!ethers.isAddress(process.env.DEPLOYER_ADDRESS)) throw new Error("DEPLOYER_ADDRESS invalid");
    return ethers.getAddress(process.env.DEPLOYER_ADDRESS);
  }
  if (process.env.PRIVATE_KEY) return new ethers.Wallet(process.env.PRIVATE_KEY).address;
  const [signer] = await ethers.getSigners();
  if (signer?.address) return signer.address;
  throw new Error("Set DEPLOYER_ADDRESS or an existing local PRIVATE_KEY / Hardhat signer. No key will be printed.");
}

async function main() {
  const provider = ethers.provider;
  const network = await provider.getNetwork();
  if (network.chainId !== 56n) throw new Error(`Expected chain ID 56, got ${network.chainId}`);

  const from = await discoverDeployer();
  const agentIdNFT = process.env.AGENT_ID_NFT || DEFAULT_AGENT_ID_NFT;
  if (!ethers.isAddress(agentIdNFT)) throw new Error("AGENT_ID_NFT invalid");
  if (agentIdNFT.toLowerCase() !== DEFAULT_AGENT_ID_NFT.toLowerCase()) {
    throw new Error(`Unexpected Agent ID NFT; expected ${DEFAULT_AGENT_ID_NFT}`);
  }

  const IntentraAuthority = await ethers.getContractFactory("IntentraAuthority");
  const created = await IntentraAuthority.getDeployTransaction(agentIdNFT);
  const creationData = created.data || created.bytecode || "0x";
  if (creationData === "0x") throw new Error("No contract-creation bytecode generated");

  const creationTx = { from, value: 0n, data: creationData };
  let gasEstimate;
  let gasEstimateError = null;
  try { gasEstimate = await provider.estimateGas(creationTx); }
  catch (err) { gasEstimateError = err.shortMessage || err.message; }

  if (gasEstimate == null) {
    // BNB paymaster can only check sponsorship against a concrete gas limit;
    // it cannot be obtained from mainnet because contract creation has no
    // recipient yet. Preserve caller-supplied estimate rather than inventing.
    if (process.env.PAYMASTER_GAS_ESTIMATE) gasEstimate = BigInt(process.env.PAYMASTER_GAS_ESTIMATE);
    else throw new Error(`Unable to estimate contract-creation gas on BNB mainnet: ${gasEstimateError}`);
  }

  const feeData = await provider.getFeeData();
  const perGas = feeData.maxFeePerGas ?? feeData.gasPrice ?? feeData.maxPriorityFeePerGas ?? 0n;
  const estimatedCost = gasEstimate * perGas;
  const balance = await provider.getBalance(from);
  const shortfall = balance < estimatedCost ? estimatedCost - balance : 0n;

  // BNB Paymaster API: `to` absent/null + `value=0x0` + contract-creation
  // bytecode. `gas` hex. Sender is the intended final owner, not sponsor.
  const sponsorshipQuery = [{
    from,
    to: null,
    value: "0x0",
    data: creationData,
    gas: hexQty(gasEstimate),
  }];

  let sponsorshipResult = null;
  let sponsorshipError = null;
  try { sponsorshipResult = await rpc(PAYMASTER_RPC_URL, "pm_isSponsorable", sponsorshipQuery); }
  catch (err) { sponsorshipError = err.name === "AbortError" ? "paymaster query timed out" : err.message; }

  const sponsorable =
    sponsorshipResult?.Sponsorable === true || sponsorshipResult?.sponsorable === true;
  const sponsorPolicy =
    sponsorshipResult?.SponsorPolicy ||
    sponsorshipResult?.sponsorName ||
    sponsorshipResult?.sponsorPolicy ||
    null;
  const sponsorName = sponsorshipResult?.sponsorName || sponsorshipResult?.SponsorPolicy || null;

  console.log("\n=== INTENTRA BNB EOA PAYMASTER PREFLIGHT (READ ONLY) ===");
  console.log("Provider tested:", PROVIDER_NAME);
  console.log("Paymaster endpoint:", safeEndpoint(PAYMASTER_RPC_URL));
  console.log("Chain ID:", network.chainId.toString());
  console.log("Sender / final owner / msg.sender:", from);
  console.log("Contract creation `to`:", null);
  console.log("Value (BNB wei):", "0");
  console.log("Official Agent ID NFT constructor arg:", agentIdNFT);
  console.log("Creation bytecode length (bytes):", (creationData.length - 2) / 2);
  console.log("Estimated gas limit:", gasEstimate.toString());
  if (gasEstimateError) console.log("Local gas-estimate note:", gasEstimateError);
  console.log("Conservative direct-funding estimate (BNB):", ethers.formatUnits(estimatedCost, "ether"));
  console.log("Gas price basis (gwei):", ethers.formatUnits(perGas, "gwei"));
  console.log("Deployer available balance (BNB):", ethers.formatUnits(balance, "ether"));
  console.log("Exact direct-deployment shortfall at current conservative fee data (BNB):", ethers.formatUnits(shortfall, "ether"));
  console.log("Wallet needing funding if no sponsor:", from);
  console.log("pm_isSponsorable called:", true);
  console.log("pm_isSponsorable raw result:", sponsorshipResult ? JSON.stringify(sponsorshipResult, null, 2) : null);
  console.log("Sponsorship query returned `Sponsorable/sponsorable: true`:", sponsorable);
  if (sponsorPolicy) console.log("Sponsor policy:", sponsorPolicy);
  if (sponsorName) console.log("Sponsor name:", sponsorName);
  if (sponsorshipError) console.log("Paymaster access unavailable/error:", sponsorshipError);

  if (!sponsorable) {
    console.log("\nSTOP: no explicit paymaster sponsorship approval. No transaction was signed or sent.");
    process.exitCode = 2;
    return;
  }
  console.log("\nSponsorable explicitly true. PREFLIGHT ONLY: no transaction was signed or sent.");
  console.log("Separate sponsored-deployment approval + verification configuration still required.");
}

main().catch((err) => { console.error(err.message || err); process.exit(1); });
