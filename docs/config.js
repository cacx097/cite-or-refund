export const CONFIG = {
  contract: "0xFe7ab115b80b672A5D4B1ba2CE5c2396caDEdE6a",           // GenLayer Studionet
  genlayerExplorer: "https://explorer-studio.genlayer.com",
  sepoliaRpc: "https://ethereum-sepolia-rpc.publicnode.com",
  etherscan: "https://sepolia.etherscan.io",
  eas: "0xC2679fBD37d54388Ce493F1DB75320D236e1815e",
  repo: "https://github.com/cacx097/cite-or-refund",
  // Prepared, not-yet-judged reports (14-day escrows) so a visitor can run a real judgment.
  tryCases: [
    { label: "Report A — every claim cited correctly",
      escrow: "0x6c54b44e6964aa6abc702eb35369647b5cf3b7c2dc7d3305f1d3d89a26e9fe41",
      fulfillment: "0x994ff570dd23fd907d6272f1b89d33650c1e0abfc9b15f4fa220f6a156f214d2" },
    { label: "Report B — one claim its source does not state",
      escrow: "0x6fe3ca4255e006558baa248d9bc062d37274aef5936786b84aa4a9509bbb4360",
      fulfillment: "0xfe5c2c3f862cf2d7301eff871bacd55c77cbf768746a5975792095ba12fc0521" },
  ],
  // Completed end-to-end runs (judged, relayed, settled).
  pastCases: [
    { label: "PAY · precise brief, 3 sourced claims", escrow: "0xfda248f9a1c28d99ca036faea20f17b7583b7db5ed31a701251b4b55bd3bc735", fulfillment: "0x2dcde396b6c6bca776fc3c754effcb5953b765528f1a96352c0fbbc36463b081" },
    { label: "REFUND · invented \"1% fee\" citation", escrow: "0x9d8135d1dcda48e8d5da8cde37586af1935ac07cb5f260a7c9fbcb566e055c76", fulfillment: "0xa624fc92af477306b22cfa835c6999afda19f2f19104cf4cb1ee3feeb90e02df" },
    { label: "REFUND · true but off-brief claim", escrow: "0xcc3f6834827a9d961586b840ccd7f2c6c9f8b6ac38992da16236cdf3399681e7", fulfillment: "0xd1a5dd10f8b9dd49e466224a575a83e9f266285eb88d77a9ce98bf7a2a5e69fc" },
    { label: "REFUND · broad brief not covered", escrow: "0x2c1797be290e5b491e226233296e6a902ebae77bde30cf51843f0f3b89d547b4", fulfillment: "0x28bb3328bece91620fb8aa7bc675dca3b8101ec338efad79e4386a0d9cda9245" },
  ],
};
