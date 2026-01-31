import { Tile, createFullDeck } from './tiles';

export interface Player {
    id: string;
    hand: Tile[];
    discards: Tile[];
    melds: Tile[][]; // Pongs, Kongs
}

export class MahjongGame {
    wall: Tile[];
    players: Player[];
    currentPlayerIndex: number;

    constructor(playerIds: string[], dealerIndex: number = 0) {
        this.players = playerIds.map(id => ({
            id,
            hand: [],
            discards: [],
            melds: []
        }));
        this.wall = this.shuffle(createFullDeck());
        this.currentPlayerIndex = dealerIndex;
    }

    private shuffle(deck: Tile[]): Tile[] {
        for (let i = deck.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [deck[i], deck[j]] = [deck[j], deck[i]];
        }
        return deck;
    }

    public deal() {
        // Standard deal: 13 tiles each
        // In real implementations, dealing is done in rounds (4 tiles at a time), but simple 13 is fine for now.
        for (let i = 0; i < 13; i++) {
            for (const player of this.players) {
                const tile = this.wall.pop();
                if (tile) player.hand.push(tile);
            }
        }

        // Dealer (Player 0) draws the 14th tile
        this.drawTile(this.players[this.currentPlayerIndex].id);

        // Sort hands
        this.players.forEach(p => this.sortHand(p.hand));
    }

    public sortHand(hand: Tile[]) {
        // Sort by type (suit vs honor), then suit, then value
        hand.sort((a, b) => {
            if (a.type !== b.type) return a.type === 'suit' ? -1 : 1;
            if (a.type === 'suit' && b.type === 'suit') {
                if (a.suit !== b.suit) return a.suit!.localeCompare(b.suit!);
                return (a.value as number) - (b.value as number);
            }
            // Honor
            const order = ['dong', 'nan', 'xi', 'bei', 'zhong', 'fa', 'bai'];
            return order.indexOf(String(a.value)) - order.indexOf(String(b.value));
        });
    }

    public drawTile(playerId: string): Tile | null {
        // Simple draw from "front" (end of array)
        const tile = this.wall.pop();
        if (!tile) return null;

        const player = this.players.find(p => p.id === playerId);
        if (player) {
            player.hand.push(tile);
        }
        return tile;
    }

    public drawFromWallBack(playerId: string): Tile | null {
        // Draw from "back" (start of array) for Kong/Flower replacement
        const tile = this.wall.shift(); // Remove from index 0
        if (!tile) return null;

        const player = this.players.find(p => p.id === playerId);
        if (player) {
            player.hand.push(tile);
        }
        return tile;
    }

    public discardTile(playerId: string, tileIndex: number): Tile | null {
        const player = this.players.find(p => p.id === playerId);
        if (!player) return null;

        if (tileIndex < 0 || tileIndex >= player.hand.length) return null;

        const tile = player.hand.splice(tileIndex, 1)[0];
        player.discards.push(tile);
        this.sortHand(player.hand);

        // Return discarded tile for processing
        return tile;
    }

    public nextTurn() {
        this.currentPlayerIndex = (this.currentPlayerIndex + 1) % this.players.length;
        const nextPlayer = this.players[this.currentPlayerIndex];
        return this.drawTile(nextPlayer.id);
    }

    public executeMeld(playerId: string, action: 'pong' | 'kong' | 'chow', tile: Tile, extraTiles: Tile[]) {
        const player = this.players.find(p => p.id === playerId);
        if (!player) return;

        // Note: For MVP we simplify removing tiles from hand (by ID match)
        extraTiles.forEach(t => {
            const idx = player.hand.findIndex(h => h.id === t.id);
            if (idx !== -1) player.hand.splice(idx, 1);
        });

        // Add full set to melds
        player.melds.push([tile, ...extraTiles]);

        // Set turn to this player
        this.currentPlayerIndex = this.players.findIndex(p => p.id === playerId);
    }
}
