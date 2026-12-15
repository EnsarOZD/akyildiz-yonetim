<template>
  <BaseModal :modelValue="modelValue" title="Banka hareketini kaydet" size="lg" @update:modelValue="$emit('update:modelValue', $event)">
    <div v-if="movement" class="space-y-5">
      <div class="rounded-xl bg-slate-50 border border-slate-200 p-3 text-sm flex flex-wrap gap-x-6 gap-y-1">
        <span><strong>{{ formatMoney(movement.amount) }}</strong></span>
        <span>{{ movement.counterparty || movement.cariName || '-' }}</span>
        <span class="text-slate-500">{{ movement.description || '' }}</span>
      </div>

      <div class="flex gap-4">
        <label class="label cursor-pointer gap-2"><input type="radio" class="radio radio-sm" value="tenant" v-model="personType" /><span class="label-text">Kiracı</span></label>
        <label class="label cursor-pointer gap-2"><input type="radio" class="radio radio-sm" value="owner" v-model="personType" /><span class="label-text">Mal sahibi</span></label>
      </div>

      <div class="form-control">
        <label class="label"><span class="label-text">{{ personType === 'tenant' ? 'Kiracı' : 'Mal sahibi' }}</span></label>
        <select v-if="personType === 'tenant'" v-model="tenantId" class="select select-bordered w-full">
          <option value="">Seçin...</option>
          <option v-for="t in tenants" :key="t.id" :value="t.id">{{ tenantName(t) }}</option>
        </select>
        <select v-else v-model="ownerId" class="select select-bordered w-full">
          <option value="">Seçin...</option>
          <option v-for="o in owners" :key="o.id" :value="o.id">{{ ownerName(o) }}</option>
        </select>
      </div>

      <div v-if="personId">
        <div class="flex items-center justify-between mb-2">
          <h4 class="text-xs font-bold uppercase tracking-widest text-slate-500">Açık borçlar (hangisine yazılacağını seçin)</h4>
          <span v-if="selectedIds.length" class="text-xs text-slate-600">Tahsis: {{ formatMoney(totalAllocated) }} / {{ formatMoney(movement.amount) }}</span>
        </div>
        <div v-if="loadingDebts" class="flex justify-center py-4"><span class="loading loading-spinner loading-sm"></span></div>
        <p v-else-if="!debts.length" class="text-sm text-slate-500">Açık borç yok; tutar avans olarak kaydedilir.</p>
        <div v-else class="max-h-64 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-xl">
          <div v-for="d in debts" :key="d.id" class="flex items-center gap-3 px-3 py-2 text-sm">
            <input type="checkbox" class="checkbox checkbox-xs checkbox-primary" :checked="selectedIds.includes(d.id)" @change="toggle(d)" />
            <div class="flex-1 min-w-0">
              <p class="font-medium truncate"><span class="badge badge-ghost badge-sm mr-1">{{ debtTypeLabel(d) }}</span>{{ d.description || debtLabel(d) }}</p>
              <p class="text-xs text-slate-500">Vade: {{ formatDate(d.dueDate) }} · Kalan {{ formatMoney(remaining(d)) }}</p>
            </div>
            <input v-if="selectedIds.includes(d.id)" type="number" step="0.01" min="0" v-model.number="allocations[d.id]" class="input input-bordered input-xs w-28 text-right" />
          </div>
        </div>
        <p class="text-xs text-slate-500 mt-2">En az bir borç seçin. Seçilen borçlara yazılmayan tutar <template v-if="personType === 'tenant'">avansa geçer</template><template v-else>mal sahibinde avans olmadığı için kaydedilemez</template>.</p>
      </div>

      <p v-if="error" class="text-sm text-red-600 font-medium">{{ error }}</p>
    </div>
    <template #footer>
      <button class="btn btn-ghost" :disabled="saving" @click="$emit('update:modelValue', false)">Vazgeç</button>
      <button class="btn btn-primary" :disabled="saving || !personId || loadingDebts || (debts.length > 0 && !selectedIds.length)" @click="save">
        <span v-if="saving" class="loading loading-spinner loading-xs mr-2"></span>
        Kaydet
      </button>
    </template>
  </BaseModal>
</template>

<script setup>
import { ref, computed, watch } from 'vue'
import BaseModal from '@/presentation/components/common/BaseModal.vue'
import bankMovementsService, { bankErrorText } from '@/infrastructure/services/bankMovementsService'
import tenantsService from '@/infrastructure/services/tenantsService'
import ownersService from '@/infrastructure/services/ownersService'
import utilityDebtsService from '@/infrastructure/services/utilityDebtsService'

