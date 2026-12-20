import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rectsOverlap } from './overlap.js';

test('disjoint rects do not overlap', () => {
  assert.equal(rectsOverlap({x:0,y:0,width:10,height:10}, {x:20,y:20,width:10,height:10}), false);
});

test('overlapping rects overlap', () => {
  assert.equal(rectsOverlap({x:0,y:0,width:10,height:10}, {x:5,y:5,width:10,height:10}), true);
});

test('edge-touching rects do not overlap', () => {
  assert.equal(rectsOverlap({x:0,y:0,width:10,height:10}, {x:10,y:0,width:10,height:10}), false);
});
