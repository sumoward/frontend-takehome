import type {
  CreatePrivacyRequestInput,
  Policy,
  PrivacyRequest,
  RequestStatus,
} from './types';

const API_BASE = import.meta.env.VITE_API_URL ?? '/api';

async function handleResponse<T>(res: Response): Promise<T> {
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(
      `API error ${res.status}${text ? `: ${text.slice(0, 120)}` : ''}`,
    );
  }
  return (await res.json()) as T;
}

export async function fetchPrivacyRequests(): Promise<PrivacyRequest[]> {
  const res = await fetch(`${API_BASE}/privacy_requests`);
  return handleResponse<PrivacyRequest[]>(res);
}

export async function fetchPolicies(): Promise<Policy[]> {
  const res = await fetch(`${API_BASE}/policies`);
  return handleResponse<Policy[]>(res);
}

export async function updateRequestStatus(
  id: string,
  status: RequestStatus,
): Promise<PrivacyRequest> {
  const res = await fetch(`${API_BASE}/privacy_requests/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status }),
  });
  return handleResponse<PrivacyRequest>(res);
}

export async function createPrivacyRequest(
  input: CreatePrivacyRequestInput,
  existingRequests: PrivacyRequest[],
): Promise<PrivacyRequest> {
  const maxNum = existingRequests.reduce((acc, req) => {
    const match = /^req-(\d+)$/.exec(req.id);
    return match ? Math.max(acc, Number.parseInt(match[1], 10)) : acc;
  }, 0);

  const nextId = `req-${String(maxNum + 1).padStart(3, '0')}`;
  const payload: PrivacyRequest = {
    id: nextId,
    name: input.name.trim(),
    email: input.email.trim().toLowerCase(),
    request_type: input.request_type,
    status: 'pending',
    submitted_at: new Date().toISOString(),
    assigned_to: input.assigned_to?.trim() || null,
    policy_id: input.policy_id || null,
  };

  const res = await fetch(`${API_BASE}/privacy_requests`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return handleResponse<PrivacyRequest>(res);
}
