const { ethers } = require("hardhat");

async function main() {
  const [deployer] = await ethers.getSigners();
  console.log("Deploying with account:", deployer.address);

  // Deploy IntentraAuthority with the official Agent ID ERC-721 contract on BNB Chain.
  // Official Agent ID NFT: 0x60b9262456de011f7d15a54cdd8c48baaa8b022f
  const agentIdNFT = process.env.AGENT_ID_NFT || "0x60b9262456de011f7d15a54cdd8c48baaa8b022f";

  const IntentraAuthority = await ethers.getContractFactory("IntentraAuthority");
  const intentra = await IntentraAuthority.deploy(agentIdNFT);
  await intentra.waitForDeployment();

  const address = await intentra.getAddress();
  console.log("IntentraAuthority deployed to:", address);
  console.log("Agent ID NFT contract:", agentIdNFT);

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
