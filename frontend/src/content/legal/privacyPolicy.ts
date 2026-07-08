import type { LegalDocument } from './types'

export const PRIVACY_POLICY: LegalDocument = {
  id: 'privacy',
  title: 'Privacy Policy',
  summary: 'What we collect, why we collect it, and what control you have.',
  highlights: [
    'We use your data to run SalesNest and improve your training experience.',
    'We do not sell your personal information.',
    'We do not train general AI models on your company uploads.',
    'You can contact us to ask about your data anytime.',
  ],
  lastUpdated: 'July 8, 2026',
  contactEmail: 'info@salesnest.org',
  sections: [
    {
      title: 'Who this applies to',
      bullets: [
        'SalesNest is a sales training platform at salesnest.org.',
        'This policy covers our website, app, and related services.',
      ],
    },
    {
      title: 'Information we collect',
      lead: 'Only what we need to run the product.',
      bullets: [
        'Account details — name, work email, organization, role, and profile settings.',
        'Usage data — features you use, device/browser type, IP address, and cookies.',
        'Training data — practice sessions, scores, progress, uploads, and team workspace content.',
        'Support messages — when you email us or send feedback.',
        'Payment details — processed by our payment partner; we do not store full card numbers.',
      ],
    },
    {
      title: 'How we use it',
      bullets: [
        'Sign you in, run training, show progress, and power AI coaching.',
        'Manage team workspaces and admin tools.',
        'Keep the platform secure and fix problems.',
        'Send account-related emails (not spam).',
        'Improve reliability using aggregated, non-identifying usage trends.',
      ],
    },
    {
      title: 'What we never do',
      bullets: [
        'Sell your personal information.',
        'Use your confidential company uploads to train unrelated general AI products.',
        'Provide legal, financial, tax, or medical advice.',
      ],
    },
    {
      title: 'Who may see your data',
      bullets: [
        'Your teammates and admins — based on role and workspace permissions.',
        'Trusted vendors — hosting, login, email, analytics, support, and payments (under contract).',
        'Authorities — only when required by law or to protect safety and security.',
        'Business transfers — if SalesNest is acquired, with notice where required.',
      ],
    },
    {
      title: 'How long we keep it',
      bullets: [
        'While your account is active and as needed to provide the Service.',
        'Some settings (like transcript storage) may change retention for your organization.',
        'We delete or de-identify data when it is no longer needed.',
      ],
    },
    {
      title: 'How we protect it',
      bullets: [
        'Encryption in transit, access controls, and monitoring.',
        'No online service is 100% secure — please use a strong password and report suspicious access.',
      ],
    },
    {
      title: 'Your choices',
      bullets: [
        'Update profile details in settings where available.',
        'Ask us to access, correct, export, or delete your data — email info@salesnest.org.',
        'Opt out of marketing emails with the unsubscribe link.',
        'Limit cookies in your browser (some features may not work without them).',
      ],
    },
    {
      title: 'Cookies',
      bullets: [
        'We use cookies to keep you signed in, remember preferences, and understand usage.',
        'Essential cookies are required for core features.',
      ],
    },
    {
      title: 'International use',
      bullets: [
        'SalesNest is operated from the United States.',
        'Your data may be processed in the U.S. and where our vendors operate.',
      ],
    },
    {
      title: 'Children',
      paragraphs: [
        'SalesNest is built for business use, not children under 16. Contact us if you believe a child submitted information and we will delete it.',
      ],
    },
    {
      title: 'Changes and contact',
      bullets: [
        'We will update this page and the “Last updated” date when the policy changes.',
        'Privacy questions: info@salesnest.org',
      ],
    },
  ],
}
