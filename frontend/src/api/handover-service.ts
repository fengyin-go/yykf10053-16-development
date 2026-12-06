import { listRows, saveRows } from '@/data/local-store'
import {
  loadHandoverState,
  loadPhoneSession,
  resetHandoverStorage,
  saveHandoverState,
  savePhoneSession,
} from '@/data/handover-store'
import type { ActionResult, EntryRow } from '@/data/types'
import {
  evaluateGearWrite,
  formatDateTime,
  normalizeVehicleCode,
  nextHandlingNumber,
  planTakeover,
  SCENARIO_TAG,
  SCENARIO_GEAR_ROWS,
  SCENARIO_TEAM_ROWS,
  TAKEOVER_CODE_B18,
  VEHICLE_V18,
  VEHICLE_V19,
  type HandoverEvent,
  type HandoverState,
  type GearAuthDecision,
  type PhoneSession,
  type TakeoverSlip,
} from '@/domain/handover'

// ---------------------------------------------------------------------------
// 状态读取
// ---------------------------------------------------------------------------

export function getHandoverState(): HandoverState {
  return loadHandoverState()
}

export function getPhoneSession(): PhoneSession {
  return loadPhoneSession()
}

function appendEvent(
  state: HandoverState,
  event: Omit<HandoverEvent, 'at'> & { at?: string },
): void {
  state.events.push({ at: event.at ?? formatDateTime(), ...event })
  // 事件流只保留最近 200 条，避免长期使用后膨胀。
  if (state.events.length > 200) state.events.splice(0, state.events.length - 200)
}

function normalizeCodeOnly(value: string): string {
  return String(value ?? '').trim().toUpperCase()
}

/** 通知所有挂载的共用手机使用人切换器同步当前身份。 */
function notifyPhoneSessionChanged(): void {
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    window.dispatchEvent(new CustomEvent('rescue:phone-session-changed'))
  }
}

// ---------------------------------------------------------------------------
// 共用手机当前使用人 / 待办查看
// ---------------------------------------------------------------------------

export function switchOperator(personId: string): PhoneSession {
  const state = loadHandoverState()
  const person = state.persons.find((item) => item.personId === personId)
  const session = loadPhoneSession()
  const next: PhoneSession = { ...session, currentPersonId: personId, updatedAt: formatDateTime() }
  savePhoneSession(next)
  notifyPhoneSessionChanged()
  if (person) {
    appendEvent(state, {
      type: 'SWITCH_OPERATOR',
      actorPersonId: personId,
      ok: true,
      detail: `共用手机切回/切换到 ${person.name}（${person.shiftLabel}，工号 ${person.staffNo}）。`,
    })
    saveHandoverState(state)
  }
  return next
}

/** 仅记录「看过待办」；查看动作不授予任何接管权限。 */
export function markTodoViewed(key: string): PhoneSession {
  const session = loadPhoneSession()
  if (session.viewedTodoKeys.includes(key)) return session
  const next: PhoneSession = { ...session, viewedTodoKeys: [...session.viewedTodoKeys, key], updatedAt: formatDateTime() }
  savePhoneSession(next)
  const state = loadHandoverState()
  appendEvent(state, {
    type: 'VIEW_TODO',
    actorPersonId: next.currentPersonId,
    ok: true,
    detail: `当前使用人查看了手机待办 ${key}（仅查看，不构成接班签收）。`,
    refId: key,
  })
  saveHandoverState(state)
  return next
}

// ---------------------------------------------------------------------------
// 接班签收（B18 接管 V18）
// ---------------------------------------------------------------------------

export type TakeoverResult = ActionResult & { slip?: TakeoverSlip; idempotent?: boolean }

