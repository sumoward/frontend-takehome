export type RequestType = 'access' | 'deletion' | 'portability';

export type RequestStatus = 'pending' | 'in_progress' | 'approved' | 'denied';

export interface Policy {
  id: string;
  name: string;
  request_type: RequestType;
  deadline_days: number;
}

export interface PrivacyRequest {
  id: string;
  name: string | null;
  email: string;
  request_type: RequestType;
  status: RequestStatus;
  submitted_at: string;
  assigned_to: string | null;
  policy_id: string | null;
}

export interface CreatePrivacyRequestInput {
  name: string;
  email: string;
  request_type: RequestType;
  assigned_to: string | null;
  policy_id: string | null;
}

export type DeadlineState =
  | { kind: 'missing_policy'; reason: 'none' | 'not_found'; policyId: string | null }
  | { kind: 'resolved'; dueDate: Date }
  | { kind: 'overdue'; daysOverdue: number; dueDate: Date }
  | { kind: 'due_soon'; daysRemaining: number; dueDate: Date }
  | { kind: 'on_track'; daysRemaining: number; dueDate: Date };

export interface RequestFilters {
  status: RequestStatus | 'all' | 'active';
  requestType: RequestType | 'all';
  onlyConflicts: boolean;
  onlyOverdue: boolean;
  searchQuery: string;
  sortBy: 'newest' | 'oldest' | 'deadline';
}
