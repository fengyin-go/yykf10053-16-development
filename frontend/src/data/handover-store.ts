import {
  createInitialHandoverState,
  createInitialSession,
  type HandoverState,
  type PhoneSession,
} from '@/domain/handover'

// 车辆换班核验独立持久化：接管签条、授权码、归属、回执、确认台账与事件流。
const HANDOVER_STORAGE_KEY = 'rescue-logger:vehicle-handover'
const SESSION_STORAGE_KEY = 'rescue-logger:phone-session'

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

function hasWindowStorage(): boolean {
  return typeof window !== 'undefined' && Boolean(window.localStorage)
}

function readJson<T>(key: string, fallback: () => T): T {
  const initial = fallback()
  if (!hasWindowStorage()) {
    return clone(initial)
  }
  const raw = window.localStorage.getItem(key)
  if (!raw) {
    window.localStorage.setItem(key, JSON.stringify(initial))
    return clone(initial)
  }
  try {
    const parsed = JSON.parse(raw) as T
    return parsed ?? clone(initial)
  } catch {
    window.localStorage.setItem(key, JSON.stringify(initial))
    return clone(initial)
  }
}

let handoverCache: HandoverState | null = null
let sessionCache: PhoneSession | null = null

export function loadHandoverState(): HandoverState {
  if (handoverCache === null) {
    handoverCache = readJson(HANDOVER_STORAGE_KEY, createInitialHandoverState)
  }
  return handoverCache
}

export function saveHandoverState(state: HandoverState): void {
  handoverCache = state
  if (hasWindowStorage()) {
    window.localStorage.setItem(HANDOVER_STORAGE_KEY, JSON.stringify(state))
  }
}

export function loadPhoneSession(): PhoneSession {
  if (sessionCache === null) {
    sessionCache = readJson(SESSION_STORAGE_KEY, createInitialSession)
  }
  return sessionCache
}

export function savePhoneSession(session: PhoneSession): void {
  sessionCache = session
  if (hasWindowStorage()) {
    window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session))
  }
}

/** 重置换班情景（状态 + 手机会话），供「重置场景」与验收脚本使用。 */
export function resetHandoverStorage(): HandoverState {
  const state = createInitialHandoverState()
  const session = createInitialSession()
  saveHandoverState(state)
  savePhoneSession(session)
  return state
}

export function handoverStorageKey(): string {
  return HANDOVER_STORAGE_KEY
}

export function sessionStorageKey(): string {
  return SESSION_STORAGE_KEY
}
