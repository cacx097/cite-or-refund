// Cite or Refund — Ethereum Sepolia side (Arkhai Alkahest contracts).
// Testnet only. Keys come from CITE_KEYS (JSON file outside the repo).
//
//   node scripts/sepolia.mjs escrow  "<brief>" <amountEth> <expiryMinutes>   (buyer)
//   node scripts/sepolia.mjs fulfill <escrowUid> <report.json>                (seller: report + request arbitration)
//   node scripts/sepolia.mjs arbitrate <escrowUid> <fulfillmentUid> <true|false> <genlayerRef>  (called by relay.mjs)
//   node scripts/sepolia.mjs collect <escrowUid> <fulfillmentUid>             (seller)
//   node scripts/sepolia.mjs reclaim <escrowUid>                              (buyer, after expiry)
//   node scripts/sepolia.mjs show <uid>                                       (read any attestation)
import fs from "node:fs";
import path from "node:path";
import { createPublicClient, createWalletClient, http, parseEther, formatEther,
  encodeAbiParameters, parseAbiParameters, decodeAbiParameters, parseAbi, decodeEventLog } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { sepolia } from "viem/chains";

// Official Alkahest Sepolia deployment (docs/skills/alkahest-developer/references/contracts.md)
export const ADDR = {
  eas: "0xC2679fBD37d54388Ce493F1DB75320D236e1815e",
  escrow: "0x797a737deFB8cAE0a30324ecFa52eaab9c0A5fD6",          // NativeTokenEscrowObligation
  stringObligation: "0x66c3f78258823B9B899aB14B11e1DCf978c060D7",
  oracleArbiter: "0x61dC9c2D757A1C9D0d38A281288d9ef918e77Baa",  // TrustedOracleArbiter
};
const RPC = process.env.SEPOLIA_RPC || "https://ethereum-sepolia-rpc.publicnode.com";
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "..");

const ABI = parseAbi([
  "function doObligation((address arbiter, bytes demand, uint256 amount) data, uint64 expirationTime) payable returns (bytes32)",
  "function collect(bytes32 _escrow, bytes32 _fulfillment) returns (bool)",
  "function reclaim(bytes32 uid) returns (bool)",
  "function doObligation((string item, bytes32 schema) data, bytes32 refUID) returns (bytes32)",
  "function requestArbitration(bytes32 fulfillmentUid, address oracle, bytes demand)",
  "function arbitrate(bytes32 fulfillmentUid, bytes demand, bool decision)",
  "event Attested(address indexed recipient, address indexed attester, bytes32 uid, bytes32 indexed schemaUID)",
  "function getAttestation(bytes32 uid) view returns ((bytes32 uid, bytes32 schema, uint64 time, uint64 expirationTime, uint64 revocationTime, bytes32 refUID, address recipient, address attester, bool revocable, bytes data))",
]);
const pick = (name, n) => ABI.filter((x) => x.name === name)[n ?? 0];

function keys() {
  const f = process.env.CITE_KEYS || path.join(process.env.LOCALAPPDATA || "", "genlayer-bounty", "keys.json");
  return JSON.parse(fs.readFileSync(f, "utf8"));
}
const pub = createPublicClient({ chain: sepolia, transport: http(RPC) });
const wallet = (role) => createWalletClient({ account: privateKeyToAccount(keys()[role].key), chain: sepolia, transport: http(RPC) });

// The brief is the oracle demand context: abi.encode(string). The same bytes key the oracle decision.
export const briefBytes = (brief) => encodeAbiParameters(parseAbiParameters("string"), [brief]);

function save(name, data) {
  const dir = path.join(ROOT, "evidence", "sepolia");
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `${new Date().toISOString().replace(/[:.]/g, "-")}-${name}.json`);
  fs.writeFileSync(file, JSON.stringify(data, (_, v) => (typeof v === "bigint" ? v.toString() : v), 2));
  return file;
}

async function send(role, address, fn, args, value) {
  const w = wallet(role);
  const hash = await w.writeContract({ address, abi: [fn], functionName: fn.name, args, value });
  const receipt = await pub.waitForTransactionReceipt({ hash });
  if (receipt.status !== "success") throw new Error(`${fn.name} reverted: ${hash}`);
  return receipt;
}

function attestedUid(receipt) {
  for (const log of receipt.logs) {
    if (log.address.toLowerCase() !== ADDR.eas.toLowerCase()) continue;
    try {
      const ev = decodeEventLog({ abi: [pick("Attested")], data: log.data, topics: log.topics });
      return ev.args.uid;
    } catch {}
  }
  throw new Error("no Attested event");
}

