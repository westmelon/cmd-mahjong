import { WebSocketServer, WebSocket } from 'ws';
import { MahjongGame } from '../core/game';
import { canPong, canKong, canHu, canChow, canAnKong } from '../core/rules';
import { Tile } from '../core/tiles';
import { Bot } from './bot';

interface Client {
    ws: WebSocket | any;
    id: string;
    nickname?: string;
    roomId?: string;
    isBot?: boolean;
}

interface PendingClaim {
    playerId: string;
    action: 'hu' | 'kong' | 'pong' | 'chow' | 'pass';
    tiles?: Tile[]; // For Chow, which specific set?
}

class Room {
    id: string;
    clients: Client[] = [];
    game: MahjongGame | null = null;
    maxPlayers: number = 4;
    ownerId: string | null = null; // Track owner

    // Stats
    scores: Map<string, number> = new Map();
    winCounts: Map<string, number> = new Map();
    dealerIndex: number = 0; // Index in this.clients

    // Claim State
    pendingClaims: Map<string, PendingClaim | null> = new Map(); // null means waiting for response
    waitingForDiscard: Tile | null = null;
    waitingFromPlayerId: string | null = null;

    constructor(id: string) {
        this.id = id;
    }

    addClient(client: Client) {
        if (this.clients.length >= this.maxPlayers) {
            throw new Error("Room full");
        }

        // First player becomes owner
        if (this.clients.length === 0) {
            this.ownerId = client.id;
        }

        this.clients.push(client);
        client.roomId = this.id;

        // Initialize score
        if (!this.scores.has(client.id)) {
            this.scores.set(client.id, 0);
            this.winCounts.set(client.id, 0);
        }

        this.broadcast({
            type: 'playerJoined',
            count: this.clients.length,
            playerId: client.id,
            nickname: client.nickname || client.id
        });

        if (this.clients.length === this.maxPlayers) {
            this.startGame();
        }
    }

    startWithBots() {
        if (this.game) return; // Already started

        // Fill slots with bots
        while (this.clients.length < this.maxPlayers) {
            const botId = `Bot-${Math.floor(Math.random() * 1000)}`;
            const bot = new Bot(botId, (msg: any) => {
                const botClient: Client = {
                    id: botId,
                    ws: bot.ws,
                    roomId: this.id,
                    isBot: true,
                    nickname: "🤖 " + botId
                };

                if (msg.type === 'action' || msg.type === 'claimResponse') {
                    this.handleMessage(botClient, msg);
                }
            });

            const botClient: Client = {
                id: botId,
                ws: bot.ws,
                roomId: this.id,
                isBot: true,
                nickname: "🤖 " + botId
            };

            console.log(`Adding Bot ${botId} to Room ${this.id}`);
            this.clients.push(botClient);

            // Initialize score for bot
            this.scores.set(botId, 0);
            this.winCounts.set(botId, 0);

            this.broadcast({
                type: 'playerJoined',
                count: this.clients.length,
                playerId: botId,
                nickname: botClient.nickname
            });
        }

        this.startGame();
    }

    startGame() {
        const playerIds = this.clients.map(c => c.id);
        this.game = new MahjongGame(playerIds, this.dealerIndex);
        this.game.deal();
        this.broadcastGameState();

        // Check for immediate Hu/Kong for dealer
        const dealerId = this.game.players[this.dealerIndex].id;
        this.checkTurnActions(dealerId);
    }

    broadcastGameState() {
        if (!this.game) return;

        const state = {
            players: this.game.players.map(p => {
                const client = this.clients.find(c => c.id === p.id);
                return {
                    id: p.id,
                    nickname: client?.nickname || p.id,
                    handCount: p.hand.length,
                    discards: p.discards,
                    melds: p.melds,
                    hand: p.hand,
                    score: this.scores.get(p.id) || 0,
                    winCount: this.winCounts.get(p.id) || 0
                };
            }),
            wallCount: this.game.wall.length,
            turn: this.game.players[this.game.currentPlayerIndex].id,
            lastDiscard: this.waitingForDiscard,
            dealerId: this.clients[this.dealerIndex].id
        };

        this.broadcast({ type: 'gameState', state });
    }

