<template>
  <div class="max-w-2xl space-y-5">
    <div>
      <h3 class="text-base font-bold text-slate-800">Bütçe</h3>
      <p class="text-sm text-slate-500 mt-1">
        Yıllık bütçe: kategori başına aylık KDV hariç tutarlar ve yönetim ücreti oranı.
        Gelir-gider raporu bu değerlerle karşılaştırma yapar.
      </p>
    </div>

    <div class="flex items-center gap-3">
      <label class="text-sm font-medium text-slate-700" for="budget-year">Yıl</label>
      <select id="budget-year" v-model.number="year" class="select select-bordered select-sm" :disabled="saving">
        <option v-for="y in yearOptions" :key="y" :value="y">{{ y }}</option>
      </select>
    </div>

    <div v-if="loading" class="flex justify-center py-10">
      <span class="loading loading-spinner loading-md text-brand-500"></span>
    </div>

    <template v-else>
      <div v-if="!exists" class="alert alert-warning text-sm py-2" role="alert">
        Bu yıl için bütçe henüz girilmemiş.
      </div>

      <div class="form-control max-w-xs">
        <label class="label" for="budget-rate"><span class="label-text">Yönetim ücreti oranı (%)</span></label>
        <input
          id="budget-rate"
          v-model.number="ratePercent"
          type="number"
          min="0"
          max="100"
          step="0.01"
          class="input input-bordered input-sm"
        />
      </div>

      <div class="border border-slate-200 rounded-xl overflow-hidden">
        <div class="px-4 py-2 bg-slate-50 text-xs font-bold uppercase tracking-wide text-slate-500 flex justify-between">
          <span>Kategori</span><span>Aylık tutar (KDV hariç, TL)</span>
        </div>
        <ul class="divide-y divide-slate-100">
          <li v-for="line in lines" :key="line.category" class="flex items-center gap-3 px-4 py-2 bg-white">
            <span class="flex-1 text-sm font-medium text-slate-700">{{ line.name }}</span>
            <input
              v-model.number="line.monthlyAmount"
              type="number"
              min="0"
              step="0.01"
              class="input input-bordered input-sm w-40 text-right"
              :aria-label="`${line.name} aylık tutar`"
            />
          </li>
        </ul>
        <div class="flex justify-between px-4 py-2.5 bg-slate-50 text-sm font-bold text-slate-800 border-t border-slate-200">
          <span>Toplam (aylık)</span>
          <span>{{ formatCurrency(total) }}</span>
        </div>
      </div>

      <p class="text-sm text-slate-600">
        Aidat havuzu (aylık) = toplam × (1 + oran) =
        <strong class="text-slate-800">{{ formatCurrency(pool) }}</strong>
      </p>

      <div class="form-control">
        <label class="label" for="budget-notes"><span class="label-text">Notlar</span></label>
        <textarea id="budget-notes" v-model="notes" class="textarea textarea-bordered" rows="2" maxlength="1000"></textarea>
      </div>

      <div class="flex items-center gap-3 pt-2">
        <button type="button" class="btn btn-sm btn-primary" :disabled="saving || loading || !valid" @click="save">
          <span v-if="saving" class="loading loading-spinner loading-xs"></span>
          Kaydet
        </button>
        <span v-if="!valid" class="text-xs text-red-600">Oran 0-100 arasında, tutarlar negatif olmayan sayılar olmalı.</span>
      </div>
    </template>
  </div>
</template>

<script setup>
import { ref, computed, watch, onMounted } from 'vue'
import budgetService from '@/infrastructure/services/budgetService'
import { BUDGET_CATEGORIES } from '@/core/constants/budget'
import { formatCurrency } from '@/core/utils/currencyUtils'
import { useNotification } from '@/application/composables/useNotification'

defineProps({ hideHeader: Boolean })
defineEmits(['refresh-stats', 'stats'])

const { showSuccess, showError } = useNotification()

const currentYear = new Date().getFullYear()
const yearOptions = Array.from({ length: 7 }, (_, i) => currentYear - 3 + i)

const year = ref(currentYear)
const ratePercent = ref(20)
const notes = ref('')
const exists = ref(true)
const lines = ref([])
const loading = ref(true)
const saving = ref(false)

const total = computed(() => lines.value.reduce((s, l) => s + (Number(l.monthlyAmount) || 0), 0))
const rate = computed(() => (Number(ratePercent.value) || 0) / 100)
const pool = computed(() => total.value * (1 + rate.value))
const valid = computed(() =>
  Number.isFinite(Number(ratePercent.value)) && ratePercent.value !== '' &&
  ratePercent.value >= 0 && ratePercent.value <= 100 &&
  lines.value.every(l => Number.isFinite(Number(l.monthlyAmount)) && l.monthlyAmount !== '' && l.monthlyAmount >= 0)
)

let requestSeq = 0
const load = async () => {
  const seq = ++requestSeq
  loading.value = true
  try {
    const data = await budgetService.getBudget(year.value)
    if (seq !== requestSeq) return
    const byCategory = new Map((data?.lines || []).map(l => [l.category, l]))
    // Kategori sırası sabit: backend eksik satır döndürse bile 6 satır gösterilir
    lines.value = BUDGET_CATEGORIES.map(c => ({
      category: c.value,
      name: byCategory.get(c.value)?.name || c.name,
      monthlyAmount: Number(byCategory.get(c.value)?.monthlyAmount) || 0,
    }))
    ratePercent.value = Math.round((Number(data?.managementFeeRate ?? 0.2)) * 10000) / 100
    notes.value = data?.notes || ''
    exists.value = !!data?.exists
  } catch (e) {
    if (seq !== requestSeq) return
    showError('Bütçe yüklenemedi.')
    lines.value = BUDGET_CATEGORIES.map(c => ({ category: c.value, name: c.name, monthlyAmount: 0 }))
    exists.value = true // hata durumunda yanıltıcı "girilmemiş" uyarısı gösterme
  } finally {
    if (seq === requestSeq) loading.value = false
  }
}

const save = async () => {
  if (!valid.value || loading.value) return
  saving.value = true
  try {
    await budgetService.saveBudget(year.value, {
      year: year.value,
      managementFeeRate: Math.round(rate.value * 10000) / 10000,
      notes: notes.value?.trim() || null,
      lines: lines.value.map(l => ({
        category: l.category,
        name: l.name,
        monthlyAmount: Math.round(Number(l.monthlyAmount) * 100) / 100,
      })),
    })
    showSuccess('Bütçe kaydedildi.')
    await load()
  } catch (e) {
    const data = e?.response?.data
    showError(typeof data === 'string' && data.trim() ? data : (e?.message || 'Bütçe kaydedilemedi.'))
  } finally {
    saving.value = false
  }
}

watch(year, load)
onMounted(load)
</script>
