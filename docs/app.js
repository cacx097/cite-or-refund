// Cite or Refund — static frontend. Reads Sepolia (Arkhai Alkahest attestations) and GenLayer Studionet
// (CiteOrRefund verdicts) directly from the browser, and can send a real `judge` transaction.
import { createClient, createAccount, generatePrivateKey, chains } from "https://cdn.jsdelivr.net/npm/genlayer-js@2.2.0/+esm";
import { createPublicClient, http, parseAbi, decodeAbiParameters, parseAbiParameters } from "https://cdn.jsdelivr.net/npm/viem@2.58.8/+esm";
import { CONFIG } from "./config.js";

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const short = (h) => `${h.slice(0, 8)}…${h.slice(-4)}`;
const isUid = (s) => /^0x[0-9a-fA-F]{64}$/.test(s);

const sepolia = createPublicClient({ transport: http(CONFIG.sepoliaRpc) });
const EAS_ABI = parseAbi(["function getAttestation(bytes32 uid) view returns ((bytes32 uid, bytes32 schema, uint64 time, uint64 expirationTime, uint64 revocationTime, bytes32 refUID, address recipient, address attester, bool revocable, bytes data))"]);
const readOnly = createClient({ chain: chains.studionet });

const KEY_STORE = "cite-or-refund-studionet-key";
let writer = null;
function getWriter() {
  if (writer) return writer;
  let key = null;
  try { key = localStorage.getItem(KEY_STORE); } catch { /* storage blocked */ }
  if (!key) { key = generatePrivateKey(); try { localStorage.setItem(KEY_STORE, key); } catch { /* tab only */ } }
  const account = createAccount(key);
  writer = { account, client: createClient({ chain: chains.studionet, account }) };
  return writer;
}

async function attestation(uid) {
  return sepolia.readContract({ address: CONFIG.eas, abi: EAS_ABI, functionName: "getAttestation", args: [uid] });
}

async function finalizedOk(uid) {
  const a = await sepolia.readContract({ address: CONFIG.eas, abi: EAS_ABI, functionName: "getAttestation", args: [uid], blockTag: "finalized" });
  return a.uid.toLowerCase() === uid.toLowerCase();
}

async function loadCase(c) {
  const [e, f, ef, ff] = await Promise.all([attestation(c.escrow), attestation(c.fulfillment), finalizedOk(c.escrow), finalizedOk(c.fulfillment)]);
  const [{ demand, amount }] = decodeAbiParameters(parseAbiParameters("(address arbiter, bytes demand, uint256 amount)"), e.data);
  const [{ data }] = decodeAbiParameters(parseAbiParameters("(address oracle, bytes data)"), demand);
  const [brief] = decodeAbiParameters(parseAbiParameters("string"), data);
  const [{ item }] = decodeAbiParameters(parseAbiParameters("(string item, bytes32 schema)"), f.data);
  let claims = [];
  try { claims = JSON.parse(item).claims || []; } catch { /* shown as raw */ }
  return { e, f, brief, amount, claims, finalized: ef && ff };
}

async function verdict(fulfillment) {
  const fin = await readOnly.readContract({ address: CONFIG.contract, functionName: "get_verdict", args: [fulfillment.toLowerCase()], transactionHashVariant: "latest-final" });
  if (fin) return { v: JSON.parse(fin), final: true };
  const any = await readOnly.readContract({ address: CONFIG.contract, functionName: "get_verdict", args: [fulfillment.toLowerCase()] });
  return any ? { v: JSON.parse(any), final: false } : null;
}

function escrowState(e) {
  const now = BigInt(Math.floor(Date.now() / 1000));
  if (e.revocationTime !== 0n) return "Escrow settled on Sepolia (collected by the seller or reclaimed by the buyer).";
  if (e.expirationTime !== 0n && now >= e.expirationTime) return "Escrow expired; only the buyer can reclaim it.";
  const left = e.expirationTime === 0n ? "no expiry" : `open until ${new Date(Number(e.expirationTime) * 1000).toUTCString()}`;
  return `Escrow open, ${left}.`;
}

