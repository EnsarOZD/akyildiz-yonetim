// src/infrastructure/services/budgetService.js
import apiService from '@/infrastructure/services/api'

const budgetService = {
  // → { year, managementFeeRate, notes, exists, lines: [{ category, name, monthlyAmount }] }
  async getBudget(year) {
    return apiService.get(`/budgets/${year}`)
  },

  // payload: { year, managementFeeRate, notes, lines: [{ category, name, monthlyAmount }] } → 204
  async saveBudget(year, payload) {
    return apiService.put(`/budgets/${year}`, payload)
  },
}

export default budgetService
