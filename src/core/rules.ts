import { Tile, Suit } from './tiles';

// Helper to count tiles by ID signature (suit + value)
export function getTileCounts(tiles: Tile[]) {
    const counts: Record<string, number> = {};
    for (const t of tiles) {
        const key = t.type === 'suit' ? `${t.suit}_${t.value}` : `honor_${t.value}`;
        counts[key] = (counts[key] || 0) + 1;
    }
    return counts;
}

export function canHu(hand: Tile[]): boolean {
    if (hand.length % 3 !== 2) return false; // Standard 14 tiles (or 14, 11, 8, 5, 2)

    if (hand.length === 14 && checkSevenPairs(hand)) return true;

    // Separate Jokers (White Dragon 'bai')
    const nonJokers = hand.filter(t => !(t.type === 'honor' && t.value === 'bai'));
    const jokerCount = hand.length - nonJokers.length;

    const counts = getTileCounts(nonJokers);

    // Strategy: iterate over all possible pairs
    // Case 1: Pair is made of two normal tiles
    const keys = Object.keys(counts);
    for (const pairKey of keys) {
        if (counts[pairKey] >= 2) {
            const newCounts = { ...counts };
            newCounts[pairKey] -= 2;
            if (checkSets(newCounts, jokerCount)) return true;
        }
    }

    // Case 2: Pair is made of 1 normal tile + 1 Joker
    if (jokerCount >= 1) {
        for (const pairKey of keys) {
            const newCounts = { ...counts };
            newCounts[pairKey] -= 1;
            if (checkSets(newCounts, jokerCount - 1)) return true;
        }
    }

    // Case 3: Pair is made of 2 Jokers
    if (jokerCount >= 2) {
        if (checkSets({ ...counts }, jokerCount - 2)) return true;
    }

    return false;
}

function checkSevenPairs(hand: Tile[]): boolean {
    if (hand.length !== 14) return false;

    const nonJokers = hand.filter(t => !(t.type === 'honor' && t.value === 'bai'));
    const jokerCount = hand.length - nonJokers.length;
    const counts = getTileCounts(nonJokers);

    let neededJokers = 0;
    for (const key in counts) {
        if (counts[key] % 2 !== 0) {
            neededJokers++;
        }
    }

    return jokerCount >= neededJokers;
}

function checkSets(counts: Record<string, number>, jokers: number): boolean {
    // Basic recursion to check if remaining tiles + jokers can form sets (AAA or ABC)
    // We process suit by suit just like before, but passing jokers along?
    // Actually, jokers are global. It's safer to process all groups.
    // Optimization: Process groups one by one.

    // 1. Filter out empty counts
    const keys = Object.keys(counts).filter(k => counts[k] > 0);
    if (keys.length === 0) return jokers % 3 === 0; // If no tiles, remaining jokers must form sets (3, 6...)

    // Heuristc: Pick the first available tile key
    const firstKey = keys[0];
    const firstCount = counts[firstKey];

    // Is it Honor or Suit?
    const isHonor = firstKey.startsWith('honor_');
    const [type, valStr] = firstKey.split('_');
    const val = parseInt(valStr);

    // Try to form a Triplet (AAA)
    // We need 3 tiles total. We have `firstCount` of this tile.
    // Need: Math.max(0, 3 - firstCount) jokers.
    const needForTrip = Math.max(0, 3 - firstCount);
    if (jokers >= needForTrip) {
        // Correct approach: Subtract 3 from current tile count
        const usedTiles = Math.min(3, firstCount);
        const usedJokers = 3 - usedTiles;

        const nextCounts = { ...counts };
        nextCounts[firstKey] -= usedTiles;
        if (nextCounts[firstKey] === 0) delete nextCounts[firstKey];

        if (checkSets(nextCounts, jokers - usedJokers)) return true;
    }

    // Try to form a Sequence (ABC) - Suits Only
    if (!isHonor) {
        // We need (val, val+1, val+2)
        // We definitely use one 'val'.
        // Check val+1
        const key2 = `${type}_${val + 1}`;
        const count2 = counts[key2] || 0;

        // Check val+2
        const key3 = `${type}_${val + 2}`;
        const count3 = counts[key3] || 0;

        // Valid sequence range (1-9)
        if (val <= 7) {
            // We need 1 of each.
            // Cost in jokers: (1 if count2==0) + (1 if count3==0)
            const jokerCost = (count2 > 0 ? 0 : 1) + (count3 > 0 ? 0 : 1);

            if (jokers >= jokerCost) {
                const nextSeqCounts = { ...counts };
                nextSeqCounts[firstKey]--;
                if (nextSeqCounts[firstKey] === 0) delete nextSeqCounts[firstKey];

                if (count2 > 0) {
                    nextSeqCounts[key2]--;
                    if (nextSeqCounts[key2] === 0) delete nextSeqCounts[key2];
                }

                if (count3 > 0) {
                    nextSeqCounts[key3]--;
                    if (nextSeqCounts[key3] === 0) delete nextSeqCounts[key3];
                }

                if (checkSets(nextSeqCounts, jokers - jokerCost)) return true;
            }
        }
    }

    return false;
}

export function canPong(hand: Tile[], discard: Tile): boolean {
    let count = 0;
    for (const t of hand) {
        if (t.type === discard.type && t.value === discard.value && t.suit === discard.suit) {
            count++;
        }
    }
    return count >= 2;
}

export function canKong(hand: Tile[], discard: Tile): boolean {
    let count = 0;
    for (const t of hand) {
        if (t.type === discard.type && t.value === discard.value && t.suit === discard.suit) {
            count++;
        }
    }
    return count >= 3;
}

// Check for concealed kong (An Gang)
export function canAnKong(hand: Tile[]): Tile[] {
    const counts = getTileCounts(hand);
    const kongs: Tile[] = [];
    for (const key of Object.keys(counts)) {
        if (counts[key] === 4) {
            const isHonor = key.startsWith('honor_');
            if (isHonor) {
                kongs.push({ id: 'dummy', type: 'honor', value: key.split('_')[1] });
            } else {
                const [suit, val] = key.split('_');
                kongs.push({ id: 'dummy', type: 'suit', suit: suit as any, value: parseInt(val) });
            }
        }
    }
    return kongs;
}

// Check for Chow (Chi) - Only from player immediately before (handled by server logic, here just check tile validity)
export function canChow(hand: Tile[], discard: Tile): Tile[][] {
    if (discard.type !== 'suit') return []; // Honors cannot be chowed

    const validSets: Tile[][] = [];
    const val = discard.value as number;
    const suit = discard.suit;

    // Check for [x-2, x-1, x]
    // Check for [x-1, x, x+1]
    // Check for [x, x+1, x+2]

    // We need to find specific tiles in hand
    const find = (v: number) => hand.find(t => t.suit === suit && t.value === v);

    // Sequence 1: val-2, val-1
    const m2 = find(val - 2);
    const m1 = find(val - 1);
    if (m2 && m1) validSets.push([m2, m1]);

    // Sequence 2: val-1, val+1
    const p1 = find(val + 1);
    if (m1 && p1) validSets.push([m1, p1]);

    // Sequence 3: val+1, val+2
    const p2 = find(val + 2);
    if (p1 && p2) validSets.push([p1, p2]);

    return validSets;
}
