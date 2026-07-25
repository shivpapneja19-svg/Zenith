// app/lib/auth.ts — token store (in-memory; refresh token lives in httpOnly cookie)
import { API_BASE as BASE } from './config'

let _accessToken: string | null = null

export function setAccessToken(t: string) { _accessToken = t }
export function getAccessToken() { return _accessToken }
export function clearAccessToken() { _accessToken = null }

export async function authFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers)
  if (_accessToken) headers.set("Authorization", `Bearer ${_accessToken}`)

  let res = await fetch(input, { ...init, headers, credentials: "include" })

  // JWT expired — try silent refresh via httpOnly cookie
  if (res.status === 401 && _accessToken) {
    const refreshed = await fetch(`${BASE}/auth/refresh`, {
      method: "POST",
      credentials: "include",
    })
    if (refreshed.ok) {
      const data = await refreshed.json()
      setAccessToken(data.access_token)
      headers.set("Authorization", `Bearer ${data.access_token}`)
      res = await fetch(input, { ...init, headers, credentials: "include" })
    } else {
      clearAccessToken()
    }
  }

  return res
}

// FastAPI's own HTTPException(detail="...") gives a string, but Pydantic's
// automatic 422 validation errors (e.g. a password under the min_length, a
// malformed email) give `detail` as an array of {loc, msg, type} objects.
// Stringifying that array directly renders the literal text "[object Object]"
// in the UI, so always fall back to the first validation message instead.
function errorDetail(err: unknown, fallback: string): string {
  const detail = (err as { detail?: unknown } | null)?.detail
  if (typeof detail === "string" && detail) return detail
  if (Array.isArray(detail) && detail.length > 0) {
    const msg = (detail[0] as { msg?: string })?.msg
    if (typeof msg === "string") return msg
  }
  return fallback
}

export async function login(email: string, password: string) {
  const res = await fetch(`${BASE}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ email, password }),
  })
  if (!res.ok) {
    const err = await res.json().catch(() => null)
    throw new Error(errorDetail(err, "Invalid credentials"))
  }
  const data = await res.json()
  setAccessToken(data.access_token)
  return data
}

export async function register(email: string, password: string, full_name: string) {
  const res = await fetch(`${BASE}/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ email, password, full_name }),
  })
  if (!res.ok) {
    const err = await res.json().catch(() => null)
    throw new Error(errorDetail(err, "Registration failed"))
  }
  const data = await res.json()
  setAccessToken(data.access_token)
  return data
}

export async function loginWithGoogle(credential: string) {
  const res = await fetch(`${BASE}/auth/google`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ credential }),
  })
  if (!res.ok) {
    const err = await res.json().catch(() => null)
    throw new Error(errorDetail(err, "Google sign-in failed"))
  }
  const data = await res.json()
  setAccessToken(data.access_token)
  return data
}

export async function logout() {
  await fetch(`${BASE}/auth/logout`, { method: "POST", credentials: "include" })
  clearAccessToken()
}

export async function getMe() {
  const res = await authFetch(`${BASE}/auth/me`)
  if (!res.ok) return null
  return res.json()
}

export async function getLinkToken(): Promise<string> {
  const res = await authFetch(`${BASE}/plaid/link-token`, { method: "POST" })
  if (!res.ok) throw new Error("Could not get link token")
  const data = await res.json()
  return data.link_token
}

export async function exchangePlaidToken(
  publicToken: string,
  institutionId: string,
  institutionName: string,
) {
  const res = await authFetch(`${BASE}/plaid/exchange`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      public_token: publicToken,
      institution_id: institutionId,
      institution_name: institutionName,
    }),
  })
  if (!res.ok) {
    const err = await res.json().catch(() => null)
    const detail = typeof err?.detail === "string" ? err.detail : "Token exchange failed"
    throw new Error(detail)
  }
  return res.json()
}
