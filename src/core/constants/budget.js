// Bütçe kategorileri (backend BudgetCategory enum değerleri, string olarak serileşir)
export const BUDGET_CATEGORIES = [
  { value: 'Personel', name: 'Personel' },
  { value: 'EnerjiAbonelik', name: 'Enerji ve Abonelikler' },
  { value: 'Temizlik', name: 'Temizlik ve Hijyen' },
  { value: 'BakimOnarim', name: 'Bakım-Onarım ve Teknik Hizmetler' },
  { value: 'Guvenlik', name: 'Güvenlik Hizmetleri' },
  { value: 'Diger', name: 'Diğer' },
]

export const getBudgetCategoryName = (value) =>
  BUDGET_CATEGORIES.find(c => c.value === value)?.name ?? value

// Gider türüne göre varsayılan KDV oranı (belirtilmeyen türler 0.20)
export const DEFAULT_VAT_BY_EXPENSE_TYPE = {
  Salary: 0,
  Tax: 0,
  SocialSecurity: 0,
  Severance: 0,
  AnnualLeave: 0,
  FoodAndBeverage: 0.10,
}
export const DEFAULT_VAT_RATE = 0.20
export const getDefaultVatRate = (type) => DEFAULT_VAT_BY_EXPENSE_TYPE[type] ?? DEFAULT_VAT_RATE

export const VAT_OPTIONS = [0, 0.01, 0.10, 0.20]
export const formatVatRate = (rate) => `%${Math.round(rate * 100)}`

// Gider türüne göre varsayılan bütçe kategorisi (Electricity: kategori yok, yansıtılan gider)
export const DEFAULT_CATEGORY_BY_EXPENSE_TYPE = {
  Salary: 'Personel',
  Tax: 'Personel',
  SocialSecurity: 'Personel',
  Severance: 'Personel',
  AnnualLeave: 'Personel',
  FoodAndBeverage: 'Personel',
  Water: 'EnerjiAbonelik',
  Gas: 'EnerjiAbonelik',
  Cleaning: 'Temizlik',
  Maintenance: 'BakimOnarim',
  Security: 'Guvenlik',
  Other: 'Diger',
}
export const getDefaultCategoryName = (type) => {
  if (type === 'Electricity') return 'Yansıtılan gider (elektrik)'
  const cat = DEFAULT_CATEGORY_BY_EXPENSE_TYPE[type]
  return cat ? getBudgetCategoryName(cat) : 'Diğer'
}
