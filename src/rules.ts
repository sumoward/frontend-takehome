import type {
  DeadlineState,
  Policy,
  PrivacyRequest,
  RequestFilters,
  RequestStatus,
} from './types';

const MS_PER_DAY = 1000 * 60 * 60 * 24;
const ACTIVE_STATUSES = new Set<RequestStatus>(['pending', 'in_progress']);

export function normalizeEmail(email: string | null | undefined): string {
  return (email ?? '').trim().toLowerCase();
}

export function isActiveStatus(status: RequestStatus): boolean {
  return ACTIVE_STATUSES.has(status);
}

/**
 * Business rule:
 * A pending or in_progress deletion request for a given email address
 * blocks approval of any access request for the same email.
 */
export function getBlockingDeletionRequests(
  request: PrivacyRequest,
  allRequests: PrivacyRequest[],
): PrivacyRequest[] {
  if (request.request_type !== 'access') {
    return [];
  }

  const targetEmail = normalizeEmail(request.email);
  if (!targetEmail) return [];

  return allRequests.filter(
    (other) =>
      other.id !== request.id &&
      other.request_type === 'deletion' &&
      isActiveStatus(other.status) &&
      normalizeEmail(other.email) === targetEmail,
  );
}

/**
 * Inverse lookup: if this is an active deletion request, returns any access
 * requests for the same email that it currently blocks.
 */
export function getBlockedAccessRequests(
  request: PrivacyRequest,
  allRequests: PrivacyRequest[],
): PrivacyRequest[] {
  if (request.request_type !== 'deletion' || !isActiveStatus(request.status)) {
    return [];
  }

  const targetEmail = normalizeEmail(request.email);
  if (!targetEmail) return [];

  return allRequests.filter(
    (other) =>
      other.id !== request.id &&
      other.request_type === 'access' &&
      isActiveStatus(other.status) &&
      normalizeEmail(other.email) === targetEmail,
  );
}

export function canApproveRequest(
  request: PrivacyRequest,
  allRequests: PrivacyRequest[],
): boolean {
  if (!isActiveStatus(request.status)) return false;
  return getBlockingDeletionRequests(request, allRequests).length === 0;
}

export function canDenyRequest(request: PrivacyRequest): boolean {
  return isActiveStatus(request.status);
}

export function getRelatedRequestsForEmail(
  request: PrivacyRequest,
  allRequests: PrivacyRequest[],
): PrivacyRequest[] {
  const email = normalizeEmail(request.email);
  if (!email) return [];
  return allRequests.filter(
    (other) => other.id !== request.id && normalizeEmail(other.email) === email,
  );
}

/**
 * Computes deadline status, gracefully handling missing (`policy_id: null`) or
 * dangling (`policy_id: "pol-004"`) policy references.
 */
export function getDeadlineState(
  request: PrivacyRequest,
  policyMap: Map<string, Policy>,
  now: Date = new Date(),
): DeadlineState {
  if (!request.policy_id) {
    return { kind: 'missing_policy', reason: 'none', policyId: null };
  }

  const policy = policyMap.get(request.policy_id);
  if (!policy) {
    return {
      kind: 'missing_policy',
      reason: 'not_found',
      policyId: request.policy_id,
    };
  }

  const submitted = new Date(request.submitted_at);
  const dueDate = new Date(submitted.getTime() + policy.deadline_days * MS_PER_DAY);

  if (!isActiveStatus(request.status)) {
    return { kind: 'resolved', dueDate };
  }

  const diffDays = Math.ceil((dueDate.getTime() - now.getTime()) / MS_PER_DAY);
  if (diffDays < 0) {
    return { kind: 'overdue', daysOverdue: Math.abs(diffDays), dueDate };
  }
  if (diffDays <= 7) {
    return { kind: 'due_soon', daysRemaining: diffDays, dueDate };
  }
  return { kind: 'on_track', daysRemaining: diffDays, dueDate };
}

export function filterAndSortRequests(
  requests: PrivacyRequest[],
  policyMap: Map<string, Policy>,
  filters: RequestFilters,
  now: Date = new Date(),
): PrivacyRequest[] {
  const query = filters.searchQuery.trim().toLowerCase();

  const filtered = requests.filter((req) => {
    if (filters.status === 'active' && !isActiveStatus(req.status)) {
      return false;
    }
    if (
      filters.status !== 'all' &&
      filters.status !== 'active' &&
      req.status !== filters.status
    ) {
      return false;
    }

    if (filters.requestType !== 'all' && req.request_type !== filters.requestType) {
      return false;
    }

    if (filters.onlyConflicts) {
      const blocksOrBlocked =
        getBlockingDeletionRequests(req, requests).length > 0 ||
        getBlockedAccessRequests(req, requests).length > 0;
      if (!blocksOrBlocked) return false;
    }

    if (filters.onlyOverdue) {
      const dl = getDeadlineState(req, policyMap, now);
      if (dl.kind !== 'overdue') return false;
    }

    if (query) {
      const haystack = [
        req.id,
        req.name ?? '',
        req.email ?? '',
        req.assigned_to ?? 'unassigned',
        req.request_type,
        req.status,
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(query)) return false;
    }

    return true;
  });

  const sorted = [...filtered];
  if (filters.sortBy === 'newest') {
    sorted.sort(
      (a, b) =>
        new Date(b.submitted_at).getTime() - new Date(a.submitted_at).getTime(),
    );
  } else if (filters.sortBy === 'oldest') {
    sorted.sort(
      (a, b) =>
        new Date(a.submitted_at).getTime() - new Date(b.submitted_at).getTime(),
    );
  } else {
    sorted.sort((a, b) => {
      const dlA = getDeadlineState(a, policyMap, now);
      const dlB = getDeadlineState(b, policyMap, now);
      const rank = (dl: DeadlineState): number => {
        if (dl.kind === 'overdue') return -10000 - dl.daysOverdue;
        if (dl.kind === 'due_soon') return dl.daysRemaining;
        if (dl.kind === 'on_track') return 100 + dl.daysRemaining;
        if (dl.kind === 'missing_policy') return 5000;
        return 10000;
      };
      return rank(dlA) - rank(dlB);
    });
  }

  return sorted;
}
