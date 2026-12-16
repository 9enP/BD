// Обращение к серверу Django. Cookie сессии — httpOnly (JS её не видит),
// для изменяющих запросов передаётся CSRF-токен.

function getCookie(name) {
  const row = document.cookie.split('; ').find((c) => c.startsWith(name + '='));
  return row ? decodeURIComponent(row.split('=')[1]) : '';
}

export class ApiError extends Error {
  constructor(message, status, fields) {
    super(message);
    this.status = status;
    this.fields = fields || {};
  }
}

export async function api(url, { method = 'GET', data, params } = {}) {
  let full = '/api/' + url;
  if (params) {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') qs.append(k, v);
    });
    const s = qs.toString();
    if (s) full += (full.includes('?') ? '&' : '?') + s;
  }
  const headers = { Accept: 'application/json' };
  if (method !== 'GET') {
    headers['Content-Type'] = 'application/json';
    headers['X-CSRFToken'] = getCookie('csrftoken');
  }
  let res;
  try {
    res = await fetch(full, {
      method,
      headers,
      credentials: 'same-origin',
      body: data !== undefined ? JSON.stringify(data) : undefined,
    });
  } catch {
    throw new ApiError('Нет связи с сервером. Проверьте, что сервер запущен', 0);
  }
  let json = {};
  try {
    json = await res.json();
  } catch {
    if (!res.ok) throw new ApiError('Сервер вернул ошибку. Попробуйте ещё раз', res.status);
  }
  if (!res.ok) {
    if (res.status === 403 && !json.oshibka) {
      throw new ApiError('Сеанс устарел. Обновите страницу', 403);
    }
    throw new ApiError(json.oshibka || 'Не удалось выполнить действие', res.status, json.polya);
  }
  return json;
}