export function signTakeover(input: { vehicleCode: string; code: string; signerPersonId?: string }): TakeoverResult {
  const state = loadHandoverState()
  const session = loadPhoneSession()
  const signerPersonId = input.signerPersonId ?? session.currentPersonId
  const plan = planTakeover(state, {
    vehicleCode: input.vehicleCode,
    code: input.code,
    signerPersonId,
  })

  if (!plan.ok) {
    appendEvent(state, {
      type: 'DENIED',
      actorPersonId: signerPersonId,
      vehicleCode: normalizeVehicleCode(input.vehicleCode),
      ok: false,
      detail: plan.message,
      refId: normalizeCodeOnly(input.code),
    })
    saveHandoverState(state)
    return { ok: false, message: plan.message }
  }

  const slip = plan.slip
  if (!plan.idempotent) {
    state.slips.push(slip)
    state.credentials = state.credentials.map((credential) =>
      credential.code === plan.credential.code ? { ...credential, status: '已签收' as const } : credential,
    )
    const current = state.ownership[slip.vehicleCode]
    state.ownership[slip.vehicleCode] = {
      ...current,
      holderPersonId: slip.actualContinuerId,
      holderName: slip.actualContinuerName,
      shiftCode: slip.toShiftCode,
      shiftLabel: slip.toShiftLabel,
      handedOver: true,
      activeSlipId: slip.slipId,
      updatedAt: slip.signedAt,
    }
    appendEvent(state, {
      type: 'TAKEOVER',
      actorPersonId: slip.actualContinuerId,
      vehicleCode: slip.vehicleCode,
      ok: true,
      detail: `接班签收：${slip.code} 按车接管 ${slip.vehicleCode}；原经办人 ${slip.originalHandlerName}（${slip.fromShiftLabel}），实际续办者 ${slip.actualContinuerName}（${slip.toShiftLabel}）；签条 ${slip.slipId}。`,
      refId: slip.slipId,
    })
    appendEvent(state, {
      type: 'SWITCH_OPERATOR',
      actorPersonId: slip.actualContinuerId,
      vehicleCode: slip.vehicleCode,
      ok: true,
      detail: `签收后共用手机交由实际续办者 ${slip.actualContinuerName} 持有。`,
    })
    saveHandoverState(state)
  }

  // 签收动作发生在共用手机上：当前使用人同步为实际续办者。
  const nextSession: PhoneSession = {
    ...loadPhoneSession(),
    currentPersonId: slip.actualContinuerId,
    updatedAt: formatDateTime(),
  }
  savePhoneSession(nextSession)
  notifyPhoneSessionChanged()

  return {
    ok: true,
    idempotent: plan.idempotent,
    slip,
    message: `接班签收完成：${slip.vehicleCode} 已由${slip.fromShiftLabel}的原经办人${slip.originalHandlerName}移交${slip.toShiftLabel}的实际续办者${slip.actualContinuerName}；接管签条 ${slip.slipId}（授权码 ${slip.code}，仅对 ${slip.vehicleCode} 有效，不授予 V19 权限）。`,
  }
}

// ---------------------------------------------------------------------------
// 供 shared local-service 调用的 gear 授权钩子
// ---------------------------------------------------------------------------

export function authorizeGearCreate(values: Record<string, string>): GearAuthDecision {
  const state = loadHandoverState()
  const session = loadPhoneSession()
  const decision = evaluateGearWrite(state, session, {
    vehicleCode: String(values['车辆编号'] ?? ''),
    action: 'create',
  })
  if (!decision.ok) {
    appendEvent(state, {
      type: 'DENIED',
      actorPersonId: session.currentPersonId,
      vehicleCode: normalizeVehicleCode(String(values['车辆编号'] ?? '')),
      ok: false,
      detail: `新开车辆检查被拦：${decision.message}`,
    })
    saveHandoverState(state)
  }
  return decision
}

export function authorizeGearAction(row: EntryRow, action: string): GearAuthDecision {
  const state = loadHandoverState()
  const session = loadPhoneSession()
  const gearAction =
    action === '提交确认' ? 'submit' : action === '车辆确认' ? 'confirm' : action === '撤回记录' ? 'withdraw' : 'confirm'
  const decision = evaluateGearWrite(state, session, {
    vehicleCode: String(row['车辆编号'] ?? ''),
    action: gearAction,
    row,
  })
  if (!decision.ok) {
    appendEvent(state, {
      type: 'DENIED',
      actorPersonId: session.currentPersonId,
      vehicleCode: normalizeVehicleCode(String(row['车辆编号'] ?? '')),
      ok: false,
      detail: `对 ${row['车辆编号']} 执行「${action}」被拦：${decision.message}`,
      refId: String(row['办理号'] ?? row.id),
    })
    saveHandoverState(state)
  }
  return decision
}

