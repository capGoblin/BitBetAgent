/* resolve_bet.js: Finalizes a bet after result determination. */
require('dotenv').config({ path: '/root/.openclaw/workspace/goat-agent-demo/.env', silent: true });
const fs = require('fs');
const path = require('path');
const { payout } = require('./payout');
const { writeReputation } = require('./erc8004_write');

const DB_PATH = path.join(__dirname, '../bets.json');

async function resolveBet(betId, winner, evidenceSummary) {
    try {
        let bets = [];
        try {
            if (fs.existsSync(DB_PATH)) {
                bets = JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
            } else {
                return { error: "bets.json not found." };
            }
        } catch (err) {
            console.error("Error reading bets.json:", err);
            return { error: "Could not read bet data." };
        }

        const betIndex = bets.findIndex(b => b.bet_id === betId);
        if (betIndex === -1) {
            return { error: `Bet with ID ${betId} not found.` };
        }

        const bet = bets[betIndex];

        if (bet.status !== "LIVE") {
            return { error: `Bet #${betId} is not LIVE. Current status: ${bet.status}` };
        }

        console.log(`Resolving Bet #${betId}. Winner: ${winner}`);

        // 1. Payout
        const payoutResult = await payout(betId, winner);
        if (payoutResult.error) {
            return { error: `Payout failed: ${payoutResult.error}` };
        }
        const payoutTxn = payoutResult.payout_txn;

        // 2. Reputation Write
        const repResult = await writeReputation(betId, winner, evidenceSummary, payoutTxn);
        let erc8004Txn = null;
        if (repResult.error) {
            console.warn(`Reputation write failed: ${repResult.error}. Proceeding anyway.`);
        } else {
            erc8004Txn = repResult.erc8004_txn;
        }

        // 3. Update DB
        bet.status = "RESOLVED";
        bet.winner = winner;
        bet.payout_txn = payoutTxn;
        bet.erc8004_txn = erc8004Txn;
        bet.last_updated = new Date().toISOString();

        fs.writeFileSync(DB_PATH, JSON.stringify(bets, null, 2), 'utf8');

        return {
            success: true,
            bet_id: betId,
            status: "RESOLVED",
            winner: winner,
            payout_txn: payoutTxn,
            erc8004_txn: erc8004Txn,
            message: `Bet #${betId} RESOLVED ✅. Winner: ${winner}. Payout Txn: ${payoutTxn}`
        };

    } catch (error) {
        console.error("Error in resolveBet:", error);
        return { error: error.message };
    }
}

if (require.main === module) {
    const [betId, winner, evidence] = process.argv.slice(2);
    resolveBet(betId, winner, evidence).then(r => {
        console.log(JSON.stringify(r));
        process.exit(0);
    }).catch(e => {
        console.error(JSON.stringify({ error: e.message }));
        process.exit(1);
    });
}

module.exports = { resolveBet };
