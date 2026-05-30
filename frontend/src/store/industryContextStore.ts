import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export interface IndustryContext {
  id: string
  label: string
  icon: string
  color: string
  description: string
}

export const INDUSTRY_CONTEXTS: IndustryContext[] = [
  {
    id: 'automobile',
    label: 'Automobile',
    icon: '🚗',
    color: 'blue',
    description: 'Vehicle sales, dealership, fleet, and automotive services',
  },
  {
    id: 'real_estate',
    label: 'Real Estate',
    icon: '🏠',
    color: 'emerald',
    description: 'Residential, commercial, and investment property sales',
  },
  {
    id: 'saas_b2b',
    label: 'B2B SaaS',
    icon: '💻',
    color: 'purple',
    description: 'Software-as-a-service sold to businesses',
  },
  {
    id: 'training_education',
    label: 'Training & education',
    icon: '📚',
    color: 'indigo',
    description: 'Corporate training, coaching, edtech, certification programs',
  },
  {
    id: 'professional_services',
    label: 'Professional services',
    icon: '🤝',
    color: 'slate',
    description: 'Consulting, agencies, implementation, managed services',
  },
  {
    id: 'manufacturing',
    label: 'Manufacturing & industrial',
    icon: '🏭',
    color: 'stone',
    description: 'Industrial products, equipment, supply chain, field sales',
  },
  {
    id: 'consumer_retail',
    label: 'Consumer & retail',
    icon: '🛍️',
    color: 'orange',
    description: 'Retail, hospitality, consumer brands, local services',
  },
  {
    id: 'financial_services',
    label: 'Financial Services',
    icon: '💰',
    color: 'amber',
    description: 'Banking, insurance, wealth management, fintech',
  },
  {
    id: 'healthcare',
    label: 'Healthcare',
    icon: '🏥',
    color: 'rose',
    description: 'Medical devices, pharma, healthcare services',
  },
  {
    id: 'recruitment',
    label: 'Recruitment',
    icon: '👥',
    color: 'teal',
    description: 'Staffing, executive search, talent acquisition',
  },
]

interface IndustryContextStore {
  activeContext: IndustryContext
  setContext: (context: IndustryContext) => void
  isLoading: boolean
  setLoading: (v: boolean) => void
}

export const useIndustryContextStore = create<IndustryContextStore>()(
  persist(
    (set) => ({
      activeContext: INDUSTRY_CONTEXTS[0],
      setContext: (context) => set({ activeContext: context }),
      isLoading: false,
      setLoading: (v) => set({ isLoading: v }),
    }),
    { name: 'salesnest-industry-context' },
  ),
)
