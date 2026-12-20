import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cacheFileName } from './githubCache.js';

test('builds a plain filename from a normal username', () => {
    assert.equal(cacheFileName('torvalds'), 'github-torvalds.json');
});

test('strips characters that are not safe in a filename', () => {
    assert.equal(cacheFileName('../../etc/passwd'), 'github-______etc_passwd.json');
});
