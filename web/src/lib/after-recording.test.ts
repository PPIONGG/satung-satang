import { describe, expect, it } from 'vitest';
import { pageAfterRecording } from './after-recording';

const saved = { id: 'e1', date: '2026-11-28' } as const;

describe('หน้าหลังบันทึกรายการจากแผง', () => {
  it('shows the entries list of the saved entry’s cycle with that entry marked as just recorded', () => {
    expect(pageAfterRecording('/entries', saved)).toBe('/entries?cycle=2026-11-28&recorded=e1');
  });

  it('stays on any other screen as it is, so the figures there refresh in place', () => {
    expect(pageAfterRecording('/', saved)).toBeNull();
    expect(pageAfterRecording('/food-budget', saved)).toBeNull();
    expect(pageAfterRecording('/entries/e9', saved)).toBeNull();
  });
});
