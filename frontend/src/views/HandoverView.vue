<template>
  <section class="page handover-page" data-module="vehicle-handover" data-testid="handover-page">
    <header class="page-head">
      <div>
        <h2>车辆换班核验</h2>
        <p class="page-desc">
          共用手机按车核对车检责任交给哪班：新增面向明确车辆的接班签收。接管授权的权限与归属按车核对——
          B18 仅接管 V18，不会授予操作 V19 的权限；查看待办不等于接管。
        </p>
      </div>
      <div class="page-actions">
        <RouterLink class="btn" to="/gear" data-testid="goto-gear">前往车辆检查工作台</RouterLink>
        <button class="btn ghost" data-testid="reset-scenario" type="button" @click="onReset">
          重置 V18/V19 场景
        </button>
      </div>
    </header>

    <div v-if="banner" :class="['handover-banner', banner.ok ? 'handover-banner--ok' : 'handover-banner--error']"
      data-testid="handover-banner" role="alert">
      {{ banner.text }}
    </div>

    <!-- 车辆责任归属板 -->
    <section class="panel">
      <h3>车辆责任归属（权限与归属按车核对）</h3>
      <div class="vehicle-board">
        <article
          v-for="item in ownershipCards"
          :key="item.vehicleCode"
          class="vehicle-card"
          :data-testid="`vehicle-card-${item.vehicleCode}`"
          :data-handed-over="item.handedOver ? 'true' : 'false'"
        >
          <header class="vehicle-card__head">
            <strong class="vehicle-code" data-testid="vehicle-code">{{ item.vehicleCode }}</strong>
            <span :class="['badge', item.handedOver ? 'badge--taken' : 'badge--front']" data-testid="vehicle-status">
              {{ item.handedOver ? `已接管 · ${item.slip?.code ?? ''}` : '未接管 · 前班责任' }}
            </span>
          </header>
          <p class="vehicle-label">{{ item.label }}</p>
          <dl class="kv">
            <dt>当前责任班段</dt>
            <dd data-testid="vehicle-shift">{{ item.shiftLabel }}</dd>
            <dt>现持有人</dt>
            <dd data-testid="vehicle-holder">{{ item.holderName }}（{{ item.holderStaffNo }}）</dd>
            <dt>接管签条</dt>
            <dd data-testid="vehicle-slip">{{ item.activeSlipId ?? '—' }}</dd>
            <dt>可办范围</dt>
            <dd>{{ item.handedOver ? `${item.vehicleCode} 车检新开 / 提交 / 确认续办` : '仅原责任班段内办理' }}</dd>
          </dl>
        </article>
      </div>
    </section>

    <!-- 接班签收 + 签条 -->
    <section class="panel grid-2">
      <div>
        <h3>接班签收（面向明确车辆）</h3>
        <form class="takeover-form" @submit.prevent="onSign">
          <label class="field">
            <span>接管车辆</span>
            <select v-model="form.vehicleCode" data-testid="handover-vehicle">
              <option v-for="vehicle in state.vehicles" :key="vehicle.vehicleCode" :value="vehicle.vehicleCode">
                {{ vehicle.vehicleCode }}｜{{ vehicle.label }}
              </option>
            </select>
          </label>
          <label class="field">
            <span>接管授权码（按车发放）</span>
            <input
              v-model="form.code"
              data-testid="handover-code"
              placeholder="例如 B18"
              autocomplete="off"
              @input="onCodeInput"
            />
          </label>
          <label class="field">
            <span>接班签收人（实际续办者）</span>
            <select v-model="form.signerPersonId" data-testid="handover-person">
              <option v-for="person in state.persons" :key="person.personId" :value="person.personId">
                {{ person.name }}｜{{ person.staffNo }}｜{{ person.shiftLabel }}
              </option>
            </select>
          </label>
          <p v-if="codeHint" class="code-hint" data-testid="code-hint">{{ codeHint }}</p>
          <button class="btn primary" data-testid="handover-sign" type="submit" :disabled="signing">
            {{ signing ? '签收核对中…' : '核对授权并接班签收' }}
          </button>
        </form>
      </div>

      <div>
        <h3>车检接管签条（实际续办者与原经办人）</h3>
        <div v-if="latestSlip" class="slip" data-testid="takeover-slip" :data-slip-id="latestSlip.slipId">
          <div class="slip__head">
            <span class="slip__id">{{ latestSlip.slipId }}</span>
            <span class="badge badge--taken">已签收</span>
          </div>
          <dl class="kv kv--slip">
            <dt>接管授权码</dt>
            <dd data-testid="slip-code">{{ latestSlip.code }}</dd>
            <dt>明确车辆</dt>
            <dd data-testid="slip-vehicle">{{ latestSlip.vehicleCode }}（{{ latestSlip.vehicleLabel }}）</dd>
            <dt>原责任班段 / 原经办人</dt>
            <dd data-testid="slip-original">
              {{ latestSlip.fromShiftLabel }}｜{{ latestSlip.originalHandlerName }}（{{ latestSlip.originalHandlerStaffNo }}）
            </dd>
            <dt>接班责任班段 / 实际续办者</dt>
            <dd data-testid="slip-continuer">
              {{ latestSlip.toShiftLabel }}｜{{ latestSlip.actualContinuerName }}（{{ latestSlip.actualContinuerStaffNo }}）
            </dd>
            <dt>签收时间</dt>
            <dd>{{ latestSlip.signedAt }}</dd>
            <dt>授予权限（按车）</dt>
            <dd>{{ latestSlip.grantedPermissions.join('；') }}</dd>
            <dt>不予授权</dt>
            <dd class="deny-text">{{ latestSlip.deniedScope.join('；') }}</dd>
            <dt>签条说明</dt>
            <dd>{{ latestSlip.note }}</dd>
          </dl>
        </div>
        <div v-else class="empty-box" data-testid="slip-empty">
          尚未生成接管签条。选择 V18、输入接管码 B18，并由后班乙签收后，签条将给出实际续办者与原经办人。
        </div>
      </div>
    </section>

    <!-- 手机待办 -->
    <section class="panel">
      <div class="panel-head">
        <h3>共用手机车辆检查待办（随班组接管更新）</h3>
        <span class="panel-note">只查看待办不会办理接管；未办接班签收的人不能签出新车检。</span>
      </div>
      <div class="todo-list">
        <article
          v-for="todo in todos"
          :key="todo.key"
          class="todo-card"
          :data-testid="`todo-${todo.rowId}`"
          :data-vehicle="todo.vehicleCode"
          :data-handed-over="todo.handedOver ? 'true' : 'false'"
        >
          <div class="todo-main">
            <div class="todo-title">
              <strong data-testid="todo-title">{{ todo.title }}</strong>
              <span class="status-pill" :data-status="todo.status">{{ todo.status }}</span>
              <span v-for="tag in todo.tags" :key="tag" class="tag">{{ tag }}</span>
            </div>
            <div class="todo-meta">
              <span>责任班段：<b data-testid="todo-shift">{{ todo.responsibilityShift }}</b></span>
              <span>现持有人：<b data-testid="todo-holder">{{ todo.responsibilityName }}</b></span>
              <span v-if="todo.viewed" class="viewed-tag">已查看（仅查看，未接管）</span>
            </div>
          </div>
          <div class="todo-actions">
            <button class="btn" type="button" :data-testid="`view-todo-${todo.rowId}`" @click="onViewTodo(todo.key)">
              查看待办
            </button>
            <RouterLink class="btn primary" to="/gear" :data-testid="`open-gear-${todo.rowId}`">去车辆检查办理</RouterLink>
          </div>
        </article>
        <p v-if="!todos.length" class="empty-box">暂无 V18/V19 车辆检查待办。</p>
      </div>
    </section>

    <!-- 在办案件 -->
    <section class="panel">
      <h3>在办车检案件与续办操作</h3>
      <div class="table-scroll">
        <table class="data-table case-table">
          <thead>
            <tr>
              <th>记录</th>
              <th>车辆 / 完整办理号</th>
              <th>状态</th>
              <th>原经办人 → 实际确认人</th>
              <th>责任班段</th>
              <th>回执 / 续办</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="caseRow in cases" :key="String(caseRow.id)" :data-testid="`case-row-${caseRow.id}`">
              <td>#{{ caseRow.id }}</td>
              <td>
                <div>{{ caseRow['车辆编号'] }}</div>
                <div class="mono" data-testid="case-number">{{ caseRow['办理号'] || '（提交受理后生成完整号）' }}</div>
                <div class="muted">{{ caseRow['号码版本'] || '—' }}</div>
              </td>
              <td>{{ caseRow.status }}</td>
              <td>
                <div>原经办人：{{ caseRow['原经办人'] || caseRow['负责人'] || '—' }}（{{ caseRow['原经办人编号'] || '—' }}）</div>
                <div data-testid="case-confirmer">
                  实际确认人：{{ caseRow['确认人'] ? `${caseRow['确认人']}（${caseRow['确认人编号']}）` : '尚未确认' }}
                </div>
              </td>
              <td>{{ caseRow['确认人班段'] || caseRow['原责任班段'] || '—' }}</td>
              <td>
                <div>{{ caseRow['原始回执号'] || '无回执' }}｜{{ caseRow['回执状态'] || '—' }}</div>
                <div class="muted">
                  {{ caseRow['续办类型'] || '—' }}<span v-if="caseRow['接管签条号']">｜{{ caseRow['接管签条号'] }}</span>
                </div>
              </td>
              <td class="row-actions">
                <button
                  v-if="caseRow.status === '草稿'"
                  class="link"
                  type="button"
                  :data-testid="`handover-action-${caseRow.id}-提交确认`"
                  @click="runGear(caseRow, '提交确认')"
                >
                  提交确认（发出取号）
                </button>
                <button
                  v-if="caseRow.status === '待确认'"
                  class="link"
                  type="button"
                  :data-testid="`handover-action-${caseRow.id}-车辆确认`"
                  @click="runGear(caseRow, '车辆确认')"
                >
                  车辆确认（从现有记录续办）
                </button>
                <button
                  class="link"
                  type="button"
                  :data-testid="`handover-receipt-${caseRow.id}`"
                  @click="onRecordReceipt(caseRow)"
                >
                  登记/核对回执
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <p class="panel-note">
        所有动作都经统一服务端按车授权：旧班接管后新办 V18、后班提交 V19 都会收到明确的「越权拒绝」；
        甲在手机切回后用旧页面新开 V18 同样被拦。
      </p>
    </section>

    <!-- 号码核验 -->
    <section class="panel">
      <h3>按 V18 完整旧号与新号核对确认人、责任班段与原始回执</h3>
      <form class="trace-form" @submit.prevent="onTrace">
        <input
          v-model="traceQuery"
          data-testid="trace-number"
          placeholder="输入完整办理号，如 V18-CJ-20261205-001"
        />
        <button class="btn primary" data-testid="trace-query" type="submit">核验号码</button>
      </form>

      <div v-if="dossier" class="dossier" data-testid="trace-dossier">
        <h4 data-testid="dossier-title">{{ dossier.matched ? `号码档案：${dossier.number}` : '未找到该完整号' }}</h4>
        <dl class="kv kv--dossier">
          <dt>车辆 / 版本 / 状态</dt>
          <dd>{{ dossier.vehicleCode }}｜{{ dossier.numberVersion || '—' }}｜{{ dossier.status || '—' }}</dd>
          <dt>经办人身份</dt>
          <dd data-testid="dossier-handler">{{ formatPerson(dossier.handler) || '—' }}</dd>
          <dt>确认人身份</dt>
          <dd data-testid="dossier-confirmer">{{ formatPerson(dossier.confirmer) || '尚未确认' }}</dd>
          <dt>确认时间</dt>
          <dd>{{ dossier.confirmedAt || '—' }}</dd>
          <dt>责任班段</dt>
          <dd data-testid="dossier-shift">{{ dossier.confirmer?.shiftLabel ?? dossier.handler?.shiftLabel ?? '—' }}</dd>
          <dt>原始回执</dt>
          <dd data-testid="dossier-receipt">
            {{ dossier.receiptNo || '—' }}（{{ dossier.receiptStatus || '—' }}）<template v-if="dossier.receipt?.arrivedAt">，到达 {{ dossier.receipt.arrivedAt }}</template>
          </dd>
          <dt>续办关系</dt>
          <dd data-testid="dossier-continuation">
            <template v-if="dossier.continuation">
              {{ dossier.continuation.type }}；续办号 {{ dossier.continuation.fromNumber }}；签条
              {{ dossier.continuation.slipId || '—' }}；实际续办者 {{ dossier.continuation.actualContinuer || '—' }}
            </template>
            <template v-else>非续办</template>
          </dd>
          <dt>接管签条</dt>
          <dd>
            {{ dossier.slip ? `${dossier.slip.slipId}（${dossier.slip.code}，${dossier.slip.actualContinuerName}/${dossier.slip.toShiftLabel}）` : '无' }}
          </dd>
        </dl>
        <div v-if="dossier.confirmations.length" class="confirm-ledger" data-testid="dossier-confirmations">
          <h5>确认台账（以前车检的确认人保持可追溯）</h5>
          <ul>
            <li v-for="cf in dossier.confirmations" :key="cf.confirmId" :data-testid="`confirm-record-${cf.confirmId}`">
              {{ cf.at }}｜{{ cf.kind }}｜确认人 {{ cf.actorName }}（{{ cf.actorStaffNo }}，{{ cf.shiftLabel }}）｜
              回执 {{ cf.receiptNo || '—' }}<span v-if="cf.slipId">｜签条 {{ cf.slipId }}</span>
            </li>
          </ul>
        </div>
      </div>

      <h4 class="compare-title">V18 完整旧号 vs 完整新号 对照核对</h4>
      <div class="table-scroll">
        <table class="data-table compare-table" data-testid="number-compare">
          <thead>
            <tr>
              <th>核对项</th>
              <th data-testid="compare-old-header">完整旧号 {{ comparison.oldNumber }}</th>
              <th data-testid="compare-new-header">完整新号 {{ comparison.newNumber ?? '（尚未生成）' }}</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>号码版本</td>
              <td>{{ oldDossier.numberVersion || '旧号' }}</td>
              <td>{{ newDossier?.numberVersion || '新号（乙登记提交后生成）' }}</td>
            </tr>
            <tr>
              <td>记录状态</td>
              <td>{{ oldDossier.status }}</td>
              <td>{{ newDossier?.status ?? '—' }}</td>
            </tr>
            <tr>
              <td>经办人身份</td>
              <td data-testid="compare-old-handler">{{ formatPerson(oldDossier.handler) }}</td>
              <td data-testid="compare-new-handler">{{ newDossier ? formatPerson(newDossier.handler) : '—' }}</td>
            </tr>
            <tr>
              <td>确认人身份</td>
              <td data-testid="compare-old-confirmer">{{ formatPerson(oldDossier.confirmer) || '待确认' }}</td>
              <td data-testid="compare-new-confirmer">{{ newDossier ? formatPerson(newDossier.confirmer) || '待确认' : '—' }}</td>
            </tr>
            <tr>
              <td>责任班段</td>
              <td data-testid="compare-old-shift">{{ oldDossier.confirmer?.shiftLabel ?? oldDossier.handler?.shiftLabel ?? '—' }}</td>
              <td data-testid="compare-new-shift">{{ newDossier ? newDossier.confirmer?.shiftLabel ?? newDossier.handler?.shiftLabel ?? '—' : '—' }}</td>
            </tr>
            <tr>
              <td>原始回执</td>
              <td data-testid="compare-old-receipt">{{ oldDossier.receiptNo }}（{{ oldDossier.receiptStatus }}）</td>
              <td data-testid="compare-new-receipt">{{ newDossier?.receiptNo ? `${newDossier.receiptNo}（${newDossier.receiptStatus}）` : '—' }}</td>
            </tr>
            <tr>
              <td>续办 / 接管依据</td>
              <td data-testid="compare-old-continuation">{{ oldDossier.continuation ? `${oldDossier.continuation.type}｜${oldDossier.continuation.slipId}` : '首次受理' }}</td>
              <td data-testid="compare-new-continuation">{{ newDossier?.continuation ? `${newDossier.continuation.type}｜${newDossier.continuation.slipId}` : '接管后新办（B18）' }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <!-- 事件流 -->
    <section class="panel">
      <h3>换班核验事件流</h3>
      <ol class="event-list" data-testid="handover-events">
        <li
          v-for="(event, index) in [...state.events].reverse().slice(0, 30)"
          :key="`${event.at}-${index}`"
          :class="{ 'event-item--denied': !event.ok }"
        >
          <span class="event-at">{{ event.at }}</span>
          <span class="event-type">{{ event.type }}</span>
          <span class="event-detail">{{ event.detail }}</span>
        </li>
      </ol>
    </section>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { RouterLink } from 'vue-router'

import { listEntries, runAction } from '@/api/local-service'
import {
  getHandoverState,
  getPhoneSession,
  markTodoViewed,
  recordLateReceipt,
  resetVehicleScenario,
  signTakeover,
} from '@/api/handover-service'
import type { EntryRow } from '@/data/types'
import {
  buildNumberDossier,
  deriveTodos,
  resolveV18Numbers,
  type HandoverState,
  type NumberDossier,
  type PersonSnapshot,
  type TodoItem,
} from '@/domain/handover'

const state = ref<HandoverState>(getHandoverState())
const rows = ref<EntryRow[]>([])
const session = ref(getPhoneSession())
const todos = ref<TodoItem[]>([])
const banner = ref<{ ok: boolean; text: string } | null>(null)
const signing = ref(false)
const form = reactive({ vehicleCode: 'V18', code: '', signerPersonId: 'P-YI' })
const traceQuery = ref('')
const dossier = ref<NumberDossier | null>(null)

const cases = computed(() =>
  rows.value.filter((row) => ['V18', 'V19'].includes(String(row['车辆编号'] ?? '').trim().toUpperCase())),
)

const latestSlip = computed(() => state.value.slips[state.value.slips.length - 1] ?? null)

const ownershipCards = computed(() =>
  state.value.vehicles.map((vehicle) => {
    const ownership = state.value.ownership[vehicle.vehicleCode]
    const slip = ownership?.activeSlipId
      ? state.value.slips.find((item) => item.slipId === ownership.activeSlipId) ?? null
      : null
    const holder = state.value.persons.find((person) => person.personId === ownership?.holderPersonId)
    return { ...vehicle, ...ownership, slip, holderStaffNo: holder?.staffNo ?? '' }
  }),
)

const comparison = computed(() => resolveV18Numbers(rows.value))
const oldDossier = computed(() => buildNumberDossier(state.value, rows.value, comparison.value.oldNumber))
const newDossier = computed(() =>
  comparison.value.newNumber ? buildNumberDossier(state.value, rows.value, comparison.value.newNumber) : null,
)

const codeHint = computed(() => {
  const code = form.code.trim().toUpperCase()
  if (!code) return ''
  const credential = state.value.credentials.find((item) => item.code === code)
  if (!credential) return `未登记的接管码「${code}」`
  const person = state.value.persons.find((item) => item.personId === credential.personId)
  return `${code} 按车授权 ${credential.vehicleCode}，接班签收人应为 ${person?.name ?? '?'}（${person?.shiftLabel ?? ''}）`
})

function formatPerson(person: PersonSnapshot | null): string {
  if (!person) return ''
  return `${person.name}（${person.staffNo || person.personId}，${person.shiftLabel || '班段见记录'}）`
}

async function refresh(): Promise<void> {
  const payload = await listEntries('gear')
  rows.value = payload.items
  // 服务层在持久化缓存对象上原地追加签条/事件；这里取 JSON 克隆快照替换 ref，
  // 保证接管签条、归属板等所有依赖 state 的视图一次性刷新。
  state.value = JSON.parse(JSON.stringify(getHandoverState())) as HandoverState
  session.value = getPhoneSession()
  todos.value = deriveTodos(state.value, session.value, rows.value)
  if (traceQuery.value.trim()) {
    dossier.value = buildNumberDossier(state.value, rows.value, traceQuery.value)
  }
}

function onCodeInput(): void {
  const code = form.code.trim().toUpperCase()
  const credential = state.value.credentials.find((item) => item.code === code)
  if (credential) form.signerPersonId = credential.personId
}

function showBanner(ok: boolean, text: string): void {
  banner.value = { ok, text }
}

async function onSign(): Promise<void> {
  signing.value = true
  banner.value = null
  try {
    const result = signTakeover({
      vehicleCode: form.vehicleCode,
      code: form.code,
      signerPersonId: form.signerPersonId,
    })
    showBanner(result.ok, result.message)
    await refresh()
  } finally {
    signing.value = false
  }
}

async function onViewTodo(key: string): Promise<void> {
  markTodoViewed(key)
  await refresh()
}

async function runGear(row: EntryRow, action: string): Promise<void> {
  banner.value = null
  const result = await runAction('gear', Number(row.id), action)
  showBanner(result.ok, result.message)
  await refresh()
}

function onRecordReceipt(row: EntryRow): void {
  const result = recordLateReceipt(Number(row.id))
  showBanner(result.ok, result.message)
  void refresh()
}

function onTrace(): void {
  dossier.value = buildNumberDossier(state.value, rows.value, traceQuery.value)
}

function onReset(): void {
  const result = resetVehicleScenario()
  form.code = ''
  form.vehicleCode = 'V18'
  form.signerPersonId = 'P-YI'
  traceQuery.value = ''
  dossier.value = null
  banner.value = null
  showBanner(result.ok, result.message)
  void refresh()
}

onMounted(() => {
  void refresh()
})
</script>

<style scoped>
.handover-page {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.handover-banner {
  border-radius: 10px;
  padding: 10px 14px;
  font-size: 13px;
  line-height: 1.7;
  border: 1px solid;
}
.handover-banner--ok {
  background: #eef7ec;
  border-color: #708c70;
  color: #1c4a35;
}
.handover-banner--error {
  background: #fdecea;
  border-color: #e0a39d;
  color: #b42318;
  font-weight: 600;
}
.panel {
  background: #fff;
  border: 1px solid var(--border, #cfdbd5);
  border-radius: 12px;
  padding: 16px 18px;
}
.panel h3 {
  margin: 0 0 12px;
  font-size: 17px;
  color: #192e27;
}
.panel-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  margin-bottom: 12px;
}
.panel-head h3 {
  margin: 0;
}
.panel-note {
  margin: 10px 0 0;
  font-size: 12px;
  color: var(--muted, #50665e);
  line-height: 1.7;
}
.grid-2 {
  display: grid;
  grid-template-columns: minmax(320px, 5fr) minmax(320px, 7fr);
  gap: 18px;
}
.vehicle-board {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
  gap: 12px;
}
.vehicle-card {
  border: 1px solid var(--border, #cfdbd5);
  border-radius: 10px;
  padding: 12px 14px;
  background: #fafdfb;
}
.vehicle-card[data-handed-over='true'] {
  border-color: #175849;
  box-shadow: inset 3px 0 0 #175849;
}
.vehicle-card__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.vehicle-code {
  font-size: 22px;
  font-family: 'IBM Plex Mono', monospace;
}
.vehicle-label {
  margin: 4px 0 10px;
  font-size: 12px;
  color: var(--muted, #50665e);
}
.badge {
  display: inline-block;
  border-radius: 999px;
  padding: 3px 10px;
  font-size: 12px;
  white-space: nowrap;
}
.badge--front {
  background: #e6ede7;
  color: #344e40;
}
.badge--taken {
  background: #dce9cc;
  color: #163e32;
  font-weight: 700;
}
.kv {
  display: grid;
  grid-template-columns: 118px 1fr;
  gap: 6px 10px;
  margin: 0;
  font-size: 13px;
}
.kv dt {
  color: var(--muted, #50665e);
}
.kv dd {
  margin: 0;
  word-break: break-word;
}
.takeover-form {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.field {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 12px;
  color: var(--muted, #50665e);
}
.field input,
.field select,
.trace-form input {
  font: inherit;
  border: 1px solid #9eafa4;
  border-radius: 6px;
  padding: 8px 10px;
  background: #fff;
  color: #192e27;
}
.code-hint {
  margin: 0;
  font-size: 12px;
  color: #175849;
}
.slip {
  border: 1.5px dashed #175849;
  border-radius: 12px;
  padding: 14px 16px;
  background: #f4f9f2;
}
.slip__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 10px;
}
.slip__id {
  font-family: 'IBM Plex Mono', monospace;
  font-weight: 700;
  font-size: 14px;
  color: #163e32;
}
.deny-text {
  color: #b42318;
}
.empty-box {
  border: 1px dashed var(--border, #cfdbd5);
  border-radius: 10px;
  padding: 18px;
  color: var(--muted, #50665e);
  font-size: 13px;
  background: #fafbfc;
  line-height: 1.8;
}
.todo-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.todo-card {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  flex-wrap: wrap;
  border: 1px solid var(--border, #cfdbd5);
  border-radius: 10px;
  padding: 12px 14px;
  background: #fafdfb;
}
.todo-card[data-handed-over='true'] {
  border-left: 4px solid #175849;
}
.todo-main {
  min-width: 260px;
  flex: 1;
}
.todo-title {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  font-size: 14px;
}
.status-pill {
  border-radius: 999px;
  padding: 1px 10px;
  font-size: 12px;
  background: #e6ede7;
  color: #344e40;
}
.status-pill[data-status='待确认'] {
  background: #fdf0d5;
  color: #8a5a12;
}
.status-pill[data-status='已确认'] {
  background: #dce9cc;
  color: #163e32;
}
.tag {
  border-radius: 999px;
  padding: 1px 9px;
  font-size: 11px;
  background: #eef2f7;
  color: #50665e;
}
.todo-meta {
  display: flex;
  gap: 16px;
  flex-wrap: wrap;
  margin-top: 6px;
  font-size: 12px;
  color: var(--muted, #50665e);
}
.viewed-tag {
  color: #8a5a12;
}
.todo-actions {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}
.mono {
  font-family: 'IBM Plex Mono', monospace;
  font-size: 12px;
}
.muted {
  color: var(--muted, #50665e);
  font-size: 12px;
}
.trace-form {
  display: flex;
  gap: 10px;
  margin-bottom: 14px;
  flex-wrap: wrap;
}
.trace-form input {
  flex: 1;
  min-width: 280px;
}
.dossier {
  border: 1px solid var(--border, #cfdbd5);
  border-radius: 10px;
  padding: 14px 16px;
  margin-bottom: 16px;
  background: #fafdfb;
}
.dossier h4,
.compare-title {
  margin: 0 0 10px;
  font-size: 15px;
  color: #192e27;
}
.confirm-ledger {
  margin-top: 12px;
  border-top: 1px dashed var(--border, #cfdbd5);
  padding-top: 10px;
}
.confirm-ledger h5 {
  margin: 0 0 6px;
  font-size: 13px;
}
.confirm-ledger ul {
  margin: 0;
  padding-left: 18px;
  font-size: 12px;
  line-height: 1.9;
  color: #344e40;
}
.compare-table th,
.compare-table td {
  font-size: 12.5px;
  vertical-align: top;
}
.event-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
  max-height: 360px;
  overflow-y: auto;
}
.event-list li {
  display: grid;
  grid-template-columns: 150px 130px 1fr;
  gap: 10px;
  font-size: 12px;
  line-height: 1.7;
  border-bottom: 1px solid #f0f2f5;
  padding-bottom: 6px;
}
.event-at {
  color: var(--muted, #50665e);
  font-family: 'IBM Plex Mono', monospace;
}
.event-type {
  color: #175849;
  font-weight: 700;
}
.event-item--denied .event-detail,
.event-item--denied .event-type {
  color: #b42318;
}
@media (max-width: 900px) {
  .grid-2 {
    grid-template-columns: 1fr;
  }
  .event-list li {
    grid-template-columns: 1fr;
    gap: 2px;
  }
}
</style>
