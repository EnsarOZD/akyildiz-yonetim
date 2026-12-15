<template>
  <div class="p-4 sm:p-6 min-h-screen pb-24 md:pb-6 space-y-6">
    <PageHeader title="Banka Hareketleri" subtitle="Bankadan gelen tahsilatları inceleyin ve ödeme olarak kaydedin">
      <template #icon>
        <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.75" d="M3 10h18M5 10V7l7-4 7 4v3M5 10v8m4-8v8m6-8v8m4-8v8M3 21h18" />
        </svg>
      </template>
      <template #actions>
        <button class="btn btn-sm btn-outline gap-2" :disabled="syncing" @click="syncNow">
          <span v-if="syncing" class="loading loading-spinner loading-xs"></span>
          Şimdi çek
        </button>
      </template>
    </PageHeader>

    <!-- Durum -->
    <div class="app-card flex flex-wrap items-center gap-x-8 gap-y-2 text-sm">
      <template v-if="status">
        <span>
          Senkron:
          <span class="badge badge-sm font-bold" :class="status.enabled ? 'badge-success' : 'badge-ghost'">{{ status.enabled ? 'Açık' : 'Kapalı' }}</span>
        </span>
        <span>Son başarılı çekim: <strong>{{ formatDateTime(status.lastSuccessAt) }}</strong></span>
        <span>Son deneme: <strong>{{ formatDateTime(status.lastAttemptAt) }}</strong></span>
        <span>Bekleyen: <strong>{{ status.pendingCount }}</strong></span>
        <span v-if="status.lastError" class="text-red-600 basis-full">Son hata: {{ status.lastError }}</span>
        <span v-if="status.isStale" class="text-amber-600 font-medium basis-full">Banka hareketleri uzun süredir alınamıyor.</span>
      </template>
      <span v-else class="text-slate-500">Durum yükleniyor...</span>
    </div>

    <div role="tablist" class="tabs tabs-boxed w-fit">
      <button v-for="t in tabs" :key="t.value" role="tab" class="tab" :class="{ 'tab-active': tab === t.value }" @click="setTab(t.value)">{{ t.label }}</button>
    </div>

    <p v-if="actionError" class="text-sm text-red-600 font-medium">{{ actionError }}</p>

    <div class="app-card">
      <div v-if="loading" class="flex justify-center py-10"><span class="loading loading-spinner"></span></div>
      <div v-else-if="loadError" class="text-center py-8 text-red-600 text-sm">{{ loadError }}</div>
      <div v-else-if="!items.length" class="text-center py-10 text-base-content/60 text-sm">Kayıt yok.</div>
      <div v-else class="overflow-x-auto">
        <table class="table w-full">
          <thead>
            <tr>
              <th scope="col">Tarih</th>
              <th scope="col">Banka</th>
              <th scope="col">Karşı taraf / Açıklama</th>
              <th scope="col" class="text-right">Tutar</th>
              <th scope="col">Cari</th>
              <th scope="col">Neden</th>
              <th scope="col" class="text-right">İşlem</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="m in items" :key="m.id" class="hover align-top">
              <td class="whitespace-nowrap text-sm">{{ formatDateTime(m.transactionDate, true) }}</td>
              <td class="text-sm">{{ m.bankName || '-' }}</td>
              <td class="text-sm max-w-xs">
                <p class="font-medium truncate">{{ m.counterparty || '-' }}</p>
                <p class="text-xs text-slate-500 truncate" :title="m.description">{{ m.description }}</p>
              </td>
              <td class="text-right font-bold tabular-nums whitespace-nowrap">
                {{ formatMoney(m.amount, m.currency) }}
                <span v-if="!m.isTl" class="badge badge-xs badge-warning ml-1">Döviz</span>
              </td>
              <td class="text-sm">
                <p class="font-mono text-xs">{{ m.cariCode }}</p>
                <p class="truncate max-w-[10rem]" :title="m.cariName">{{ m.cariName }}</p>
                <p v-if="m.personName" class="text-xs text-slate-500">→ {{ m.personName }}</p>
              </td>
              <td class="text-sm">
                <span v-if="m.reason" class="badge badge-sm font-bold badge-warning whitespace-normal h-auto py-0.5">{{ reasonLabel(m.reason) }}</span>
                <span v-else-if="m.status !== 'Pending'" class="badge badge-sm badge-ghost">{{ statusLabel(m.status) }}</span>
                <p v-if="m.isInFlight" class="text-xs text-amber-600 mt-1">Kayıt yarıda kalmış olabilir; bağla veya yok say.</p>
                <p v-if="m.reasonDetail" class="text-xs text-slate-500 mt-1 max-w-[14rem]">{{ m.reasonDetail }}</p>
                <p v-if="m.resolutionNote" class="text-xs text-slate-500 mt-1">Not: {{ m.resolutionNote }}</p>
              </td>
              <td class="text-right">
                <div class="flex flex-wrap gap-1 justify-end">
                  <template v-if="m.status === 'Pending'">
                    <button v-if="canRecord(m)" class="btn btn-xs btn-primary" @click="openRecord(m)">Kaydet</button>
                    <button v-if="canLink(m)" class="btn btn-xs btn-outline" @click="openLink(m)">Mevcut ödemeye bağla</button>
                    <button v-if="canIgnore(m)" class="btn btn-xs btn-ghost" @click="openNote(m, 'ignore')">Yok say</button>
                    <button v-if="canCancelPayment(m)" class="btn btn-xs btn-error btn-outline" @click="askCancel(m)">Ödemeyi iptal et</button>
                    <button v-if="m.paymentId" class="btn btn-xs btn-outline" @click="openNote(m, 'keep')">Ödemeyi koru</button>
                  </template>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <div v-if="totalPages > 1" class="flex justify-center items-center gap-3 mt-4">
        <button class="btn btn-sm btn-ghost" :disabled="page <= 1" @click="goPage(page - 1)">Önceki</button>
        <span class="text-sm">{{ page }} / {{ totalPages }}</span>
        <button class="btn btn-sm btn-ghost" :disabled="page >= totalPages" @click="goPage(page + 1)">Sonraki</button>
      </div>
    </div>

    <RecordBankMovementModal v-model="showRecord" :movement="selected" @done="onDone" />
    <LinkPaymentModal v-model="showLink" :movement="selected" @done="onDone" />

    <BaseModal v-model="showNote" :title="noteMode === 'ignore' ? 'Hareketi yok say' : 'Ödemeyi koru'" size="sm">
      <div class="space-y-3">
        <p class="text-sm text-slate-600">
          {{ noteMode === 'ignore' ? 'Bu hareket için ödeme oluşturulmayacak.' : 'Bankada geri alınan/değişen harekete rağmen mevcut ödeme korunacak.' }}
          Lütfen bir gerekçe yazın (en az 3 karakter).
        </p>
        <textarea v-model="note" rows="3" class="textarea textarea-bordered w-full" placeholder="Gerekçe"></textarea>
        <p v-if="noteError" class="text-sm text-red-600 font-medium">{{ noteError }}</p>
      </div>
      <template #footer>
        <button class="btn btn-ghost" :disabled="noteSaving" @click="showNote = false">Vazgeç</button>
        <button class="btn btn-primary" :disabled="noteSaving || note.trim().length < 3" @click="submitNote">
          <span v-if="noteSaving" class="loading loading-spinner loading-xs mr-2"></span>
          Onayla
        </button>
      </template>
    </BaseModal>

    <ConfirmModal
      :isOpen="showCancel"
      title="Ödeme İptal Edilecek"
      :message="cancelMessage"
      confirmLabel="Evet, İptal Et"
      confirmClass="btn-error"
      :loading="cancelling"
      @confirm="doCancel"
      @cancel="showCancel = false"
    />
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import PageHeader from '@/presentation/components/ui/PageHeader.vue'
import BaseModal from '@/presentation/components/common/BaseModal.vue'
import ConfirmModal from '@/presentation/components/common/ConfirmModal.vue'
import RecordBankMovementModal from './components/RecordBankMovementModal.vue'
import LinkPaymentModal from './components/LinkPaymentModal.vue'
import bankMovementsService, { bankErrorText as errorText } from '@/infrastructure/services/bankMovementsService'
import { useNotification } from '@/application/composables/useNotification'

