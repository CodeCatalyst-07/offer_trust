import { describe, expect, it } from 'vitest';
import { DEFAULT_ROLE, ROLES, roleFromClaims, roleSchema } from '../../src/shared/index.js';

describe('roleFromClaims', () => {
  it.each(ROLES)('returns %s when the claim is that role', (role) => {
    expect(roleFromClaims({ role })).toBe(role);
  });

  it.each([
    ['undefined', undefined],
    ['null', null],
    ['a string', 'moderator'],
    ['a number', 7],
    ['an array', ['moderator']],
    ['an empty object', {}],
    ['a missing role claim', { uid: 'u1', email_verified: true }],
    ['a null role', { role: null }],
    ['a numeric role', { role: 1 }],
    ['an unknown role', { role: 'admin' }],
    ['a wrong-case role', { role: 'ADMIN' }],
    ['a wrong-case valid role', { role: 'Moderator' }],
    ['a padded role', { role: ' hr ' }],
    ['a nested role', { role: { name: 'moderator' } }],
    ['a role array', { role: ['moderator'] }],
  ])('defaults to candidate for %s', (_label, claims) => {
    expect(roleFromClaims(claims)).toBe('candidate');
  });

  it('ignores an inherited role property', () => {
    const claims = Object.create({ role: 'moderator' }) as unknown;
    expect(roleFromClaims(claims)).toBe(DEFAULT_ROLE);
  });

  it('keeps candidate as the default role', () => {
    expect(DEFAULT_ROLE).toBe('candidate');
    expect(roleSchema.options).toEqual(['candidate', 'hr', 'company', 'moderator']);
  });
});
