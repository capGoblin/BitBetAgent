/* erc8004_write.js: Writes bet resolution to ERC-8004 Reputation Registry on GOAT Network. */
require('dotenv').config({ path: '/root/.openclaw/workspace/goat-agent-demo/.env', silent: true });
const fs = require('fs');
const path = require('path');
const { ethers } = require('ethers');

const GOAT_RPC = process.env.GOAT_RPC;
const AGENT_WALLET_PRIVATE_KEY = process.env.AGENT_WALLET_PRIVATE_KEY;
const ERC8004_REPUTATION_REGISTRY = process.env.ERC8004_REPUTATION_REGISTRY;
const AGENT_ID = process.env.AGENT_ID;

const REPUTATION_REGISTRY_ABI = [
    "function submitFeedback(uint256 agentId, string metadata, bytes32 proofOfPayment) external"
];

async function writeReputation(betId, winnerParty, evidenceSummary, payoutTxn) {
    try {
        if (!AGENT_ID || !AGENT_WALLET_PRIVATE_KEY || !GOAT_RPC || !ERC8004_REPUTATION_REGISTRY) {
            return { error: "Missing environment variables for ERC-8004 interaction." };
        }

        const provider = new ethers.JsonRpcProvider(GOAT_RPC);
        const wallet = new ethers.Wallet(AGENT_WALLET_PRIVATE_KEY, provider);
        const registryContract = new ethers.Contract(ERC8004_REPUTATION_REGISTRY, REPUTATION_REGISTRY_ABI, wallet);

        const metadata = JSON.stringify({
            action: "bet_resolved",
            bet_id: betId,
            winner: winnerParty,
            evidence: evidenceSummary,
            payout_txn: payoutTxn,
            timestamp: Date.now()
        });

        const proofOfPayment = payoutTxn; // This should be a bytes32 (txn hash)

        // Ensure AGENT_ID is BigInt
        const agentIdUint = BigInt(AGENT_ID);

        const tx = await registryContract.submitFeedback(agentIdUint, metadata, proofOfPayment);
        const receipt = await tx.wait();

        return { erc8004_txn: receipt.hash };

    } catch (error) {
        console.error("Error writing to ERC-8004 registry:", error);
        return { error: error.message };
    }
}

if (require.main === module) {
    const [betId, winner, evidence, payoutTxn] = process.argv.slice(2);
    writeReputation(betId, winner, evidence, payoutTxn).then(r => {
        console.log(JSON.stringify(r));
        process.exit(0);
    }).catch(e => {
        console.error(JSON.stringify({ error: e.message }));
        process.exit(1);
    });
}

module.exports = { writeReputation };
