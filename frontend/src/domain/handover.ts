import type { EntryRow } from '@/data/types'

/**
 * 车辆换班核验（接班签收）领域模型与规则。
 *
 * 业务背景：共用手机上的「车辆检查」待办需要按具体车辆核对责任班段。
 * 接管授权（如 B18）按车发放、按车核对：B18 只能接管 V18，不授予 V19 任何权限。
 * 本文件只放与框架/存储无关的类型、种子情景与纯规则，持久化在 api/handover-service.ts。
 */

// ---------------------------------------------------------------------------
// 固定情景常量（验收脚本围绕这些编号核对）
// ---------------------------------------------------------------------------

export const GEAR_MODULE = 'gear'

export const VEHICLE_V18 = 'V18'
export const VEHICLE_V19 = 'V19'

/** V18 前班已受理、尚未返回结果的完整旧号（办理号）。 */
export const OLD_V18_HANDLING_NUMBER = 'V18-CJ-20261205-001'
/** 迟到的 V18 原始回执号（指向完整旧号）。 */
export const OLD_V18_RECEIPT_NO = 'HZ-V18-CJ-20261205-001'
/** 接管码：按车发放，仅对 V18 有效，签发给后班乙。 */
export const TAKEOVER_CODE_B18 = 'B18'
export const TAKEOVER_SLIP_ID_V18 = 'TS-V18-B18-20261206'

export const PERSON_JIA = 'P-JIA' // 甲：前班经办人
export const PERSON_YI = 'P-YI' // 乙：后班续办者

export const SCENARIO_TAG = 'v18-handover-scenario'

// ---------------------------------------------------------------------------
// 类型
// ---------------------------------------------------------------------------

export type Person = {
  personId: string
  /** 姓名（情景中为 甲 / 乙）。 */
  name: string
  /** 人员身份编号。 */
  staffNo: string
  role: string
  /** 责任班段编码。 */
  shiftCode: string
  /** 责任班段名称，如「前班（2026-12-05 白班）」。 */
  shiftLabel: string
  teamCode: string
}

export type Vehicle = {
  vehicleCode: string
  label: string
  plate: string
}

export type CredentialStatus = '有效' | '已签收' | '已作废'

export type TakeoverCredential = {
  code: string
  vehicleCode: string
  /** 授权对应的接班人。 */
  personId: string
  shiftCode: string
  status: CredentialStatus
  issuedAt: string
  note: string
}

/** 车检接管签条：给出实际续办者与原经办人。 */
export type TakeoverSlip = {
  slipId: string
  code: string
  vehicleCode: string
  vehicleLabel: string
  /** 原责任班段 / 原经办人。 */
  fromShiftCode: string
  fromShiftLabel: string
  originalHandlerId: string
  originalHandlerName: string
  originalHandlerStaffNo: string
  /** 接班责任班段 / 实际续办者。 */
  toShiftCode: string
  toShiftLabel: string
  actualContinuerId: string
  actualContinuerName: string
  actualContinuerStaffNo: string
  signedAt: string
  status: '已签收'
  /** 本签条授予的、按车限定的权限。 */
  grantedPermissions: string[]
  /** 明确不覆盖的车辆/权限（V18 接管不授予 V19）。 */
  deniedScope: string[]
  note: string
}

export type VehicleOwnership = {
  vehicleCode: string
  /** 现持有人（当前责任经办人）。 */
  holderPersonId: string
  holderName: string
  shiftCode: string
  shiftLabel: string
  /** 是否已完成面向明确车辆的接班签收。 */
  handedOver: boolean
  activeSlipId: string | null
  updatedAt: string
}

export type ReceiptStatus = '在途' | '迟到到达' | '已录入' | '已出具'

export type ReceiptRecord = {
  receiptNo: string
  vehicleCode: string
  /** 对应的完整办理号（旧号 / 新号）。 */
  linkedNumber: string
  kind: '原始回执' | '新办回执'
  issuedBy: string
  status: ReceiptStatus
  sentAt: string
  arrivedAt: string | null
  note: string
}

export type EventType =
  | 'SWITCH_OPERATOR'
  | 'VIEW_TODO'
  | 'TAKEOVER'
  | 'DENIED'
  | 'CREATE_GEAR'
  | 'SUBMIT_GEAR'
  | 'CONFIRM_GEAR'
  | 'WITHDRAW_GEAR'
  | 'RECEIPT'
  | 'RESET'

