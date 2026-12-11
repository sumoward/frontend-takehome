import { useMemo, useState } from 'react';
import type {
  CreatePrivacyRequestInput,
  Policy,
  PrivacyRequest,
  RequestType,
} from '../types';
import { isActiveStatus, normalizeEmail } from '../rules';

interface NewRequestModalProps {
  policies: Policy[];
  existingRequests: PrivacyRequest[];
  onClose: () => void;
  onSubmit: (input: CreatePrivacyRequestInput) => Promise<void>;
}

const REVIEWERS = ['sarah@company.com', 'priya@company.com', 'james@company.com'];

export function NewRequestModal({
  policies,
  existingRequests,
  onClose,
  onSubmit,
}: NewRequestModalProps) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [requestType, setRequestType] = useState<RequestType>('access');
  const [policyId, setPolicyId] = useState<string>(
    policies.find((p) => p.request_type === 'access')?.id ?? '',
  );
  const [assignedTo, setAssignedTo] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleTypeChange = (nextType: RequestType) => {
    setRequestType(nextType);
    const matched = policies.find((p) => p.request_type === nextType);
    if (matched) setPolicyId(matched.id);
  };

  const conflictWarning = useMemo(() => {
    const normalized = normalizeEmail(email);
    if (!normalized) return null;

    if (requestType === 'access') {
      const blocking = existingRequests.find(
        (r) =>
          r.request_type === 'deletion' &&
          isActiveStatus(r.status) &&
          normalizeEmail(r.email) === normalized,
      );
      if (blocking) {
        return `Heads up: ${normalized} has an active deletion request (${blocking.id}). This access request will be blocked from approval until ${blocking.id} is resolved.`;
      }
    }

    if (requestType === 'deletion') {
      const affected = existingRequests.find(
        (r) =>
          r.request_type === 'access' &&
          isActiveStatus(r.status) &&
          normalizeEmail(r.email) === normalized,
      );
      if (affected) {
        return `Heads up: Submitting this deletion request will block approval of active access request ${affected.id} for ${normalized}.`;
      }
    }

    return null;
  }, [email, requestType, existingRequests]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Full name is required.');
      return;
    }
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('A valid email address is required.');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      await onSubmit({
        name: name.trim(),
        email: email.trim(),
        request_type: requestType,
        policy_id: policyId || null,
        assigned_to: assignedTo || null,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create request.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose} role="presentation">
      <div
        className="modal"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="new-request-title"
      >
        <div className="modal-header">
          <h2 id="new-request-title">Submit Privacy Request</h2>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="Close modal"
          >
            ✕
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="modal-form">
          {error && <div className="form-error">{error}</div>}
          {conflictWarning && <div className="form-warning">{conflictWarning}</div>}

          <label className="field">
            <span>Data Subject Name *</span>
            <input
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setError('');
              }}
              placeholder="e.g. Jane Doe"
              autoFocus
            />
          </label>

          <label className="field">
            <span>Data Subject Email *</span>
            <input
              type="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setError('');
              }}
              placeholder="jane.doe@example.com"
            />
          </label>

          <label className="field">
            <span>Request Type</span>
            <select
              value={requestType}
              onChange={(e) => handleTypeChange(e.target.value as RequestType)}
            >
              <option value="access">Access</option>
              <option value="deletion">Deletion</option>
              <option value="portability">Portability</option>
            </select>
          </label>

          <label className="field">
            <span>Policy</span>
            <select value={policyId} onChange={(e) => setPolicyId(e.target.value)}>
              <option value="">No policy assigned</option>
              {policies.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.deadline_days}d)
                </option>
              ))}
            </select>
          </label>

          <label className="field">
            <span>Assign Reviewer</span>
            <select
              value={assignedTo}
              onChange={(e) => setAssignedTo(e.target.value)}
            >
              <option value="">Unassigned</option>
              {REVIEWERS.map((rev) => (
                <option key={rev} value={rev}>
                  {rev}
                </option>
              ))}
            </select>
          </label>

          <div className="modal-actions">
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? 'Submitting...' : 'Create Request'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