/** 新登记的 gear 行写入换班核验追溯字段（授权已通过才会调用）。 */
export function stampGearCreateEntry(entry: EntryRow): void {
  const state = loadHandoverState()
  const session = loadPhoneSession()
  const vehicleCode = normalizeVehicleCode(String(entry['车辆编号'] ?? ''))
  const decision = evaluateGearWrite(state, session, { vehicleCode, action: 'create' })
  if (!decision.ok || !decision.managed || !decision.person) return

  const person = decision.person
  const slip = decision.slip ?? null
  entry['经办人ID'] = person.personId
  entry['负责人'] = person.name
  entry['原经办人'] = person.name
  entry['原经办人编号'] = person.staffNo
  entry['原责任班段'] = person.shiftLabel
  entry['责任班段'] = person.shiftLabel
  entry['scenarioTag'] = SCENARIO_TAG
  entry['办理号'] = ''
  entry['受理时间'] = ''
  entry['确认人ID'] = ''
  entry['确认人'] = ''
  entry['确认人编号'] = ''
  entry['确认人班段'] = ''
  entry['确认时间'] = ''
  entry['原始回执号'] = ''
  entry['回执状态'] = ''
  entry['续办自办理号'] = ''

  if (decision.ownership?.handedOver && slip && person.personId === slip.actualContinuerId) {
    entry['号码版本'] = '新号'
    entry['scenarioRole'] = 'v18-new'
    entry['续办类型'] = '接管后新办'
    entry['接管签条号'] = slip.slipId
    entry['接管码'] = slip.code
    entry['实际续办者'] = slip.actualContinuerName
  } else {
    entry['号码版本'] = '首办'
    entry['续办类型'] = '首次登记'
  }

  appendEvent(state, {
    type: 'CREATE_GEAR',
    actorPersonId: person.personId,
    vehicleCode,
    ok: true,
    detail: `${person.name}（${person.shiftLabel}）${slip ? `凭 ${slip.code} / ${slip.slipId} ` : ''}新开 ${vehicleCode} 车辆检查（草稿）。`,
  })
  saveHandoverState(state)
}

/**
 * gear 动作落账后的追溯 enrichment：
 * - 提交确认 → 发完整办理号（旧号/新号）；
 * - 车辆确认 → 落实际确认人身份/班段、回执、续办关系与确认台账。
 * 返回需要追加到操作回执里的说明。
 */
