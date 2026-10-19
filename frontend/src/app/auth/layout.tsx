import '@/styles/obsidian-cosmos.css'
import { MarketingThemeScope } from '@/components/theme/MarketingThemeScope'

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return <MarketingThemeScope>{children}</MarketingThemeScope>
}