const { showSuccess, showError, showWarning } = useNotification()

const REASON_LABELS = {
  UnmappedCari: 'Eşlenmemiş cari',
  CariNameChanged: 'Cari adı değişmiş',
  PossibleManualDuplicate: 'Elle girilmiş olabilir',
  OwnerOverpayment: 'Mal sahibi fazla ödemesi',
  NonTl: 'Döviz',
  ReversedInBank: 'Bankada geri alındı',
  RecordFailed: 'Kayıt hatası',
  PayloadChangedInBank: 'Bankada değişti',
  SplitChangedInBank: 'Bankada bölündü',
  AwaitingAllocation: 'Tahsis bekliyor'
}
const STATUS_LABELS = {
  Recorded: 'Kaydedildi', Pending: 'Bekliyor', Ignored: 'Yok sayıldı', Skipped: 'Atlandı',
  LinkedToExisting: 'Ödemeye bağlandı', PaymentCancelled: 'Ödeme iptal edildi', PaymentKept: 'Ödeme korundu'
}
const reasonLabel = (r) => REASON_LABELS[r] || r
const statusLabel = (s) => STATUS_LABELS[s] || s

const OTHER_TAB = 'other'
const tabs = [
  { value: 'Pending', label: 'Bekleyenler' },
  { value: 'Recorded', label: 'Kaydedilenler' },
  { value: 'Ignored', label: 'Yok sayılanlar' },
  // Ödemeye bağlanan, ödemesi korunan/iptal edilen ve atlanan hareketler
  { value: OTHER_TAB, label: 'Diğer' }
]
const tab = ref('Pending')
const page = ref(1)
const pageSize = 50
const items = ref([])
const totalPages = ref(1)
const loading = ref(false)
const loadError = ref('')
const actionError = ref('')
const status = ref(null)
const syncing = ref(false)

