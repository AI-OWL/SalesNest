export type LandingTestimonial = {
  id: string
  name: string
  title: string
  description: string
  imageUrl: string
  gender: 'male' | 'female'
  linkedinUrl?: string
}

export const LANDING_TESTIMONIALS: LandingTestimonial[] = [
  {
    id: 'michael-chen',
    name: 'Michael Chen',
    title: 'VP of Sales, Meridian SaaS',
    description:
      'We used to light a quarter on fire ramping reps. Then SalesNest started running our real deals. Week four, a brand new hire closed a six figure discovery I would have given to a veteran. Ramp: 90 days to 38. Quota stopped being a prayer.',
    imageUrl:
      'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=800&q=80',
    gender: 'male',
  },
  {
    id: 'jessica-roberts',
    name: 'Jessica Roberts',
    title: 'Head of Revenue Enablement, CloudDock',
    description:
      'Two weeks in, an AE told me SalesNest knows our product better than half the sales floor. Managers stopped guessing who was ready. Practice hours exploded. Live call disasters just stopped. This is the first training my team fights to get more of.',
    imageUrl:
      'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&w=800&q=80',
    gender: 'female',
  },
  {
    id: 'william-carter',
    name: 'William Carter',
    title: 'CRO, Apex Fintech',
    description:
      'I used to walk into QBRs with vibes. Now I walk in with receipts. The coaching notes after every session are scary accurate. Win rate moved. The board asked what changed. We stopped training on Looms and started training like the deal was already live.',
    imageUrl:
      'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?auto=format&fit=crop&w=800&q=80',
    gender: 'male',
  },
]