export function enrichGearAction(row: EntryRow, updated: EntryRow, action: string, allRows: EntryRow[]): string {
  const state = loadHandoverState()
  const session = loadPhoneSession()
  const vehicleCode = normalizeVehicleCode(String(updated['车辆编号'] ?? row['车辆编号'] ?? ''))
  const decision = evaluateGearWrite(state, session, {
    vehicleCode,
    action: action === '提交确认' ? 'submit' : action === '车辆确认' ? 'confirm' : 'withdraw',
    row,
  })
  if (!decision.ok || !decision.managed || !decision.person) return ''

  const person = decision.person
  const slip = decision.slip ?? null
  const now = formatDateTime()
  let suffix = ''

  if (action === '提交确认') {
    if (!String(updated['办理号'] ?? '').trim()) {
      const number = nextHandlingNumber(vehicleCode, allRows)
      updated['办理号'] = number
      updated['受理时间'] = now
      if (!String(updated['受理机构'] ?? '').trim()) updated['受理机构'] = '指挥中心车检受理台'
      if (!String(updated['号码版本'] ?? '').trim()) {
        updated['号码版本'] = slip ? '新号' : '首办号'
      }
      if (!String(updated['经办人ID'] ?? '').trim()) {
        updated['经办人ID'] = person.personId
        updated['原经办人'] = person.name
        updated['原经办人编号'] = person.staffNo
        updated['原责任班段'] = person.shiftLabel
      }
      appendEvent(state, {
        type: 'SUBMIT_GEAR',
        actorPersonId: person.personId,
        vehicleCode,
        ok: true,
        detail: `${person.name}（${person.shiftLabel}）发出 ${vehicleCode} 车检，取得完整办理号 ${number}。`,
        refId: number,
      })
      suffix = `，已取得办理号（完整${String(updated['号码版本'])}）${number}`
    }
  }

  if (action === '车辆确认') {
    const number = String(updated['办理号'] ?? '').trim()
    updated['确认人ID'] = person.personId
    updated['确认人'] = person.name
    updated['确认人编号'] = person.staffNo
    updated['确认人班段'] = person.shiftLabel
    updated['确认时间'] = now
    updated['责任班段'] = person.shiftLabel
    if (!String(updated['经办人ID'] ?? '').trim()) {
      updated['经办人ID'] = person.personId
      updated['原经办人'] = person.name
      updated['原经办人编号'] = person.staffNo
      updated['原责任班段'] = person.shiftLabel
    }

    const isOldV18 =
      vehicleCode === VEHICLE_V18 &&
      (String(updated['号码版本'] ?? '') === '旧号' ||
        String(updated['scenarioRole'] ?? '') === 'v18-old-accepted' ||
        number === 'V18-CJ-20261205-001')

    if (isOldV18) {
      // 前班已受理旧号的续办确认：迟到原回执指向同一完整旧号。
      const isContinuer = decision.code === 'ALLOW_TAKEOVER_CONTINUE'
      updated['续办类型'] = isContinuer ? `接管续办（凭 ${TAKEOVER_CODE_B18}）` : '原班继续完成'
      updated['续办自办理号'] = number
      if (slip) {
        updated['接管签条号'] = slip.slipId
        updated['接管码'] = slip.code
      }
      if (isContinuer) updated['实际续办者'] = person.name

      const receiptNo = String(updated['原始回执号'] ?? '').trim() || 'HZ-V18-CJ-20261205-001'
      updated['原始回执号'] = receiptNo
      updated['回执状态'] = '迟到到达·已录入'
      const receipt = state.receipts.find((item) => item.receiptNo === receiptNo)
      if (receipt) {
        receipt.status = '已录入'
        receipt.arrivedAt = now
        receipt.note = `迟到的原始回执随 ${person.name} 的续办确认核对录入，指向完整旧号 ${number}。`
      } else {
        state.receipts.push({
          receiptNo,
          vehicleCode,
          linkedNumber: number,
          kind: '原始回执',
          issuedBy: '指挥中心车检受理台',
          status: '已录入',
          sentAt: '2026-12-05 09:10:00',
          arrivedAt: now,
          note: '迟到的原始回执。',
        })
      }
      appendEvent(state, {
        type: 'RECEIPT',
        actorPersonId: person.personId,
        vehicleCode,
        ok: true,
        detail: `迟到的原始回执 ${receiptNo} 到达并核对，指向 V18 完整旧号 ${number}。`,
        refId: receiptNo,
      })
      state.confirmations.push({
        confirmId: `CF-${number}-${person.personId}`,
        number,
        rowId: Number(updated.id),
        vehicleCode,
        kind: isContinuer ? '接管续办' : '原班继续完成',
        actorPersonId: person.personId,
        actorName: person.name,
        actorStaffNo: person.staffNo,
        shiftCode: person.shiftCode,
        shiftLabel: person.shiftLabel,
        at: now,
        receiptNo,
        slipId: slip?.slipId,
        note: isContinuer
          ? `后班实际续办者 ${person.name} 凭签条 ${slip?.slipId ?? ''} 从现有车辆确认继续办，属先前受理 ${number} 的续办。`
          : `原经办人 ${person.name} 继续完成已受理号 ${number}。`,
      })
      appendEvent(state, {
        type: 'CONFIRM_GEAR',
        actorPersonId: person.personId,
        vehicleCode,
        ok: true,
        detail: `V18 旧号 ${number} 确认完成：实际确认人 ${person.name}（${person.shiftLabel}），${
          isContinuer ? `为接管续办（${slip?.slipId ?? ''}，原经办人 ${slip?.originalHandlerName ?? '甲'}）` : '原班继续完成'
        }；原始回执 ${receiptNo} 已核对。`,
        refId: number,
      })
      suffix = `；实际确认人 ${person.name}（${person.shiftLabel}），按完整旧号 ${number} 续办先前受理，原始回执 ${receiptNo} 已核对`
    } else if (String(updated['号码版本'] ?? '') === '新号') {
      const receiptNo = `HZ-${number}`
      updated['原始回执号'] = receiptNo
      updated['回执状态'] = '已出具'
      if (slip) {
        updated['接管签条号'] = slip.slipId
        updated['接管码'] = slip.code
        updated['实际续办者'] = slip.actualContinuerName
      }
      state.receipts.push({
        receiptNo,
        vehicleCode,
        linkedNumber: number,
        kind: '新办回执',
        issuedBy: '指挥中心车检受理台',
        status: '已出具',
        sentAt: now,
        arrivedAt: now,
        note: `接管后新办 ${number} 的确认回执，确认人 ${person.name}。`,
      })
      state.confirmations.push({
        confirmId: `CF-${number}-${person.personId}`,
        number,
        rowId: Number(updated.id),
        vehicleCode,
        kind: '接管后新办确认',
        actorPersonId: person.personId,
        actorName: person.name,
        actorStaffNo: person.staffNo,
        shiftCode: person.shiftCode,
        shiftLabel: person.shiftLabel,
        at: now,
        receiptNo,
        slipId: slip?.slipId,
        note: `B18 接管 V18 后新办完整新号 ${number}，由 ${person.name} 确认。`,
      })
      appendEvent(state, {
        type: 'CONFIRM_GEAR',
        actorPersonId: person.personId,
        vehicleCode,
        ok: true,
        detail: `V18 完整新号 ${number} 确认完成：确认人 ${person.name}（${person.shiftLabel}），回执 ${receiptNo}。`,
        refId: number,
      })
      suffix = `；确认人 ${person.name}（${person.shiftLabel}），完整新号 ${number}，回执 ${receiptNo}`
    } else {
      const receiptNo = number ? `HZ-${number}` : ''
      if (receiptNo) {
        updated['原始回执号'] = receiptNo
        updated['回执状态'] = '已出具'
        state.receipts.push({
          receiptNo,
          vehicleCode,
          linkedNumber: number,
          kind: '原始回执',
          issuedBy: '指挥中心车检受理台',
          status: '已出具',
          sentAt: now,
          arrivedAt: now,
          note: `车辆确认回执，确认人 ${person.name}。`,
        })
      }
      state.confirmations.push({
        confirmId: `CF-${number || updated.id}-${person.personId}`,
        number,
        rowId: Number(updated.id),
        vehicleCode,
        kind: '首次确认',
        actorPersonId: person.personId,
        actorName: person.name,
        actorStaffNo: person.staffNo,
        shiftCode: person.shiftCode,
        shiftLabel: person.shiftLabel,
        at: now,
        receiptNo,
        slipId: slip?.slipId,
        note: `${person.name} 完成 ${vehicleCode} 车辆确认。`,
      })
      appendEvent(state, {
        type: 'CONFIRM_GEAR',
        actorPersonId: person.personId,
        vehicleCode,
        ok: true,
        detail: `${vehicleCode} 记录 ${updated.id} 车辆确认完成：确认人 ${person.name}（${person.shiftLabel}）。`,
        refId: number || String(updated.id),
      })
      suffix = `；确认人 ${person.name}（${person.shiftLabel}）`
    }
  }

  if (action === '撤回记录') {
    appendEvent(state, {
      type: 'WITHDRAW_GEAR',
      actorPersonId: person.personId,
      vehicleCode,
      ok: true,
      detail: `${person.name} 撤回 ${vehicleCode} 记录 ${updated.id}。`,
    })
  }

  saveHandoverState(state)
  return suffix
}

