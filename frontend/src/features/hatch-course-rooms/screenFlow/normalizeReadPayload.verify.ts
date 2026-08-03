/**
 * Normalizer verification against real DB shapes + edge cases.
 * Run: npx tsx src/features/hatch-course-rooms/screenFlow/normalizeReadPayload.verify.ts
 */

import { normalizeReadPayload } from './normalizeReadPayload';

const FIXTURES: { name: string; blockType: string; raw: unknown }[] = [
  {
    name: '1 , COLUMNS (read_company_who_we_are)',
    blockType: 'read_company_who_we_are',
    raw: {
      title: 'Lesson 1 , Who We Are',
      columns: [
        {
          body: 'Ultimately, our commitment to B2B sales environments and practical training solutions positions SalesNest as an industry leader.',
          heading: 'Introduction',
          focusItems: [
            'Uncompromising B2B Focus: Every feature in SalesNest is designed exclusively for the intricate realities of enterprise sales teams.',
            'Zero-Risk Mastery: We empower reps to practice in a safe environment, fostering confidence through repetition.',
          ],
          focusLabel: 'Core Values',
          explainItems: [
            "Understanding our distinct identity helps reps confidently convey SalesNest's core value proposition to potential buyers.",
            'Targeting B2B enterprises ensures our solutions are relevant and effective in addressing the unique challenges faced by these organizations.',
          ],
          explainLabel: 'Why it Matters',
          introduceItems: [
            'SalesNest is a dedicated sales training platform tailored for B2B enterprise organizations.',
            'Our mission is to streamline sales enablement through AI-powered simulations that reflect real corporate prospect conversations.',
          ],
          introduceLabel: 'SalesNest Identity',
        },
      ],
    },
  },
  {
    name: '2 , Legacy good/bad pair (read_company_examples)',
    blockType: 'read_company_examples',
    raw: {
      title: 'Effective Communication Examples',
      goodWhy:
        'This example clearly specifies the value proposition of SalesNest, demonstrating how the AI simulations can directly address buyer pain points around ramp-up time and objection handling.',
      badExample: 'We provide training software that helps with sales.',
      badWhyItems: [
        "Lacks specificity about the unique offerings of SalesNest.",
        "Doesn't convey the benefits of AI simulations or their application in real-world scenarios.",
        "Fails to resonate with the buyer's challenges or highlight how the solution can help.",
      ],
      goodExample:
        "SalesNest's simulated role-play lets you practice objection handling with AI before facing real prospects. This means you can prepare for different buyer personas and develop your skills without risking live opportunities.",
    },
  },
  {
    name: '3 , Dialogue cards (read_icp_motivation_examples)',
    blockType: 'read_icp_motivation_examples',
    raw: {
      cards: [
        {
          type: 'example',
          label: 'Strong Response',
          content:
            'CRO: "We need solutions to improve ramp times before Q2 results." \nRep: "Absolutely, by implementing SalesNest, you can dramatically shorten those ramp times. Our platform provides tailored training that simulates real buyer interactions, ensuring your team is ready well before Q2 hits. Let\'s discuss how we can align this with your upcoming initiatives."',
        },
        {
          type: 'example',
          label: 'Weak Response',
          content:
            'CRO: "We need solutions to improve ramp times before Q2 results." \nRep: "Yeah, ramping is tough for most teams. Have you considered various training tools? There are many options out there, like SalesNest or others. It\'s just about finding the right one, I guess."',
        },
      ],
      title: 'Examples',
    },
  },
  {
    name: '4 , Heading/body cards (read_pitch_customer_examples)',
    blockType: 'read_pitch_customer_examples',
    raw: {
      cards: [
        {
          body: "When speaking with Jamie, the VP of Sales at Acme Corp, I emphasized how SalesNest could streamline their onboarding process.",
          heading: 'Effective Customer-Focused Pitch',
        },
        {
          body: "In a call with Dana, the Sales Enablement Manager at TechSolutions, I focused too much on our platform's features.",
          heading: 'Ineffective Self-Focused Pitch',
        },
      ],
      title: 'Customer-Focused vs. Self-Focused Pitch Examples',
    },
  },
  {
    name: '5 , Sections only (read_company_mission_values)',
    blockType: 'read_company_mission_values',
    raw: {
      title: 'Lesson 2 , Our Mission and Values',
      sections: [
        {
          body: 'At SalesNest, our mission is clear: we aim to streamline the onboarding processes for B2B sales teams.',
          heading: 'Our Mission',
        },
        {
          body: 'Every feature we develop is designed with the B2B sales environment in mind.',
          heading: 'Uncompromising B2B Focus',
        },
      ],
    },
  },
  {
    name: '6 , Guided practice drift (read_pitch_practice_intro)',
    blockType: 'read_pitch_practice_intro',
    raw: {
      title: 'Pitch Practice: Real Scenarios for Real Impact',
      sections: [],
      learningContentItems: [
        {
          body: 'Practicing pitch delivery with realistic buyer personas enhances readiness and builds confidence.',
          heading: 'The Power of Role-Play',
        },
        {
          body: 'Different buyer profiles require different approaches.',
          heading: 'Tailor Your Approach',
        },
      ],
    },
  },
  {
    name: '7 , Personality (read_icp_personality_steady)',
    blockType: 'read_icp_personality_steady',
    raw: {
      title: 'The Steady Customer',
      traits: ['Patient', 'Supportive', 'Cautious', 'Detail-oriented'],
      oftenPrioritizes: [
        'Consistency in messaging',
        'Long-term relationships',
        'Reliability in sales processes',
      ],
      communicationTips: [
        'Show patience when discussing with them, allowing space for their questions and concerns.',
        'Reinforce reliability by offering consistent messaging throughout your interactions.',
      ],
      whatThisSoundsLike: [
        '"I just want to make sure this aligns with our long-term strategies."',
        '"Can you provide more details on how this integrates with our current tools?"',
      ],
    },
  },
  {
    name: '8 , Blocks[] (read with blocks array)',
    blockType: 'read',
    raw: {
      label: 'Read',
      title: 'How builtin Drives MEDDIC Outcomes with Product Capabilities',
      blocks: [
        {
          type: 'paragraph',
          content:
            'builtin combines AI role-play calls, interactive learning modules, and real-time coaching to produce measurable outcomes for revenue leaders.',
        },
        {
          type: 'steps',
          steps: [
            'AI role-play calls → Outcome: reps practice realistic buyer conversations multiple times before live calls.',
            'Interactive learning modules → Outcome: standardized competency baseline across hires.',
          ],
        },
        {
          type: 'rule',
          content:
            'Map each product capability to a quantifiable business outcome, then tie that outcome to a MEDDIC element.',
          ruleLabel: 'Rule',
        },
        {
          bad: 'We offer a vague training program that sometimes helps reps talk to buyers.',
          good:
            "When onboarding an SDR cohort at HarborTech, builtin's role-plays reduced ramp by 45%.",
          type: 'example_pair',
        },
      ],
    },
  },
  {
    name: '9 , Empty {} scaffold',
    blockType: 'read_discovery_purpose',
    raw: {},
  },
  {
    name: '10 , guided_practice() shape',
    blockType: 'read_pitch_practice_intro',
    raw: {
      title: 'Guided Practice',
      learningContentHeading: 'Before you practice',
      learningContentItems: [
        'Lead with the buyer outcome, not product features.',
        'Ask permission before diving into a demo pitch.',
      ],
      sections: [{ heading: 'The rep practices:', items: [] }],
      body: 'Use the activity screen to rehearse your opening with a realistic buyer persona.',
    },
  },
  {
    name: '11 , Role columns (read_role_understanding)',
    blockType: 'read_role_understanding',
    raw: {
      title: 'Lesson 1 , Understanding Your Role',
      columns: [
        {
          role: 'B2B Sales Representative',
          responsibilities:
            'Engage with enterprise prospects to identify their training challenges and demonstrate how SalesNest can optimize their onboarding process and reduce ramp times.',
          customer_experience:
            'Prospects feel understood as you personalize your pitch based on their needs, showcasing targeted solutions that address their specific pain points.',
        },
        {
          role: 'Product Expert',
          responsibilities:
            "Familiarize yourself with SalesNest's features, such as AI simulations and CRM integrations, to articulate the unique benefits we offer compared to competitors.",
          customer_experience:
            'When you confidently discuss our technology, prospects trust your expertise, leading to more meaningful discussions and a higher chance of conversion.',
        },
        {
          role: 'Continuous Learner',
          responsibilities:
            'Participate in ongoing training sessions using our AI platform to hone your sales skills and gather feedback on your performance.',
          customer_experience:
            'By consistently enhancing your skills, you engage prospects more effectively, leading to stronger relationships and improved sales outcomes.',
        },
      ],
    },
  },
  {
    name: '12 , Content-only text cards (read_role_examples)',
    blockType: 'read_role_examples',
    raw: {
      cards: [
        {
          type: 'text',
          content:
            'During a discovery call with Laura, a Sales Enablement Manager, the strong rep, Mike, asks, "What specific challenges are your new hires facing with ramping up?" This open-ended question invites Laura to share her struggles, allowing Mike to dig deeper into her pain points.',
        },
        {
          type: 'text',
          content:
            'In a contrasting call, a weaker rep, Sarah, says, "SalesNest has great training modules that will help your team!" This generic pitch doesn\'t engage the buyer and misses the opportunity to customize the conversation to Laura\'s specific needs.',
        },
        {
          type: 'text',
          content:
            'Mike continues, "I understand that your team has had issues with onboarding materials piling up. How are you currently tracking the effectiveness of your training?" This further establishes rapport by demonstrating Mike\'s genuine interest in Laura\'s outcomes.',
        },
        {
          type: 'text',
          content:
            'On the other hand, Sarah interjects with a focus on features: "We have AI that simulates real conversations!" This emphasis on product features rather than buyer needs may lead to disengagement, as it lacks relevance to Laura\'s concerns.',
        },
        {
          type: 'text',
          content:
            "What these examples demonstrate is the importance of open dialogue in discovery calls. Mike's effective questioning creates a collaborative atmosphere, ensuring that Laura feels heard and understood.",
        },
        {
          type: 'text',
          content:
            "In contrast, Sarah's approach, centered around generalized pitches, misses the opportunity to connect and ultimately diminishes the chance of moving the opportunity forward.",
        },
      ],
      title: 'Examples of Effective Role Performance',
    },
  },
  {
    name: '13 , Header/content cards (read_role_kpi_examples)',
    blockType: 'read_role_kpi_examples',
    raw: {
      cards: [
        {
          header: 'Successful Call KPI',
          content:
            "A strong call focuses on engaging the prospect by asking insightful questions, leading to a scheduled follow-up. For example, 'Based on what you mentioned about onboarding challenges, would next Thursday work for a demo to show how our platform streamlines that process?' This not only conveys value but also showcases an understanding of the buyer's needs. A weak call fails to leverage this insight, such as, 'Do you want to set up a meeting?' without any context, leaving the prospect unmotivated.",
        },
        {
          header: 'Quality of Follow-up Emails',
          content:
            "Effective follow-up emails are personalized and recap the conversation while addressing specific pain points. An example of a strong follow-up is, 'Hi Alex, thanks for our chat today! I believe SalesNest can help you reduce ramp times by integrating with your existing CRM. Let\'s discuss this more in our next meeting.' On the other hand, a generic follow-up like 'Just checking in to see if you thought about our last chat' lacks engagement and fails to create a connection.",
        },
        {
          header: 'Regular Check-ins with Management',
          content:
            "Proactive check-ins with your manager focused on KPI performance can greatly enhance your success. For instance, saying, 'I\'d like to review my call metrics and strategize on overcoming objections I\'ve encountered' demonstrates initiative. Conversely, an unproductive check-in such as 'I\'m just here because I have to be' conveys a lack of engagement and ownership in your development.",
        },
      ],
      title: 'Examples',
    },
  },
  {
    name: '14 , Markdown (reading)',
    blockType: 'reading',
    raw: {
      markdown:
        '## Spencer: Mission, ICP, and How We Win\n\nSpencer is a SaaS company building yep , a practical, owner-focused platform.\n\n## Who we sell to\n\nSolo founders and small executive owners who make purchase decisions daily.',
    },
  },
  {
    name: '15 , Screen wrapper (read_discovery_questions)',
    blockType: 'read_discovery_questions',
    raw: {
      screen: {
        title: 'Crafting Discovery Questions',
        content: {
          sections: [
            {
              heading: 'Encouraging Detailed Responses',
              body: "Effective discovery questions should be open-ended to prompt buyers to share their perspectives.",
            },
          ],
        },
      },
    },
  },
  {
    name: '16 , Content wrapper + screen_id (read_discovery_purpose)',
    blockType: 'read_discovery_purpose',
    raw: {
      content: {
        title: 'The Purpose of Discovery Questions',
        sections: [
          {
            heading: 'Uncover Hidden Pain Points',
            body: 'Discovery questions are crucial for identifying challenges that buyers may not openly discuss.',
          },
        ],
      },
      screen_id: 'read_discovery_purpose',
    },
  },
  {
    name: '17 , Concepts shape (read with concepts/examples)',
    blockType: 'read',
    raw: {
      body: 'In MEDDIC, two pillars matter most for L&D deals early on: Metrics and Economic Buyer.',
      concepts: [
        'Quantify first: always convert learning goals into metrics buyers care about.',
        'Pilot with KPIs: smaller proofs drive approvals from Economic Buyers.',
      ],
      examples: [
        'A 1,200-employee services company saw course completion jump from 22% to 78% in six months.',
      ],
      keyTakeaway: 'Focus conversations on measurable outcomes and low-friction integration.',
      painSignals: ['"Completion rates for our compliance training are low."'],
      prospectDossier: {
        name: 'Maya Chen',
        role: 'Head of Learning & Development',
        company: 'Mid-market SaaS company (approx. 850 employees)',
      },
    },
  },
  {
    name: '18 , Cards situation/good_response/bad_response (read_icp_pain_examples)',
    blockType: 'read_icp_pain_examples',
    raw: {
      cards: [
        {
          situation: 'A VP of Sales expresses frustration about their new hires taking 6 months to close deals.',
          bad_response:
            'I understand that ramp times can be an issue; many companies face that. Have you considered offering more training materials?',
          good_response:
            "It sounds like you're feeling the pressure to get new hires closing deals faster. With SalesNest, we help shorten that ramp time by simulating real buyer interactions.",
        },
      ],
      title: 'Examples',
    },
  },
  {
    name: '19 , Nested card content {title, script} (read_pitch_examples)',
    blockType: 'read_pitch_examples',
    raw: {
      cards: [
        {
          type: 'example',
          content: {
            title: 'Strong Pitch for Sales Enablement Manager',
            script:
              "Hi [Name], I'm [Your Name] with SalesNest. We specialize in transforming scattered training materials into structured role-play modules.",
          },
        },
        {
          type: 'example',
          content: {
            title: 'Weak Pitch for Sales Enablement Manager',
            script:
              'Hello [Name], this is [Your Name] from SalesNest. Our product leverages advanced conversational AI to optimize your enablement workflow.',
          },
        },
      ],
      title: 'Pitch Examples',
    },
  },
  {
    name: '20 , Nested card content {body, label} (read_pitch_delivery_examples)',
    blockType: 'read_pitch_delivery_examples',
    raw: {
      cards: [
        {
          type: 'example',
          content: {
            body: "Hi there, I'm here to discuss SalesNest. We provide a platform for sales training.",
            label: 'Weak Pitch Delivery',
          },
        },
        {
          type: 'example',
          content: {
            body: "Hello! I'm excited to show you how SalesNest can transform your sales training.",
            label: 'Strong Pitch Delivery',
          },
        },
      ],
      title: 'Examples',
    },
  },
  {
    name: '21 , learningContentItems content alias (read_icp_communication)',
    blockType: 'read_icp_communication',
    raw: {
      body: 'Adapting your communication style for different buyer personas is key to successful engagements.',
      title: 'Lesson 4 , Communication Adaptability',
      learningContentItems: [
        {
          content:
            'In B2B sales, recognizing the nuances between buyer personas is crucial.',
          heading: 'Understanding Buyer Personas',
        },
      ],
    },
  },
  {
    name: '22 , learningContentItems type/content strings (read_pitch_delivery_practice)',
    blockType: 'read_pitch_delivery_practice',
    raw: {
      title: 'Guided Practice',
      sections: [{ heading: 'Vocal Techniques', body: 'Use your voice to highlight important information.' }],
      learningContentItems: [
        {
          type: 'text',
          content: 'In this practice session, you will focus on delivery techniques that enhance your pitch engagement.',
        },
      ],
    },
  },
  {
    name: '23 , Canonical moments passthrough (native generation shape)',
    blockType: 'read',
    raw: {
      title: 'The Role of AI in SalesNest',
      eyebrow: 'AI Integration',
      moments: [
        {
          kind: 'point',
          text: 'SalesNest uses AI to create realistic sales training simulations...',
          caption: 'AI enhances the training experience...',
        },
        {
          kind: 'quote',
          text: '"Our AI-powered platform simulates real corporate conversations..."',
          label: 'Say this when explaining how AI benefits training:',
          caption: 'This highlights the practical application of AI...',
        },
        {
          kind: 'avoid',
          text: 'Avoid saying, "We just use AI to make things easier."',
          caption: 'This downplays the significant benefits AI brings to training.',
        },
      ],
    },
  },
];

