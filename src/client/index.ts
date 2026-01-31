import WebSocket from 'ws';
import * as readline from 'readline';
import { getTileEmoji, Tile } from '../core/tiles';
import { ConfigManager, TEXT, Language } from './config';

// --- Configuration ---
let config = ConfigManager.load();
let t = TEXT[config.language]; // Current locale helpers
let SERVER_URL = config.serverUrl;

// --- State ---
let ws: WebSocket;
let myId = '';
let currentRoomId = '';
let isOwner = false;
let myState: any = null; // { players: [{id, nickname, ...}], turn, ... }
let selectedIndex = 0;
let pendingActions: string[] = [];
let waitingForResponse = false;
let pendingDiscardTile: Tile | null = null;
let processingAction = false;
let inSettings = false; // Menu flag
let settlementData: any = null;

// --- CLI Setup ---
readline.emitKeypressEvents(process.stdin);
if (process.stdin.setRawMode) {
    process.stdin.setRawMode(true);
}

// --- Key Handling ---
process.stdin.on('keypress', (str, key) => {
    if (key.ctrl && key.name === 'c') {
        process.exit();
    }

    // Settings Menu
    if (inSettings) {
        handleSettingsInput(key.name);
        return;
    }

    // Waiting for server response (e.g. claim)
    if (waitingForResponse) {
        handleResponseInput(key.name);
        return;
    }

    // Lobby / Welcome Screen
    if (!myState) {
        if (key.name === 'c') {
            send({ type: 'createRoom', nickname: config.nickname });
        } else if (key.name === 'j') {
            toggleInputMode("Enter Room ID: ", (roomId) => {
                send({ type: 'joinRoom', roomId, nickname: config.nickname });
            });
        } else if (key.name === 's' && isOwner && currentRoomId) {
            send({ type: 'startGame' });
        } else if (key.name === 'o') {
            inSettings = true;
            renderSettings();
        } else if (key.name === 'q') {
            process.exit();
        }
        return;
    }

    // Settlement Screen
    if (settlementData) {
        if (key.name === 's' && isOwner) {
            settlementData = null;
            send({ type: 'startGame' });
        } else if (key.name === 'q') {
            process.exit();
        } else if (key.name === 'b') {
            settlementData = null;
            renderWelcome();
        }
        return;
    }

    // In-Game Controls
    const me = myState.players.find((p: any) => p.id === myId);
    if (!me) return;

    if (key.name === 'left') {
        selectedIndex = Math.max(0, selectedIndex - 1);
        renderGame();
    } else if (key.name === 'right') {
        selectedIndex = Math.min(me.hand.length - 1, selectedIndex + 1);
        renderGame();
    } else if (key.name === 'up') {
        if (myState.turn === myId && !processingAction) {
            processingAction = true;
            send({
                type: 'action',
                action: 'discard',
                payload: { index: selectedIndex }
            });
            setTimeout(() => { processingAction = false; }, 1000);
            selectedIndex = Math.max(0, Math.min(selectedIndex, me.hand.length - 2));
        }
    } else if (key.name === 'q') {
        process.exit();
    }
});

function handleSettingsInput(keyName: string) {
    if (keyName === 'b' || keyName === 'escape') {
        inSettings = false;
        renderWelcome();
        return;
    }

    if (keyName === '1') {
        // Change Nickname
        toggleInputMode(t.enterNick, (val) => {
            if (val.trim()) {
                config.nickname = val.trim();
                ConfigManager.save(config);
                console.log(t.nickUpdated);
            }
            // Stay in settings
            inSettings = true;
            renderSettings();
        });
    } else if (keyName === '2') {
        // Change Language
        config.language = config.language === 'en' ? 'zh' : 'en';
        ConfigManager.save(config);
        t = TEXT[config.language]; // Refresh locale
        renderSettings();
    } else if (keyName === '3') {
        // Game Type (No op for now)
        renderSettings();
    } else if (keyName === '4') {
        // Change Server URL
        toggleInputMode(t.enterServer, (val) => {
            if (val.trim()) {
                config.serverUrl = val.trim();
                ConfigManager.save(config);
                SERVER_URL = config.serverUrl;
                // Re-connect? For simplicity just notify
                console.log("Server URL updated. Please restart to apply.");
            }
            inSettings = true;
            renderSettings();
        });
    }
}

