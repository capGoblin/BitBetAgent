/* payout.js: Handles sending USDC payouts via x402 on GOAT Network. */
require('dotenv').config({ path: '/root/.openclaw/workspace/goat-agent-demo/.env', silent: true });
const fs = require('fs');
const path = require('path');
const { ethers } = require('ethers');

const DB_PATH = path.join(__dirname, '../bets.json');

const GOAT_RPC = process.env.GOAT_RPC;
const AGENT_WALLET_PRIVATE_KEY = process.env.AGENT_WALLET_PRIVATE_KEY;
const AGENT_WALLET_ADDRESS = process.env.AGENT_WALLET_ADDRESS;
const USDC_CONTRACT_ADDRESS = process.env.USDC_CONTRACT;

const ERC20_ABI = [
    "function transfer(address to, uint256 amount) returns (bool)"
];

async function payout(betId, winnerParty) {
    try {
        let bets = [];
        try {
            const data = fs.readFileSync(DB_PATH, 'utf8');
            bets = JSON.parse(data);
        } catch (err) {
            console.error("Error reading bets.json:", err);
            return { error: "Could not read bet data." };
        }

        const betIndex = bets.findIndex(b => b.bet_id === betId);
        if (betIndex === -1) {
            return { error: `Bet with ID ${betId} not found.` };
        }

        const bet = bets[betIndex];
        const winnerWallet = winnerParty === 'userA' ? bet.userA_wallet : bet.userB_wallet;
        
        const stakeAmount = ethers.parseUnits(bet.stake_usdc.toString(), 6);
        const payoutAmount = stakeAmount * 2n * 98n / 100n; // 2% agent fee

        if (!winnerWallet) {
            return { error: `Invalid payout details for bet ${betId}.` };
        }

        const provider = new ethers.JsonRpcProvider(GOAT_RPC);
        const wallet = new ethers.Wallet(AGENT_WALLET_PRIVATE_KEY, provider);
        const usdcContract = new ethers.Contract(USDC_CONTRACT_ADDRESS, ERC20_ABI, wallet);

        const tx = await usdcContract.transfer(winnerWallet, payoutAmount);
        const receipt = await tx.wait();

        return { payout_txn: receipt.hash };

    } catch (error) {
        console.error("Error in payout function:", error);
        return { error: error.message };
    }
}

if (require.main === module) {
    const [betId, winner] = process.argv.slice(2);
    payout(betId, winner).then(r => {
        console.log(JSON.stringify(r));
        process.exit(0);
    }).catch(e => {
        console.error(JSON.stringify({ error: e.message }));
        process.exit(1);
    });
}

module.exports = { payout };
