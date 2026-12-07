<template>
  <section v-if="canView" class="app-card" aria-labelledby="budget-comparison-title">
    <div class="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4 mb-5">
      <div>
        <h2 id="budget-comparison-title" class="text-base font-black text-slate-800 tracking-tight">Bütçe – Gerçekleşen</h2>
        <p class="text-xs text-[#8298ab] mt-0.5">Bina geneli, nakit bazlı. Ana tutarlar KDV hariçtir.</p>
      </div>
      <div class="flex flex-wrap items-end gap-3">
        <div>
          <label for="bc-year" class="text-[10px] font-bold text-[#8298ab] uppercase tracking-widest mb-1.5 block px-1">Yıl</label>
          <select id="bc-year" v-model.number="year" class="select select-sm select-bordered font-bold text-xs w-28">
            <option v-for="y in yearOptions" :key="y" :value="y">{{ y }}</option>
          </select>
        </div>
        <div>
          <label for="bc-month" class="text-[10px] font-bold text-[#8298ab] uppercase tracking-widest mb-1.5 block px-1">Ay</label>
          <select id="bc-month" v-model="month" class="select select-sm select-bordered font-bold text-xs w-36">
            <option value="">Tüm yıl</option>
            <option v-for="(name, i) in MONTH_NAMES" :key="i" :value="i + 1">{{ name }}</option>
          </select>
        </div>
        <button @click="exportExcel" :disabled="!data || loading" class="btn btn-sm btn-outline btn-success">
          Excel'e aktar
        </button>
      </div>
    </div>

    <div v-if="loading" class="py-10 text-center">
      <span class="loading loading-spinner loading-md text-[#8298ab]"></span>
    </div>
    <div v-else-if="error" class="alert alert-error text-sm" role="alert">{{ error }}</div>

    <template v-else-if="data">
      <div v-if="data.warnings?.length" class="alert alert-warning text-sm mb-5 items-start" role="alert">
        <ul class="list-disc pl-5 space-y-1">
          <li v-for="(w, i) in data.warnings" :key="i">{{ w }}</li>
        </ul>
      </div>

      <!-- 1. Kategori tablosu -->
      <h3 class="section-title">Gider kategorileri (KDV hariç)</h3>
      <div class="overflow-x-auto mb-6">
        <table class="table table-sm w-full">
          <thead>
            <tr>
              <th rowspan="2" class="th-cell text-left align-bottom">Kategori</th>
              <th colspan="4" class="th-cell text-center border-b border-[#d9e7f2]">{{ periodLabel }}</th>
              <th v-if="data.yearToDate" colspan="4" class="th-cell text-center border-b border-[#d9e7f2] border-l">Yıl başından bugüne</th>
            </tr>
            <tr>
              <th class="th-cell text-right">{{ budgetLabel }}</th>
              <th class="th-cell text-right">Gerçekleşen</th>
              <th class="th-cell text-right">Fark</th>
              <th class="th-cell text-right">%</th>
              <template v-if="data.yearToDate">
                <th class="th-cell text-right border-l">Bütçe</th>
                <th class="th-cell text-right">Gerçekleşen</th>
                <th class="th-cell text-right">Fark</th>
                <th class="th-cell text-right">%</th>
              </template>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(row, i) in data.period.categories" :key="row.category" class="border-b border-[#ecf3f9]">
              <td class="px-3 py-2 text-[13px] font-bold text-slate-700">{{ row.name }}</td>
              <td class="num">{{ money(row.budget) }}</td>
              <td class="num">{{ money(row.actual) }}</td>
              <td class="num" :class="diffClass(row.difference)">{{ money(row.difference) }}</td>
              <td class="num text-slate-500">{{ pct(row.actual, row.budget) }}</td>
              <template v-if="data.yearToDate">
                <td class="num border-l">{{ money(data.yearToDate.categories[i]?.budget) }}</td>
                <td class="num">{{ money(data.yearToDate.categories[i]?.actual) }}</td>
                <td class="num" :class="diffClass(data.yearToDate.categories[i]?.difference)">{{ money(data.yearToDate.categories[i]?.difference) }}</td>
                <td class="num text-slate-500">{{ pct(data.yearToDate.categories[i]?.actual, data.yearToDate.categories[i]?.budget) }}</td>
              </template>
            </tr>
          </tbody>
          <tfoot>
            <tr class="border-t-2 border-[#d9e7f2]">
              <td class="px-3 py-2 text-[13px] font-black text-slate-800">Toplam</td>
              <td class="num font-black">{{ money(data.period.totalBudget) }}</td>
              <td class="num font-black">{{ money(data.period.totalActual) }}</td>
              <td class="num font-black" :class="diffClass(diff(data.period.totalActual, data.period.totalBudget))">{{ money(diff(data.period.totalActual, data.period.totalBudget)) }}</td>
              <td class="num font-black text-slate-500">{{ pct(data.period.totalActual, data.period.totalBudget) }}</td>
              <template v-if="data.yearToDate">
                <td class="num font-black border-l">{{ money(data.yearToDate.totalBudget) }}</td>
                <td class="num font-black">{{ money(data.yearToDate.totalActual) }}</td>
                <td class="num font-black" :class="diffClass(diff(data.yearToDate.totalActual, data.yearToDate.totalBudget))">{{ money(diff(data.yearToDate.totalActual, data.yearToDate.totalBudget)) }}</td>
                <td class="num font-black text-slate-500">{{ pct(data.yearToDate.totalActual, data.yearToDate.totalBudget) }}</td>
              </template>
            </tr>
          </tfoot>
        </table>
        <p class="text-[11px] text-[#8298ab] mt-2 px-1">Fark = Gerçekleşen − Bütçe. Kırmızı: bütçe aşımı, yeşil: bütçe altı.</p>
      </div>

      <!-- 2–4. Tahsilat, sonuç, yansıtılan giderler -->
      <div class="grid grid-cols-1 gap-6" :class="data.yearToDate ? 'xl:grid-cols-2' : ''">
        <div v-for="blk in blocks" :key="blk.title">
          <h3 class="section-title">{{ blk.title }}</h3>

          <p class="sub-title">Tahsilat özeti</p>
          <dl class="kv">
            <div><dt>Tahsil edilen aidat (KDV dahil)</dt><dd>{{ money(blk.s.aidatCollectedGross) }}</dd></div>
            <div><dt>Tahsil edilen aidat (KDV hariç)</dt><dd>{{ money(blk.s.aidatCollectedNet) }}</dd></div>
            <div><dt>Gider payı (KDV hariç)</dt><dd>{{ money(blk.s.costShare) }}</dd></div>
            <div><dt class="font-black text-slate-800">Yönetim payı (gelir, KDV hariç)</dt><dd class="font-black">{{ money(blk.s.managementShare) }}</dd></div>
            <div v-if="feeRateLabel"><dt>Yönetim ücreti oranı</dt><dd>{{ feeRateLabel }}</dd></div>
          </dl>

          <p class="sub-title">Sonuç</p>
          <dl class="kv">
            <div>
              <dt class="font-black text-slate-800">{{ blk.s.fundBalance < 0 ? 'Gider fonu açığı' : 'Gider fonu fazlası' }} (KDV hariç)</dt>
              <dd class="font-black" :class="blk.s.fundBalance < 0 ? 'text-red-500' : 'text-emerald-600'">{{ money(blk.s.fundBalance) }}</dd>
            </div>
          </dl>

          <p class="sub-title">Yansıtılan giderler (KDV dahil)</p>
          <dl class="kv">
            <div><dt>Elektrik tahsilatı (KDV dahil)</dt><dd>{{ money(blk.s.electricityCollected) }}</dd></div>
            <div><dt>Elektrik ödenen (KDV dahil)</dt><dd>{{ money(blk.s.electricityPaid) }}</dd></div>
            <div>
              <dt>Elektrik farkı (KDV dahil)</dt>
              <dd :class="diffClass(diff(blk.s.electricityPaid, blk.s.electricityCollected))">{{ money(diff(blk.s.electricityCollected, blk.s.electricityPaid)) }}</dd>
            </div>
            <div v-if="blk.s.waterCollected > 0"><dt>Su tahsilatı (KDV dahil)</dt><dd>{{ money(blk.s.waterCollected) }}</dd></div>
          </dl>
        </div>
      </div>

      <p class="text-[11px] text-[#8298ab] mt-6 pt-4 border-t border-slate-100">
        Bordro giderleri bordro ayına yazılır; fiilî ödeme ertesi ay yapılır.
      </p>
    </template>
  </section>
</template>

<script setup>
import { ref, computed, onMounted, watch } from 'vue'
import dashboardService from '@/infrastructure/services/dashboardService'
import { formatCurrency } from '@/core/utils/currencyUtils'
import { useAuthStore } from '@/application/stores/auth'

const MONTH_NAMES = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık']

const authStore = useAuthStore()
const canView = computed(() => ['admin', 'manager'].includes(authStore.role))

const now = new Date()
const year = ref(now.getFullYear())
const month = ref(now.getMonth() + 1)
const data = ref(null)
const loading = ref(false)
const error = ref('')

const yearOptions = computed(() => {
  const current = now.getFullYear()
  return Array.from({ length: 6 }, (_, i) => current + 1 - i)
})

const periodLabel = computed(() => (data.value?.month ? `${MONTH_NAMES[data.value.month - 1]} ${data.value.year}` : `${data.value?.year ?? ''} yılı`))

// Değerler API'den geldiği gibi gösterilir; yalnızca "%" ve Fark (toplam satırı) istemcide hesaplanır.
const diff = (a, b) => Math.round((Number(a) - Number(b)) * 100) / 100
const budgetLabel = computed(() => (data.value?.month ? 'Bütçe' : 'Bütçe (yıllık)'))
const feeRateLabel = computed(() => {
  const r = data.value?.managementFeeRate
  if (r === null || r === undefined) return ''
  return `%${(Math.round(Number(r) * 10000) / 100).toString().replace('.', ',')}`
})
const money = (v) => formatCurrency(v ?? 0)
const pct = (actual, budget) => (Number(budget) > 0 ? `%${((Number(actual) / Number(budget)) * 100).toFixed(1).replace('.', ',')}` : '—')
const diffClass = (d) => (d > 0 ? 'text-red-500' : d < 0 ? 'text-emerald-600' : 'text-slate-500')

const blocks = computed(() => {
  if (!data.value) return []
  const list = [{ title: periodLabel.value, s: data.value.period }]
  if (data.value.yearToDate) list.push({ title: 'Yıl başından bugüne', s: data.value.yearToDate })
  return list
})

let requestSeq = 0
const load = async () => {
  if (!canView.value) return
  const seq = ++requestSeq
  loading.value = true
  error.value = ''
  try {
    const res = await dashboardService.getBudgetComparison({ year: year.value, month: month.value || undefined })
    if (seq === requestSeq) data.value = res
  } catch (e) {
    if (seq !== requestSeq) return
    data.value = null
    error.value = e?.message || 'Bütçe – gerçekleşen raporu alınamadı.'
  } finally {
    if (seq === requestSeq) loading.value = false
  }
}

onMounted(load)
watch([year, month, canView], load)

// Excel: iki sayfa (Dönem, Yıl başından bugüne), aynı satır düzeni
const excelPeriodTitle = (sheetName) => {
  const d = data.value
  if (!d.month) return `Bütçe – Gerçekleşen · ${d.year} (tüm yıl)`
  if (sheetName === 'Dönem') return `Bütçe – Gerçekleşen · ${MONTH_NAMES[d.month - 1]} ${d.year}`
  const range = d.month === 1 ? MONTH_NAMES[0] : `${MONTH_NAMES[0]}–${MONTH_NAMES[d.month - 1]}`
  return `Yıl başından bugüne · ${range} ${d.year}`
}

const sectionRows = (s) => {
  const rows = [['Gider kategorileri (KDV hariç)', budgetLabel.value, 'Gerçekleşen', 'Fark', '%']]
  for (const c of s.categories) {
    rows.push([c.name, c.budget, c.actual, diff(c.actual, c.budget), Number(c.budget) > 0 ? c.actual / c.budget : '—'])
  }
  rows.push(['Toplam', s.totalBudget, s.totalActual, diff(s.totalActual, s.totalBudget), Number(s.totalBudget) > 0 ? s.totalActual / s.totalBudget : '—'])
  rows.push([])
  rows.push(['Tahsilat özeti', 'Tutar'])
  rows.push(['Tahsil edilen aidat (KDV dahil)', s.aidatCollectedGross])
  rows.push(['Tahsil edilen aidat (KDV hariç)', s.aidatCollectedNet])
  rows.push(['Gider payı (KDV hariç)', s.costShare])
  rows.push(['Yönetim payı (gelir, KDV hariç)', s.managementShare])
  if (feeRateLabel.value) rows.push(['Yönetim ücreti oranı', feeRateLabel.value])
  rows.push([])
  rows.push([s.fundBalance < 0 ? 'Gider fonu açığı (KDV hariç)' : 'Gider fonu fazlası (KDV hariç)', s.fundBalance])
  rows.push([])
  rows.push(['Yansıtılan giderler (KDV dahil)', 'Tutar'])
  rows.push(['Elektrik tahsilatı (KDV dahil)', s.electricityCollected])
  rows.push(['Elektrik ödenen (KDV dahil)', s.electricityPaid])
  rows.push(['Elektrik farkı (KDV dahil)', diff(s.electricityCollected, s.electricityPaid)])
  if (s.waterCollected > 0) rows.push(['Su tahsilatı (KDV dahil)', s.waterCollected])
  return rows
}

const exportExcel = async () => {
  if (!data.value) return
  const { default: ExcelJS } = await import('exceljs')
  const wb = new ExcelJS.Workbook()
  const sheets = [{ name: 'Dönem', s: data.value.period }]
  if (data.value.yearToDate) sheets.push({ name: 'Yıl başından bugüne', s: data.value.yearToDate })

  for (const { name, s } of sheets) {
    const ws = wb.addWorksheet(name)
    const title = ws.addRow([excelPeriodTitle(name)])
    title.font = { bold: true }
    ws.addRow([])
    sectionRows(s).forEach((r) => {
      const row = ws.addRow(r)
      row.eachCell((cell, col) => {
        if (typeof cell.value === 'number') cell.numFmt = col === 5 ? '0.0%' : '#,##0.00'
      })
      if (r.length && (String(r[0]).startsWith('Gider kategorileri') || r[1] === 'Tutar' || r[0] === 'Toplam')) {
        row.font = { bold: true }
      }
    })
    ws.getColumn(1).width = 44
    for (let c = 2; c <= 5; c++) ws.getColumn(c).width = 16
  }

  const buffer = await wb.xlsx.writeBuffer()
  const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `butce-gerceklesen-${data.value.year}${data.value.month ? '-' + String(data.value.month).padStart(2, '0') : ''}.xlsx`
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}
</script>

<style scoped>
.th-cell {
  @apply px-3 py-2 text-[10px] font-black text-[#8298ab] uppercase tracking-widest whitespace-nowrap;
}
.num {
  @apply px-3 py-2 text-right text-[13px] font-bold tabular-nums text-slate-700 whitespace-nowrap;
}
.section-title {
  @apply text-xs font-black text-slate-700 uppercase tracking-widest mb-2;
}
.sub-title {
  @apply text-[10px] font-bold text-[#8298ab] uppercase tracking-widest mt-4 mb-1;
}
.kv > div {
  @apply flex items-baseline justify-between gap-4 py-1.5 border-b border-[#ecf3f9] text-[13px] text-slate-600;
}
.kv dd {
  @apply font-bold tabular-nums text-slate-800 whitespace-nowrap;
}
</style>