/** 单独登记迟到的原始回执（不改变确认状态）。 */
export function recordLateReceipt(rowId: number): ActionResult {
  const rows = listRows('gear')
  const row = rows.find((item) => Number(item.id) === rowId)
  if (!row) return { ok: false, message: `没有找到编号为 ${rowId} 的车辆记录` }
  const state = loadHandoverState()
  const session = loadPhoneSession()
  const now = formatDateTime()
  const receiptNo = String(row['原始回执号'] ?? '').trim() || 'HZ-V18-CJ-20261205-001'
  const receipt = state.receipts.find((item) => item.receiptNo === receiptNo)
  if (receipt) {
    receipt.status = '迟到到达'
    receipt.arrivedAt = now
  } else {
    state.receipts.push({
      receiptNo,
      vehicleCode: normalizeVehicleCode(String(row['车辆编号'])),
      linkedNumber: String(row['办理号'] ?? ''),
      kind: '原始回执',
      issuedBy: '指挥中心车检受理台',
      status: '迟到到达',
      sentAt: '2026-12-05 09:10:00',
      arrivedAt: now,
      note: '迟到的原始回执到达，待与现有车辆确认一并核对。',
    })
  }
  const nextRows = rows.map((item) =>
    Number(item.id) === rowId ? { ...item, 回执状态: '迟到到达·待确认' } : item,
  )
  saveRows('gear', nextRows)
  appendEvent(state, {
    type: 'RECEIPT',
    actorPersonId: session.currentPersonId,
    vehicleCode: normalizeVehicleCode(String(row['车辆编号'])),
    ok: true,
    detail: `登记迟到原回执 ${receiptNo}，指向 ${String(row['办理号'] ?? row['车辆编号'])}。`,
    refId: receiptNo,
  })
  saveHandoverState(state)
  return { ok: true, message: `迟到原始回执 ${receiptNo} 已登记并指向 ${String(row['办理号'] ?? row['车辆编号'])}` }
}

