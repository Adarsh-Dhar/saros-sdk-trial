import fs from "fs";
import bs58 from "bs58";
import { Keypair, PublicKey, Connection, clusterApiUrl } from "@solana/web3.js";
import { LiquidityBookServices, MODE } from "@saros-finance/dlmm-sdk";

// --- Load Wallet ---
const secretKey = Uint8Array.from(JSON.parse(fs.readFileSync("devnet-wallet.json", "utf-8")));
const payer = Keypair.fromSecretKey(secretKey);
console.log("Wallet publicKey:", payer.publicKey.toBase58());

// --- Devnet Connection ---
const connection = new Connection(clusterApiUrl("devnet"), "confirmed");

// --- Initialize DLMM SDK ---
const liquidityBookServices = new LiquidityBookServices({ mode: MODE.DEVNET });

// --- Pool Parameters (example Devnet pair) ---
const POOL_PARAMS = {
  address: "C8xWcMpzqetpxwLj7tJfSQ6J8Juh1wHFdT5KrkwdYPQB", // Replace if needed
  baseToken: { mintAddress: "So11111111111111111111111111111111111111112", decimals: 9 },
  quoteToken: { mintAddress: "mntCAkd76nKSVTYxwu8qwQnhPcEE9JyEbgW6eEpwr1N", decimals: 6 },
  slippage: 0.5,
};

// --- Quick Function to Swap 1 Token ---
async function performSwap(payer: Keypair) {
  const amountFrom = BigInt(1_000_000); // 1 C98 (6 decimals)

  // Fetch quote
  const quote = await liquidityBookServices.getQuote({
    amount: amountFrom,
    isExactInput: true,
    swapForY: true,
    pair: new PublicKey(POOL_PARAMS.address),
    tokenBase: new PublicKey(POOL_PARAMS.baseToken.mintAddress),
    tokenQuote: new PublicKey(POOL_PARAMS.quoteToken.mintAddress),
    tokenBaseDecimal: POOL_PARAMS.baseToken.decimals,
    tokenQuoteDecimal: POOL_PARAMS.quoteToken.decimals,
    slippage: POOL_PARAMS.slippage,
  });

  const { amount, otherAmountOffset } = quote;

  // Prepare swap transaction
  const tx = await liquidityBookServices.swap({
    amount,
    tokenMintX: new PublicKey(POOL_PARAMS.baseToken.mintAddress),
    tokenMintY: new PublicKey(POOL_PARAMS.quoteToken.mintAddress),
    otherAmountOffset,
    hook: new PublicKey(liquidityBookServices.hooksConfig),
    isExactInput: true,
    swapForY: true,
    pair: new PublicKey(POOL_PARAMS.address),
    payer: payer.publicKey,
  });

  // Set fee payer
  tx.feePayer = payer.publicKey;

  // Sign and send transaction
  tx.sign(payer);
  const sig = await connection.sendRawTransaction(tx.serialize(), { skipPreflight: true });
  const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash();
  await connection.confirmTransaction({ signature: sig, blockhash, lastValidBlockHeight });
  return sig;
}

// --- Run Quickstart ---
(async () => {
  try {
    console.log("Performing swap...");
    const signature = await performSwap(payer);
    console.log("Swap transaction signature:", signature);
  } catch (error) {
    console.error("Error performing swap:", error);
  }
})();