export type HandoverEvent = {
  at: string
  type: EventType
  actorPersonId: string | null
  vehicleCode?: string
  ok: boolean
  detail: string
  refId?: string
}

/** 每次确认/续办留一条可追溯的确认记录。 */
export type ConfirmRecord = {
  confirmId: string
  number: string
  rowId: number
  vehicleCode: string
  kind: '首次确认' | '原班继续完成' | '接管续办' | '接管后新办确认'
  actorPersonId: string
  actorName: string
  actorStaffNo: string
  shiftCode: string
  shiftLabel: string
  at: string
  receiptNo: string
  slipId?: string
  note: string
}

export type HandoverState = {
  version: number
  persons: Person[]
  vehicles: Vehicle[]
  credentials: TakeoverCredential[]
  ownership: Record<string, VehicleOwnership>
  slips: TakeoverSlip[]
  receipts: ReceiptRecord[]
  confirmations: ConfirmRecord[]
  events: HandoverEvent[]
}

export type PhoneSession = {
  /** 共用手机当前使用人；默认前班甲（手机原本在前班手上）。 */
  currentPersonId: string
  /** 只看过手机待办的条目 key（gear:<id>）；查看本身永远不产生接管权限。 */
  viewedTodoKeys: string[]
  updatedAt: string
}

export type GearWriteAction = 'create' | 'submit' | 'confirm' | 'withdraw'

export type GearAuthRequest = {
  vehicleCode: string
  action: GearWriteAction
  /** 针对已有记录的动作（submit/confirm/withdraw）传入行。 */
  row?: EntryRow
}

export type AuthCode =
  | 'ALLOW_LEGACY'
  | 'ALLOW_OWNER'
  | 'ALLOW_ORIGINAL_COMPLETE'
  | 'ALLOW_TAKEOVER_CONTINUE'
  | 'DENY_NO_OPERATOR'
  | 'DENY_OLD_SHIFT_NEW'
  | 'DENY_VIEWER_NO_TAKEOVER'
  | 'DENY_INCOMING_NOT_SIGNED'
  | 'DENY_CROSS_VEHICLE'
  | 'DENY_NOT_HOLDER'

export type GearAuthDecision = {
  ok: boolean
  code: AuthCode
  message: string
  managed: boolean
  person?: Person
  ownership?: VehicleOwnership
  slip?: TakeoverSlip | null
  /** 旧受理号是否允许原班继续完成（前班路径）。 */
  originalContinuation?: boolean
}

// ---------------------------------------------------------------------------
// 时间与编号工具
// ---------------------------------------------------------------------------

export function pad2(value: number): string {
  return String(value).padStart(2, '0')
}

