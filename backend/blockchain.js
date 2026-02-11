// Minimal blockchain helper using ethers.js
const fs = require('fs');
const path = require('path');
const { ethers } = require("ethers");

let contract = null;
let wallet = null;
let provider = null;

function initContract() {
  try {
    const abiPath = path.join(__dirname, 'abi', 'BookingABI.json');
    const addressPath = path.join(__dirname, 'abi', 'contract-address.txt');
    if (!fs.existsSync(abiPath) || !fs.existsSync(addressPath)) {
      console.log("⚠️  ABI or address not found in backend/abi - blockchain calls will be disabled until you copy them here.");
      return;
    }
    const abi = JSON.parse(fs.readFileSync(abiPath));
    const address = (process.env.CONTRACT_ADDRESS || fs.readFileSync(addressPath, 'utf8')).trim();

    const providerUrl = process.env.RPC_URL || "http://127.0.0.1:7545"; // default Ganache
    provider = new ethers.JsonRpcProvider(providerUrl);
    const pk = process.env.PRIVATE_KEY || "";
    if (!pk) {
      console.log("⚠️  PRIVATE_KEY not set in .env - blockchain transactions will not be signed.");
      return;
    }
    wallet = new ethers.Wallet(pk, provider);
    contract = new ethers.Contract(address, abi, wallet);
    console.log("✅ Blockchain helper initialized.");
    console.log("   RPC:", providerUrl);
    console.log("   Signer:", wallet.address);
    console.log("   Contract:", address);
  } catch (e) {
    console.error("Blockchain init error:", e);
  }
}

async function confirmBookingOnChain(booking) {
  if (!contract) throw new Error("Contract not initialized");

  // Derive fields to satisfy contract signature
  const touristName = booking.touristName || booking.tourist?.name || booking.tourist?.email || "";
  const service = (booking.tour && (booking.tour.title || booking.tour.name)) || booking.service || "";
  const amount = Math.floor(Number(booking.amount || 0)) || 0;
  const paymentRef = booking.paymentRef || booking.txHash || "";

  const tx = await contract.confirmBooking(touristName, service, amount, paymentRef);
  console.log('[CHAIN] submitted tx', tx.hash);
  const receipt = await tx.wait();
  console.log('[CHAIN] mined in block', receipt.blockNumber, 'tx', receipt.transactionHash || receipt.hash);
  // fetch block to get timestamp
  let blockInfo = null;
  try { blockInfo = await provider.getBlock(receipt.blockNumber); } catch (e) { /* ignore */ }
  const minedAt = blockInfo && blockInfo.timestamp ? new Date(Number(blockInfo.timestamp) * 1000) : null;
  return { txHash: receipt.transactionHash || receipt.hash, blockNumber: receipt.blockNumber, minedAt };
}

async function rejectBookingOnChain(booking, reason = "") {
  if (!contract) throw new Error("Contract not initialized");

  const touristName = booking.touristName || booking.tourist?.name || booking.tourist?.email || "";
  const service = (booking.tour && (booking.tour.title || booking.tour.name)) || booking.service || "";
  const amount = Math.floor(Number(booking.amount || 0)) || 0;
  const paymentRef = booking.paymentRef || booking.txHash || "";
  const tx = await contract.rejectBooking(touristName, service, amount, paymentRef, reason || "");
  console.log('[CHAIN] submitted reject tx', tx.hash);
  const receipt = await tx.wait();
  console.log('[CHAIN] reject mined in block', receipt.blockNumber, 'tx', receipt.transactionHash || receipt.hash);
  let blockInfo = null;
  try { blockInfo = await provider.getBlock(receipt.blockNumber); } catch (e) { /* ignore */ }
  const minedAt = blockInfo && blockInfo.timestamp ? new Date(Number(blockInfo.timestamp) * 1000) : null;
  return { txHash: receipt.transactionHash || receipt.hash, blockNumber: receipt.blockNumber, minedAt };
}

module.exports = { initContract, confirmBookingOnChain, rejectBookingOnChain };

async function storeReviewOnChain(review) {
  if (!contract) throw new Error('Contract not initialized');
  // attempt to call `storeReview` if present in the ABI
  if (typeof contract.storeReview !== 'function') {
    // ABI does not support reviews; no-op
    return null;
  }

  // prepare fields: reviewer name, tour id or title, rating, short text
  const reviewer = review.fromName || review.from?.name || '';
  const tourId = String(review.tourId || review.tour || '');
  const rating = Number(review.rating || 0);
  const text = String((review.text || '').substring(0, 256));

  const tx = await contract.storeReview(reviewer, tourId, rating, text);
  console.log('[CHAIN] storeReview submitted', tx.hash || tx);
  const receipt = await tx.wait();
  console.log('[CHAIN] storeReview mined', receipt.blockNumber, 'tx', receipt.transactionHash || receipt.hash);
  let blockInfo = null;
  try { blockInfo = await provider.getBlock(receipt.blockNumber); } catch (e) { /* ignore */ }
  const minedAt = blockInfo && blockInfo.timestamp ? new Date(Number(blockInfo.timestamp) * 1000) : null;
  return { txHash: receipt.transactionHash || receipt.hash, blockNumber: receipt.blockNumber, minedAt };
}

module.exports.storeReviewOnChain = storeReviewOnChain;
