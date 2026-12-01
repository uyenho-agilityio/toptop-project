import { describe, expect, it } from 'vitest';
import { invitationLink, invitationStatus } from '../invitation';

const HOUR = 60 * 60 * 1000;
const now = new Date('2026-12-01T12:00:00Z');
const inAWeek = new Date(now.getTime() + 7 * 24 * HOUR);
const anHourAgo = new Date(now.getTime() - HOUR);

describe('invitationStatus', () => {
  it('should show a pending, unexpired invitation as Invited', () => {
    expect(
      invitationStatus({ status: 'pending', expiresAt: inAWeek }, now),
    ).toBe('invited');
  });

  it('should show an accepted invitation as Accepted, even after it expires', () => {
    expect(
      invitationStatus({ status: 'accepted', expiresAt: anHourAgo }, now),
    ).toBe('accepted');
  });

  it('should show a canceled invitation as Revoked', () => {
    expect(
      invitationStatus({ status: 'canceled', expiresAt: inAWeek }, now),
    ).toBe('revoked');
  });

  it('should show a pending invitation past its expiry as Expired', () => {
    expect(
      invitationStatus({ status: 'pending', expiresAt: anHourAgo }, now),
    ).toBe('expired');
  });
});

describe('invitationLink', () => {
  it('should build the accept link from the app address and the token', () => {
    expect(invitationLink('https://toptop.example', 'abc_DEF-123')).toBe(
      'https://toptop.example/invite/abc_DEF-123',
    );
  });

  it('should not add a second slash when the app address ends with one', () => {
    expect(invitationLink('https://toptop.example/', 'tok')).toBe(
      'https://toptop.example/invite/tok',
    );
  });
});
