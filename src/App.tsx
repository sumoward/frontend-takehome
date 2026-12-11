import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  createPrivacyRequest,
  fetchPolicies,
  fetchPrivacyRequests,
  updateRequestStatus,
} from './api';
import type {
  CreatePrivacyRequestInput,
  Policy,
  PrivacyRequest,
  RequestFilters,
  RequestStatus,
  RequestType,
} from './types';
import {
  filterAndSortRequests,
  getBlockedAccessRequests,
  getBlockingDeletionRequests,
  getDeadlineState,
  isActiveStatus,
} from './rules';
import { RequestDetailPanel } from './components/RequestDetailPanel';
import { NewRequestModal } from './components/NewRequestModal';

const INITIAL_FILTERS: RequestFilters = {
  status: 'all',
  requestType: 'all',
  onlyConflicts: false,
  onlyOverdue: false,
  searchQuery: '',
  sortBy: 'deadline',
};

export function App() {
  const [requests, setRequests] = useState<PrivacyRequest[]>([]);
  const [policies, setPolicies] = useState<Policy[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [filters, setFilters] = useState<RequestFilters>(INITIAL_FILTERS);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [isNewModalOpen, setIsNewModalOpen] = useState<boolean>(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [reqs, pols] = await Promise.all([
        fetchPrivacyRequests(),
        fetchPolicies(),
      ]);
      setRequests(reqs);
      setPolicies(pols);
      setSelectedId((prev) => prev ?? reqs[0]?.id ?? null);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not reach the mock API at http://localhost:3001. Run `npm start` first.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(timer);
  }, [toast]);

  const policyMap = useMemo(
    () => new Map(policies.map((p) => [p.id, p])),
    [policies],
  );

  const stats = useMemo(() => {
    let active = 0;
    let overdue = 0;
    let blockedAccess = 0;
    let unassigned = 0;

    for (const req of requests) {
      if (isActiveStatus(req.status)) {
        active += 1;
        if (!req.assigned_to) unassigned += 1;
      }
      if (getDeadlineState(req, policyMap).kind === 'overdue') overdue += 1;
      if (getBlockingDeletionRequests(req, requests).length > 0) {
        blockedAccess += 1;
      }
    }
    return { active, overdue, blockedAccess, unassigned };
  }, [requests, policyMap]);

  const visibleRequests = useMemo(
    () => filterAndSortRequests(requests, policyMap, filters),
    [requests, policyMap, filters],
  );

  const selectedRequest = useMemo(
    () => requests.find((r) => r.id === selectedId) ?? null,
    [requests, selectedId],
  );

  const handleUpdateStatus = async (id: string, nextStatus: RequestStatus) => {
    const target = requests.find((r) => r.id === id);
    if (!target) return;

    if (
      nextStatus === 'approved' &&
      getBlockingDeletionRequests(target, requests).length > 0
    ) {
      setToast('Blocked: resolve the active deletion request for this email first.');
      return;
    }

    setBusyId(id);
    try {
      const updated = await updateRequestStatus(id, nextStatus);
      setRequests((prev) => prev.map((r) => (r.id === id ? updated : r)));
      setToast(`Updated ${id} to ${nextStatus.replace('_', ' ')}.`);
    } catch (err) {
      setToast(
        err instanceof Error ? err.message : `Failed to update request ${id}.`,
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateRequest = async (input: CreatePrivacyRequestInput) => {
    const created = await createPrivacyRequest(input, requests);
    setRequests((prev) => [created, ...prev]);
    setSelectedId(created.id);
    setToast(`Created ${created.id} for ${created.email}.`);
  };

  return (
    <div className="app-shell">
      <header className="top-bar">
        <div>
          <h1>Privacy Request Dashboard</h1>
          <p className="subtitle">
            Review, triage, and act on consumer data subject requests (DSRs)
          </p>
        </div>

        <button
          type="button"
          className="btn btn-primary"
          onClick={() => setIsNewModalOpen(true)}
        >
          + Submit Request
        </button>
      </header>

      <section className="kpi-grid" aria-label="Summary metrics">
        <button
          type="button"
          className={`kpi-card ${filters.status === 'active' ? 'is-active' : ''}`}
          onClick={() =>
            setFilters((f) => ({
              ...INITIAL_FILTERS,
              status: f.status === 'active' ? 'all' : 'active',
            }))
          }
        >
          <span className="kpi-label">Active Requests</span>
          <strong className="kpi-value">{stats.active}</strong>
        </button>

        <button
          type="button"
          className={`kpi-card kpi-danger ${filters.onlyOverdue ? 'is-active' : ''}`}
          onClick={() =>
            setFilters((f) => ({ ...f, onlyOverdue: !f.onlyOverdue }))
          }
        >
          <span className="kpi-label">Overdue</span>
          <strong className="kpi-value">{stats.overdue}</strong>
        </button>

        <button
          type="button"
          className={`kpi-card kpi-warning ${filters.onlyConflicts ? 'is-active' : ''}`}
          onClick={() =>
            setFilters((f) => ({ ...f, onlyConflicts: !f.onlyConflicts }))
          }
        >
          <span className="kpi-label">Blocked by Deletion</span>
          <strong className="kpi-value">{stats.blockedAccess}</strong>
        </button>

        <div className="kpi-card">
          <span className="kpi-label">Active Unassigned</span>
          <strong className="kpi-value">{stats.unassigned}</strong>
        </div>
      </section>

      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}

      {error && (
        <div className="error-banner" role="alert">
          <div>
            <strong>Failed to load privacy requests:</strong> {error}
          </div>
          <button type="button" className="btn btn-secondary" onClick={() => void loadData()}>
            Retry
          </button>
        </div>
      )}

      <section className="toolbar" aria-label="Filter privacy requests">
        <input
          type="search"
          className="search-input"
          value={filters.searchQuery}
          onChange={(e) =>
            setFilters((f) => ({ ...f, searchQuery: e.target.value }))
          }
          placeholder="Search by ID, name, email, or reviewer..."
        />

        <select
          aria-label="Filter by status"
          value={filters.status}
          onChange={(e) =>
            setFilters((f) => ({
              ...f,
              status: e.target.value as RequestFilters['status'],
            }))
          }
        >
          <option value="all">All Statuses</option>
          <option value="active">Active (Pending + In Progress)</option>
          <option value="pending">Pending</option>
          <option value="in_progress">In Progress</option>
          <option value="approved">Approved</option>
          <option value="denied">Denied</option>
        </select>

        <select
          aria-label="Filter by request type"
          value={filters.requestType}
          onChange={(e) =>
            setFilters((f) => ({
              ...f,
              requestType: e.target.value as RequestType | 'all',
            }))
          }
        >
          <option value="all">All Types</option>
          <option value="access">Access</option>
          <option value="deletion">Deletion</option>
          <option value="portability">Portability</option>
        </select>

        <select
          aria-label="Sort requests"
          value={filters.sortBy}
          onChange={(e) =>
            setFilters((f) => ({
              ...f,
              sortBy: e.target.value as RequestFilters['sortBy'],
            }))
          }
        >
          <option value="deadline">Sort: Deadline Urgency</option>
          <option value="newest">Sort: Newest First</option>
          <option value="oldest">Sort: Oldest First</option>
        </select>

        {(filters.status !== 'all' ||
          filters.requestType !== 'all' ||
          filters.onlyConflicts ||
          filters.onlyOverdue ||
          filters.searchQuery) && (
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => setFilters(INITIAL_FILTERS)}
          >
            Reset
          </button>
        )}
      </section>

      {loading ? (
        <div className="loading-state">Loading privacy requests...</div>
      ) : (
        <div className="workspace">
          <div className="table-pane">
            <div className="table-meta">
              Showing <strong>{visibleRequests.length}</strong> of {requests.length} requests
            </div>

            {visibleRequests.length === 0 ? (
              <div className="empty-table">No privacy requests match your filters.</div>
            ) : (
              <table className="req-table">
                <thead>
                  <tr>
                    <th>Request</th>
                    <th>Type</th>
                    <th>Status</th>
                    <th>Deadline</th>
                    <th>Flags</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleRequests.map((req) => {
                    const isSelected = req.id === selectedId;
                    const blockers = getBlockingDeletionRequests(req, requests);
                    const blocksOthers = getBlockedAccessRequests(req, requests);
                    const dl = getDeadlineState(req, policyMap);

                    return (
                      <tr
                        key={req.id}
                        className={isSelected ? 'is-selected' : ''}
                        onClick={() => setSelectedId(req.id)}
                      >
                        <td>
                          <div className="cell-primary">
                            <strong>{req.name || 'Unnamed Subject'}</strong>
                            <code className="cell-id">{req.id}</code>
                          </div>
                          <div className="cell-secondary">{req.email}</div>
                        </td>
                        <td>
                          <span className={`badge badge-type-${req.request_type}`}>
                            {req.request_type}
                          </span>
                        </td>
                        <td>
                          <span className={`badge badge-status-${req.status}`}>
                            {req.status.replace('_', ' ')}
                          </span>
                        </td>
                        <td>
                          {dl.kind === 'overdue' && (
                            <span className="pill-danger">-{dl.daysOverdue}d overdue</span>
                          )}
                          {dl.kind === 'due_soon' && (
                            <span className="pill-warning">{dl.daysRemaining}d left</span>
                          )}
                          {dl.kind === 'on_track' && (
                            <span className="pill-ok">{dl.daysRemaining}d left</span>
                          )}
                          {dl.kind === 'resolved' && <span className="muted">Closed</span>}
                          {dl.kind === 'missing_policy' && (
                            <span className="pill-warning">
                              {dl.reason === 'not_found' ? 'Bad policy' : 'No policy'}
                            </span>
                          )}
                        </td>
                        <td className="flags-cell">
                          {blockers.length > 0 && (
                            <span className="flag-conflict" title="Blocked by active deletion">
                              Blocked
                            </span>
                          )}
                          {blocksOthers.length > 0 && (
                            <span className="flag-blocks" title="Blocks an access request">
                              Blocks access
                            </span>
                          )}
                          {!req.assigned_to && isActiveStatus(req.status) && (
                            <span className="flag-unassigned">Unassigned</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>

          <RequestDetailPanel
            request={selectedRequest}
            allRequests={requests}
            policyMap={policyMap}
            busyId={busyId}
            onUpdateStatus={handleUpdateStatus}
            onSelectRequest={(id) => setSelectedId(id)}
          />
        </div>
      )}

      {isNewModalOpen && (
        <NewRequestModal
          policies={policies}
          existingRequests={requests}
          onClose={() => setIsNewModalOpen(false)}
          onSubmit={handleCreateRequest}
        />
      )}
    </div>
  );
}

export default App;
