import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shortcutKeys } from '../src/shortcut.js';

test('splits a Windows-style shortcut into its keys', () => {
  assert.deepEqual(shortcutKeys('Alt+Shift+F', false), ['Alt', 'Shift', 'F']);
});

test('renders a Mac shortcut with the symbols a Mac user reads', () => {
  assert.deepEqual(shortcutKeys('Command+Shift+F', true), ['⌘', '⇧', 'F']);
});

test('accepts the symbol string Chrome already hands back on macOS', () => {
  assert.deepEqual(shortcutKeys('⌘⇧F', true), ['⌘', '⇧', 'F']);
});

test('maps every modifier Chrome allows on a Mac', () => {
  assert.deepEqual(shortcutKeys('MacCtrl+Alt+K', true), ['⌃', '⌥', 'K']);
});

test('leaves modifier names spelled out away from a Mac', () => {
  assert.deepEqual(shortcutKeys('Ctrl+Shift+Y', false), ['Ctrl', 'Shift', 'Y']);
});

test('reports no keys when Chrome could not register the shortcut', () => {
  assert.deepEqual(shortcutKeys('', true), []);
  assert.deepEqual(shortcutKeys(undefined, false), []);
});
