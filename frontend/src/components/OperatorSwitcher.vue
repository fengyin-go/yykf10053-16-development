<template>
  <div
    class="operator-switch"
    :class="{ 'operator-switch--compact': compact }"
    data-testid="operator-switch"
  >
    <span v-if="!compact" class="operator-switch__label">共用手机当前使用人</span>
    <div class="operator-switch__buttons" role="group" aria-label="切换共用手机当前使用人">
      <button
        v-for="person in PERSONS"
        :key="person.personId"
        type="button"
        class="op-btn"
        :class="{ 'op-btn--active': currentPersonId === person.personId }"
        :data-testid="`operator-${person.personId}`"
        :data-active="currentPersonId === person.personId ? 'true' : 'false'"
        :aria-pressed="currentPersonId === person.personId"
        @click="choose(person.personId)"
      >
        <strong>{{ person.name }}</strong>
        <span class="op-btn__shift">{{ person.shiftLabel }}</span>
      </button>
    </div>
    <span class="operator-switch__current" data-testid="operator-current">
      当前：{{ currentPerson?.name ?? '未选择' }}（{{ currentPerson?.staffNo ?? '—' }}）
    </span>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'

import { getPhoneSession, switchOperator } from '@/api/handover-service'
import { PERSONS } from '@/domain/handover'

withDefaults(defineProps<{ compact?: boolean }>(), { compact: false })

const emit = defineEmits<{ (event: 'changed'): void }>()

const currentPersonId = ref(getPhoneSession().currentPersonId)
const currentPerson = computed(() => PERSONS.find((item) => item.personId === currentPersonId.value))

function syncFromSession() {
  currentPersonId.value = getPhoneSession().currentPersonId
}

function choose(personId: string) {
  switchOperator(personId)
  currentPersonId.value = personId
  emit('changed')
}

function onSessionChanged() {
  syncFromSession()
}

onMounted(() => {
  window.addEventListener('rescue:phone-session-changed', onSessionChanged)
})
onBeforeUnmount(() => {
  window.removeEventListener('rescue:phone-session-changed', onSessionChanged)
})
</script>

<style scoped>
.operator-switch {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  background: #fff;
  border: 1px solid var(--border, #cfdbd5);
  border-radius: 10px;
  padding: 10px 12px;
}
.operator-switch--compact {
  background: transparent;
  border: 0;
  padding: 0;
  gap: 8px;
  justify-content: flex-end;
}
.operator-switch__label {
  font-size: 13px;
  color: var(--muted, #50665e);
  font-weight: 600;
}
.operator-switch__buttons {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}
.op-btn {
  display: inline-flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
  border: 1px solid #9eafa4;
  background: #f7faf8;
  border-radius: 8px;
  padding: 6px 12px;
  cursor: pointer;
  min-height: 40px;
  font: inherit;
  color: #192e27;
}
.operator-switch--compact .op-btn {
  min-height: 36px;
  padding: 4px 10px;
  flex-direction: row;
  align-items: baseline;
  gap: 6px;
}
.operator-switch--compact .op-btn__shift {
  font-size: 11px;
}
.op-btn strong {
  font-size: 15px;
}
.operator-switch--compact .op-btn strong {
  font-size: 14px;
}
.op-btn__shift {
  font-size: 11px;
  color: var(--muted, #50665e);
}
.op-btn--active {
  border-color: #175849;
  background: #dce9cc;
  box-shadow: inset 0 0 0 1px #175849;
}
.operator-switch__current {
  font-size: 12px;
  color: #175849;
  font-weight: 700;
  white-space: nowrap;
}
</style>