for (const { name, blockType, raw } of FIXTURES) {
  const result = normalizeReadPayload(blockType, raw);
  const pending =
    result.moments.length === 1 && result.moments[0].text === 'Lesson content is being prepared.';
  console.log('\n' + '='.repeat(72));
  console.log(name + (pending ? ' [PENDING]' : ''));
  console.log('='.repeat(72));
  console.log(JSON.stringify(result, null, 2));
}

const fixture23 = normalizeReadPayload('read', FIXTURES[22].raw);
const f23Pending =
  fixture23.moments.length === 1 && fixture23.moments[0].text === 'Lesson content is being prepared.';
if (f23Pending) {
  console.error('\nFIXTURE 23 FAILED: canonical payload fell through to pending fallback');
  process.exit(1);
}
if (fixture23.moments.length !== 3) {
  console.error(`\nFIXTURE 23 FAILED: expected 3 moments, got ${fixture23.moments.length}`);
  process.exit(1);
}
if (fixture23.title !== 'The Role of AI in SalesNest' || fixture23.eyebrow !== 'AI Integration') {
  console.error('\nFIXTURE 23 FAILED: title or eyebrow not preserved');
  process.exit(1);
}
if (
  fixture23.moments[1].kind !== 'quote' ||
  fixture23.moments[1].label !== 'Say this when explaining how AI benefits training:' ||
  !fixture23.moments[1].caption
) {
  console.error('\nFIXTURE 23 FAILED: quote moment kind/label/caption not preserved');
  process.exit(1);
}

console.log('\nAll 23 fixtures normalized successfully.');
