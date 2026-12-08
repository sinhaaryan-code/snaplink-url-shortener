const API_BASE = import.meta.env.VITE_API_BASE || '';

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export function fetchHealth() {
  return request('/api/health');
}

export function fetchLinks(search = '') {
  const qs = search.trim() ? `?q=${encodeURIComponent(search.trim())}` : '';
  return request(`/api/links${qs}`);
}

export function createShortLink({ url, customCode, title }) {
  return request('/shorten', {
    method: 'POST',
    body: JSON.stringify({
      url,
      customCode: customCode?.trim() || undefined,
      title: title?.trim() || undefined,
    }),
  });
}

export function fetchLinkAnalytics(code, days = 14) {
  return request(`/api/links/${encodeURIComponent(code)}?days=${days}`);
}

export function updateShortLink(code, { url, title }) {
  return request(`/api/links/${encodeURIComponent(code)}`, {
    method: 'PATCH',
    body: JSON.stringify({ url, title }),
  });
}

export function deleteShortLink(code) {
  return request(`/api/links/${encodeURIComponent(code)}`, {
    method: 'DELETE',
  });
}