function handleResponseInput(keyName: string) {
    // Keys: P (Pong), K (Kong), C (Chow), H (Hu), Space (Pass)
    if (keyName === 'space') {
        send({ type: 'claimResponse', action: 'pass' });
        waitingForResponse = false;
        renderGame();
        return;
    }

    if (keyName === 'p' && pendingActions.includes('pong')) {
        send({ type: 'claimResponse', action: 'pong' });
        waitingForResponse = false;
    } else if (keyName === 'k' && pendingActions.includes('kong')) {
        send({ type: 'claimResponse', action: 'kong' });
        waitingForResponse = false;
    } else if (keyName === 'h' && pendingActions.includes('hu')) {
        send({ type: 'claimResponse', action: 'hu' });
        waitingForResponse = false;
    } else if (keyName === 'c' && pendingActions.includes('chow')) {
        console.log("Checking Chow options...");
        try {
            // Synchronous require for immediate response
            const rules = require('../core/rules');
            const me = myState.players.find((p: any) => p.id === myId);

            if (me && pendingDiscardTile) {
                const localChow = rules.canChow(me.hand, pendingDiscardTile);
                if (localChow && localChow.length > 0) {
                    // Pick first for MVP
                    send({ type: 'claimResponse', action: 'chow', tiles: localChow[0] });
                } else {
                    console.log("Error: Client logic found no chow, but server asked?");
                    send({ type: 'claimResponse', action: 'pass' });
                }
            }
        } catch (e) {
            console.error("Chow Logic Error:", e);
            send({ type: 'claimResponse', action: 'pass' });
        }
        waitingForResponse = false;
    }
}


function toggleInputMode(query: string, callback: (val: string) => void) {
    if (process.stdin.setRawMode) process.stdin.setRawMode(false);
    const rl = readline.createInterface({
        input: process.stdin,
        output: process.stdout
    });
    rl.question(query, (answer) => {
        rl.close();
        if (process.stdin.setRawMode) process.stdin.setRawMode(true);
        process.stdin.resume();
        callback(answer);
    });
}

// --- Networking ---
function connect() {
    ws = new WebSocket(SERVER_URL);

    ws.on('open', () => {
        // If no nickname, ask for it BEFORE rendering main menu
        if (!config.nickname) {
            console.clear();
            // Simple localized prompt even here? t might be default EN or ZH
            const prompt = config.language === 'zh' ? "请输入您的昵称: " : "Please enter your nickname: ";
            toggleInputMode(prompt, (val) => {
                config.nickname = val.trim() || `User${Math.floor(Math.random() * 1000)}`;
                ConfigManager.save(config);
                // Now render main
                renderWelcome();
            });
        } else {
            renderWelcome();
        }
    });

    ws.on('message', (data) => {
        try {
            const msg = JSON.parse(data.toString());
            handleMessage(msg);
        } catch (e) { }
    });

    ws.on('error', (err) => {
        console.log('Connection Error:', err.message);
        process.exit(1);
    });
}

function send(msg: any) {
    if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify(msg));
    }
}

function handleMessage(msg: any) {
    switch (msg.type) {
        case 'welcome':
            myId = msg.id;
            break;
        case 'roomCreated':
            currentRoomId = msg.roomId;
            isOwner = msg.isOwner || false;
            renderWelcome();
            console.log(`\n\x1b[32m${t.roomCreated}: ${currentRoomId}\x1b[0m`);
            break;
        case 'roomJoined':
            currentRoomId = msg.roomId;
            isOwner = msg.isOwner || false;
            renderWelcome();
            console.log(`\n\x1b[32m${t.roomJoined}: ${currentRoomId}. ${t.waitingPlayers}\x1b[0m`);
            break;
        case 'gameState':
            myState = msg.state;
            const me = myState.players.find((p: any) => p.id === myId);
            if (me && selectedIndex >= me.hand.length) {
                selectedIndex = me.hand.length - 1;
            }
            if (me && selectedIndex >= me.hand.length) {
                selectedIndex = me.hand.length - 1;
            }
            waitingForResponse = false;
            processingAction = false;
            pendingActions = [];
            settlementData = null;
            renderGame();
            break;
        case 'gameOver':
            settlementData = msg;
            waitingForResponse = false;
            renderSettlement();
            break;
        case 'askAction':
            pendingActions = msg.actions;
            pendingDiscardTile = msg.tile;
            waitingForResponse = true;
            renderGame();
            break;
        case 'playerJoined':
            // Optionally show a toast
            break;
        case 'error':
            console.log(`Error: ${msg.message}`);
            break;
    }
}

// --- Rendering ---
function renderSettings() {
    console.clear();
    console.log(`\x1b[36m${t.settingsTitle}\x1b[0m`);
    console.log(`ID: ${myId}`);
    // Nickname
    console.log(`1. ${t.changeNick} [${config.nickname}]`);
    // Language
    const langLabel = config.language === 'en' ? "EN" : "中文";
    console.log(`2. ${t.changeLang.replace('EN', langLabel).replace('中文', langLabel)}`);
    // Game Type
    console.log(`3. ${t.gameType}`);
    // Server URL
    console.log(`4. ${t.changeServer} [${config.serverUrl}]`);
    console.log(`\n[B] ${t.back}`);
}

function renderWelcome() {
    if (inSettings) return;
    console.clear();
    console.log(`\x1b[36m${t.welcomeTitle}\x1b[0m`);
    console.log(`${t.connected} ${SERVER_URL}`);
    console.log(`${t.id}: ${myId} | Nick: ${config.nickname}`);

    let menu = `\n[C] ${t.createRoom}  |  [J] ${t.joinRoom}  |  [O] ${t.settings}  |  [Q] ${t.quit}`;
    if (currentRoomId) {
        console.log(`${t.currentRoom}: ${currentRoomId}`);
        if (isOwner) {
            menu += `\n\x1b[33m[S] ${t.startGame}\x1b[0m`;
        } else {
            menu += `\n${t.waitingOwner}`;
        }
    }
    console.log(menu);
}

