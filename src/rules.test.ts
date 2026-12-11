import { describe, expect, it } from 'vitest';
import type { Policy, PrivacyRequest } from './types';
import {
  canApproveRequest,
  canDenyRequest,
  filterAndSortRequests,
  getBlockedAccessRequests,
  getBlockingDeletionRequests,
  getDeadlineState,
} from './rules';

const policies: Policy[] = [
  { id: 'pol-001', name: 'Default Access Policy', request_type: 'access', deadline_days: 30 },
  { id: 'pol-002', name: 'Right to Erasure Policy', request_type: 'deletion', deadline_days: 45 },
];
const policyMap = new Map(policies.map((p) => [p.id, p]));

const baseRequests: PrivacyRequest[] = [
  {
    id: 'req-009',
    name: 'Jonas Weber',
    email: 'j.weber@example.com',
    request_type: 'access',
    status: 'pending',
    submitted_at: '2026-03-20T12:00:00.000Z',
    assigned_to: 'sarah@company.com',
    policy_id: 'pol-001',
  },
  {
    id: 'req-010',
    name: 'Jonas Weber',
    email: 'J.WEBER@example.com',
    request_type: 'deletion',
    status: 'in_progress',
    submitted_at: '2026-03-08T09:00:00.000Z',
    assigned_to: 'priya@company.com',
    policy_id: 'pol-002',
  },
  {
    id: 'req-007',
    name: 'Grace Unassigned',
    email: 'grace.u@example.com',
    request_type: 'deletion',
    status: 'pending',
    submitted_at: '2026-03-22T07:45:00.000Z',
    assigned_to: null,
    policy_id: null,
  },
  {
    id: 'req-023',
    name: 'Will Chen',
    email: 'w.chen@example.com',
    request_type: 'access',
    status: 'pending',
    submitted_at: '2026-03-19T15:30:00.000Z',
    assigned_to: 'sarah@company.com',
    policy_id: 'pol-004',
  },
];

describe('deletion-blocks-access conflict rule', () => {
  it('blocks approving an access request when an active deletion exists for the same email (case-insensitive)', () => {
    const accessReq = baseRequests[0];
    const blockers = getBlockingDeletionRequests(accessReq, baseRequests);
    expect(blockers.map((r) => r.id)).toEqual(['req-010']);
    expect(canApproveRequest(accessReq, baseRequests)).toBe(false);
    expect(canDenyRequest(accessReq)).toBe(true);
  });

  it('unblocks the access request once the deletion request is approved or denied', () => {
    const resolved = baseRequests.map((r) =>
      r.id === 'req-010' ? { ...r, status: 'approved' as const } : r,
    );
    expect(getBlockingDeletionRequests(resolved[0], resolved)).toHaveLength(0);
    expect(canApproveRequest(resolved[0], resolved)).toBe(true);
  });

  it('surfaces inverse blocked access requests on the active deletion request', () => {
    const deletionReq = baseRequests[1];
    expect(getBlockedAccessRequests(deletionReq, baseRequests).map((r) => r.id)).toEqual([
      'req-009',
    ]);
    expect(canApproveRequest(deletionReq, baseRequests)).toBe(true);
  });

  it('does not block portability requests when a deletion request is active', () => {
    const portabilityReq: PrivacyRequest = {
      ...baseRequests[0],
      id: 'req-099',
      request_type: 'portability',
    };
    expect(getBlockingDeletionRequests(portabilityReq, [...baseRequests, portabilityReq])).toEqual([]);
  });
});

describe('getDeadlineState edge cases', () => {
  const now = new Date('2026-04-25T00:00:00.000Z');

  it('handles null policy_id gracefully', () => {
    const state = getDeadlineState(baseRequests[2], policyMap, now);
    expect(state).toEqual({ kind: 'missing_policy', reason: 'none', policyId: null });
  });

  it('handles dangling policy_id (pol-004) gracefully', () => {
    const state = getDeadlineState(baseRequests[3], policyMap, now);
    expect(state).toEqual({ kind: 'missing_policy', reason: 'not_found', policyId: 'pol-004' });
  });

  it('flags overdue active requests accurately', () => {
    const state = getDeadlineState(baseRequests[0], policyMap, now);
    expect(state.kind).toBe('overdue');
    if (state.kind === 'overdue') {
      expect(state.daysOverdue).toBeGreaterThan(0);
    }
  });
});

describe('filterAndSortRequests', () => {
  it('filters to conflict pairs only when onlyConflicts is enabled', () => {
    const result = filterAndSortRequests(baseRequests, policyMap, {
      status: 'all',
      requestType: 'all',
      onlyConflicts: true,
      onlyOverdue: false,
      searchQuery: '',
      sortBy: 'newest',
    });
    expect(result.map((r) => r.id).sort()).toEqual(['req-009', 'req-010']);
  });
});
