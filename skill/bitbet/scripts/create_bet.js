/* create_bet.js: Parses bet details, generates x402 payment URLs, and saves bet state. */
require('dotenv').config({ path: '/root/.openclaw/workspace/goat-agent-demo/.env', silent: true });
const fs = require('fs');
const path = require('path');

const DB_PATH = path.join(__dirname, '../bets.json');
const WEBHOOK_TOKEN = process.env.WEBHOOK_TOKEN;
const PUBLIC_URL = process.env.PUBLIC_URL;

function generateBetId() {
    return Date.now().toString().slice(-6) + Math.random().toString(36).substring(2, 6);
}

function generatePaymentURLs(betId, party) {
    if (!PUBLIC_URL || !WEBHOOK_TOKEN) {
        console.error('Error: PUBLIC_URL or WEBHOOK_TOKEN not set in .env');
        return null;
    }
    // Updated to use /pay route for user-facing links
    return `${PUBLIC_URL}/pay/${betId}/${party}`;
}

async function createBet(claim, userA_telegram, userB_telegram, stake_usdc, deadline_str) {
    try {
        if (!claim || !userA_telegram || !userB_telegram || !stake_usdc || !deadline_str) {
            return { error: "Missing required arguments for bet creation." };
        }

        const bet_id = generateBetId();
        const deadline = new Date(deadline_str).toISOString();
        const stake_usdc_num = parseFloat(stake_usdc);

        if (isNaN(stake_usdc_num) || stake_usdc_num <= 0) {
            return { error: "Invalid stake amount provided." };
        }

        const userA_pay_url = generatePaymentURLs(bet_id, 'userA');
        const userB_pay_url = generatePaymentURLs(bet_id, 'userB');
        
        if (!userA_pay_url || !userB_pay_url) {
             return { error: "Failed to generate payment URLs. Check PUBLIC_URL and WEBHOOK_TOKEN." };
        }

        const new_bet = {
            bet_id: bet_id,
            claim: claim,
            userA_telegram: userA_telegram,
            userA_wallet: null,
            userB_telegram: userB_telegram,
            userB_wallet: null,
            stake_usdc: stake_usdc_num,
            deadline: deadline,
            status: "PENDING_STAKES",
            userA_staked: false,
            userA_stake_txn: null,
            userB_staked: false,
            userB_stake_txn: null,
            winner: null,
            payout_txn: null,
            erc8004_txn: null,
            created_at: new Date().toISOString()
        };

        let bets = [];
        if (fs.existsSync(DB_PATH)) {
            const data = fs.readFileSync(DB_PATH, 'utf8');
            if (data.trim()) {
                bets = JSON.parse(data);
            }
        }
        
        bets.push(new_bet);
        fs.writeFileSync(DB_PATH, JSON.stringify(bets, null, 2), 'utf8');

        return {
            bet_id: bet_id,
            userA_pay_url: userA_pay_url,
            userB_pay_url: userB_pay_url,
            claim: claim,
            stake: stake_usdc_num,
            deadline: deadline
        };

    } catch (error) {
        console.error("Error in createBet:", error);
        return { error: error.message };
    }
}

if (require.main === module) {
    const [claim, userA, userB, stake, deadline] = process.argv.slice(2);
    createBet(claim, userA, userB, stake, deadline).then(r => {
        console.log(JSON.stringify(r));
        process.exit(0);
    }).catch(e => {
        console.error(JSON.stringify({ error: e.message }));
        process.exit(1);
    });
}

module.exports = { createBet };