const props = defineProps({
  modelValue: { type: Boolean, default: false },
  movement: { type: Object, default: null }
})
const emit = defineEmits(['update:modelValue', 'done'])

const personType = ref('tenant')
const tenantId = ref('')
const ownerId = ref('')
const tenants = ref([])
const owners = ref([])
const debts = ref([])
const loadingDebts = ref(false)
const selectedIds = ref([])
const allocations = ref({})
const saving = ref(false)
const error = ref('')

const personId = computed(() => (personType.value === 'tenant' ? tenantId.value : ownerId.value))
const totalAllocated = computed(() => selectedIds.value.reduce((s, id) => s + (Number(allocations.value[id]) || 0), 0))

const formatMoney = (v) => Number(v || 0).toLocaleString('tr-TR', { style: 'currency', currency: 'TRY' })
const formatDate = (v) => (v ? new Date(v).toLocaleDateString('tr-TR') : '-')
const remaining = (d) => Number(d.remainingAmount || d.amount) || 0
const debtLabel = (d) => `${d.periodYear || ''}${d.periodMonth ? '-' + String(d.periodMonth).padStart(2, '0') : ''}`.trim() || 'Borç'
const tenantName = (t) => t?.companyName || t?.company || t?.contactPersonName || t?.fullName || '-'
const ownerName = (o) => o?.company || o?.fullName || [o?.firstName, o?.lastName].filter(Boolean).join(' ') || o?.name || '-'
const round2 = (v) => Math.round(v * 100) / 100
const DEBT_TYPES = { Aidat: 'Aidat', 0: 'Aidat', Electricity: 'Elektrik', 1: 'Elektrik', Water: 'Su', 2: 'Su' }
const debtTypeLabel = (d) => DEBT_TYPES[d.type] ?? 'Borç'

const toggle = (d) => {
  const i = selectedIds.value.indexOf(d.id)
  if (i >= 0) {
    selectedIds.value.splice(i, 1)
    delete allocations.value[d.id]
  } else {
    const left = round2(Number(props.movement?.amount || 0) - totalAllocated.value)
    selectedIds.value.push(d.id)
    allocations.value[d.id] = Math.max(0, Math.min(remaining(d), left)) || remaining(d)
  }
}

const loadDebts = async () => {
  debts.value = []
  selectedIds.value = []
  allocations.value = {}
  if (!personId.value) return
  loadingDebts.value = true
  try {
    const filters = personType.value === 'tenant' ? { tenantId: tenantId.value } : { ownerId: ownerId.value }
    const list = (await utilityDebtsService.getUtilityDebts({ ...filters, excludePaid: true })) || []
    const t = (d) => (d.dueDate ? new Date(d.dueDate).getTime() : Number.MAX_SAFE_INTEGER)
    debts.value = [...list].sort((a, b) => t(a) - t(b))
  } catch (e) {
    error.value = bankErrorText(e, 'Borçlar yüklenemedi.')
  } finally {
    loadingDebts.value = false
  }
}

watch([personType, tenantId, ownerId], loadDebts)

watch(() => props.modelValue, async (open) => {
  if (!open || !props.movement) return
  error.value = ''
  const m = props.movement
  personType.value = m.ownerId ? 'owner' : 'tenant'
  tenantId.value = m.tenantId || ''
  ownerId.value = m.ownerId || ''
  try {
    if (!tenants.value.length) tenants.value = await tenantsService.getTenants({ isActive: true })
    if (!owners.value.length) owners.value = await ownersService.getOwners()
  } catch (e) {
    error.value = bankErrorText(e, 'Kişi listesi yüklenemedi.')
  }
  loadDebts()
}, { immediate: true })

const save = async () => {
  error.value = ''
  if (selectedIds.value.length) {
    if (round2(totalAllocated.value) > round2(Number(props.movement.amount))) {
      error.value = 'Tahsis edilen toplam, hareket tutarını aşamaz.'
      return
    }
  }
  saving.value = true
  try {
    const debtAllocations = selectedIds.value.length
      ? selectedIds.value.map((id) => ({ debtId: id, amount: Number(allocations.value[id]) || 0 }))
      : null
    const r = await bankMovementsService.record(props.movement.id, {
      tenantId: personType.value === 'tenant' ? tenantId.value : null,
      ownerId: personType.value === 'owner' ? ownerId.value : null,
      debtAllocations
    })
    emit('update:modelValue', false)
    // message: sunucu uyarısı (ör. ödeme zaten oluşmuştu, harekete bağlandı)
    emit('done', { message: r?.message || null })
  } catch (e) {
    error.value = bankErrorText(e, 'Kayıt başarısız.')
    emit('done', { failed: true })
  } finally {
    saving.value = false
  }
}
</script>
