// Cite or Refund on GenLayer Studionet (free test network), via genlayer-js.
//   node scripts/studionet.mjs deploy
//   node scripts/studionet.mjs judge <escrowUid> <fulfillmentUid>
//   node scripts/studionet.mjs verdict <fulfillmentUid>
// The Studionet key is a throwaway test key outside the repo:
// %LOCALAPPDATA%/genlayer-bounty/studionet_key.txt. Receipts go to evidence/studionet/.
import fs from "node:fs";
import path from "node:path";
import { createClient, createAccount, generatePrivateKey } from "genlayer-js";
import { studionet } from "genlayer-js/chains";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "..");
const KEY = path.join(process.env.LOCALAPPDATA || ".", "genlayer-bounty", "studionet_key.txt");
const STATE = path.join(ROOT, "deployment.json");
const OUT = path.join(ROOT, "evidence", "studionet");

if (!fs.existsSync(KEY)) { fs.mkdirSync(path.dirname(KEY), { recursive: true }); fs.writeFileSync(KEY, generatePrivateKey()); }
const account = createAccount(fs.readFileSync(KEY, "utf8").trim());
const client = createClient({ chain: studionet, account });

const big = (_, v) => (typeof v === "bigint" ? v.toString() : v);
function save(name, data) {
  fs.mkdirSync(OUT, { recursive: true });
  const f = path.join(OUT, `${new Date().toISOString().replace(/[:.]/g, "-")}-${name}.json`);
  fs.writeFileSync(f, JSON.stringify(data, big, 2));
  return f;
}
async function wait(hash, label) {
  const receipt = await client.waitForTransactionReceipt({ hash, status: "FINALIZED", interval: 5000, retries: 200 });
  console.log(label, "tx", hash, "saved", path.basename(save(label, { hash, receipt })));
  return receipt;
}

async function feeParams() {
  // Studionet enforces a fee policy; the throwaway key is topped up from the Studio faucet when empty.
  const bal = await client.getBalance({ address: account.address });
  if (bal === 0n) {
    await fetch("https://studio.genlayer.com/api", { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "sim_fundAccount", params: [account.address, 10 ** 20] }) });
  }
  const e = await client.estimateTransactionFees({});
  return { distribution: e.distribution, feeValue: e.feeValue };
}

const [cmd, ...a] = process.argv.slice(2);
if (cmd === "deploy") {
  const code = fs.readFileSync(path.join(ROOT, "contracts", "cite_or_refund.py"), "utf8");
  const hash = await client.deployContract({ code, args: [], fees: await feeParams() });
  const r = await wait(hash, "deploy");
  const addr = r?.data?.contract_address || r?.txDataDecoded?.contractAddress || r?.recipient || r?.to_address;
  fs.writeFileSync(STATE, JSON.stringify({ network: "studionet", contract_address: addr, deploy_tx: hash, deployer: account.address }, null, 2));
  console.log("contract", addr);
} else if (cmd === "judge") {
  const { contract_address } = JSON.parse(fs.readFileSync(STATE, "utf8"));
  const hash = await client.writeContract({ address: contract_address, functionName: "judge", args: [a[0], a[1]], value: 0n, fees: await feeParams() });
  const r = await wait(hash, `judge-${a[1].slice(0, 10)}`);
  console.log(JSON.stringify(r?.consensus_data?.leader_receipt?.[0]?.result ?? r?.result ?? r?.status_name ?? r, big).slice(0, 1500));
  const v = await client.readContract({ address: contract_address, functionName: "get_verdict", args: [a[1]] });
  console.log("verdict", v);
} else if (cmd === "verdict") {
  const { contract_address } = JSON.parse(fs.readFileSync(STATE, "utf8"));
  console.log(await client.readContract({ address: contract_address, functionName: "get_verdict", args: [a[0]] }));
} else {
  console.log(fs.readFileSync(new URL(import.meta.url), "utf8").split("\n").slice(0, 6).join("\n"));
}
