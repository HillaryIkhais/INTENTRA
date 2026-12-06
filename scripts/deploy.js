const hre = require("hardhat");
const { ethers } = hre;

async function main() {
  const [deployer] = await ethers.getSigners();
  console.log("Deploying with account:", deployer.address);

  // Check network is BNB Smart Chain mainnet (chainId 56)
  const network = await ethers.provider.getNetwork();
  if (network.chainId !== 56) {
    throw new Error(
      `Expected BNB Smart Chain mainnet (chainId 56), got chainId ${network.chainId}. ` +
      "Set PHOENIX_ENV or configure hardhat networks.bscMainnet."
    );
  }
  console.log("Network: BNB Smart Chain mainnet (chainId 56)");

  const agentIdNFT = process.env.AGENT_ID_NFT || "0x60b9262456de011f7d15a54cdd8c48baaa8b022f";
  console.log("Agent ID NFT contract:", agentIdNFT);

  const IntentraAuthority = await ethers.getContractFactory("IntentraAuthority");

  // Estimate deployment gas before broadcasting
  const deployTx = IntentraAuthority.getDeployTransaction(agentIdNFT);
  const gasEstimate = await ethers.provider.estimateGas(deployTx);
  const gasPrice = await ethers.provider.getGasPrice();
  const estimatedCost = gasEstimate * gasPrice;
  const balance = await ethers.provider.getBalance(deployer.address);

  console.log("Estimated deployment gas:", gasEstimate.toString());
  console.log("Current gas price:", ethers.formatUnits(gasPrice, "gwei"), "gwei");
  console.log("Estimated deployment cost:", ethers.formatUnits(estimatedCost, "ether"), "BNB");
  console.log("Deployer balance:", ethers.formatUnits(balance, "ether"), "BNB");

  if (balance < estimatedCost) {
    const shortfall = estimatedCost - balance;
    console.error("Insufficient balance for deployment.");
    console.error("Required:", ethers.formatUnits(estimatedCost, "ether"), "BNB");
    console.error("Available:", ethers.formatUnits(balance, "ether"), "BNB");
    console.error("Shortfall:", ethers.formatUnits(shortfall, "ether"), "BNB");
    console.error("Please fund the deployer wallet and try again.");
    process.exit(1);
  }

  const intentra = await IntentraAuthority.deploy(agentIdNFT);
  await intentra.waitForDeployment();

  const address = await intentra.getAddress();
  console.log("IntentraAuthority deployed to:", address);
  console.log("Agent ID NFT contract:", agentIdNFT);
  console.log("Deployment transaction:", intentra.deploymentTransaction().hash);

  // Verify on BscScan (requires BSCSCAN_API_KEY env var)
  if (process.env.BSCSCAN_API_KEY) {
    try {
      await hre.run("verify:verify", {
        address: address,
        constructorArguments: [agentIdNFT],
      });
      console.log("Verified on BscScan");
    } catch (err) {
      console.warn("BscScan verification failed:", err.message);
    }
  } else {
    console.warn("Skipping BscScan verification — set BSCSCAN_API_KEY to verify");
  }
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
