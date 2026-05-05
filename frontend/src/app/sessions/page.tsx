import { redirect } from 'next/navigation'

/** List view lives at `/team`; session replays stay under `/sessions/[id]`. */
export default function SessionsPage() {
  redirect('/team')
}
