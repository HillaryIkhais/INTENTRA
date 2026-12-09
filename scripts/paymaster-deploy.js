/** BNB Chain EOA Paymaster contract-creation deployment. NOT run by preflight. */
const hre = require("hardhat");
const { ethers } = hre;
const { verifyDeployedContract } = require("./verify-existing");

const DEFAULT_AGENT_ID_NFT = "0x60b9262456de011f7d15a54cdd8c48baaa8b022f";
const PAYMASTER_RPC_URL = process.env.PAYMASTER_RPC_URL || process.env.MEGAFUEL_RPC_URL || "https://bsc-megafuel.nodereal.io/";
const REQUIRED_APPROVAL = "I_APPROVE_SPONSORED_MAINNET_DEPLOYMENT";
const hexQty = (n) => "0x" + BigInt(n).toString(16);

async function rpc(method, params, timeoutMs = 120_000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const r = await fetch(PAYMASTER_RPC_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", "User-Agent": "intentra-paymaster-deploy/0.1" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
      signal: controller.signal,
    });
    const body = await r.json().catch(() => null);
    if (!r.ok) throw new Error(`Paymaster HTTP ${r.status}`);
    if (body?.error) throw new Error(body.error.message || JSON.stringify(body.error));
    if (!body || !("result" in body)) throw new Error("Malformed paymaster JSON-RPC response");
    return body.result;
  } finally { clearTimeout(timer); }
}

async function main() {
  if (process.env.PAYMASTER_DEPLOY_APPROVED !== REQUIRED_APPROVAL) {
    throw new Error(`Refusing sponsored mainnet deployment. Set PAYMASTER_DEPLOY_APPROVED=${REQUIRED_APPROVAL} only after explicit wallet/recipient/asset/amount/purpose approval.`);
  }
  if (!process.env.BSCSCAN_API_KEY) throw new Error("BSCSCAN_API_KEY required for mandatory source verification.");
  if (!process.env.PRIVATE_KEY) throw new Error("PRIVATE_KEY must already exist in local environment; it will not be printed.");

  const provider = ethers.provider;
  const network = await provider.getNetwork();
  if (network.chainId !== 56n) throw new Error(`Expected BNB chain ID 56n, got ${network.chainId}`);

  const wallet = new ethers.Wallet(process.env.PRIVATE_KEY, provider);
  const from = wallet.address;
  if (process.env.DEPLOYER_ADDRESS && ethers.getAddress(process.env.DEPLOYER_ADDRESS) !== from) {
    throw new Error("DEPLOYER_ADDRESS does not match local PRIVATE_KEY address.");
  }
  // Constructor owner == msg.sender. No sponsor wallet may deploy for us.
  const intendedOwner = process.env.INTENTRA_OWNER || from;
  if (ethers.getAddress(intendedOwner) !== from) throw new Error("INTENTRA_OWNER must equal local deployer address.");

  const agentIdNFT = process.env.AGENT_ID_NFT || DEFAULT_AGENT_ID_NFT;
  if (!ethers.isAddress(agentIdNFT)) throw new Error("AGENT_ID_NFT invalid");
  if (agentIdNFT.toLowerCase() !== DEFAULT_AGENT_ID_NFT.toLowerCase()) {
    throw new Error(`Unexpected Agent ID NFT; expected ${DEFAULT_AGENT_ID_NFT}`);
  }

  const IntentraAuthority = await ethers.getContractFactory("IntentraAuthority", wallet);
  const created = await IntentraAuthority.getDeployTransaction(agentIdNFT);
  const creationData = created.data || created.bytecode || "0x";
  if (creationData === "0x") throw new Error("No contract-creation bytecode");

  const gasEstimate = await provider.estimateGas({ from, value: 0n, data: creationData });
  const query = [{ from, to: null, value: "0x0", data: creationData, gas: hexQty(gasEstimate) }];
  const sponsorship = await rpc("pm_isSponsorable", query, 20_000);
  const sponsorable = sponsorship?.Sponsorable === true || sponsorship?.sponsorable === true;
  if (!sponsorable) throw new Error("Paymaster pm_isSponsorable did not explicitly return true; nothing signed or sent.");
  const sponsorName = sponsorship?.SponsorPolicy || sponsorship?.sponsorName || "unspecified provider policy";

  let nonceRaw;
  try { nonceRaw = await rpc("eth_getTransactionCount", [from, "pending"], 10_000); }
  catch { nonceRaw = await provider.getTransactionCount(from, "pending"); }
  const nonce = Number(BigInt(nonceRaw));
  if (!Number.isSafeInteger(nonce) || nonce < 0) throw new Error("Invalid nonce returned.");

  // Legacy zero-gas-price transaction required by BEP322 EOA Paymaster.
  // Contract creation means `to` is absent. Only a signed raw tx is sent;
  // PRIVATE_KEY itself never leaves this local process.
  const unsigned = {
    type: 0,
    chainId: 56,
    nonce,
    gasLimit: gasEstimate,
    gasPrice: 0n,
    value: 0n,
    data: creationData,
  };
  const rawTransaction = await wallet.signTransaction(unsigned);
  const txHash = await rpc("eth_sendRawTransaction", [rawTransaction], 120_000);
  if (typeof txHash !== "string" || !/^0x[0-9a-fA-F]{64}$/.test(txHash)) throw new Error("Paymaster returned invalid transaction hash.");
  console.log("Paymaster accepted deployment transaction:", txHash);

  const receipt = await provider.waitForTransaction(txHash, 1, 180_000);
  if (!receipt) throw new Error("Deployment receipt not available; check transaction before ANY retry.");
  if (receipt.status !== 1) throw new Error("Deployment transaction reverted; check transaction before ANY retry.");

  const address = receipt.contractAddress || ethers.getCreateAddress({ from, nonce });
  if (!address) throw new Error("No contract address from receipt.");
  const bytecode = await provider.getCode(address);
  if (!bytecode || bytecode === "0x") throw new Error("No bytecode at returned contract address.");

  const deployed = new ethers.Contract(address, ["function owner() view returns (address)"], provider);
  const ownerOnchain = await deployed.owner();
  if (ownerOnchain.toLowerCase() !== from.toLowerCase()) throw new Error("Onchain owner != intended deployer; do not proceed.");

  await verifyDeployedContract(address, [agentIdNFT], { creationTransactionHash: txHash });
  console.log(JSON.stringify({
    contractAddress: address,
    bscscanUrl: `https://bscscan.com/address/${address}#code`,
    transactionHash: txHash,
    transactionUrl: `https://bscscan.com/tx/${txHash}`,
    verificationStatus: "hardhat verify:verify completed; confirm BscScan displays verified source",
    verificationLink: `https://bscscan.com/address/${address}#code`,
    deployerOwner: from,
    officialAgentIdNFT: agentIdNFT,
    gasSponsor: sponsorName,
    paymasterRpc: "used; URL and credentials intentionally not printed",
    gasPaidByProjectOwner: false,
  }, null, 2));
}

main().then(() => process.exit(0)).catch((err) => { console.error(err.message || err); process.exit(1); });