export async function show(uid) {
  const a = await pub.readContract({ address: ADDR.eas, abi: [pick("getAttestation")], functionName: "getAttestation", args: [uid] });
  return a;
}

const cmd = process.argv[2];
const a = process.argv.slice(3);
const k = keys();

if (cmd === "escrow") {
  const [brief, amountEth = "0.002", minutes = "30"] = a;
  const demand = encodeAbiParameters(parseAbiParameters("(address oracle, bytes data)"), [{ oracle: k.oracle.address, data: briefBytes(brief) }]);
  const expiry = BigInt(Math.floor(Date.now() / 1000) + Number(minutes) * 60);
  const r = await send("buyer", ADDR.escrow, pick("doObligation", 0),
    [{ arbiter: ADDR.oracleArbiter, demand, amount: parseEther(amountEth) }, expiry], parseEther(amountEth));
  const uid = attestedUid(r);
  console.log("escrowUid", uid, "tx", r.transactionHash, "expires", new Date(Number(expiry) * 1000).toISOString());
  console.log("saved", save("escrow", { uid, tx: r.transactionHash, brief, amountEth, expiry, buyer: k.buyer.address, oracle: k.oracle.address }));
} else if (cmd === "fulfill") {
  const [escrowUid, reportFile] = a;
  const report = JSON.stringify(JSON.parse(fs.readFileSync(reportFile, "utf8")));
  const r = await send("seller", ADDR.stringObligation, pick("doObligation", 1),
    [{ item: report, schema: "0x" + "00".repeat(32) }, escrowUid]);
  const uid = attestedUid(r);
  const esc = await show(escrowUid);
  const [{ demand }] = decodeAbiParameters(parseAbiParameters("(address arbiter, bytes demand, uint256 amount)"), esc.data);
  const [{ oracle, data }] = decodeAbiParameters(parseAbiParameters("(address oracle, bytes data)"), demand);
  const r2 = await send("seller", ADDR.oracleArbiter, pick("requestArbitration"), [uid, oracle, data]);
  console.log("fulfillmentUid", uid, "tx", r.transactionHash, "requestArbitration", r2.transactionHash);
  console.log("saved", save("fulfill", { escrowUid, fulfillmentUid: uid, tx: r.transactionHash, requestTx: r2.transactionHash, report }));
} else if (cmd === "arbitrate") {
  const [escrowUid, fulfillmentUid, decision, genlayerRef] = a;
  const esc = await show(escrowUid);
  const [{ demand }] = decodeAbiParameters(parseAbiParameters("(address arbiter, bytes demand, uint256 amount)"), esc.data);
  const [{ data }] = decodeAbiParameters(parseAbiParameters("(address oracle, bytes data)"), demand);
  const r = await send("oracle", ADDR.oracleArbiter, pick("arbitrate"), [fulfillmentUid, data, decision === "true"]);
  console.log("arbitrate", decision, "tx", r.transactionHash);
  console.log("saved", save("arbitrate", { escrowUid, fulfillmentUid, decision: decision === "true", tx: r.transactionHash, genlayerRef }));
} else if (cmd === "collect") {
  const [escrowUid, fulfillmentUid] = a;
  const before = await pub.getBalance({ address: k.seller.address });
  const r = await send("seller", ADDR.escrow, pick("collect"), [escrowUid, fulfillmentUid]);
  const after = await pub.getBalance({ address: k.seller.address });
  console.log("collect tx", r.transactionHash, "seller balance", formatEther(before), "->", formatEther(after));
  console.log("saved", save("collect", { escrowUid, fulfillmentUid, tx: r.transactionHash }));
} else if (cmd === "reclaim") {
  const [escrowUid] = a;
  const r = await send("buyer", ADDR.escrow, pick("reclaim"), [escrowUid]);
  console.log("reclaim tx", r.transactionHash);
  console.log("saved", save("reclaim", { escrowUid, tx: r.transactionHash }));
} else if (cmd === "show") {
  console.log(await show(a[0]));
} else if (cmd === "balances") {
  for (const r of ["buyer", "seller", "oracle"]) console.log(r, k[r].address, formatEther(await pub.getBalance({ address: k[r].address })));
} else {
  console.log(fs.readFileSync(new URL(import.meta.url), "utf8").split("\n").slice(0, 11).join("\n"));
}