    broadcast(msg: any) {
        const str = JSON.stringify(msg);
        this.clients.forEach(c => {
            if (c.isBot) {
                if (c.ws.send) c.ws.send(str);
            } else {
                if (c.ws.readyState === WebSocket.OPEN) {
                    c.ws.send(str);
                }
            }
        });
    }

    handleMessage(client: Client, msg: any) {
        if (msg.type === 'startGame' && this.ownerId === client.id) {
            this.startWithBots();
            return;
        }

        if (!this.game) return;

        if (msg.type === 'action' && msg.action === 'discard') {
            this.handleDiscard(client, msg);
        } else if (msg.type === 'claimResponse') {
            this.handleClaimResponse(client, msg);
        }
    }

    handleDiscard(client: Client, msg: any) {
        if (!this.game) return;

        if (this.waitingForDiscard) {
            return;
        }

        const playerId = client.id;
        const currentPlayer = this.game.players[this.game.currentPlayerIndex];

        if (currentPlayer.id !== playerId) {
            if (!client.isBot) client.ws.send(JSON.stringify({ type: 'error', message: 'Not your turn' }));
            return;
        }

        const tile = this.game.discardTile(playerId, msg.payload.index);
        if (tile) {
            this.broadcast({ type: 'action', playerId, action: 'discard', tile });
            this.waitingForDiscard = tile;
            this.broadcastGameState();
            this.initiateClaimCheck(playerId, tile);
        }
    }

    initiateClaimCheck(discarderId: string, tile: Tile) {
        const game = this.game;
        if (!game) return;

        if (tile.type === 'honor' && tile.value === 'bai') {
            const success = game.nextTurn();
            this.waitingForDiscard = null;
            if (!success) {
                this.handleGameOver(null); // Draw
                return;
            }
            this.broadcastGameState();
            this.checkTurnActions(game.players[game.currentPlayerIndex].id);
            return;
        }

        this.pendingClaims.clear();
        this.waitingForDiscard = tile;
        this.waitingFromPlayerId = discarderId;

        let possibleActionFound = false;
        const turnIndex = game.players.findIndex(p => p.id === discarderId);

        game.players.forEach((p, idx) => {
            if (p.id === discarderId) return;

            const actions: string[] = [];
            if (canPong(p.hand, tile)) actions.push('pong');
            if (canKong(p.hand, tile)) actions.push('kong');

            const isNextPlayer = (idx === (turnIndex + 1) % this.maxPlayers);
            if (isNextPlayer) {
                const chows = canChow(p.hand, tile);
                if (chows.length > 0) actions.push('chow');
            }

            if (actions.length > 0) {
                this.pendingClaims.set(p.id, null);
                possibleActionFound = true;
                const client = this.clients.find(c => c.id === p.id);
                if (client) {
                    client.ws.send(JSON.stringify({ type: 'askAction', tile, actions }));
                }
            }
        });

        if (!possibleActionFound) {
            const success = game.nextTurn();
            this.waitingForDiscard = null;
            this.waitingFromPlayerId = null;
            this.pendingClaims.clear();

            if (!success) {
                this.handleGameOver(null);
                return;
            }

            this.broadcastGameState();
            this.checkTurnActions(game.players[game.currentPlayerIndex].id);
        } else {
            setTimeout(() => {
                if (this.waitingForDiscard === tile) {
                    this.pendingClaims.forEach((val, key) => {
                        if (val === null) {
                            this.pendingClaims.set(key, { playerId: key, action: 'pass' });
                        }
                    });
                    this.resolveClaims();
                }
            }, 10000);
        }
    }

