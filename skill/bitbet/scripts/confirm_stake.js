/* confirm_stake.js: Updates bet state upon receiving payment confirmation webhook. */
require('dotenv').config({ path: '/root/.openclaw/workspace/goat-agent-demo/.env', silent: true });
const fs = require('fs');
const path = require('path');

const DB_PATH = path.join(__dirname, '../bets.json');
const PUBLIC_URL = process.env.PUBLIC_URL;
const WEBHOOK_TOKEN = process.env.WEBHOOK_TOKEN;

async function confirmStake(betId, party, wallet, txnHash) {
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

        if (party === 'userA') {
            if (bet.userA_staked) return { message: `User A already staked for bet ${betId}.`, both_staked: bet.userB_staked };
            bet.userA_staked = true;
            bet.userA_wallet = wallet;
            bet.userA_stake_txn = txnHash;
        } else if (party === 'userB') {
            if (bet.userB_staked) return { message: `User B already staked for bet ${betId}.`, both_staked: bet.userA_staked };
            bet.userB_staked = true;
            bet.userB_wallet = wallet;
            bet.userB_stake_txn = txnHash;
        } else {
            return { error: `Invalid party specified: ${party}` };
        }

        const bothStaked = bet.userA_staked && bet.userB_staked;

        if (bothStaked) {
            bet.status = "LIVE";
        }
        
        bet.last_updated = new Date().toISOString();
        fs.writeFileSync(DB_PATH, JSON.stringify(bets, null, 2), 'utf8');

        return { 
            success: true,
            both_staked: bothStaked,
            message: bothStaked ? `Bet #${betId} is LIVE 🟢` : `Stake recorded for ${party}.`
        };

    } catch (error) {
        console.error("Error in confirmStake:", error);
        return { error: error.message };
    }
}

if (require.main === module) {
    const [betId, party, wallet, txnHash] = process.argv.slice(2);
    confirmStake(betId, party, wallet, txnHash).then(r => {
        console.log(JSON.stringify(r));
        process.exit(0);
    }).catch(e => {
        console.error(JSON.stringify({ error: e.message }));
        process.exit(1);
    });
}

module.exports = { confirmStake };