const selected = ref(null)
const showRecord = ref(false)
const showLink = ref(false)
const showNote = ref(false)
const noteMode = ref('ignore')
const note = ref('')
const noteError = ref('')
const noteSaving = ref(false)
const showCancel = ref(false)
const cancelling = ref(false)

const formatMoney = (v, currency) => {
  const cur = /^[A-Z]{3}$/.test(currency || '') ? currency : 'TRY'
  return Number(v || 0).toLocaleString('tr-TR', { style: 'currency', currency: cur })
}
const formatDateTime = (v, local = false) => {
  if (!v) return '-'
  // transactionDate bankadan olduğu gibi (saat dilimsiz) gelir; diğer zamanlar UTC
  const s = String(v)
  const d = new Date(local || /[zZ]|[+-]\d{2}:?\d{2}$/.test(s) ? s : s + 'Z')
  return isNaN(d.getTime()) ? '-' : d.toLocaleString('tr-TR', { dateStyle: 'short', timeStyle: 'short' })
}

const hasPayment = (m) => !!m.paymentId
const reversed = (m) => m.reason === 'ReversedInBank'
// Döviz hareketleri kaydedilmez/bağlanmaz (ödeme elle girilip hareket yok sayılır)
const canRecord = (m) => m.isTl && !hasPayment(m) && !m.isInFlight && !reversed(m)
const canLink = (m) => m.isTl && !hasPayment(m) && !reversed(m)
// Ödemesi olmayan her bekleyen hareket (bankada geri alınanlar dahil) yok sayılabilir
const canIgnore = (m) => !hasPayment(m)
const canCancelPayment = (m) => hasPayment(m) && (reversed(m) || m.reason === 'PayloadChangedInBank')
const cancelMessage = computed(() => selected.value && !reversed(selected.value)
  ? 'Bankada değişen hareketin bağlı ödemesi iptal edilecek (borçlar geri açılır); hareket yeni bilgileriyle yeniden kaydedilmek üzere incelemeye döner. Devam etmek istiyor musunuz?'
  : 'Bankada geri alınan hareketin ödemesi iptal edilecek. Devam etmek istiyor musunuz?')