function renderGame() {
    if (!myState) return;
    const me = myState.players.find((p: any) => p.id === myId);
    if (!me) return;

    console.clear();

    const isMyTurn = myState.turn === myId;
    const turnName = myState.players.find((p: any) => p.id === myState.turn)?.nickname || myState.turn;
    const turnIndicator = isMyTurn ? `\x1b[42;37m ${t.yourTurn} \x1b[0m` : `\x1b[31m${turnName} ${t.turn}\x1b[0m`;

    console.log(`\x1b[36m=== 🀄 Room: ${currentRoomId} ===\x1b[0m  |  ${turnIndicator}`);
    const dealerName = myState.players.find((p: any) => p.id === myState.dealerId)?.nickname || myState.dealerId;
    console.log(`\x1b[33m[${t.dealer}: ${dealerName}]\x1b[0m  |  🀙 ${t.wall}: ${myState.wallCount}`);
    console.log("-".repeat(60));

    // Other Players
    myState.players.forEach((p: any) => {
        if (p.id !== myId) {
            const nameDisplay = p.nickname ? `${p.nickname}` : p.id;
            const isDealer = p.id === myState.dealerId;
            const zhuangMarker = isDealer ? ` \x1b[43;30m ${t.dealer} \x1b[0m` : "";
            console.log(`👤 ${nameDisplay}${zhuangMarker} [${p.handCount}] | ${t.score}: ${p.score} | ${t.winCount}: ${p.winCount}`);
            const melds = p.melds.map((m: any) => m.map(getTileEmoji).join('')).join('  ');
            if (melds) console.log(`   🔓 ${melds}`);
            const discards = p.discards.map((t: any) => getTileEmoji(t)).join(' ');
            console.log(`   🗑️  ${discards}`);
            console.log("");
        }
    });

    console.log("-".repeat(60));

    // My Area
    const isMeDealer = myId === myState.dealerId;
    const myZhuangMarker = isMeDealer ? ` \x1b[43;30m ${t.dealer} \x1b[0m` : "";
    const myDiscards = me.discards.map((t: any) => getTileEmoji(t)).join(' ');
    console.log(`${t.myHand}${myZhuangMarker} | ${t.score}: ${me.score} | ${t.winCount}: ${me.winCount}`);
    console.log(`${t.myDiscards}: ${myDiscards}`);
    const myMelds = me.melds.map((m: any) => m.map((t: any) => getTileEmoji(t)).join('')).join('  ');
    if (myMelds) console.log(`${t.myMelds}:    ${myMelds}`);
    console.log("");

    // Hand
    const handEmojis = me.hand.map((t: any) => getTileEmoji(t));
    let handLine = "";
    let cursorLine = "";
    handEmojis.forEach((emoji: string, idx: number) => {
        if (idx === selectedIndex) {
            handLine += `${emoji} `; // No color inversion
            cursorLine += "^ ";
        } else {
            handLine += `${emoji} `;
            cursorLine += "  ";
        }
    });

    console.log(`\x1b[1m${t.myHand}:\x1b[0m`);
    console.log(handLine);
    console.log(cursorLine);

    // Controls
    if (waitingForResponse) {
        const tileDisplay = pendingDiscardTile ? `${t.actionRequired} Tile: ${getTileEmoji(pendingDiscardTile)}` : `${t.actionRequired}`;
        console.log(`\n\x1b[43;30m ${tileDisplay} \x1b[0m`);
        // Localize options?
        const optionsStr = pendingActions.map(a => {
            // Map action to localized string
            const key = a as keyof typeof t;
            const label = t[key] || a.toUpperCase();
            return `[${a[0].toUpperCase()}] ${label}`;
        }).join('  ');
        console.log(`${t.options}: ${optionsStr}  |  [Space] ${t.pass}`);
    } else {
        console.log(`\n${t.controls}`);
    }
}

function renderSettlement() {
    if (!settlementData) return;
    console.clear();
    console.log(`\x1b[36m=== 🏁 ${t.winner}: ${settlementData.winner ? settlementData.winner : t.draw} ===\x1b[0m`);
    console.log("-".repeat(40));

    for (const pid in settlementData.roundStats) {
        const stat = settlementData.roundStats[pid];
        const nick = stat.nickname || pid;
        const changeStr = stat.change >= 0 ? `+${stat.change}` : `${stat.change}`;
        console.log(`${nick.padEnd(15)}: ${changeStr.padStart(5)} | ${t.total}: ${stat.total}`);
    }

    console.log("-".repeat(40));
    console.log(`\x1b[33mNext ${t.dealer}: ${settlementData.nextDealerId}\x1b[0m`);

    if (isOwner) {
        console.log(`\n[S] ${t.startGame}  |  [B] ${t.back}  |  [Q] ${t.quit}`);
    } else {
        console.log(`\n${t.waitingOwner}  |  [B] ${t.back}  |  [Q] ${t.quit}`);
    }
}

connect();
