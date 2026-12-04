const { ethers } = require("hardhat");

async function main() {
  const [deployer] = await ethers.getSigners();
  console.log("Deploying with account:", deployer.address);

  // Deploy IntentraAuthority with a mock Agent ID NFT address
  // In production, this should be the actual Agent ID ERC-721 on BSC
  const agentIdNFT = "0x0000000000000000000000000000000000000000"; // mock
  const IntentraAuthority = await ethers.getContractFactory("IntentraAuthority");
  const intentra = await IntentraAuthority.deploy(agentIdNFT);
  await intentra.waitForDeployment();

  const address = await intentra.getAddress();
  console.log("IntentraAuthority deployed to:", address);

  // Verify on BscScan (requires API key)
  // await hre.run("verify:verify", { address, constructorArguments: [agentIdNFT] });
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
