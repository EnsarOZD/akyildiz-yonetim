<template>
  <BaseModal :modelValue="modelValue" title="Mevcut ödemeye bağla" size="lg" @update:modelValue="$emit('update:modelValue', $event)">
    <div v-if="movement" class="space-y-4">
      <div class="rounded-xl bg-slate-50 border border-slate-200 p-3 text-sm flex flex-wrap gap-x-6 gap-y-1">
        <span><strong>{{ formatMoney(movement.amount) }}</strong></span>
        <span>{{ movement.personName || movement.cariName || '-' }}</span>
      </div>

      <div v-if="needPerson" class="space-y-2">
        <div class="flex gap-4">
          <label class="label cursor-pointer gap-2"><input type="radio" class="radio radio-sm" value="tenant" v-model="personType" /><span class="label-text">Kiracı</span></label>
          <label class="label cursor-pointer gap-2"><input type="radio" class="radio radio-sm" value="owner" v-model="personType" /><span class="label-text">Mal sahibi</span></label>
        </div>
        <select v-if="personType === 'tenant'" v-model="tenantId" class="select select-bordered w-full">
          <option value="">Kiracı seçin...</option>
          <option v-for="t in tenants" :key="t.id" :value="t.id">{{ t.companyName || t.company || t.contactPersonName || '-' }}</option>
        </select>
        <select v-else v-model="ownerId" class="select select-bordered w-full">
          <option value="">Mal sahibi seçin...</option>
          <option v-for="o in owners" :key="o.id" :value="o.id">{{ o.company || o.fullName || [o.firstName, o.lastName].filter(Boolean).join(' ') || '-' }}</option>
        </select>
      </div>

      <div v-if="loading" class="flex justify-center py-4"><span class="loading loading-spinner"></span></div>
      <p v-else-if="!candidates.length" class="text-sm text-slate-500">Aynı kişiye ait, aynı tutarlı ve bankaya bağlanmamış ödeme bulunamadı.</p>
      <div v-else class="max-h-72 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-xl">
        <label v-for="p in candidates" :key="p.id" class="flex items-center gap-3 px-3 py-2 text-sm cursor-pointer hover:bg-slate-50">
          <input type="radio" class="radio radio-sm radio-primary" :value="p.id" v-model="selectedPaymentId" />
          <div class="flex-1 min-w-0">
            <p class="font-medium">{{ formatDate(p.paymentDate || p.date) }} · {{ formatMoney(p.amount) }}</p>
            <p class="text-xs text-slate-500 truncate">{{ p.description || p.bank || '' }}</p>
          </div>
        </label>
      </div>

      <p v-if="error" class="text-sm text-red-600 font-medium">{{ error }}</p>
    </div>
    <template #footer>
      <button class="btn btn-ghost" :disabled="saving" @click="$emit('update:modelValue', false)">Vazgeç</button>
      <button class="btn btn-primary" :disabled="saving || !selectedPaymentId" @click="save">
        <span v-if="saving" class="loading loading-spinner loading-xs mr-2"></span>
        Bağla
      </button>
    </template>
  </BaseModal>
</template>

<script setup>
import { ref, computed, watch } from 'vue'
import BaseModal from '@/presentation/components/common/BaseModal.vue'
import bankMovementsService, { bankErrorText } from '@/infrastructure/services/bankMovementsService'
import paymentsService from '@/infrastructure/services/paymentsService'
import tenantsService from '@/infrastructure/services/tenantsService'
import ownersService from '@/infrastructure/services/ownersService'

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
const candidates = ref([])
const selectedPaymentId = ref('')
const loading = ref(false)
const saving = ref(false)
const error = ref('')

// Hareketin kişisi yoksa (eşlenmemiş cari) kişi elle seçilir
const needPerson = computed(() => !props.movement?.tenantId && !props.movement?.ownerId)

const formatMoney = (v) => Number(v || 0).toLocaleString('tr-TR', { style: 'currency', currency: 'TRY' })
const formatDate = (v) => (v ? new Date(v).toLocaleDateString('tr-TR') : '-')

const loadCandidates = async () => {
  candidates.value = []
  selectedPaymentId.value = ''
  const m = props.movement
  if (!m) return
  const tId = m.tenantId || (personType.value === 'tenant' ? tenantId.value : '')
  const oId = m.ownerId || (personType.value === 'owner' ? ownerId.value : '')
  if (!tId && !oId) return
  loading.value = true
  error.value = ''
  try {
    const list = (await paymentsService.getPayments(tId ? { tenantId: tId, pageSize: 500 } : { ownerId: oId, pageSize: 500 })) || []
    const cents = Math.round(Number(m.amount) * 100)
    candidates.value = list
      .filter((p) => !p.bankMovementId && Math.round(Number(p.amount) * 100) === cents)
      .sort((a, b) => new Date(b.paymentDate || b.date || 0) - new Date(a.paymentDate || a.date || 0))
  } catch (e) {
    error.value = bankErrorText(e, 'Ödemeler yüklenemedi.')
  } finally {
    loading.value = false
  }
}

watch([personType, tenantId, ownerId], () => { if (props.modelValue) loadCandidates() })

watch(() => props.modelValue, async (open) => {
  if (!open) return
  error.value = ''
  tenantId.value = ''
  ownerId.value = ''
  if (needPerson.value) {
    try {
      if (!tenants.value.length) tenants.value = await tenantsService.getTenants({ isActive: true })
      if (!owners.value.length) owners.value = await ownersService.getOwners()
    } catch (e) {
      error.value = bankErrorText(e, 'Kişi listesi yüklenemedi.')
    }
  }
  loadCandidates()
}, { immediate: true })

const save = async () => {
  saving.value = true
  error.value = ''
  try {
    await bankMovementsService.link(props.movement.id, selectedPaymentId.value)
    emit('update:modelValue', false)
    emit('done')
  } catch (e) {
    error.value = bankErrorText(e, 'Bağlama başarısız.')
    emit('done', { failed: true })
  } finally {
    saving.value = false
  }
}
</script>
