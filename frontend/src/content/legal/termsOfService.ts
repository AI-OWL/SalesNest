import type { LegalDocument } from './types'

export const TERMS_OF_SERVICE: LegalDocument = {
  id: 'terms',
  title: 'Terms of Service',
  summary: 'The rules for using SalesNest, written in plain language.',
  highlights: [
    'SalesNest is a sales training platform with AI powered practice.',
    'Your company keeps ownership of the content you upload.',
    'AI coaching is for practice only, not legal or financial advice.',
    'Use the platform responsibly and keep your login secure.',
  ],
  lastUpdated: 'November 5, 2026',
  contactEmail: 'info@salesnest.org',
  sections: [
    {
      title: 'Who we are',
      bullets: [
        'Legal name: SalesNest LLC',
        'Contact: info@salesnest.org',
        'SalesNest LLC provides the SalesNest sales training platform.',
      ],
    },
    {
      title: 'What you are agreeing to',
      lead: 'By signing in or using SalesNest, you accept these terms.',
      bullets: [
        'SalesNest provides online sales training, AI practice sessions, progress tracking, and team tools.',
        'If you use SalesNest for a company, you confirm you can agree on that company’s behalf.',
        'If your company has a separate signed contract with us, that contract wins where it conflicts with these terms.',
      ],
    },
    {
      title: 'Your account',
      bullets: [
        'Use accurate information and protect your password.',
        'You are responsible for activity under your account.',
        'You must be at least 18 (or the age of majority where you live).',
        'We may suspend accounts that break these rules or create security risk.',
      ],
    },
    {
      title: 'What SalesNest is for',
      lead: 'Training and coaching, not professional advice.',
      bullets: [
        'Practice calls, scores, and AI feedback are for skill development.',
        'SalesNest does not replace lawyers, accountants, doctors, or other professionals.',
        'AI answers can be wrong or incomplete. Review before using them with real customers.',
        'You are responsible for following your company policies and applicable laws.',
      ],
    },
    {
      title: 'Fair use',
      bullets: [
        'Do not break the law, hack the platform, upload malware, or harass others.',
        'Do not scrape or copy the product to build a competing service.',
        'Only upload content you have the right to share.',
      ],
    },
    {
      title: 'Your content stays yours',
      bullets: [
        'You keep ownership of company materials, training content, and uploads.',
        'You give us permission to host and process that content so we can run SalesNest for you.',
        'We do not sell your content as a standalone data product.',
        'We do not use your confidential uploads to train general purpose AI models for unrelated products.',
      ],
    },
    {
      title: 'Plans and billing',
      bullets: [
        'Some features require a paid plan. Pricing is shown before you buy.',
        'Plans may renew automatically until you cancel.',
        'Taxes may apply based on your location.',
      ],
    },
    {
      title: 'Our product and brand',
      bullets: [
        'SalesNest owns the software, branding, and platform design.',
        'You receive a limited right to use the Service while your account or subscription is active.',
      ],
    },
    {
      title: 'If something goes wrong',
      lead: 'Standard protections for a business software product.',
      bullets: [
        'The Service is provided as is. We do not guarantee perfect uptime or specific sales results.',
        'We are not responsible for indirect losses (such as lost profits) beyond what the law allows.',
        'Our total liability is limited to what you paid us in the 12 months before a claim (minimum $100), except where law requires otherwise.',
        'You agree to cover claims caused by your misuse of the Service or your content, except where we are at fault.',
      ],
    },
    {
      title: 'Ending use',
      bullets: [
        'You can stop using SalesNest at any time.',
        'We may suspend access if you materially break these terms.',
        'Important sections (ownership, limits, and responsibilities) still apply after your account closes.',
      ],
    },
    {
      title: 'Updates and contact',
      bullets: [
        'We may update these terms and will post the new date when we do.',
        'Continued use after an update means you accept the revised terms.',
        'Questions: info@salesnest.org',
      ],
      paragraphs: ['These terms are governed by U.S. and Delaware law, except where your local consumer laws require otherwise.'],
    },
  ],
}
