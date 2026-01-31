// src/server/bot.ts
import { Tile } from '../core/tiles';

export class Bot {
    id: string;
    ws: any;
    hand: Tile[] = [];
    sendMessage: (msg: any) => void;

    constructor(id: string, sendMessage: (msg: any) => void) {
        this.id = id;
        this.sendMessage = sendMessage;
        this.ws = {
            readyState: 1, // WebSocket.OPEN
            send: (data: string) => this.handleInput(data)
        };
    }

    handleInput(data: string) {
        try {
            const msg = JSON.parse(data);
            if (msg.type === 'gameState') {
                const me = msg.state.players.find((p: any) => p.id === this.id);
                if (me) {
                    this.hand = me.hand;
                }
                if (msg.state.turn === this.id) {
                    // Sim delay
                    setTimeout(() => {
                        this.discard();
                    }, 1000 + Math.random() * 1000);
                }
            } else if (msg.type === 'askAction') {
                // Pass on claims for simplicity
                setTimeout(() => {
                    this.sendMessage({ type: 'claimResponse', action: 'pass' });
                }, 500 + Math.random() * 500);
            }
        } catch (e) { }
    }

    discard() {
        if (!this.hand.length) return;
        const index = Math.floor(Math.random() * this.hand.length);
        this.sendMessage({
            type: 'action',
            action: 'discard',
            payload: { index }
        });
    }
}
