import { expect, it } from 'vitest';
import {
  DEFAULT_SCREEN,
  DEVICES,
  nameOfScreen,
  placeScreen,
  readScreen,
  toScreen,
  turnScreen,
} from '../src/game/screens.js';

const SPACE = { width: 1000, height: 500 };

it('takes small numbers as a ratio, and large ones as pixels', () => {
  expect(toScreen(16, 9)).toBe('16:9');
  expect(toScreen(2.35, 1)).toBe('2.35:1');
  expect(toScreen(500, 700)).toBe('500x700');
  for (const [width, height] of [
    [0, 9],
    [16, 900],
    [150, 150],
    [500.5, 700],
    [9000, 700],
    [Number.NaN, 700],
  ] as const) {
    expect(toScreen(width, height)).toBeNull();
  }
});

it('fills the window without a screen, or with one that nobody can read', () => {
  for (const screen of [DEFAULT_SCREEN, 'Phone, upright', '1x1', '500x700px']) {
    expect(readScreen(screen)).toBeNull();
    expect(placeScreen(screen, SPACE)).toBeNull();
    expect(nameOfScreen(screen)).toBe('Whole window');
  }
});

it('makes a large screen smaller, and never a small one larger', () => {
  expect(placeScreen('402x874', SPACE)).toEqual({ width: 402, height: 874, scale: 500 / 874 });
  expect(placeScreen('400x300', SPACE)).toEqual({ width: 400, height: 300, scale: 1 });
});

it('gives a ratio all the space that it can have', () => {
  expect(placeScreen('1:1', SPACE)).toEqual({ width: 500, height: 500, scale: 1 });
  expect(placeScreen('4:1', SPACE)).toEqual({ width: 1000, height: 250, scale: 1 });
});

it('names a device also when it is turned', () => {
  expect(nameOfScreen('402x874')).toBe('iPhone');
  expect(nameOfScreen(turnScreen('402x874'))).toBe('iPhone, sideways');
  expect(nameOfScreen(turnScreen('1440x900'))).toBe('Laptop, upright');
  expect(nameOfScreen('500x700')).toBe('500 × 700');
  expect(turnScreen(turnScreen('16:9'))).toBe('16:9');
});

it('has only devices that it can show, each with its own size', () => {
  const all = DEVICES.flatMap(({ devices }) => devices);
  const screens = all.map(({ width, height }) => toScreen(width, height));
  expect(screens).not.toContain(null);
  expect(new Set(screens).size).toBe(all.length);
});
