// Oracle relay: copies a FINALIZED GenLayer verdict into Arkhai's TrustedOracleArbiter on Sepolia.
//   node scripts/relay.mjs <escrowUid> <fulfillmentUid>
// The relay decides nothing. It reads get_verdict from finalized GenLayer state, checks that the verdict
// is for this exact escrow/fulfillment pair and names this relay's signing key as oracle, then writes
// PAY -> true, REFUND -> false.
// Trust note: the oracle key is still a single signer. The arbitrate tx on Sepolia carries only the
// decision; evidence/sepolia/*-arbitrate.json records the GenLayer contract and the sha256 of the
// verdict it copied, so anyone can re-read get_verdict and compare.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import { createClient } from "genlayer-js";
import { studionet } from "genlayer-js/chains";
import { createPublicClient, http, parseAbi } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { sepolia } from "viem/chains";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "..");
const isUid = (s) => /^0x[0-9a-f]{64}$/.test(s);
const [escrowUid, fulfillmentUid] = process.argv.slice(2).map((s) => (s || "").toLowerCase());
if (!isUid(escrowUid) || !isUid(fulfillmentUid)) throw new Error("usage: node scripts/relay.mjs <escrowUid> <fulfillmentUid>");

const keyFile = process.env.CITE_KEYS || path.join(process.env.LOCALAPPDATA || "", "genlayer-bounty", "keys.json");
const signer = privateKeyToAccount(JSON.parse(fs.readFileSync(keyFile, "utf8")).oracle.key).address.toLowerCase();

const { contract_address } = JSON.parse(fs.readFileSync(path.join(ROOT, "deployment.json"), "utf8"));
const raw = await createClient({ chain: studionet }).readContract({
  address: contract_address, functionName: "get_verdict", args: [fulfillmentUid], transactionHashVariant: "latest-final",
});
if (!raw) throw new Error("No FINALIZED GenLayer verdict yet for this fulfillment (wait for the appeal window)");
const v = JSON.parse(raw);
if (v.escrow_uid !== escrowUid || v.fulfillment_uid !== fulfillmentUid) throw new Error("Verdict is for a different escrow/fulfillment");
if (v.oracle !== signer) throw new Error(`Escrow names oracle ${v.oracle}, but this relay signs as ${signer}`);
if (!["PAY", "REFUND"].includes(v.decision)) throw new Error("Unexpected decision");

// Do not relay into an escrow that has already expired or been settled.
const pub = createPublicClient({ chain: sepolia, transport: http(process.env.SEPOLIA_RPC || "https://ethereum-sepolia-rpc.publicnode.com") });
const att = await pub.readContract({
  address: "0xC2679fBD37d54388Ce493F1DB75320D236e1815e",
  abi: parseAbi(["function getAttestation(bytes32 uid) view returns ((bytes32 uid, bytes32 schema, uint64 time, uint64 expirationTime, uint64 revocationTime, bytes32 refUID, address recipient, address attester, bool revocable, bytes data))"]),
  functionName: "getAttestation", args: [escrowUid],
});
const now = BigInt(Math.floor(Date.now() / 1000));
if (att.revocationTime !== 0n) throw new Error("Escrow already settled or reclaimed");
if (att.expirationTime !== 0n && now >= att.expirationTime) throw new Error("Escrow already expired; only reclaim is possible");

const decision = v.decision === "PAY" ? "true" : "false";
const sha = crypto.createHash("sha256").update(raw).digest("hex");
console.log(`GenLayer verdict ${v.decision} (${v.claims.map((c) => c.label).join(", ")}; brief_covered=${v.brief_covered}) -> arbitrate(${decision})`);
execFileSync(process.execPath, [path.join(ROOT, "scripts", "sepolia.mjs"), "arbitrate", escrowUid, fulfillmentUid, decision,
  `${contract_address}#verdict-sha256:${sha}`], { stdio: "inherit" });
