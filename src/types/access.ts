// Where a request stands against invite-only access (spec Q-AUTH-1, T-10).
// `blocked`: signed in, but the account or its Business is not active, or the
// person is not a member of any Business.
export type AccessStatus = 'signed_out' | 'blocked' | 'allowed';
