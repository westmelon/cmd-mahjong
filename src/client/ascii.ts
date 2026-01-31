import { Tile, Suit } from '../core/tiles';

export const ASCII_TEMPLATE = [
    "┌─────────┐",
    "│         │",
    "│  CONTENT  │",
    "│         │",
    "└─────────┘"
];

function center(text: string, width: number): string {
    const pad = Math.max(0, width - text.length);
    const left = Math.floor(pad / 2);
    const right = pad - left;
    return " ".repeat(left) + text + " ".repeat(right);
}

export function getBigTileArt(tile: Tile): string[] {
    const art = [...ASCII_TEMPLATE];
    let content = "";

    if (tile.type === 'suit') {
        const val = tile.value;
        if (tile.suit === 'wan') content = `${val} Wan`;
        if (tile.suit === 'bin') content = `${val} Bin`;
        if (tile.suit === 'tiao') content = `${val} Tiao`;
    } else {
        const map: Record<string, string> = {
            'dong': 'EAST', 'nan': 'SOUTH', 'xi': 'WEST', 'bei': 'NORTH',
            'zhong': 'RED', 'fa': 'GREEN', 'bai': 'WHITE'
        };
        content = map[String(tile.value)] || String(tile.value);
    }

    // Replace line 2 (index 2)
    // Actually template has 5 lines, index 2 is middle.
    // Let's make it 3 lines of content
    // Line 1: empty
    // Line 2: Value
    // Line 3: Type/Suit

    const bigArt = [
        "┌─────────┐",
        "│         │",
        "│         │",
        "│         │",
        "└─────────┘"
    ];

    // Customize logic based on type for better visuals
    if (tile.type === 'suit') {
        bigArt[2] = `│    ${tile.value}    │`;
        const suitIcon = tile.suit === 'wan' ? '万' : (tile.suit === 'bin' ? '●' : '║');
        bigArt[3] = `│    ${suitIcon}    │`;
    } else {
        const cnMap: Record<string, string> = {
            'dong': '东', 'nan': '南', 'xi': '西', 'bei': '北',
            'zhong': '中', 'fa': '发', 'bai': '白'
        };
        bigArt[2] = `│    ${cnMap[String(tile.value)]}    │`;
    }

    return bigArt;
}
