// ~/utils/friendlyError.ts
//
// Turns any raw error (fetch failure, API response, thrown Error) into a short
// message that is safe to show to a student. Users never see URLs, HTTP verbs,
// status codes or server internals. The technical details stay in the console.

export type ErrorKind =
  | "offline"    // the device has no connection
  | "network"    // connected, but the server could not be reached
  | "timeout"    // the request took too long
  | "auth"       // 401: login expired
  | "forbidden"  // 403
  | "notfound"   // 404
  | "ratelimit"  // 429
  | "server"     // 5xx
  | "client"     // other 4xx
  | "unknown"

export interface FriendlyError {
  kind: ErrorKind
  icon: string
  title: string
  message: string
  status?: number
}

// The device or the server cannot be reached
const CONNECTION_PATTERNS = [
  /no response/i,
  /error sending request/i,
  /failed to fetch/i,
  /fetch failed/i,
  /load failed/i,
  /network\s?error/i,
  /network request failed/i,
  /err_internet_disconnected/i,
  /err_network/i,
  /err_connection/i,
  /err_name_not_resolved/i,
  /econnrefused/i,
  /econnreset/i,
  /enotfound/i,
  /could not resolve/i,
  /connection (refused|reset|closed|lost)/i,
  /\boffline\b/i,
]

const TIMEOUT_PATTERNS = [
  /timed?\s?out/i,
  /timeout/i,
  /aborterror/i,
  /operation was aborted/i,
]

// Text that must never reach the screen
const TECHNICAL_PATTERN =
  /https?:\/\/|localhost|127\.0\.0\.1|\[(?:GET|POST|PUT|PATCH|DELETE)\]|econn|enotfound|etimedout|sqlite|mongo|mongoose|typeerror|syntaxerror|referenceerror|undefined|\bnull\b|cannot read|is not a function|stack|\.(?:js|ts|vue):\d+|\bat\s+\S+\s+\(/i

const COPY: Record<ErrorKind, { icon: string; title: string; message: string }> = {
  offline: {
    icon: "lucide:wifi-off",
    title: "No internet connection",
    message: "Check your Wi-Fi or mobile data, then try again.",
  },
  network: {
    icon: "lucide:cloud-off",
    title: "Can't reach the server",
    message: "We couldn't connect right now. Check your connection and try again.",
  },
  timeout: {
    icon: "lucide:clock",
    title: "This is taking too long",
    message: "The request took too long. Please try again.",
  },
  auth: {
    icon: "lucide:lock-keyhole",
    title: "Please log in again",
    message: "Your session has expired. Log in again to continue.",
  },
  forbidden: {
    icon: "lucide:shield-ban",
    title: "Not allowed",
    message: "You don't have permission to do this.",
  },
  notfound: {
    icon: "lucide:search-x",
    title: "Not found",
    message: "We couldn't find what you were looking for.",
  },
  ratelimit: {
    icon: "lucide:hourglass",
    title: "Too many attempts",
    message: "Please wait a moment and try again.",
  },
  server: {
    icon: "lucide:server-crash",
    title: "Something went wrong on our side",
    message: "Please try again in a few minutes.",
  },
  client: {
    icon: "lucide:circle-alert",
    title: "We couldn't finish that",
    message: "Please check what you entered and try again.",
  },
  unknown: {
    icon: "lucide:triangle-alert",
    title: "Something went wrong",
    message: "Please try again.",
  },
}

function readStatus(input: any): number | undefined {
  const candidates = [
    input?.status,
    input?.statusCode,
    input?.response?.status,
    input?.data?.status,
    input?.data?.statusCode,
  ]

  for (const candidate of candidates) {
    const value = Number(candidate)
    if (Number.isInteger(value) && value >= 100 && value < 600) return value
  }

  return undefined
}

function readMessage(input: unknown): string {
  if (!input) return ""
  if (typeof input === "string") return input

  const source = input as any
  const candidates = [
    source?.data?.message, // message written by your own backend
    source?.message,
    source?.statusMessage,
    source?.error,
  ]

  for (const candidate of candidates) {
    if (typeof candidate === "string" && candidate.trim()) return candidate.trim()
  }

  return ""
}

// A short sentence your own app or backend wrote for people
function isSafeToShow(text: string): boolean {
  return Boolean(text) && text.length <= 140 && !TECHNICAL_PATTERN.test(text)
}

function build(kind: ErrorKind, status?: number, message?: string): FriendlyError {
  return {
    kind,
    icon: COPY[kind].icon,
    title: COPY[kind].title,
    message: message || COPY[kind].message,
    status,
  }
}

export function describeError(
  input: unknown,
  options: { online?: boolean } = {},
): FriendlyError {
  const online =
    options.online ??
    (typeof navigator === "undefined" ? true : navigator.onLine)

  const status = readStatus(input)
  const raw = readMessage(input)

  // 1. The device itself is offline
  if (!online) return build("offline")

  // 2. The server could not be reached
  if (!status || status === 0) {
    if (CONNECTION_PATTERNS.some((pattern) => pattern.test(raw))) {
      return build("network", status)
    }
    if (TIMEOUT_PATTERNS.some((pattern) => pattern.test(raw))) {
      return build("timeout", status)
    }
  }

  // 3. The server answered with an error
  if (status === 401) return build("auth", status)
  if (status === 403) return build("forbidden", status)
  if (status === 404) return build("notfound", status)
  if (status === 408) return build("timeout", status)
  if (status === 429) return build("ratelimit", status)
  if (status && status >= 500) return build("server", status)

  // 4. Other client errors and unknown failures: keep a short message
  //    that your backend wrote for users, hide anything technical
  if (status && status >= 400) {
    return build("client", status, isSafeToShow(raw) ? raw : undefined)
  }

  if (isSafeToShow(raw)) return build("unknown", status, raw)

  return build("unknown", status)
}

export function friendlyMessage(input: unknown, fallback?: string): string {
  const result = describeError(input)
  return fallback && result.kind === "unknown" ? fallback : result.message
}

// True when the problem is the connection, not the app
export function isConnectionProblem(kind: ErrorKind): boolean {
  return kind === "offline" || kind === "network" || kind === "timeout"
}