    handleClaimResponse(client: Client, msg: any) {
        if (!this.pendingClaims.has(client.id)) return;
        this.pendingClaims.set(client.id, {
            playerId: client.id,
            action: msg.action,
            tiles: msg.tiles
        });

        const allResponded = Array.from(this.pendingClaims.values()).every(v => v !== null);
        if (allResponded) {
            this.resolveClaims();
        }
    }

    resolveClaims() {
        if (!this.game) return;

        const claims = Array.from(this.pendingClaims.values()) as PendingClaim[];
        if (claims.length === 0) return;

        const huClaim = claims.find(c => c.action === 'hu');
        if (huClaim) {
            this.handleGameOver(huClaim.playerId);
            return;
        }

        const pongClaim = claims.find(c => c.action === 'pong' || c.action === 'kong');
        if (pongClaim) {
            this.executeClaim(pongClaim);
            return;
        }

        const chowClaim = claims.find(c => c.action === 'chow');
        if (chowClaim) {
            this.executeClaim(chowClaim);
            return;
        }

        // All passed
        const success = this.game.nextTurn();
        this.waitingForDiscard = null;
        this.waitingFromPlayerId = null;
        this.pendingClaims.clear();

        if (!success) {
            this.handleGameOver(null);
            return;
        }

        this.broadcastGameState();
        this.checkTurnActions(this.game.players[this.game.currentPlayerIndex].id);
    }

    handleGameOver(winnerId: string | null) {
        if (!this.game) return;

        const roundStats: any = {};
        if (winnerId) {
            // winCount
            this.winCounts.set(winnerId, (this.winCounts.get(winnerId) || 0) + 1);

            // Score change: winner gets +30, others -10
            this.clients.forEach(c => {
                const isWinner = c.id === winnerId;
                const change = isWinner ? 30 : -10;
                const newScore = (this.scores.get(c.id) || 0) + change;
                this.scores.set(c.id, newScore);
                roundStats[c.id] = { change, total: newScore, nickname: c.nickname };
            });

            // Dealer rotation (Hangzhou rules)
            const dealerId = this.clients[this.dealerIndex].id;
            if (winnerId !== dealerId) {
                this.dealerIndex = (this.dealerIndex + 1) % this.maxPlayers;
            }
        } else {
            // Draw
            this.clients.forEach(c => {
                roundStats[c.id] = { change: 0, total: this.scores.get(c.id) || 0, nickname: c.nickname };
            });
            // Hangzhou: dealer stays on draw usually
        }

        this.broadcast({
            type: 'gameOver',
            winner: winnerId,
            roundStats,
            nextDealerId: this.clients[this.dealerIndex].id
        });

        this.game = null;
        this.waitingForDiscard = null;
        this.pendingClaims.clear();
    }
    executeClaim(claim: PendingClaim) {
        if (!this.game) return;
        const p = this.game.players.find(pl => pl.id === claim.playerId);
        if (!p) return;

        const claimTile = this.waitingForDiscard;
        const fromPlayerId = this.waitingFromPlayerId;

        if (claimTile) {
            if (fromPlayerId) {
                const discarder = this.game.players.find(pl => pl.id === fromPlayerId);
                if (discarder) {
                    const lastIdx = discarder.discards.length - 1;
                    if (lastIdx >= 0 && discarder.discards[lastIdx] === claimTile) {
                        discarder.discards.pop();
                    }
                }
            }

            if (claim.action === 'pong') {
                const matches = p.hand.filter(t => t.type === claimTile.type && t.value === claimTile.value && t.suit === claimTile.suit);
                if (matches.length >= 2) {
                    this.game.executeMeld(p.id, 'pong', claimTile, matches.slice(0, 2));
                }
            } else if (claim.action === 'kong') {
                const matches = p.hand.filter(t => t.type === claimTile.type && t.value === claimTile.value && t.suit === claimTile.suit);
                if (matches.length >= 3) {
                    this.game.executeMeld(p.id, 'kong', claimTile, matches.slice(0, 3));
                    const newTile = this.game.drawFromWallBack(p.id);
                    if (!newTile) {
                        this.handleGameOver(null);
                        return;
                    }
                    this.checkTurnActions(p.id);
                }
            } else if (claim.action === 'chow' && claim.tiles) {
                this.game.executeMeld(p.id, 'chow', claimTile, claim.tiles);
            }
        } else {
            if (claim.action === 'kong') {
                const anKongs = canAnKong(p.hand);
                if (anKongs.length > 0) {
                    const kongTile = anKongs[0];
                    const matches = p.hand.filter(t => t.type === kongTile.type && t.value === kongTile.value && t.suit === kongTile.suit);
                    if (matches.length === 4) {
                        this.game.executeMeld(p.id, 'kong', matches[0], matches.slice(1, 4));
                        const newTile = this.game.drawFromWallBack(p.id);
                        if (!newTile) {
                            this.handleGameOver(null);
                            return;
                        }
                        this.checkTurnActions(p.id);
                    }
                }
            }
        }

        this.broadcastGameState();
        this.waitingForDiscard = null;
        this.waitingFromPlayerId = null;
        this.pendingClaims.clear();
    }