const loadStatus = async () => {
  try {
    status.value = await bankMovementsService.getStatus()
  } catch (e) {
    status.value = null
  }
}

const loadList = async () => {
  loading.value = true
  loadError.value = ''
  try {
    const r = await bankMovementsService.getMovements(tab.value === OTHER_TAB
      ? { group: OTHER_TAB, page: page.value, pageSize }
      : { status: tab.value, page: page.value, pageSize })
    items.value = Array.isArray(r) ? r : (r?.items ?? [])
    totalPages.value = Math.max(1, Number(r?.totalPages) || 1)
  } catch (e) {
    items.value = []
    loadError.value = errorText(e, 'Hareketler yüklenemedi.')
  } finally {
    loading.value = false
  }
}

const reload = () => Promise.all([loadList(), loadStatus()])

const setTab = (v) => { tab.value = v; page.value = 1; actionError.value = ''; loadList() }
const goPage = (p) => { page.value = p; loadList() }

const syncNow = async () => {
  syncing.value = true
  actionError.value = ''
  try {
    const r = await bankMovementsService.syncNow()
    // Çekim hatası da 200 ile döner (error alanı); yalnız hatasız çekimde başarı gösterilir
    if (r?.error) {
      actionError.value = `Banka hareketleri çekilemedi: ${r.error}`
      showError(actionError.value)
    } else {
      showSuccess('Banka hareketleri çekildi.')
    }
  } catch (e) {
    actionError.value = errorText(e, 'Banka hareketleri çekilemedi.')
    showError(actionError.value)
  } finally {
    syncing.value = false
    await reload()
  }
}

const openRecord = (m) => { selected.value = m; actionError.value = ''; showRecord.value = true }
const openLink = (m) => { selected.value = m; actionError.value = ''; showLink.value = true }
const openNote = (m, mode) => { selected.value = m; noteMode.value = mode; note.value = ''; noteError.value = ''; showNote.value = true }
const askCancel = (m) => { selected.value = m; actionError.value = ''; showCancel.value = true }

// Modal sonrası (başarı ya da hata) liste her zaman yenilenir
const onDone = (r) => {
  if (r?.message) showWarning(r.message)
  else if (!r?.failed) showSuccess('İşlem tamamlandı.')
  reload()
}

const submitNote = async () => {
  noteSaving.value = true
  noteError.value = ''
  try {
    const id = selected.value.id
    if (noteMode.value === 'ignore') await bankMovementsService.ignore(id, note.value.trim())
    else await bankMovementsService.keepPayment(id, note.value.trim())
    showNote.value = false
    showSuccess('İşlem tamamlandı.')
  } catch (e) {
    noteError.value = errorText(e, 'İşlem başarısız.')
  } finally {
    noteSaving.value = false
    await reload()
  }
}

const doCancel = async () => {
  cancelling.value = true
  try {
    const r = await bankMovementsService.cancelPayment(selected.value.id)
    if (r?.message) showWarning(`Ödeme iptal edildi. ${r.message}`)
    else showSuccess('Ödeme iptal edildi.')
  } catch (e) {
    actionError.value = errorText(e, 'Ödeme iptal edilemedi.')
    showError(actionError.value)
  } finally {
    cancelling.value = false
    showCancel.value = false
    await reload()
  }
}

onMounted(reload)
</script>