function render(el, c, data, vd, withButton) {
  const labels = vd?.v?.claims?.map((x) => x.label) || [];
  const notes = vd?.v?.claims?.map((x) => x.note) || [];
  const claims = data.claims.map((cl, i) => `<div class="claim"><div>${esc(cl.claim)}<div class="src"><a href="${esc(cl.source)}" target="_blank" rel="noopener noreferrer">${esc(cl.source)}</a></div>${notes[i] ? `<div class="muted" style="font-size:13px">“${esc(notes[i])}”</div>` : ""}</div><span class="badge b-${labels[i] || "pending"}">${esc(labels[i] ? labels[i].replace("_", " ") : "not judged")}</span></div>`).join("");
  const v = vd?.v;
  el.innerHTML = `<h3>${esc(c.label)}</h3>
    <div class="meta"><span>Escrow <a href="${CONFIG.etherscan}/tx/${""}" hidden></a><code>${short(c.escrow)}</code></span><span>Report <code>${short(c.fulfillment)}</code></span><span>${(Number(data.amount) / 1e18).toFixed(3)} test ETH</span></div>
    <div class="brief"><b>Brief:</b> ${esc(data.brief)}</div>
    ${claims}
    ${v ? `<div class="verdict ${v.decision}">${v.decision}</div><div class="muted" style="font-size:13.5px">brief covered: <b>${v.brief_covered}</b>${v.coverage_note ? ` · “${esc(v.coverage_note)}”` : ""}${vd.final ? "" : " · <i>not finalized yet</i>"}</div>` : ""}
    <div class="state">${esc(escrowState(data.e))}</div>
    ${withButton && !v ? (data.finalized
      ? `<p><button>Judge on GenLayer</button></p><div class="log"></div>`
      : `<p><button disabled>Judge on GenLayer</button></p><div class="log">Waiting for Sepolia finality (usually 15–20 minutes after the report is posted). The contract only reads finalized state. Reload later.</div>`) : ""}`;
  const btn = el.querySelector("button");
  if (btn) btn.onclick = () => judge(el, c, btn);
}

async function judge(el, c, btn) {
  const log = el.querySelector(".log");
  const say = (s) => { log.textContent += s + "\n"; };
  btn.disabled = true;
  try {
    const { account, client } = getWriter();
    say(`Throwaway Studionet key ${short(account.address)}`);
    const bal = await client.getBalance({ address: account.address });
    if (bal === 0n) {
      say("Funding it from the Studio test faucet…");
      await fetch("https://studio.genlayer.com/api", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "sim_fundAccount", params: [account.address, 10 ** 20] }) });
    }
    const est = await client.estimateTransactionFees({});
    say("Sending judge(escrow, fulfillment)…");
    const hash = await client.writeContract({ address: CONFIG.contract, functionName: "judge", args: [c.escrow, c.fulfillment], value: 0n,
      fees: { distribution: est.distribution, feeValue: est.feeValue } });
    say(`tx ${hash}\nValidators are reading Sepolia and the cited sources…`);
    const r = await client.waitForTransactionReceipt({ hash, status: "FINALIZED", interval: 5000, retries: 120 });
    say(`Finalized: ${r?.statusName || r?.status_name || "done"}`);
    const [data, vd] = await Promise.all([loadCase(c), verdict(c.fulfillment)]);
    render(el, c, data, vd, true);
    if (!vd) el.insertAdjacentHTML("beforeend", `<div class="log">No verdict stored. If a source was unreachable the contract stores nothing on purpose; try again later.\n${hash}</div>`);
  } catch (err) {
    say("Error: " + (err?.shortMessage || err?.message || err));
    btn.disabled = false;
  }
}

async function card(container, c, withButton) {
  const el = document.createElement("div");
  el.className = "card";
  el.innerHTML = `<h3>${esc(c.label)}</h3><div class="muted">Loading from Sepolia and GenLayer…</div>`;
  container.appendChild(el);
  try {
    const [data, vd] = await Promise.all([loadCase(c), verdict(c.fulfillment)]);
    render(el, c, data, vd, withButton);
  } catch (err) {
    el.innerHTML += `<div class="log">Could not load: ${esc(err?.shortMessage || err?.message || err)}</div>`;
  }
}

async function main() {
  for (const id of ["repo", "repo2"]) $(id).href = CONFIG.repo;
  const a = $("contract");
  a.textContent = short(CONFIG.contract);
  a.href = `${CONFIG.genlayerExplorer}/address/${CONFIG.contract}`;
  try {
    const n = await readOnly.readContract({ address: CONFIG.contract, functionName: "get_count", args: [] });
    $("count").textContent = String(n);
    $("dot").className = "dot ok";
    $("net").textContent = "Studionet connected";
  } catch {
    $("dot").className = "dot bad";
    $("net").textContent = "Studionet unreachable";
  }
  CONFIG.tryCases.forEach((c) => card($("try"), c, true));
  CONFIG.pastCases.forEach((c) => card($("past"), c, false));
  $("go").onclick = async () => {
    const uid = $("uid").value.trim();
    const out = $("lookupOut");
    if (!isUid(uid)) { out.innerHTML = `<p class="muted">Paste a 0x + 64 hex fulfillment UID.</p>`; return; }
    out.innerHTML = `<p class="muted">Reading…</p>`;
    try {
      const f = await attestation(uid);
      const c = { label: "Lookup", escrow: f.refUID, fulfillment: uid };
      out.innerHTML = "";
      await card(out, c, false);
    } catch (err) { out.innerHTML = `<p class="muted">Not found: ${esc(err?.shortMessage || err?.message)}</p>`; }
  };
}
main();
