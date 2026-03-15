/* deadline_watcher.js: Background process to monitor bet deadlines and trigger resolution. */
require('dotenv').config({ path: '/root/.openclaw/workspace/goat-agent-demo/.env', silent: true });
const fs = require('fs');
const path = require('path');

const DB_PATH = path.join(__dirname, '../bets.json');
const WEBHOOK_TOKEN = process.env.WEBHOOK_TOKEN;
const WEBHOOK_URL = 'http://localhost:18789/hooks';

async function checkDeadlines() {
    try {
        if (!fs.existsSync(DB_PATH)) return;
        
        const bets = JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
        const now = new Date();

        const expiredBets = bets.filter(bet => 
            bet.status === 'LIVE' && 
            new Date(bet.deadline) < now
        );

        for (const bet of expiredBets) {
            console.log(`[Watcher] Bet #${bet.bet_id} deadline reached. Triggering webhook...`);
            
            try {
                const response = await fetch(WEBHOOK_URL, {
                    method: 'POST',
                    headers: { 
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({
                        event: "bet_deadline_reached",
                        bet_id: bet.bet_id,
                        token: WEBHOOK_TOKEN
                    })
                });
                
                if (response.ok) {
                    console.log(`[Watcher] Successfully triggered resolution for Bet #${bet.bet_id}`);
                } else {
                    console.error(`[Watcher] Webhook failed for Bet #${bet.bet_id}: ${response.statusText}`);
                }
            } catch (err) {
                console.error(`[Watcher] Webhook error for Bet #${bet.bet_id}:`, err.message);
            }
        }
    } catch (err) {
        console.error("[Watcher] Error in checkDeadlines:", err.message);
    }
}

console.log("[Watcher] Starting deadline watcher (every 30s)...");
setInterval(checkDeadlines, 30000);
checkDeadlines(); // Initial check
