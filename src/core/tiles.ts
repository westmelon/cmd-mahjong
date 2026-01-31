export type Suit = 'wan' | 'bin' | 'tiao'; // Character, Dot, Bamboo
export type Honor = 'dong' | 'nan' | 'xi' | 'bei' | 'zhong' | 'fa' | 'bai'; // E, S, W, N, Red, Green, White

export interface Tile {
    id: string; // Unique ID for each physical tile (e.g., 'wan_1_0', 'wan_1_1')
    type: 'suit' | 'honor';
    value: number | string; // 1-9 for suit, 'dong' etc for honor
    suit?: Suit;
}

export const SUITS: Suit[] = ['wan', 'bin', 'tiao'];
export const HONORS: Honor[] = ['dong', 'nan', 'xi', 'bei', 'zhong', 'fa', 'bai'];

export function createFullDeck(): Tile[] {
    const deck: Tile[] = [];

    // Suits 1-9, 4 of each
    for (const suit of SUITS) {
        for (let val = 1; val <= 9; val++) {
            for (let i = 0; i < 4; i++) {
                deck.push({
                    id: `${suit}_${val}_${i}`,
                    type: 'suit',
                    value: val,
                    suit: suit
                });
            }
        }
    }

    // Honors, 4 of each
    for (const honor of HONORS) {
        for (let i = 0; i < 4; i++) {
            deck.push({
                id: `${honor}_${i}`,
                type: 'honor',
                value: honor
            });
        }
    }

    return deck;
}

// Pretty print helper (Simplified Chinese)
export function getTileName(tile: Tile): string {
    if (tile.type === 'suit') {
        const suitMap: Record<Suit, string> = { 'wan': '万', 'bin': '筒', 'tiao': '条' };
        return `${tile.value}${suitMap[tile.suit!]}`;
    } else {
        const honorMap: Record<string, string> = {
            'dong': '东', 'nan': '南', 'xi': '西', 'bei': '北',
            'zhong': '中', 'fa': '发', 'bai': '白'
        };
        return honorMap[String(tile.value)];
    }
}

export function getTileEmoji(tile: Tile): string {
    if (tile.type === 'suit') {
        // Unicode Mahjong tiles: 1F000 - 1F02B
        // Wan (Characters): 1F007 (1) - 1F00F (9)  -> 0x1F007 + val - 1
        // Tiao (Bamboo): 1F010 (1) - 1F018 (9)    -> 0x1F010 + val - 1
        // Bin (Dots): 1F019 (1) - 1F021 (9)       -> 0x1F019 + val - 1

        let base = 0;
        if (tile.suit === 'wan') base = 0x1F007;
        if (tile.suit === 'tiao') base = 0x1F010;
        if (tile.suit === 'bin') base = 0x1F019;

        return String.fromCodePoint(base + (tile.value as number) - 1);
    } else {
        // Winds: E, S, W, N -> 1F000 - 1F003
        // Dragons: Red, Green, White -> 1F004 - 1F006
        const honorMap: Record<string, number> = {
            'dong': 0x1F000,
            'nan': 0x1F001,
            'xi': 0x1F002,
            'bei': 0x1F003,
            'zhong': 0x1F004, // Red
            'fa': 0x1F005,    // Green
            'bai': 0x1F006    // White
        };
        return String.fromCodePoint(honorMap[String(tile.value)]);
    }
}