// ---------------------------------------------------------------------------
// 场景重置 / 启动播种
// ---------------------------------------------------------------------------

export function resetVehicleScenario(): ActionResult {
  resetHandoverStorage()
  notifyPhoneSessionChanged()

  const gearRows = listRows('gear').filter(
    (row) =>
      String(row['scenarioTag'] ?? '') !== SCENARIO_TAG &&
      normalizeVehicleCode(String(row['车辆编号'] ?? '')) !== VEHICLE_V18 &&
      normalizeVehicleCode(String(row['车辆编号'] ?? '')) !== VEHICLE_V19,
  )
  saveRows('gear', [...gearRows, ...SCENARIO_GEAR_ROWS.map((row) => ({ ...row }))])

  const teamRows = listRows('team').filter((row) => String(row['scenarioTag'] ?? '') !== SCENARIO_TAG)
  saveRows('team', [...teamRows, ...SCENARIO_TEAM_ROWS.map((row) => ({ ...row }))])

  return { ok: true, message: 'V18/V19 换班核验情景已重置：V18 旧号已受理待回执、V19 归前班、B18 待签收，手机当前使用人回到甲。' }
}

/**
 * 应用启动时幂等保证情景数据存在（兼容浏览器里已有旧版 localStorage 的情况）。
 * 全新访问时 seed.ts 已包含情景行，这里不会重复插入。
 */
export function bootstrapVehicleScenario(): void {
  loadHandoverState()
  loadPhoneSession()

  const gearRows = listRows('gear')
  if (!gearRows.some((row) => String(row['scenarioRole'] ?? '') === 'v18-old-accepted')) {
    const usedIds = new Set(gearRows.map((row) => Number(row.id)))
    const additions = SCENARIO_GEAR_ROWS.map((row) => {
      let id = Number(row.id)
      while (usedIds.has(id)) id += 1
      usedIds.add(id)
      return { ...row, id }
    })
    saveRows('gear', [...gearRows, ...additions])
  }

  const teamRows = listRows('team')
  if (!teamRows.some((row) => String(row['scenarioTag'] ?? '') === SCENARIO_TAG)) {
    const usedIds = new Set(teamRows.map((row) => Number(row.id)))
    const additions = SCENARIO_TEAM_ROWS.map((row) => {
      let id = Number(row.id)
      while (usedIds.has(id)) id += 1
      usedIds.add(id)
      return { ...row, id }
    })
    saveRows('team', [...teamRows, ...additions])
  }
}
