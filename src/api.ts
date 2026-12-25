export async function api<T>(url: string, method = 'GET', body?: unknown): Promise<T> {
  let response: Response
  let data
  try {
    response = await fetch(url, body === undefined ? { method } : { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    data = await response.json()
  } catch {
    // Tanpa `status`: pemanggil memakainya untuk mengenali sambungan yang putus.
    throw new Error('Can’t reach the local server. Check that the app is still running.')
  }
  if (!response.ok) throw Object.assign(new Error(data.error), { status: response.status, latest: data.latest })
  return data as T
}

export type DataFolder = { path: string; exists: boolean; locked: boolean }