    checkTurnActions(playerId: string) {
        if (!this.game) return;
        const player = this.game.players.find(p => p.id === playerId);
        if (!player) return;

        const actions: string[] = [];
        if (canHu(player.hand)) actions.push('hu');

        const anKongs = canAnKong(player.hand);
        if (anKongs.length > 0) actions.push('kong');

        if (actions.length > 0) {
            this.pendingClaims.set(playerId, null);
            const client = this.clients.find(c => c.id === playerId);
            if (client) {
                client.ws.send(JSON.stringify({ type: 'askAction', actions }));
            }
        }
    }
}

const wss = new WebSocketServer({ port: 8080 });
const rooms: Map<string, Room> = new Map();
const clients: Map<WebSocket, Client> = new Map();

console.log("Mahjong Server running on ws://localhost:8080");

wss.on('connection', (ws) => {
    const id = Math.random().toString(36).substring(7);
    const client: Client = { ws, id };
    clients.set(ws, client);
    console.log(`Client connected: ${id}`);
    ws.send(JSON.stringify({ type: 'welcome', id }));

    ws.on('message', (data) => {
        try {
            const msg = JSON.parse(data.toString());
            handleMessage(client, msg);
        } catch (e) {
            console.error("Invalid message", e);
        }
    });

    ws.on('close', () => {
        console.log(`Client disconnected: ${id}`);
    });
});

function handleMessage(client: Client, msg: any) {
    switch (msg.type) {
        case 'createRoom':
            const roomId = Math.floor(1000 + Math.random() * 9000).toString();
            if (msg.nickname) client.nickname = msg.nickname;
            const room = new Room(roomId);
            rooms.set(roomId, room);
            room.addClient(client);
            client.ws.send(JSON.stringify({ type: 'roomCreated', roomId, isOwner: true }));
            break;
        case 'joinRoom':
            if (msg.nickname) client.nickname = msg.nickname;
            const r = rooms.get(msg.roomId);
            if (r) {
                if (r.clients.length >= r.maxPlayers) {
                    client.ws.send(JSON.stringify({ type: 'error', message: 'Room full' }));
                } else {
                    client.ws.send(JSON.stringify({ type: 'roomJoined', roomId: msg.roomId, isOwner: false }));
                    try {
                        r.addClient(client);
                    } catch (e: any) {
                        console.error("Join error after check:", e);
                    }
                }
            } else {
                client.ws.send(JSON.stringify({ type: 'error', message: 'Room not found' }));
            }
            break;
        case 'startGame':
            if (client.roomId) {
                const r = rooms.get(client.roomId);
                if (r && r.ownerId === client.id) {
                    r.startWithBots();
                } else {
                    client.ws.send(JSON.stringify({ type: 'error', message: 'Only owner can start game' }));
                }
            }
            break;
        default:
            if (client.roomId) {
                const r = rooms.get(client.roomId);
                r?.handleMessage(client, msg);
            }
            break;
    }
}
