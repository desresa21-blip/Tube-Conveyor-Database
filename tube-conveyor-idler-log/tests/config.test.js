import { test, assertEqual, assertTrue } from './assert.js';
import { TOTAL_GALLERIES, TOTAL_PPS, HEX_SLOTS, STOCK_CATEGORIES } from '../src/config.js';

test('config defines 249 galleries, 10 PPs, 12 clockwise hex slots, and 4 stock buckets', () => {
  assertEqual(TOTAL_GALLERIES, 249);
  assertEqual(TOTAL_PPS, 10);
  assertEqual(HEX_SLOTS.length, 12);
  assertEqual(STOCK_CATEGORIES.length, 4);
  assertEqual(HEX_SLOTS[0].num, 1);
  assertEqual(HEX_SLOTS[0].strand, 'Upper');
  assertEqual(HEX_SLOTS[6].num, 7);
  assertEqual(HEX_SLOTS[6].strand, 'Lower');
  assertTrue(HEX_SLOTS[10].side === 'Kiri', 'Idler 11 should be on Kiri side');
});
