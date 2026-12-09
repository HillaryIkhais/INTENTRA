require("dotenv").config({ quiet: true });

/**
 * Verify an already-deployed contract. NEVER deploy.
 * Sourcify API v2 + Etherscan V2 checks (BscScan on chain 56).
 */
const fs = require("fs");
const path = require("path");
const { ethers } = require("ethers"); // used only for validation in callers if needed

const CONTRACT_ID = "contracts/IntentraAuthority.sol:IntentraAuthority";
const DEFAULT_AGENT_ID = "0x60b9262456de011f7d15a54cdd8c48baaa8b022f";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function findBuildInfo(contractId) {
  const [sourcePath] = contractId.split(":");
  const contractName = contractId.slice(sourcePath.length + 1);
  const dir = path.join(process.cwd(), "artifacts", "build-info");
  const files = fs.readdirSync(dir).filter((f) => f.endsWith(".json"))
    .map((f) => path.join(dir, f)).sort((a,b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs);
  for (const file of files) {
    const build = JSON.parse(fs.readFileSync(file, "utf8"));
    if (build.input?.sources?.[sourcePath] && build.output?.contracts?.[sourcePath]?.[contractName]) return build;
  }
  throw new Error(`Exact Hardhat build-info not found for ${contractId}; compile first.`);
}

async function fetchJson(url, options = {}) {
  const r = await fetch(url, { ...options, headers: { "User-Agent": "intentra-verify/0.1", ...(options.headers || {}) } });
  const text = await r.text(); let body; try { body=JSON.parse(text); } catch { throw new Error(`Non-JSON HTTP ${r.status}`); }
  return { http:r.status, ok:r.ok, body };
}

async function sourcifyMatch(address) {
  const r=await fetchJson(`https://sourcify.dev/server/v2/contract/56/${address}`);
  return r.http===200 && ["match","exact_match"].includes(r.body?.match) ? r.body : null;
}

async function checkBscScanSource(address) {
  const apiKey=process.env.BSCSCAN_API_KEY || process.env.ETHERSCAN_API_KEY || "";
  if(!apiKey) return { ok:false, reason:"BSCSCAN_API_KEY unset" };
  const query=async(action,extra={})=>{
    const u=new URL("https://api.etherscan.io/v2/api");
    u.searchParams.set("chainid","56");u.searchParams.set("module","contract");u.searchParams.set("action",action);u.searchParams.set("apikey",apiKey);u.searchParams.set("address",address);for(const[k,v]of Object.entries(extra))u.searchParams.set(k,v);
    return queryUrl(u);
  };
  const queryUrl=async(u)=>{ const r=await fetch(u,{headers:{"User-Agent":"intentra-verify/0.1"}});const body=await r.json().catch(()=>null);return {http:r.status,...body}; };
  const source=await query("getsourcecode");
  if(source.status==="1"&&Array.isArray(source.result)&&source.result[0]?.SourceCode&&source.result[0].SourceCode!=="0x") {
    const r=source.result[0];return { ok:true, reason:"getsourcecode returned verified source", contractName:r.ContractName,compilerVersion:r.CompilerVersion,optimizationUsed:r.OptimizationUsed,runs:r.Runs,evmVersion:r.EVMVersion,constructorArguments:r.ConstructorArguments };
  }
  return { ok:false, reason:source.result || source.message || "BscScan getsourcecode not verified" };
}

async function checkExternalVerification(external) {
  if(!external?.verificationId||!external?.statusUrl) return checkBscScanSource(arguments[1]);
  // Sourcify supplies an Etherscan-V2 checkverifystatus URL; append key only
  // inside the request and never print it.
  try {
    const u=new URL(external.statusUrl);if(process.env.BSCSCAN_API_KEY||process.env.ETHERSCAN_API_KEY)u.searchParams.set("apikey",process.env.BSCSCAN_API_KEY||process.env.ETHERSCAN_API_KEY);
    const r=await fetch(u,{headers:{"User-Agent":"intentra-verify/0.1"}});const body=await r.json().catch(()=>null);if(body?.status==="1"&&String(body.result).includes("Pass"))return{ok:true,reason:body.result};
  }catch{ /* fall back to direct BscScan check */ }
  return null;
}

async function verifyDeployedContract(address, constructorArguments = [DEFAULT_AGENT_ID], opts = {}) {
  const contractId=opts.contractId||CONTRACT_ID;const chainId="56";const creationTransactionHash=opts.creationTransactionHash||process.env.DEPLOYMENT_TX_HASH||undefined;
  // Constructor args are validated by Etherscan/BscScan for Etherscan checks;
  // Sourcify v2 infers constructor data from creationTransactionHash.
  void constructorArguments;
  let verified=await sourcifyMatch(address);
  let external=null;
  if(!verified){
    const build=findBuildInfo(contractId);
    const payload={stdJsonInput:build.input,compilerVersion:build.solcLongVersion||build.solcVersion,contractIdentifier:contractId};if(creationTransactionHash)payload.creationTransactionHash=creationTransactionHash;
    const submitted=await fetchJson(`https://sourcify.dev/server/v2/verify/${chainId}/${address}`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});if(!submitted.ok)throw new Error(`Sourcify verification rejected HTTP ${submitted.http}`);const verificationId=submitted.body?.verificationId;if(!verificationId)throw new Error("Sourcify returned no verificationId");
    for(let attempt=0;attempt<20;attempt++){await sleep(3000);const status=await fetchJson(`https://sourcify.dev/server/v2/verify/${verificationId}`);const b=status.body;if(b?.isJobCompleted){if(!["match","exact_match"].includes(b.contract?.match))throw new Error(`Sourcify verification failed: ${b.error?.message||b.error?.customCode||'no match'}`);verified=b.contract;external=b.externalVerifications?.etherscan||null;break;}}if(!verified)throw new Error("Sourcify verification still pending");
  }
  let bscscan=await checkExternalVerification(external,address);if(!bscscan?.ok)bscscan=await checkBscScanSource(address);if(!bscscan?.ok)throw new Error(`BscScan source verification not confirmed: ${bscscan?.reason||'unknown'}`);
  const sourcifyUrl=`https://repo.sourcify.dev/${chainId}/${address}`;const bscscanUrl=`https://bscscan.com/address/${address}#code`;
  return { ok:true,address,chainId,contractName:contractId.split(":").pop(),compilerType:"Hardhat + Sourcify v2",sourcifyMatch:verified.match||verified.runtimeMatch||"exact_match",creationMatch:verified.creationMatch??null,runtimeMatch:verified.runtimeMatch??null,bscscan,bscscanUrl,sourcifyUrl };
}

async function main(){const address=process.argv[2];if(!address)throw new Error("Usage: node scripts/verify-existing.js <address> [constructorArg]");const constructorArg=process.argv[3]||DEFAULT_AGENT_ID;const result=await verifyDeployedContract(address,[constructorArg],{creationTransactionHash:process.env.DEPLOYMENT_TX_HASH});console.log(JSON.stringify(result,null,2));}
if(require.main===module){main().catch(e=>{console.error(e.message||e);process.exit(1)});}
module.exports={verifyDeployedContract};
