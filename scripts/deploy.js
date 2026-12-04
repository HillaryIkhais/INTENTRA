const { ethers } = require("hardhat");

async function main() {
  const [deployer] = await ethers.getSigners();
  console.log("Deploying with account:", deployer.address);

  // Deploy IntentraAuthority with the Agent ID ERC-721 contract address.
  // Replace with the official Agent ID NFT contract on BNB Chain testnet/mainnet.
  // See: https://github.com/binance-agent-id for the deployed Agent ID contract address.
  const agentIdNFT = process.env.AGENT_ID_NFT || "0x0000000000000000000000000000000000000000";
  if (agentIdNFT === "0x0000000000000000000000000000000000000000") {
    console.warn("WARNING: AGENT_ID_NFT not set. Using zero address — Agent ID verification will be disabled.");
    console.warn("Set AGENT_ID_NFT env var to the official Agent ID ERC-721 contract address before mainnet deployment.");
  }

  const IntentraAuthority = await ethers.getContractFactory("IntentraAuthority");
  const intentra = await IntentraAuthority.deploy(agentIdNFT);
  await intentra.waitForDeployment();

  const address = await intentra.getAddress();
  console.log("IntentraAuthority deployed to:", address);
  console.log("Agent ID NFT contract:", agentIdNFT);

  // Verify on BscScan (requires API key)
  // await hre.run("verify:verify", { address, constructorArguments: [agentIdNFT] });
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
