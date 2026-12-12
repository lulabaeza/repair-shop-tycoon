import { describe, expect, it } from 'vitest';
import { composeReport } from '../src/ui/bugReport';

describe('bug report text', () => {
  it('has the player’s words, recent errors and the save code', () => {
    const text = composeReport({
      description: '  The tablet never arrives.  ',
      errors: [{ at: 12, message: 'TypeError: x is undefined' }],
      saveCode: 'RST1:abc',
    });
    expect(text).toBe(
      ['Repair Shop Tycoon bug report', '', 'The tablet never arrives.', '', 'Recent errors:', '- [12s] TypeError: x is undefined', '', 'Save code:', 'RST1:abc'].join('\n'),
    );
  });

  it('says so when there is nothing to add, and leaves the save code out when asked', () => {
    const text = composeReport({ description: '', errors: [], saveCode: null });
    expect(text).toContain('(no description)');
    expect(text).toContain('Recent errors: none');
    expect(text).not.toContain('Save code');
  });
});
