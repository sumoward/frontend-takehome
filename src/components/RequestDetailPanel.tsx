import type { Policy, PrivacyRequest, RequestStatus } from '../types';
import {
  canApproveRequest,
  canDenyRequest,
  getBlockedAccessRequests,
  getBlockingDeletionRequests,
  getDeadlineState,
  getRelatedRequestsForEmail,
} from '../rules';

interface RequestDetailPanelProps {
  request: PrivacyRequest | null;
  allRequests: PrivacyRequest[];
  policyMap: Map<string, Policy>;
  busyId: string | null;
  onUpdateStatus: (id: string, status: RequestStatus) => Promise<void>;
  onSelectRequest: (id: string) => void;
}

function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Invalid date';
  return d.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function RequestDetailPanel({
  request,
  allRequests,
  policyMap,
  busyId,
  onUpdateStatus,
  onSelectRequest,
}: RequestDetailPanelProps) {
  if (!request) {
    return (
      <aside className="detail-panel empty-detail">
        <p className="muted">Select a privacy request to review its details and take action.</p>
      </aside>
    );
  }

  const blockingDeletions = getBlockingDeletionRequests(request, allRequests);
  const blockedAccesses = getBlockedAccessRequests(request, allRequests);
  const related = getRelatedRequestsForEmail(request, allRequests);
  const deadline = getDeadlineState(request, policyMap);
  const policy = request.policy_id ? policyMap.get(request.policy_id) ?? null : null;

  const isBusy = busyId === request.id;
  const approveAllowed = canApproveRequest(request, allRequests);
  const denyAllowed = canDenyRequest(request);
  const isBlocked = blockingDeletions.length > 0;

  return (
    <aside className="detail-panel" aria-label={`Details for ${request.id}`}>
      <div className="detail-header">
        <div>
          <div className="detail-id-row">
            <code className="req-id">{request.id}</code>
            <span className={`badge badge-type-${request.request_type}`}>
              {request.request_type}
            </span>
            <span className={`badge badge-status-${request.status}`}>
              {request.status.replace('_', ' ')}
            </span>
          </div>
          <h2 className="detail-name">{request.name || 'Unnamed Subject'}</h2>
          <div className="detail-email">{request.email || 'No email on record'}</div>
        </div>
      </div>

      {isBlocked && (
        <div className="conflict-banner conflict-blocking" role="alert">
          <strong>Approval Blocked — Active Deletion Conflict</strong>
          <p>
            This access request cannot be approved while a deletion request for{' '}
            <code>{request.email}</code> is pending or in progress. Resolve or deny the
            blocking deletion request first:
          </p>
          <div className="conflict-links">
            {blockingDeletions.map((del) => (
              <button
                key={del.id}
                type="button"
                className="link-chip"
                onClick={() => onSelectRequest(del.id)}
              >
                Inspect {del.id} ({del.status.replace('_', ' ')}) →
              </button>
            ))}
          </div>
        </div>
      )}

      {blockedAccesses.length > 0 && (
        <div className="conflict-banner conflict-info" role="status">
          <strong>Blocking Access Request(s)</strong>
          <p>
            Because this deletion request is active, approval is currently blocked for:
          </p>
          <div className="conflict-links">
            {blockedAccesses.map((acc) => (
              <button
                key={acc.id}
                type="button"
                className="link-chip"
                onClick={() => onSelectRequest(acc.id)}
              >
                Inspect {acc.id} ({acc.status.replace('_', ' ')}) →
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="detail-actions">
        {request.status === 'pending' && (
          <button
            type="button"
            className="btn btn-secondary"
            disabled={isBusy}
            onClick={() => void onUpdateStatus(request.id, 'in_progress')}
          >
            Start Review
          </button>
        )}

        <button
          type="button"
          className="btn btn-approve"
          disabled={isBusy || !approveAllowed}
          title={
            isBlocked
              ? 'Blocked by an active deletion request for this email address'
              : undefined
          }
          onClick={() => void onUpdateStatus(request.id, 'approved')}
        >
          {isBusy ? 'Saving...' : 'Approve'}
        </button>

        <button
          type="button"
          className="btn btn-deny"
          disabled={isBusy || !denyAllowed}
          onClick={() => void onUpdateStatus(request.id, 'denied')}
        >
          Deny
        </button>
      </div>

      <dl className="detail-grid">
        <div>
          <dt>Submitted</dt>
          <dd>{formatDate(request.submitted_at)}</dd>
        </div>

        <div>
          <dt>Assigned Reviewer</dt>
          <dd>
            {request.assigned_to ? (
              request.assigned_to
            ) : (
              <span className="pill-warning">Unassigned</span>
            )}
          </dd>
        </div>

        <div>
          <dt>Policy</dt>
          <dd>
            {policy ? (
              <>
                {policy.name} ({policy.deadline_days}d SLA)
              </>
            ) : deadline.kind === 'missing_policy' && deadline.reason === 'not_found' ? (
              <span className="pill-warning">
                Missing policy reference ({deadline.policyId})
              </span>
            ) : (
              <span className="pill-warning">No policy assigned</span>
            )}
          </dd>
        </div>

        <div>
          <dt>Deadline Status</dt>
          <dd>
            {deadline.kind === 'overdue' && (
              <span className="pill-danger">
                Overdue by {deadline.daysOverdue}d (due {formatDate(deadline.dueDate.toISOString())})
              </span>
            )}
            {deadline.kind === 'due_soon' && (
              <span className="pill-warning">
                Due in {deadline.daysRemaining}d ({formatDate(deadline.dueDate.toISOString())})
              </span>
            )}
            {deadline.kind === 'on_track' && (
              <span className="pill-ok">
                {deadline.daysRemaining}d remaining ({formatDate(deadline.dueDate.toISOString())})
              </span>
            )}
            {deadline.kind === 'resolved' && (
              <span className="muted">
                Resolved (SLA due {formatDate(deadline.dueDate.toISOString())})
              </span>
            )}
            {deadline.kind === 'missing_policy' && (
              <span className="muted">Cannot calculate without valid policy</span>
            )}
          </dd>
        </div>
      </dl>

      <section className="related-section">
        <h3>Other Requests for {request.email}</h3>
        {related.length === 0 ? (
          <p className="muted">No other requests found for this email address.</p>
        ) : (
          <ul className="related-list">
            {related.map((other) => (
              <li key={other.id}>
                <button
                  type="button"
                  className="related-item-btn"
                  onClick={() => onSelectRequest(other.id)}
                >
                  <code>{other.id}</code>
                  <span className={`badge badge-type-${other.request_type}`}>
                    {other.request_type}
                  </span>
                  <span className={`badge badge-status-${other.status}`}>
                    {other.status.replace('_', ' ')}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </aside>
  );
}
