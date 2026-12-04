// Inspect a GenLayer Studionet transaction: status, result and any error text.
//   node scripts/tx.mjs <hash>
import { createClient } from "genlayer-js";
import { studionet } from "genlayer-js/chains";

const t = await createClient({ chain: studionet }).getTransaction({ hash: process.argv[2] });
const s = JSON.stringify(t, (_, v) => (typeof v === "bigint" ? v.toString() : v));
console.log("status:", t.statusName ?? t.status, "| result:", t.resultName ?? t.result);
for (const m of s.match(/"(?:result_name|execution_result|status_name)":"[^"]*"/g)?.slice(0, 10) ?? []) console.log(m);
for (const m of s.match(/(?:UserError|Error|error)[^"]{0,240}/g)?.slice(0, 8) ?? []) console.log("-", m);
