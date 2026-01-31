
import { canHu } from '../src/core/rules';
import { Tile } from '../src/core/tiles';

function makeHand(strCodes: string[]): Tile[] {
    return strCodes.map((s, i) => {
        // format: 1m (1 wan), 5p (5 bin), 9s (9 tiao), z1 (dong)... z7 (bai)
        const typeChar = s.slice(-1);
        const valChar = s.slice(0, -1);

        let type: 'suit' | 'honor' = 'suit';
        let suit: any = undefined;
        let value: any = parseInt(valChar);

        if (typeChar === 'm') suit = 'wan';
        if (typeChar === 'p') suit = 'bin';
        if (typeChar === 's') suit = 'tiao';
        if (typeChar === 'z') {
            type = 'honor';
            const honorMap = ['dong', 'nan', 'xi', 'bei', 'zhong', 'fa', 'bai'];
            value = honorMap[parseInt(valChar) - 1];
        }

        return { id: `test_${i}`, type, suit, value };
    });
}

const cases = [
    {
        name: "Standard Hu (7 pairs? No, 4 sets + 1 pair)",
        hand: ["1m", "1m", "1m", "2m", "3m", "4m", "5p", "5p", "5p", "9s", "9s", "9s", "1z", "1z"],
        expect: true
    },
    {
        name: "Bad Hand",
        hand: ["1m", "2m", "4m", "5p", "6p", "8s", "9s", "1z", "2z", "3z", "4z", "5z", "6z", "7z"],
        expect: false
    },
    {
        name: "Hu with Joker (Bai/z7) as Pair",
        hand: ["1m", "1m", "1m", "2m", "3m", "4m", "5p", "5p", "5p", "9s", "9s", "9s", "7z", "1z"],
        // 13 tiles + 1 joker(7z/Bai).
        // 7z is Joker. 1z needs a match.
        // Wait, 1z is single. Joker maps to 1z -> Pair 1z.
        // Sets: 111m, 234m, 555p, 999s.
        // User has 14 tiles.
        expect: true
    },
    {
        name: "Hu with Joker completing Sequence",
        hand: ["1m", "2m", "7z", "5p", "5p", "5p", "9s", "9s", "9s", "1z", "1z", "2z", "2z", "2z"],
        // 1m, 2m, Joker -> 123m
        // 555p
        // 999s
        // 11z Pair
        // 222z
        expect: true
    },
    {
        name: "Hu with multiple Jokers",
        hand: ["1m", "2m", "7z", "7z", "5p", "5p", "9s", "9s", "9s", "1z", "1z", "2z", "2z", "2z"],
        // 1m, 2m + J -> 123m
        // 5p, 5p + J -> 555p
        // ...
        expect: true
    },
    {
        name: "Seven Pairs (No Jokers)",
        hand: ["1m", "1m", "3m", "3m", "5p", "5p", "9s", "9s", "1z", "1z", "2z", "2z", "3z", "3z"],
        expect: true
    },
    {
        name: "Seven Pairs (With Joker)",
        hand: ["1m", "7z", "3m", "3m", "5p", "5p", "9s", "9s", "1z", "1z", "2z", "2z", "3z", "3z"],
        expect: true
    }
];

cases.forEach(c => {
    const tiles = makeHand(c.hand);
    const result = canHu(tiles);
    console.log(`[${result === c.expect ? 'PASS' : 'FAIL'}] ${c.name}: Expected ${c.expect}, Got ${result}`);
});
