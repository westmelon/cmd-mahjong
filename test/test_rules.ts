import { canHu, canPong } from '../src/core/rules';
import { Tile } from '../src/core/tiles';

function createTile(str: string): Tile {
    // str format: "1wan", "dong"
    // simplistic parser helper
    if (['dong', 'nan', 'xi', 'bei', 'zhong', 'fa', 'bai'].includes(str)) {
        return { id: 'test', type: 'honor', value: str };
    }
    const val = parseInt(str[0]);
    const suitStr = str.slice(1);
    return { id: 'test', type: 'suit', value: val, suit: suitStr as any };
}

function testHu() {
    console.log("Testing Hu...");
    // 11, 123, 123, 123, 123
    const handStr = [
        "1wan", "1wan",
        "1wan", "2wan", "3wan",
        "4bin", "5bin", "6bin",
        "7tiao", "8tiao", "9tiao",
        "dong", "dong", "dong"
    ];
    const hand = handStr.map(createTile);
    const result = canHu(hand);
    console.log(`Test 1 (Standard Hand): ${result ? 'PASS' : 'FAIL'}`);

    // Bad hand
    const badHandStr = [
        "1wan", "2wan",
        "1wan", "2wan", "3wan",
        "4bin", "5bin", "6bin",
        "7tiao", "8tiao", "9tiao",
        "dong", "dong", "xi" // invalid set
    ];
    const badHand = badHandStr.map(createTile);
    const badResult = canHu(badHand);
    console.log(`Test 2 (Bad Hand): ${!badResult ? 'PASS' : 'FAIL'}`);
}

testHu();