export function formatDateTime(date: Date = new Date()): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())} ${pad2(
    date.getHours(),
  )}:${pad2(date.getMinutes())}:${pad2(date.getSeconds())}`
}

export function formatDateCompact(date: Date = new Date()): string {
  return `${date.getFullYear()}${pad2(date.getMonth() + 1)}${pad2(date.getDate())}`
}

export function normalizeVehicleCode(value: string | undefined | null): string {
  return String(value ?? '').trim().toUpperCase()
}

export function normalizeCode(value: string | undefined | null): string {
  return String(value ?? '').trim().toUpperCase()
}

/** 为某辆车生成下一个完整办理号：V18-CJ-YYYYMMDD-SEQ。 */
export function nextHandlingNumber(vehicleCode: string, rows: EntryRow[], now: Date = new Date()): string {
  const prefix = `${vehicleCode}-CJ-`
  let maxSeq = 0
  for (const row of rows) {
    const number = String(row['办理号'] ?? '')
    if (number.startsWith(prefix)) {
      const match = number.match(/(\d{3})$/)
      if (match) maxSeq = Math.max(maxSeq, Number(match[1]))
    }
  }
  return `${prefix}${formatDateCompact(now)}-${String(maxSeq + 1).padStart(3, '0')}`
}

// ---------------------------------------------------------------------------
// 情景种子
// ---------------------------------------------------------------------------

export const PERSONS: Person[] = [
  {
    personId: PERSON_JIA,
    name: '甲',
    staffNo: 'RY-0001',
    role: '前班车辆检查经办人',
    shiftCode: 'SHIFT-FRONT-20261205',
    shiftLabel: '前班（2026-12-05 白班）',
    teamCode: 'TEAM-F-20261205',
  },
  {
    personId: PERSON_YI,
    name: '乙',
    staffNo: 'RY-0002',
    role: '后班车辆检查续办人',
    shiftCode: 'SHIFT-BACK-20261206',
    shiftLabel: '后班（2026-12-06 夜班）',
    teamCode: 'TEAM-B-20261206',
  },
]

export const VEHICLES: Vehicle[] = [
  { vehicleCode: VEHICLE_V18, label: '抢险救援车 V18', plate: '救援·V18' },
  { vehicleCode: VEHICLE_V19, label: '抢险救援车 V19', plate: '救援·V19' },
]

export function createInitialSession(): PhoneSession {
  return {
    currentPersonId: PERSON_JIA,
    viewedTodoKeys: [],
    updatedAt: '2026-12-06 07:50:00',
  }
}

export function createInitialHandoverState(): HandoverState {
  const now = '2026-12-06 08:05:00'
  return {
    version: 1,
    persons: PERSONS.map((item) => ({ ...item })),
    vehicles: VEHICLES.map((item) => ({ ...item })),
    credentials: [
      {
        code: TAKEOVER_CODE_B18,
        vehicleCode: VEHICLE_V18,
        personId: PERSON_YI,
        shiftCode: 'SHIFT-BACK-20261206',
        status: '有效',
        issuedAt: '2026-12-06 07:40:00',
        note: '车辆换班接管授权码：按车发放，仅对 V18 有效，不包含 V19。',
      },
    ],
    ownership: {
      [VEHICLE_V18]: {
        vehicleCode: VEHICLE_V18,
        holderPersonId: PERSON_JIA,
        holderName: '甲',
        shiftCode: 'SHIFT-FRONT-20261205',
        shiftLabel: '前班（2026-12-05 白班）',
        handedOver: false,
        activeSlipId: null,
        updatedAt: '2026-12-05 18:00:00',
      },
      [VEHICLE_V19]: {
        vehicleCode: VEHICLE_V19,
        holderPersonId: PERSON_JIA,
        holderName: '甲',
        shiftCode: 'SHIFT-FRONT-20261205',
        shiftLabel: '前班（2026-12-05 白班）',
        handedOver: false,
        activeSlipId: null,
        updatedAt: '2026-12-05 18:00:00',
      },
    },
    slips: [],
    receipts: [
      {
        receiptNo: OLD_V18_RECEIPT_NO,
        vehicleCode: VEHICLE_V18,
        linkedNumber: OLD_V18_HANDLING_NUMBER,
        kind: '原始回执',
        issuedBy: '指挥中心车检受理台',
        status: '在途',
        sentAt: '2026-12-05 09:10:00',
        arrivedAt: null,
        note: '前班发出 V18 车检后取得旧办理号，原始确认回执迟到，尚未录入。',
      },
    ],
    confirmations: [],
    events: [
      {
        at: '2026-12-05 08:40:00',
        type: 'SUBMIT_GEAR',
        actorPersonId: PERSON_JIA,
        vehicleCode: VEHICLE_V18,
        ok: true,
        detail: `甲（前班）发出 V18 车检，取得完整旧号 ${OLD_V18_HANDLING_NUMBER}，确认未返回。`,
        refId: OLD_V18_HANDLING_NUMBER,
      },
      {
        at: now,
        type: 'SWITCH_OPERATOR',
        actorPersonId: PERSON_JIA,
        vehicleCode: undefined,
        ok: true,
        detail: '共用手机初始由前班甲持有，手机待办显示 V18、V19 均为前班责任。',
      },
    ],
  }
}

/** 播种到 gear 模块的 V18 旧受理案与 V19 前班在办草稿（id 固定 101/102）。 */
export const SCENARIO_GEAR_ROWS: EntryRow[] = [
  {
    id: 101,
    status: '待确认',
    pending: true,
    abnormal: false,
    车辆编号: VEHICLE_V18,
    检查日期: '2026-12-05',
    燃油余量: '72%',
    里程读数: '18642 km',
    负责人: '甲',
    附注: '前班已发出车检并取得办理号，确认结果尚未返回；迟到的原始回执指向本完整旧号。',
    // 换班核验追溯字段
    scenarioTag: SCENARIO_TAG,
    scenarioRole: 'v18-old-accepted',
    办理号: OLD_V18_HANDLING_NUMBER,
    号码版本: '旧号',
    受理时间: '2026-12-05 08:40:00',
    受理机构: '指挥中心车检受理台',
    经办人ID: PERSON_JIA,
    原经办人: '甲',
    原经办人编号: 'RY-0001',
    原责任班段: '前班（2026-12-05 白班）',
    原始回执号: OLD_V18_RECEIPT_NO,
    回执状态: '在途（迟到）',
    确认人: '',
    确认人编号: '',
    确认人班段: '',
    确认时间: '',
    续办类型: '首次受理',
    续办自办理号: '',
    接管签条号: '',
    接管码: '',
    实际续办者: '',
  },
  {
    id: 102,
    status: '草稿',
    pending: true,
    abnormal: false,
    车辆编号: VEHICLE_V19,
    检查日期: '2026-12-05',
    燃油余量: '65%',
    里程读数: '19035 km',
    负责人: '甲',
    附注: 'V19 未纳入 V18 的 B18 接管，仍走前班自己的权限与班段。',
    scenarioTag: SCENARIO_TAG,
    scenarioRole: 'v19-front-draft',
    办理号: '',
    号码版本: '',
    受理时间: '',
    受理机构: '指挥中心车检受理台',
    经办人ID: PERSON_JIA,
    原经办人: '甲',
    原经办人编号: 'RY-0001',
    原责任班段: '前班（2026-12-05 白班）',
    原始回执号: '',
    回执状态: '',
    确认人: '',
    确认人编号: '',
    确认人班段: '',
    确认时间: '',
    续办类型: '前班在办',
    续办自办理号: '',
    接管签条号: '',
    接管码: '',
    实际续办者: '',
  },
]

/** 播种到 team 模块的两个责任班组，说明车辆与班段归属。 */
export const SCENARIO_TEAM_ROWS: EntryRow[] = [
  {
    id: 101,
    status: '已确认',
    pending: false,
    abnormal: false,
    班组编号: 'TEAM-F-20261205',
    值班日期: '2026-12-05',
    出勤人员: '甲（RY-0001）等前班车组',
    车辆编号: 'V18、V19',
    负责人: '甲',
    附注: '前班责任车辆 V18、V19；V18 车检已受理（旧号 V18-CJ-20261205-001）待回执。',
    scenarioTag: SCENARIO_TAG,
  },
  {
    id: 102,
    status: '待确认',
    pending: true,
    abnormal: false,
    班组编号: 'TEAM-B-20261206',
    值班日期: '2026-12-06',
    出勤人员: '乙（RY-0002）等后班车组',
    车辆编号: 'V18（凭 B18 按车接班签收）',
    负责人: '乙',
    附注: '后班凭 B18 接管 V18；V19 不在接管范围，仍由前班负责。',
    scenarioTag: SCENARIO_TAG,
  },
]

// ---------------------------------------------------------------------------
// 规则查询
// ---------------------------------------------------------------------------

export function personById(state: HandoverState, personId: string | null | undefined): Person | undefined {
  if (!personId) return undefined
  return state.persons.find((item) => item.personId === personId)
}

export function slipForOwnership(
  state: HandoverState,
  ownership: VehicleOwnership | undefined,
): TakeoverSlip | null {
  if (!ownership?.activeSlipId) return null
  return state.slips.find((item) => item.slipId === ownership.activeSlipId) ?? null
}

function deny(code: AuthCode, message: string, extra: Partial<GearAuthDecision> = {}): GearAuthDecision {
  return { ok: false, code, message, managed: true, ...extra }
}

/**
 * 车辆检查写操作的统一授权：权限与归属按车核对，并且每次操作都校验
 * 「当前共用手机使用人 → 车辆现持有人 → 班段资格」。
 * 查看列表/待办不经过这里，永远放行。
 */
export function evaluateGearWrite(
  state: HandoverState,
  session: PhoneSession,
  request: GearAuthRequest,
): GearAuthDecision {
  const vehicleCode = normalizeVehicleCode(request.vehicleCode)
  const person = personById(state, session.currentPersonId)
  if (!person) {
    return deny(
      'DENY_NO_OPERATOR',
      '越权拒绝：共用手机尚未选择当前使用人，无法核对车辆责任班段，车辆检查操作已拦住。',
    )
  }

  const vehicle = state.vehicles.find((item) => item.vehicleCode === vehicleCode)
  // 非换班核验情景车辆（如通用示例 GEAR-xxxx）维持原有本地流程，不施加按车接管限制。
  if (!vehicle) {
    return {
      ok: true,
      code: 'ALLOW_LEGACY',
      message: '非 V18/V19 换班核验车辆，按原车辆检查流程办理。',
      managed: false,
      person,
    }
  }

  const ownership = state.ownership[vehicleCode]
  const slip = slipForOwnership(state, ownership)

  // 已受理的旧办理号：存在「原班继续完成」与「接管后续办」两条合法路径。
  const isAcceptedCase =
    request.action === 'confirm' &&
    !!request.row &&
    String(request.row['办理号'] ?? '').trim() !== '' &&
    String(request.row.status) === '待确认'

  if (ownership?.handedOver && slip) {
    // 接管后：现持有人（实际续办者，乙）在本班段资格内可办。
    if (person.personId === slip.actualContinuerId && person.shiftCode === ownership.shiftCode) {
      if (isAcceptedCase) {
        return {
          ok: true,
          code: 'ALLOW_TAKEOVER_CONTINUE',
          message: `允许 ${person.name}（${person.shiftLabel}）凭接管签条 ${slip.slipId} 续办 ${vehicleCode} 已受理旧号。`,
          managed: true,
          person,
          ownership,
          slip,
          originalContinuation: false,
        }
      }
      return {
        ok: true,
        code: 'ALLOW_OWNER',
        message: `允许现持有人 ${person.name}（${person.shiftLabel}）办理 ${vehicleCode} 车辆检查。`,
        managed: true,
        person,
        ownership,
        slip,
      }
    }

    // 旧班（原经办人甲）：接管后不得「新办」本车；但对其本人已受理的旧号可继续完成。
    if (person.personId === slip.originalHandlerId) {
      if (isAcceptedCase && request.row) {
        const sameNumber = String(request.row['办理号'] ?? '').trim()
        return {
          ok: true,
          code: 'ALLOW_ORIGINAL_COMPLETE',
          message: `允许原经办人 ${person.name}（${person.shiftLabel}）继续完成其已受理号 ${sameNumber}；接管后的新办不在此列。`,
          managed: true,
          person,
          ownership,
          slip,
          originalContinuation: true,
        }
      }
      return deny(
        'DENY_OLD_SHIFT_NEW',
        `越权拒绝：${vehicleCode} 已凭接管码 ${slip.code} 由${slip.fromShiftLabel}的${slip.originalHandlerName}移交${slip.toShiftLabel}的${slip.actualContinuerName}（签条 ${slip.slipId}）。${person.name} 属于旧班，接管后不得新办 ${vehicleCode} 车检；即使使用切回后的旧页面提交，服务端仍按车辆归属拦截。`,
        { person, ownership, slip },
      )
    }

    // 其他只看过待办、未办理接管的人。
    return deny(
      'DENY_VIEWER_NO_TAKEOVER',
      `越权拒绝：${person.name}（${person.shiftLabel}）不是 ${vehicleCode} 的现持有人；仅查看手机待办不产生接管授权，未办接班签收不能签出新车检，后续操作一并拦截。`,
      { person, ownership, slip },
    )
  }

  // 尚未接管：车辆仍归原责任班段（种子中均为前班甲）。
  if (ownership && person.personId === ownership.holderPersonId && person.shiftCode === ownership.shiftCode) {
    return {
      ok: true,
      code: 'ALLOW_OWNER',
      message: `允许责任班段 ${ownership.shiftLabel} 的现持有人 ${person.name} 办理 ${vehicleCode} 车辆检查。`,
      managed: true,
      person,
      ownership,
      slip: null,
    }
  }

  // 未接管却由非持有人（典型：后班乙只看过待办）发起。
  if (vehicleCode === VEHICLE_V19) {
    return deny(
      'DENY_CROSS_VEHICLE',
      `越权拒绝：${VEHICLE_V19} 仍走前班自己的权限，现责任人为 ${ownership?.holderName ?? '甲'}（${
        ownership?.shiftLabel ?? '前班'
      }）。B18 只接管 ${VEHICLE_V18}，${VEHICLE_V18} 的接管不授予操作 ${VEHICLE_V19} 的权限，本次提交已拒绝。`,
      { person, ownership, slip: null },
    )
  }

  return deny(
    'DENY_INCOMING_NOT_SIGNED',
    `越权拒绝：${vehicleCode} 尚未凭 B18 完成面向明确车辆的接班签收，仍由${ownership?.shiftLabel ?? '原班'}的${
      ownership?.holderName ?? '甲'
    }负责；${person.name}（${person.shiftLabel}）仅查看过手机待办，不能签出 ${vehicleCode} 新车检。`,
    { person, ownership, slip: null },
  )
}

// ---------------------------------------------------------------------------
// 接班签收（接管）规划
// ---------------------------------------------------------------------------

export type TakeoverPlan =
  | { ok: true; slip: TakeoverSlip; credential: TakeoverCredential; idempotent: boolean }
  | { ok: false; message: string; code: 'BAD_CODE' | 'VEHICLE_MISMATCH' | 'WRONG_SIGNER' | 'ALREADY_TAKEN' | 'NO_PERSON' }

export function planTakeover(
  state: HandoverState,
  input: { vehicleCode: string; code: string; signerPersonId: string; at?: string },
): TakeoverPlan {
  const vehicleCode = normalizeVehicleCode(input.vehicleCode)
  const code = normalizeCode(input.code)
  const credential = state.credentials.find((item) => item.code === code)
  if (!credential) {
    return { ok: false, code: 'BAD_CODE', message: `接管核验未通过：接管授权码「${code || '（空）'}」不存在，请核对按车发放的 B 码。` }
  }
  if (credential.vehicleCode !== vehicleCode) {
    return {
      ok: false,
      code: 'VEHICLE_MISMATCH',
      message: `接管授权按车核对：${code} 仅授权车辆 ${credential.vehicleCode}，不能用于接管 ${vehicleCode}。`,
    }
  }
  if (credential.status === '已签收') {
    const existing = state.slips.find((item) => item.code === code && item.vehicleCode === vehicleCode)
    if (existing) {
      return { ok: true, slip: existing, credential, idempotent: true }
    }
  }
  const signer = personById(state, input.signerPersonId)
  if (!signer) {
    return { ok: false, code: 'NO_PERSON', message: '接管核验未通过：未指定有效的接班签收人。' }
  }
  if (signer.personId !== credential.personId) {
    const bound = personById(state, credential.personId)
    return {
      ok: false,
      code: 'WRONG_SIGNER',
      message: `越权拒绝：接管码 ${code} 签发给 ${bound?.name ?? '接班人'}（${bound?.staffNo ?? ''}，${
        bound?.shiftLabel ?? ''
      }）；当前签收人是 ${signer.name}（${signer.shiftLabel}），不能代签 ${vehicleCode} 的接班签收。`,
    }
  }
  const ownership = state.ownership[vehicleCode]
  if (ownership?.handedOver && ownership.activeSlipId) {
    const active = slipForOwnership(state, ownership)
    return {
      ok: false,
      code: 'ALREADY_TAKEN',
      message: `车辆 ${vehicleCode} 已完成接班签收（签条 ${active?.slipId ?? ownership.activeSlipId}），无需重复接管。`,
    }
  }

  const original = personById(state, ownership?.holderPersonId) ?? PERSONS[0]
  const at = input.at ?? formatDateTime()
  const datePart = at.slice(0, 10).replace(/-/g, '')
  const slip: TakeoverSlip = {
    slipId: `TS-${vehicleCode}-${code}-${datePart}`,
    code,
    vehicleCode,
    vehicleLabel: state.vehicles.find((item) => item.vehicleCode === vehicleCode)?.label ?? vehicleCode,
    fromShiftCode: ownership?.shiftCode ?? original.shiftCode,
    fromShiftLabel: ownership?.shiftLabel ?? original.shiftLabel,
    originalHandlerId: original.personId,
    originalHandlerName: original.name,
    originalHandlerStaffNo: original.staffNo,
    toShiftCode: signer.shiftCode,
    toShiftLabel: signer.shiftLabel,
    actualContinuerId: signer.personId,
    actualContinuerName: signer.name,
    actualContinuerStaffNo: signer.staffNo,
    signedAt: at,
    status: '已签收',
    grantedPermissions: [
      `${vehicleCode}:gear:new`,
      `${vehicleCode}:gear:submit`,
      `${vehicleCode}:gear:confirm`,
      `${vehicleCode}:gear:continue-accepted`,
      `${vehicleCode}:todo:read`,
    ],
    deniedScope: [`V19:gear:*`, '其他未列明车辆的一切车检写操作'],
    note: `接管授权与归属按车核对：${code} 仅对 ${vehicleCode} 有效；${vehicleCode} 的接管不授予 V19 或其他车辆的操作权限。`,
  }
  return { ok: true, slip, credential, idempotent: false }
}

// ---------------------------------------------------------------------------
// 待办派生（随班组接管更新责任班段）
// ---------------------------------------------------------------------------

export type TodoItem = {
  key: string
  rowId: number
  vehicleCode: string
  number: string
  numberVersion: string
  title: string
  status: string
  /** 待办当前责任班段/持有人（随接管实时更新）。 */
  responsibilityName: string
  responsibilityShift: string
  responsibilityPersonId: string
  handedOver: boolean
  slipId: string | null
  tags: string[]
  viewed: boolean
  focus: 'old-accepted' | 'new' | 'front-other' | 'normal'
}

export function deriveTodos(state: HandoverState, session: PhoneSession, rows: EntryRow[]): TodoItem[] {
  const scenarioRows = rows.filter((row) => {
    const code = normalizeVehicleCode(String(row['车辆编号'] ?? ''))
    return code === VEHICLE_V18 || code === VEHICLE_V19
  })
  return scenarioRows.map((row) => {
    const vehicleCode = normalizeVehicleCode(String(row['车辆编号'] ?? ''))
    const ownership = state.ownership[vehicleCode]
    const slip = slipForOwnership(state, ownership)
    const number = String(row['办理号'] ?? '')
    const tags: string[] = []
    let focus: TodoItem['focus'] = 'normal'
    if (String(row['scenarioRole'] ?? '') === 'v18-old-accepted' || String(row['号码版本'] ?? '') === '旧号') {
      focus = 'old-accepted'
      tags.push('已受理未发结果', '迟到原回执')
      if (slip) tags.push(`接管续办·${slip.actualContinuerName}`)
    } else if (String(row['号码版本'] ?? '') === '新号' || String(row['scenarioRole'] ?? '') === 'v18-new') {
      focus = 'new'
      tags.push('接管后新办')
    } else if (vehicleCode === VEHICLE_V19) {
      focus = 'front-other'
      tags.push('V19 仍走前班权限')
    }
    if (slip) tags.push(`签条 ${slip.slipId}`)

    // 接管后，待办责任展示切换到现持有人；旧号案件同时保留原经办人信息。
    const responsibilityPersonId = ownership?.holderPersonId ?? String(row['经办人ID'] ?? PERSON_JIA)
    const responsibilityName = ownership?.holderName ?? String(row['负责人'] ?? '甲')
    const responsibilityShift = ownership?.shiftLabel ?? String(row['原责任班段'] ?? '')

    return {
      key: `gear:${row.id}`,
      rowId: Number(row.id),
      vehicleCode,
      number,
      numberVersion: String(row['号码版本'] ?? ''),
      title: `${vehicleCode} 车辆检查${number ? `（${number}）` : ''}`,
      status: String(row.status),
      responsibilityName,
      responsibilityShift,
      responsibilityPersonId,
      handedOver: Boolean(ownership?.handedOver),
      slipId: ownership?.activeSlipId ?? null,
      tags,
      viewed: session.viewedTodoKeys.includes(`gear:${row.id}`),
      focus,
    }
  })
}

// ---------------------------------------------------------------------------
// 号码核验档案（旧号 / 新号 → 确认人身份、责任班段、原始回执）
// ---------------------------------------------------------------------------

export type PersonSnapshot = {
  personId: string
  name: string
  staffNo: string
  shiftCode: string
  shiftLabel: string
}

export type NumberDossier = {
  queriedNumber: string
  matched: boolean
  rowId: number | null
  vehicleCode: string
  number: string
  numberVersion: string
  status: string
  /** 该号的经办人 / 原经办人。 */
  handler: PersonSnapshot | null
  /** 该号实际确认人（确认动作落账的人）。 */
  confirmer: PersonSnapshot | null
  confirmedAt: string
  /** 该号关联的回执（原始回执或新办回执）。 */
  receipt: ReceiptRecord | null
  receiptNo: string
  receiptStatus: string
  /** 续办信息：是否为先前受理的续办、依据哪张签条/授权码。 */
  continuation: {
    type: string
    fromNumber: string
    slipId: string
    code: string
    actualContinuer: string
    originalHandler: string
  } | null
  slip: TakeoverSlip | null
  /** 该号全部确认记录（可追溯）。 */
  confirmations: ConfirmRecord[]
}

function snapshotFromPerson(person: Person | undefined, fallback?: Partial<PersonSnapshot>): PersonSnapshot | null {
  if (person) {
    return {
      personId: person.personId,
      name: person.name,
      staffNo: person.staffNo,
      shiftCode: person.shiftCode,
      shiftLabel: person.shiftLabel,
    }
  }
  if (fallback && (fallback.name || fallback.staffNo)) return fallback as PersonSnapshot
  return null
}

export function buildNumberDossier(
  state: HandoverState,
  rows: EntryRow[],
  queriedNumber: string,
): NumberDossier {
  const query = String(queriedNumber ?? '').trim().toLowerCase()
  const row = rows.find((item) => String(item['办理号'] ?? '').trim().toLowerCase() === query)
  if (!row) {
    return {
      queriedNumber: String(queriedNumber ?? ''),
      matched: false,
      rowId: null,
      vehicleCode: normalizeVehicleCode(queriedNumber).startsWith('V18') ? VEHICLE_V18 : '',
      number: String(queriedNumber ?? ''),
      numberVersion: '',
      status: '',
      handler: null,
      confirmer: null,
      confirmedAt: '',
      receipt: null,
      receiptNo: '',
      receiptStatus: '',
      continuation: null,
      slip: null,
      confirmations: [],
    }
  }

  const vehicleCode = normalizeVehicleCode(String(row['车辆编号'] ?? ''))
  const number = String(row['办理号'])
  const ownership = state.ownership[vehicleCode]
  const slip = slipForOwnership(state, ownership)
  const handlerPerson = personById(state, String(row['经办人ID'] ?? ''))
  const handler = snapshotFromPerson(handlerPerson, {
    personId: String(row['经办人ID'] ?? ''),
    name: String(row['原经办人'] ?? row['负责人'] ?? ''),
    staffNo: String(row['原经办人编号'] ?? ''),
    shiftCode: '',
    shiftLabel: String(row['原责任班段'] ?? ''),
  })
  const confirmerPerson = personById(state, String(row['确认人ID'] ?? ''))
  const confirmer = String(row['确认人'] ?? '')
    ? snapshotFromPerson(confirmerPerson, {
        personId: String(row['确认人ID'] ?? ''),
        name: String(row['确认人']),
        staffNo: String(row['确认人编号'] ?? ''),
        shiftCode: '',
        shiftLabel: String(row['确认人班段'] ?? ''),
      })
    : null

  const receiptNo = String(row['原始回执号'] ?? '')
  const receipt = state.receipts.find((item) => item.receiptNo === receiptNo) ?? null
  const rowConfirmations = state.confirmations.filter((item) => item.number === number)

  const continuationType = String(row['续办类型'] ?? '')
  const continuation =
    continuationType && continuationType !== '首次受理'
      ? {
          type: continuationType,
          fromNumber: String(row['续办自办理号'] ?? number),
          slipId: String(row['接管签条号'] ?? slip?.slipId ?? ''),
          code: String(row['接管码'] ?? slip?.code ?? ''),
          actualContinuer: String(row['实际续办者'] ?? slip?.actualContinuerName ?? ''),
          originalHandler: String(row['原经办人'] ?? slip?.originalHandlerName ?? ''),
        }
      : null

  return {
    queriedNumber: number,
    matched: true,
    rowId: Number(row.id),
    vehicleCode,
    number,
    numberVersion: String(row['号码版本'] ?? ''),
    status: String(row.status),
    handler,
    confirmer,
    confirmedAt: String(row['确认时间'] ?? ''),
    receipt,
    receiptNo,
    receiptStatus: String(row['回执状态'] ?? receipt?.status ?? ''),
    continuation,
    slip,
    confirmations: rowConfirmations,
  }
}

/** 自动定位 V18 的完整旧号与新号（新号取接管后登记的新办理号）。 */
export function resolveV18Numbers(rows: EntryRow[]): { oldNumber: string; newNumber: string | null } {
  const v18 = rows.filter((row) => normalizeVehicleCode(String(row['车辆编号'] ?? '')) === VEHICLE_V18)
  const oldRow =
    v18.find((row) => String(row['号码版本'] ?? '') === '旧号') ??
    v18.find((row) => String(row['办理号']) === OLD_V18_HANDLING_NUMBER)
  const newRow =
    v18.find((row) => String(row['号码版本'] ?? '') === '新号' && String(row['办理号'] ?? '')) ??
    v18
      .filter((row) => String(row['办理号'] ?? '') && String(row['办理号']) !== String(oldRow?.['办理号'] ?? ''))
      .sort((a, b) => Number(a.id) - Number(b.id))[0]
  return {
    oldNumber: String(oldRow?.['办理号'] ?? OLD_V18_HANDLING_NUMBER),
    newNumber: newRow ? String(newRow['办理号']) : null,
  }
}
