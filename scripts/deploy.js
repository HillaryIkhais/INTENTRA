const hre = require("hardhat");
const { ethers } = hre;
const { verifyDeployedContract } = require("./verify-existing");

const DEFAULT_AGENT_ID_NFT = "0x60b9262456de011f7d15a54cdd8c48baaa8b022f";

async function main() {
  const [deployer] = await ethers.getSigners();
  if (!deployer) throw new Error("No deployer key configured in the local environment.");
  if (!deployer.address) throw new Error("Deployer address unavailable.");

  console.log("Deploying with account:", deployer.address);

  const network = await ethers.provider.getNetwork();
  if (network.chainId !== 56n) {
    throw new Error(
      `Expected BNB Smart Chain mainnet (chainId 56), got chainId ${network.chainId}. ` +
      "Use hardhat networks.bscMainnet."
    );
  }
  console.log("Chain ID:", network.chainId.toString());
  console.log("Network: BNB Smart Chain mainnet (chainId 56)");

  const agentIdNFT = process.env.AGENT_ID_NFT || DEFAULT_AGENT_ID_NFT;
  if (!ethers.isAddress(agentIdNFT)) throw new Error("AGENT_ID_NFT is not a valid address");
  if (agentIdNFT.toLowerCase() !== DEFAULT_AGENT_ID_NFT.toLowerCase()) {
    throw new Error(`Refusing unexpected Agent ID NFT ${agentIdNFT}; expected ${DEFAULT_AGENT_ID_NFT}`);
  }
  console.log("Agent ID NFT contract:", agentIdNFT);

  const IntentraAuthority = await ethers.getContractFactory("IntentraAuthority");

  // Actual contract-creation transaction (Ethers v6 returns a Promise).
  const created = await IntentraAuthority.getDeployTransaction(agentIdNFT);
  const deployTx = {
    ...created,
    from: deployer.address,
    value: 0n,
  };
  delete deployTx.to; // contract creation

  const gasEstimate = await ethers.provider.estimateGas(deployTx);
  const feeData = await ethers.provider.getFeeData();
  const gasPriceForEstimate =
    feeData.maxFeePerGas ?? feeData.gasPrice ?? feeData.maxPriorityFeePerGas ?? 0n;
  const estimatedCost = gasEstimate * gasPriceForEstimate;
  const balance = await ethers.provider.getBalance(deployer.address);

  console.log("Estimated deployment gas:", gasEstimate.toString());
  console.log("Conservative gas price for funding estimate:", ethers.formatUnits(gasPriceForEstimate, "gwei"), "gwei");
  if (feeData.maxFeePerGas != null) {
    console.log("maxFeePerGas:", ethers.formatUnits(feeData.maxFeePerGas, "gwei"), "gwei");
  }
  if (feeData.maxPriorityFeePerGas != null) {
    console.log("maxPriorityFeePerGas:", ethers.formatUnits(feeData.maxPriorityFeePerGas, "gwei"), "gwei");
  }
  if (feeData.gasPrice != null) console.log("gasPrice:", ethers.formatUnits(feeData.gasPrice, "gwei"), "gwei");
  console.log("Expected deployment fee (conservative estimate):", ethers.formatUnits(estimatedCost, "ether"), "BNB");
  console.log("Deployer balance:", ethers.formatUnits(balance, "ether"), "BNB");

  if (balance < estimatedCost) {
    const shortfall = estimatedCost - balance;
    console.error("Insufficient balance for direct deployment; a paymaster must explicitly sponsor it.");
    console.error("Required (estimate):", ethers.formatUnits(estimatedCost, "ether"), "BNB");
    console.error("Available:", ethers.formatUnits(balance, "ether"), "BNB");
    console.error("Shortfall:", ethers.formatUnits(shortfall, "ether"), "BNB");
    console.error("Wallet that needs funding:", deployer.address);
    process.exit(1);
  }

  if (!process.env.BSCSCAN_API_KEY) {
    throw new Error("BSCSCAN_API_KEY is required; refusing an unverifiable mainnet deployment.");
  }

  const intentra = await IntentraAuthority.deploy(agentIdNFT);
  const deploymentTx = intentra.deploymentTransaction();
  if (!deploymentTx) throw new Error("No deployment transaction returned.");
  console.log("Deployment transaction:", deploymentTx.hash);

  await intentra.waitForDeployment();
  const receipt = await deploymentTx.wait(1);
  if (!receipt) throw new Error("Deployment receipt not available.");
  if (receipt.status !== 1) throw new Error("Deployment transaction reverted.");

  const address = await intentra.getAddress();
  const bytecode = await ethers.provider.getCode(address);
  if (!bytecode || bytecode === "0x") throw new Error("No bytecode at returned contract address.");

  const verification = await verifyDeployedContract(address, [agentIdNFT], {
    creationTransactionHash: receipt.hash || deploymentTx.hash,
  });
  console.log("BscScan + Sourcify verification result:", JSON.stringify(verification, null, 2));
  console.log("IntentraAuthority deployed to:", address);
  console.log("Owner / deployer:", deployer.address);
  console.log("Agent ID NFT contract:", agentIdNFT);
  console.log("Deployment block:", receipt.blockNumber);
  console.log("Deployment transaction hash:", receipt.hash || deploymentTx.hash);
  console.log("BscScan URL:", `https://bscscan.com/address/${address}#code`);
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
