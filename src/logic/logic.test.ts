import { describe, expect, it } from 'vitest';
import { matchName } from './names';
import { labelFor } from './scoring';
import { dayKey, weekKey } from './day';

const kathryn = { firstName: 'Kathryn', lastName: 'Walsh' };
describe('name matching', () => {
  it('reads letters without a plain form, and other spellings, as fully correct', () => {
    expect(matchName('Duc', { firstName: 'Đức', lastName: 'Trần' })).toMatchObject({ correct: true, close: false });
    expect(matchName('dang khoa tran', { firstName: 'Đăng Khoa', lastName: 'Trần' })).toEqual({ correct: true, close: false, lastName: true });
    const mohamed = { firstName: 'Mohamed', altSpellings: ['Muhammad'], lastName: 'Salem' };
    expect(matchName('Muhammad Salem', mohamed)).toEqual({ correct: true, close: false, lastName: true });
  });
  it('accepts exact, case and accents', () => {
    expect(matchName('kathryn', kathryn)).toEqual({ correct: true, close: false, lastName: false });
    expect(matchName('José', { firstName: 'José', lastName: 'Ruiz' }).correct).toBe(true);
    expect(matchName('jose', { firstName: 'José', lastName: 'Ruiz' }).close).toBe(false);
  });
  it('accepts close misspellings with a flag', () => {
    expect(matchName('Katherine', kathryn)).toMatchObject({ correct: true, close: true });
    expect(matchName('Kim', { firstName: 'Tim', lastName: 'X' }).correct).toBe(false);
    expect(matchName('Jon', { firstName: 'John', lastName: 'X' })).toMatchObject({ correct: true, close: true });
  });
  it('gives the last-name bonus', () => {
    expect(matchName('Kathryn Walsh', kathryn).lastName).toBe(true);
    expect(matchName('Kathryn Welsh', kathryn).lastName).toBe(true);
    expect(matchName('Kathryn Smith', kathryn).lastName).toBe(false);
  });
  it('handles two-word first names and nicknames', () => {
    const ma = { firstName: 'Mark Anthony', lastName: 'Sy' };
    expect(matchName('Mark Anthony', ma).correct).toBe(true);
    expect(matchName('markanthony sy', ma)).toMatchObject({ correct: true, lastName: true });
    const jun = { firstName: 'Rogelio', nickname: 'Jun', lastName: 'Santos' };
    expect(matchName('Jun', jun).correct).toBe(true);
    expect(matchName('Rogelio Santos', jun)).toMatchObject({ correct: true, lastName: true });
    expect(matchName('Ji woo', { firstName: 'Ji-woo', lastName: 'Kim' }).correct).toBe(true);
  });
  it('rejects empty and wrong answers', () => {
    expect(matchName('', kathryn).correct).toBe(false);
    expect(matchName('Margaret', kathryn).correct).toBe(false);
  });
});

describe('scoring', () => {
  it('labels climb', () => {
    expect(labelFor(10)).toBe('Warmed up');
    expect(labelFor(85)).toBe('Excellent');
    expect(labelFor(200)).toBe('Cosmic Genius');
  });
});

describe('days', () => {
  it('a day runs from 4 AM', () => {
    expect(dayKey(new Date(2026, 11, 19, 3, 59))).toBe('2026-12-18');
    expect(dayKey(new Date(2026, 11, 19, 4, 0))).toBe('2026-12-19');
  });
  it('weeks start Monday', () => {
    expect(weekKey(new Date(2026, 11, 19, 12))).toBe('2026-12-14');
    expect(weekKey(new Date(2026, 11, 21, 3))).toBe('2026-12-14');
    expect(weekKey(new Date(2026, 11, 21, 5))).toBe('2026-12-21');
  });
});

describe('sound-alikes', () => {
  it('does not confuse short similar names', () => {
    const others = new Set(['dana', 'diana']);
    expect(matchName('Dana', { firstName: 'Diana', lastName: 'X' }, others).correct).toBe(false);
    expect(matchName('Dianna', { firstName: 'Diana', lastName: 'X' }, others).correct).toBe(true);
  });
});
