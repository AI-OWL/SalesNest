import { redirect } from 'next/navigation'

export default function CallConnectRedirectPage() {
  redirect('/settings/integrations')
}
