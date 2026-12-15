// src/infrastructure/services/bankMovementsService.js
// Banka hareketleri uçlarının birebir karşılığı (BankMovementsController, api/bank-movements)
import apiService from '@/infrastructure/services/api'
import { invalidateFinanceCaches } from '@/application/stores/cacheInvalidation'

const base = '/bank-movements'

// Sunucu hata metni düz metin döner (api.js bunu error.response.data'ya koyar); yoksa error.message
export const bankErrorText = (e, fallback) => {
  const data = e?.response?.data
  if (typeof data === 'string' && data.trim()) return data
  return e?.message || fallback
}

const bankMovementsService = {
  // status: Pending | Recorded | Ignored ... (sunucuda enum adı); yanıt: { items, totalCount, pageNumber, pageSize, totalPages }
  // group: 'other' → bağlanan, korunan, iptal edilen ve atlanan hareketler (status yok sayılır)
  async getMovements({ status = 'Pending', group = null, page = 1, pageSize = 50 } = {}) {
    const params = group ? { group, page, pageSize } : { status, page, pageSize }
    return apiService.get(base, params)
  },

  // { enabled, lastSuccessAt, lastAttemptAt, lastError, isStale, pendingCount } (zamanlar UTC)
  async getStatus() {
    return apiService.get(`${base}/status`)
  },

  // Ödeme oluşturur → { paymentId, message } (message: varsa uyarı). debtAllocations: [{ debtId, amount }] (isteğe bağlı)
  async record(id, { tenantId = null, ownerId = null, debtAllocations = null } = {}) {
    const result = await apiService.post(`${base}/${id}/record`, { tenantId, ownerId, debtAllocations })
    invalidateFinanceCaches()
    return result
  },

  async link(id, paymentId) {
    const result = await apiService.post(`${base}/${id}/link`, { paymentId })
    invalidateFinanceCaches()
    return result
  },

  async ignore(id, note) {
    return apiService.post(`${base}/${id}/ignore`, { note })
  },

  async cancelPayment(id) {
    const result = await apiService.post(`${base}/${id}/cancel-payment`)
    invalidateFinanceCaches()
    return result
  },

  async keepPayment(id, note) {
    return apiService.post(`${base}/${id}/keep-payment`, { note })
  },

  // → { ran, processed, recorded, pending, error } — çekim hatası 200 yanıtında error alanıyla döner
  async syncNow() {
    return apiService.post(`${base}/sync-now`)
  }
}

export default bankMovementsService
