import type {
  BlankItem,
  HighlightCard,
  MatchItem,
  ObjectionLevel,
  QuizQuestion,
  RoleplayPrompt,
  TalkObjection,
} from '@/lib/course-schema'
import { OBJECTION_LEVELS } from '@/lib/course-schema'
import type { CourseBlueprint, CourseLesson } from '@/types/course-blueprint'
import { isAccord2026Blueprint } from '@/fixtures/accord-2026.blueprint'
import { resolveModelStudio, type ModelStudio, type StudioFeature } from '@/lib/course/modelStudio'

export type ObjectionLevels = Record<ObjectionLevel, TalkObjection[]>

function q(
  id: string,
  prompt: string,
  choices: [string, string, string, string],
  correctIndex: number,
  explanation: string,
): QuizQuestion {
  return { id, prompt, choices, correctIndex, explanation }
}

function o(question: string, insight: string, sayThis: string): TalkObjection {
  return { question, insight, sayThis }
}

const ACCORD_HIGHLIGHTS: Record<number, HighlightCard[]> = {
  1: [],
  2: [
    { title: 'Same Accord shape', body: 'The 2026 body is familiar. Sport Hybrid adds black window trim; Sport and Sport-L add black decklid badging.', kind: 'rule' },
    { title: 'SE 19-inch wheels', body: '2026 SE uses 19-inch Berlina Black wheels with a machined face. EX-L stays on 17-inch Pewter Gray.', kind: 'spec', appliesTo: 'SE' },
    { title: 'LED lighting', body: 'LED headlights, taillights, DRLs, and turn indicators are standard. Auto high-beam is part of Honda Sensing.', kind: 'spec' },
    { title: 'Moonroof', body: 'One-touch power moonroof starts at SE. LX does not have it.', kind: 'rule', appliesTo: 'SE and above' },
    { title: 'Walkaround rule', body: 'Photos show the story. The VIN and window sticker confirm color, wheels, and packages on this unit.', kind: 'rule' },
  ],
  3: [
    { title: 'Turbo on LX and SE', body: '1.5-liter turbo, 192 hp and 192 lb-ft, CVT. LX is 29/37/32. SE is 28/36/31 this year.', kind: 'spec', appliesTo: 'LX, SE' },
    { title: 'Hybrid from Sport up', body: '2.0-liter Atkinson plus two motors, 204 hp combined. Sport, Sport-L, and Touring are 46/41/44. EX-L is 51/44/48.', kind: 'spec', appliesTo: 'Sport Hybrid and above' },
    { title: 'Not a plug-in', body: 'The Accord Hybrid has no charge port. Do not tell a shopper they can plug it in.', kind: 'rule' },
    { title: 'Drive modes', body: 'Hybrids add Sport and Individual to Econ and Normal. Deceleration selectors change regenerative braking.', kind: 'spec', appliesTo: 'Sport Hybrid and above' },
    { title: 'Quote the sticker MPG', body: 'EPA numbers live on the Monroney for this VIN. Do not reuse last year’s SE rating.', kind: 'rule' },
  ],
  4: [
    { title: 'Five seats', body: 'LX uses cloth and a one-piece fold-down rear seat. SE and above get a 60/40 split.', kind: 'spec' },
    { title: 'Heated seats', body: 'Heated front seats and dual-zone climate start at SE. Sport Hybrid has heated cloth, not leather.', kind: 'rule', appliesTo: 'SE and above' },
    { title: 'Leather starts at EX-L', body: 'Do not promise leather on Sport Hybrid. Confirm the seat material on this sticker.', kind: 'rule', appliesTo: 'EX-L and above' },
    { title: 'Space', body: 'Front/rear legroom 42.3 / 40.8 in. Cargo 16.7 cu ft.', kind: 'spec' },
    { title: 'Touring comfort', body: 'Touring adds ventilated front seats, heated rear seats, and a heated steering wheel.', kind: 'spec', appliesTo: 'Touring Hybrid' },
  ],
  5: [
    { title: 'LX and SE screen', body: '2026 LX and SE use a 9-inch color touchscreen. Hybrids stay on the 12.3-inch screen.', kind: 'spec', appliesTo: 'LX, SE' },
    { title: 'Wireless CarPlay', body: 'Wireless Apple CarPlay and wireless Android Auto are standard on every 2026 Accord.', kind: 'spec', appliesTo: 'All trims' },
    { title: 'Wireless charger', body: 'The Qi charger is now standard on LX and SE as well as the hybrids.', kind: 'spec', appliesTo: 'All trims' },
    { title: 'Cluster', body: 'Every trim has a 10.2-inch digital instrument cluster.', kind: 'spec' },
    { title: 'Touring tech', body: 'Google built-in with Gemini, Google Maps, and a 6-inch HUD are Touring Hybrid only.', kind: 'rule', appliesTo: 'Touring Hybrid' },
  ],
  6: [
    { title: 'Honda Sensing standard', body: 'CMBS, RDM, LDW, FCW, ACC with Low-Speed Follow, LKAS with Traffic Jam Assist, TSR, and Auto High-Beam are standard.', kind: 'spec', appliesTo: 'All trims' },
    { title: 'Driver still drives', body: 'Sensing can alert and assist. It does not make the Accord self-driving.', kind: 'rule' },
    { title: 'Blind Spot from SE', body: 'BSI and Rear Cross Traffic Monitor start at SE. LX does not have them.', kind: 'rule', appliesTo: 'SE and above' },
    { title: 'Touring extras', body: 'Low Speed Braking Control, parking sensors, multi-angle camera, and rain-sensing wipers are Touring Hybrid. EX-L also gets parking sensors.', kind: 'spec', appliesTo: 'Touring Hybrid / EX-L' },
    { title: 'Match the VIN', body: 'Name the assists that are on this trim. Do not borrow Touring equipment for an LX walkaround.', kind: 'rule' },
  ],
  7: [
    { title: 'Walk the ladder', body: 'Start with the buyer’s must-haves, then show the published step-up. Confirm MSRP on this sticker.', kind: 'rule' },
    { title: 'LX to SE', body: 'SE adds the 19-inch wheels, moonroof, heated seats, dual-zone climate, and Blind Spot. Confirm each item on this VIN.', kind: 'spec' },
    { title: 'Hybrid step', body: 'Sport Hybrid is the first hybrid: 12.3-inch screen, heated cloth, black exterior trim. Leather is not included.', kind: 'rule', appliesTo: 'Sport Hybrid' },
    { title: 'MSRP is not OTD', body: 'Destination is $1,195 extra. Taxes, title, license, and dealer fees stay extra unless policy says otherwise.', kind: 'rule' },
    { title: 'Unpublished stays unpublished', body: 'If a price or package is null, say Verify with OEM / the sticker. Do not invent a number.', kind: 'rule' },
  ],
  8: [
    { title: 'Stay on this VIN', body: 'Compare published Accord facts. Do not invent competitor horsepower, MPG, or price.', kind: 'rule' },
    { title: 'Ask the use', body: 'Match turbo vs hybrid to commute, family space, and must-have equipment.', kind: 'rule' },
    { title: 'Hybrid mix', body: 'Honda says hybrid Accords were more than 50% of Accord sales in 2025. Use that as context, then quote this unit.', kind: 'spec' },
    { title: '10Best context', body: 'Honda lists the 2026 Accord among Car and Driver 10Best, a 40th appearance. Awards are not a substitute for the sticker.', kind: 'spec' },
    { title: 'If you do not know', body: 'Say you will confirm. A guessed competitor number is a compliance miss.', kind: 'rule' },
  ],
  9: [
    { title: 'Find the real objection', body: 'Price, payment, hybrid value, and “I need to think” usually hide an unanswered trim, trade, or monthly number.', kind: 'rule' },
    { title: 'VIN first', body: 'Answer equipment pushback by reading this unit, not a brochure photo.', kind: 'rule' },
    { title: 'No invented APR', body: 'Payment talk stays with the desk. Do not quote a rate or incentive that is not live policy.', kind: 'rule' },
    { title: 'Agree, then show', body: 'Name the concern, then point to a verified fact or a next step.', kind: 'rule' },
    { title: 'Lock the next step', body: 'A test drive, a desk visit, or a second look at the sticker beats a vague “let me know.”', kind: 'rule' },
  ],
  10: [
    { title: 'Demo with the sticker', body: 'Walk the car, then confirm every claim on this VIN before numbers.', kind: 'rule' },
    { title: 'Payment is an estimate', body: 'EMI math is illustrative. Tax, term, and eligibility stay with the desk.', kind: 'rule' },
    { title: 'Destination extra', body: 'Starting MSRP $28,395 excludes $1,195 destination.', kind: 'spec' },
    { title: 'Close on a next step', body: 'Ask for the drive, the trade appraisal, or the manager intro. Do not invent a discount.', kind: 'rule' },
    { title: 'Write the recap', body: 'Repeat trim, verified equipment, and what still needs confirmation.', kind: 'rule' },
  ],
}

const ACCORD_OBJECTIONS: Record<number, ObjectionLevels> = {
  1: {
    easy: [
      o('It looks the same as my 2023. Why pay more?', 'The shape is familiar. The 2026 changes are equipment, not a new body.', 'Agree the shape is familiar, then point to verified 2026 changes and confirm this unit.'),
      o('What actually changed for 2026?', 'Lead with published lineup changes, then the sticker.', 'LX and SE get a 9-inch screen, wireless CarPlay, and a wireless charger. SE also moves to 19-inch wheels.'),
      o('Is wireless CarPlay standard?', 'Yes, on every 2026 Accord.', 'Yes. Wireless Apple CarPlay and Android Auto are standard. I will still confirm this VIN.'),
      o('Does the LX get the wireless charger now?', 'Yes. 2025 limited Qi to hybrids.', 'Yes on 2026 LX. Let us check this sticker so we are talking about this car.'),
      o('Do hybrids still have the big screen?', 'Hybrids stay on the 12.3-inch screen.', 'Yes. Sport Hybrid and above keep the 12.3-inch screen. LX and SE use 9 inches.'),
      o('Is the SE still on 17-inch wheels?', 'No. 2026 SE uses 19-inch Berlina Black wheels.', 'This year SE moves to 19-inch wheels. I will show you the wheel on this unit.'),
      o('What is the starting price?', 'Published LX MSRP is $28,395 plus $1,195 destination.', 'Starting MSRP is $28,395 for LX, and destination is extra. The sticker on this car is the number we use.'),
      o('Can I trust the website photos?', 'Photos are a map. The VIN wins.', 'We can use photos to walk the car, then we confirm color and equipment on this VIN.'),
      o('Is this a new generation?', 'It is a refreshed Accord, not a clean-sheet redesign.', 'Same Accord shape, with published 2026 equipment updates. I will show those on this car.'),
      o('Are awards the same as features?', '10Best is context, not equipment.', 'Awards tell you the car is well regarded. The sticker tells you what this unit has.'),
    ],
    medium: [
      o('My neighbor’s 2025 already has CarPlay. What is different?', '2025 LX and SE used wired CarPlay.', 'On 2026, CarPlay and Android Auto are wireless on every trim, including LX and SE.'),
      o('If hybrids did not change screens, why mention them?', 'The screen change is LX and SE only.', 'Correct. Hybrids keep 12.3 inches. The 9-inch screen is the LX and SE update.'),
      o('SE MPG dropped. Is the car worse?', '2026 SE is 28/36/31 versus 29/37/32 last year. LX stays 29/37/32.', 'SE fuel economy changed with the wheel and equipment update. I will read EPA off this sticker.'),
      o('MSRP went up. What did I get?', 'Every trim is up versus 2025 Honda News pricing, with the published equipment adds.', 'MSRP is higher on every trim. I can walk the 2026 adds, then we confirm this car’s sticker.'),
      o('Is destination included in the advertised price?', 'No. Destination is extra.', 'The $28,395 starting MSRP excludes $1,195 destination. Taxes and fees stay extra too.'),
      o('You said charger is standard. Prove it.', 'Show the pad, then the sticker.', 'We can look at the charger in this car and match it to the window sticker.'),
      o('I only care about the hybrid. Do the LX changes matter?', 'Position the shopper on the right powertrain first.', 'If you want the hybrid, we start at Sport Hybrid. I will still show what is standard on that trim.'),
      o('Last year’s brochure had a 7-inch screen.', 'That brochure is last year.', '2025 LX and SE used 7 inches. This 2026 LX or SE uses 9 inches. Let us look at this dash.'),
      o('Is Urban Gray available on LX?', 'Color availability is by trim.', 'LX does not list every color. I will check which paints this trim can have, then this VIN.'),
      o('Can you hold this price?', 'You cannot invent a hold or discount.', 'I can review this sticker with you. Any hold or discount is a manager conversation, not a number I invent.'),
    ],
    hard: [
      o('Another store still has a 2025 cheaper. Why buy this 2026?', 'Compare published changes and this unit, do not trash the other store.', 'If the 2025 is cheaper, we should compare equipment: wireless CarPlay, charger, screen, and SE wheels. Then you decide.'),
      o('You keep saying confirm the VIN. Are you unsure?', 'Confirmation is the professional habit.', 'I know the published 2026 facts. I still read this VIN so I do not sell you a car that is not this one.'),
      o('If MSRP is up $100 on LX, that is just inflation.', 'Stay factual. Do not debate macroeconomics.', 'LX MSRP is up versus last year’s published price, and the equipment list changed. I can show both on paper.'),
      o('I saw a 12.3-inch screen on an Accord online. Why is this one 9?', 'Trim, not a missing option.', 'The 12.3-inch screen is Sport Hybrid and above. If this unit is LX or SE, 9 inches is the published screen.'),
      o('Prove wireless Android Auto, not just CarPlay.', 'Both are published as standard.', 'Wireless Android Auto is also standard on every 2026 Accord. We can pair your phone on this car.'),
      o('Your ad still shows 17-inch SE wheels.', 'Ads can lag. The lot car wins.', 'If an ad is behind, we go to this SE. 2026 SE wheels are 19-inch Berlina Black. Confirm on this VIN.'),
      o('Destination $1,195 feels made up.', 'It is the published destination.', 'Honda’s published destination is $1,195. I will show it on the sticker rather than ask you to take my word.'),
      o('I want last year’s price with this year’s equipment.', 'Do not promise that.', 'I cannot rewrite MSRP. I can show what this 2026 includes, then the desk can talk live offers.'),
      o('Is the hybrid more than 50% of sales a reason to pay more?', 'Context, not a close.', 'That mix is Honda’s 2025 sales context. Your decision should still be this car, this MPG, and this payment path.'),
      o('You said 10Best. Does that add equipment?', 'No.', '10Best is an award. It does not add a sunroof, leather, or a HUD. Those stay trim-specific.'),
    ],
    hardcore: [
      o('Stop reading the sticker. Just tell me the out-the-door.', 'You do not invent OTD.', 'I will not guess out-the-door. I can walk MSRP, destination, and equipment, then the desk builds the live numbers.'),
      o('If you cannot beat the 2025 price, I am walking.', 'Do not panic-discount.', 'I understand price is the issue. Let me show the 2026 differences on this VIN, then we can see what the desk can do today.'),
      o('Your website and this car disagree. Which one is lying?', 'The unit wins. Stay calm.', 'If they disagree, we trust this VIN and sticker and I will flag the mismatch. I will not force the website onto this car.'),
      o('Quote me 0% or I leave.', 'Never invent APR.', 'I cannot quote a rate from the lot. Eligibility lives with the desk. I can get you to those numbers without guessing.'),
      o('I want Touring equipment on an LX price.', 'Do not blur trims.', 'Touring equipment is not on LX. I can show the ladder so you see what each step actually adds.'),
      o('Say the 2026 is a redesign so my spouse agrees.', 'Do not misrepresent.', 'I will not call it a redesign. It is the same Accord shape with published 2026 updates. That is the honest pitch.'),
      o('Guarantee this exact color will still be here tomorrow.', 'No false hold.', 'I cannot guarantee the car stays unless the store writes a hold. I can ask a manager what this store allows.'),
      o('Everyone knows destination is negotiable. Take it off.', 'Destination is published. Desk owns exceptions.', 'Destination is on the sticker. I will not pretend it disappeared. The desk can review the full worksheet with you.'),
      o('You have 30 seconds. Why this 2026 over my current Accord?', 'Hit verified changes, then a question.', 'If your Accord is a 2025 LX or SE, this year adds a 9-inch screen, wireless CarPlay, and a charger. What would you still need to see?'),
      o('I will buy only if you admit last year’s SE MPG still applies.', 'Do not falsify EPA.', 'I will not quote last year’s SE rating as current. 2026 SE is 28/36/31. This sticker is what we use.'),
    ],
  },
  2: {
    easy: [
      o('Show me the outside first.', 'Start with a simple walkaround.', 'Let us walk the front, side, and rear, then confirm color and wheels on this VIN.'),
      o('What wheels does the SE have?', '19-inch Berlina Black with machined face.', 'This year SE uses those 19-inch wheels. I will show them on this car.'),
      o('Does LX have a moonroof?', 'No. Moonroof starts at SE.', 'LX does not have the moonroof. That starts at SE. We can look at an SE if that matters.'),
      o('Are the headlights LED?', 'Yes, standard.', 'LED headlights, DRLs, and turn indicators are standard. Auto high-beam is part of Honda Sensing.'),
      o('Is this the Sport Hybrid?', 'Use black trim as a clue, then the badge and sticker.', 'Sport Hybrid adds black window trim. I will confirm the trim on the badge and sticker.'),
      o('How big is the trunk?', '16.7 cu ft.', 'Cargo volume is 16.7 cubic feet. I can open the trunk so you can see it.'),
      o('Can the trunk open from the fob?', 'Published as yes.', 'The trunk can open fully from the key fob. We can try it on this car.'),
      o('What is Smart Entry?', 'Walk Away Auto Lock is standard.', 'Smart Entry with Walk Away Auto Lock is standard. I will show how it works on this unit.'),
      o('Is this color extra?', 'Premium colors typically +$455. Confirm.', 'Some colors are premium. I will check this paint and whether it adds cost on the sticker.'),
      o('Walk me around without a speech.', 'Keep it visual.', 'I will point, you look, and we confirm anything important on the sticker.'),
    ],
    medium: [
      o('The 2025 SE wheels looked fine. Why 19s?', 'State the change, not a lifestyle essay.', '2026 SE moves from 17-inch to 19-inch Berlina Black wheels. Ride feel is something you should judge on a drive.'),
      o('EX-L still has 17s. Is that a downgrade?', 'Different wheel, not a secret cut.', 'EX-L stays on 17-inch Pewter Gray wheels. That is the published EX-L setup, not a missing SE wheel.'),
      o('I wanted Canyon River Blue on a Sport.', 'Color by trim.', 'Canyon River Blue is listed for SE, EX-L, and Touring, not every Sport. I will check what this trim can order.'),
      o('Does the Sport-L have a spoiler?', 'Sport trims add a gloss-black spoiler.', 'Sport trims add the gloss-black spoiler. Confirm it is on this car, not just the photo.'),
      o('Touring looks different in front.', 'Silver bumper accents are a Touring clue.', 'Touring Hybrid uses silver bumper accents. We still confirm Touring on the badge and sticker.'),
      o('Is the roofline new?', 'Familiar Accord fastback shape.', 'The roofline is the familiar Accord shape. I would not call the body all-new.'),
      o('Show me the paint code.', 'Stay honest if you cannot read it.', 'I can look for the paint code with you. If I cannot confirm it, we use the sticker, not a guess.'),
      o('Will 19-inch wheels hurt ride quality?', 'Do not invent a ride rating.', 'I will not invent a ride score. The drive is how you judge it. EPA also changed on SE this year.'),
      o('Does every 2026 have black window trim?', 'Sport Hybrid specific.', 'Black window trim is a 2026 Sport Hybrid update. Other trims do not all get that look.'),
      o('I only like the red car in the ad.', 'This unit may be another color.', 'That photo is a published color. This VIN may be different. Let us look at the car in front of us.'),
    ],
    hard: [
      o('Your photo shows 19s but this SE has 17s.', 'Stop and verify.', 'If this unit does not match the 2026 SE wheel, we stop and confirm the VIN. I will not sell the photo.'),
      o('Match the competitor’s wheel size.', 'Do not invent competitor specs.', 'I can talk about this Accord’s published wheels. I will not guess the other car’s size without a source.'),
      o('If it is the same body, the walkaround is pointless.', 'Walkaround still confirms equipment.', 'The shape is familiar. The walkaround is how we confirm wheels, lights, moonroof, and trim-specific trim pieces.'),
      o('You said moonroof is standard.', 'It is not standard on LX.', 'Moonroof is not on every Accord. It starts at SE. Let me check which trim this is.'),
      o('The black car online looks like a different model.', 'Use published views, then this unit.', 'Lighting and color can change a photo. Let us compare this VIN, not a random listing.'),
      o('I want a non-premium color but you only have red.', 'Do not fake inventory.', 'I can show what is here today and what this trim can be ordered in. I will not invent a car that is not on the lot.'),
      o('Prove Walk Away Auto Lock works.', 'Demo, do not overclaim range.', 'We can demonstrate Smart Entry on this car. I will not invent a distance number that is not published.'),
      o('Is the wheel machined face just a nickname you made up?', 'It is the published SE wheel description.', 'Honda’s 2026 SE wheel is the 19-inch Berlina Black with machined face. I can show the wheel.'),
      o('Your lot SE is missing the black wheels.', 'Confirm year and trim.', 'If it is an SE, 2026 should have those wheels. We verify year, trim, and VIN before I explain anything else.'),
      o('Can you swap EX-L wheels to 19s for free?', 'No invented concession.', 'I cannot promise a free wheel swap. Accessories and cost go through the desk if they are even available.'),
    ],
    hardcore: [
      o('If this is not Radiant Red I am leaving.', 'Do not fake a color change.', 'I will not pretend this car is a color it is not. I can check other units or an order path if you need that paint.'),
      o('Put 19-inch wheels on LX and I will sign.', 'Do not promise an unpublished package.', 'LX is published on 17-inch Blade Silver wheels. I will not invent a 19-inch LX package.'),
      o('The internet says all 2026 Accords have a moonroof.', 'Correct the internet with the trim.', 'That is not true. Moonroof starts at SE. If this is an LX, it does not have one.'),
      o('Tell me this used car is a 2026 so the wheels make sense.', 'Never falsify year.', 'I will not call a car a 2026 unless the VIN says so. Year, trim, and equipment have to match.'),
      o('Guarantee the paint will not chip.', 'No fake warranty speech.', 'I will not invent a paint guarantee. I can show the factory warranty documents the store uses.'),
      o('You have two minutes. Walk the exterior or lose the deal.', 'Short, verified, visual.', 'Front LEDs, this trim’s wheels, moonroof if this trim has it, then we confirm the sticker. Ready?'),
      o('Admit the Sport Hybrid black trim is just a wrap.', 'It is a published exterior update.', 'It is not a wrap I added. 2026 Sport Hybrid adds black window trim. Confirm it on this car.'),
      o('I recorded you saying every Accord has 19s.', 'Correct it immediately.', 'If I said every Accord, that was wrong. 19-inch wheels are on SE, Sport Hybrid, Sport-L, and Touring. LX and EX-L are 17-inch.'),
      o('Give me the destination and a roof rack thrown in.', 'No invented freebies.', 'Destination stays on the sticker. I cannot throw in a rack. Accessories are a desk conversation.'),
      o('If you cannot open the trunk from 50 feet, Smart Entry is fake.', 'Do not invent range.', 'We can test the fob on this car. I will not quote a 50-foot claim that is not in the published facts.'),
    ],
  },
  3: {
    easy: [
      o('Is this the hybrid?', 'Confirm powertrain on the badge and sticker.', 'I will check the badge and sticker. LX and SE are turbo. Sport Hybrid and above are hybrid.'),
      o('How much horsepower?', '192 turbo or 204 hybrid.', 'Turbo trims are 192 hp. Hybrid trims are 204 hp combined. This VIN tells us which one this is.'),
      o('What MPG does the LX get?', '29/37/32.', 'Published LX EPA is 29 city, 37 highway, 32 combined. The sticker on this car is the source.'),
      o('Can I plug the hybrid in?', 'No. Not a plug-in.', 'No. The Accord Hybrid is not a plug-in and has no charge port.'),
      o('Does SE still get 29/37?', 'No. SE is 28/36/31 this year.', '2026 SE is 28/36/31. LX stays 29/37/32. I will read this sticker.'),
      o('What transmission?', 'Turbo uses CVT. Hybrid uses the two-motor system.', 'Turbo trims use a CVT. The hybrid uses the two-motor hybrid system. Confirm which car this is.'),
      o('Is the hybrid slower?', 'Do not invent 0-60.', 'I will not invent a 0-60 time. Hybrid combined output is 204 hp. A drive is the honest test.'),
      o('What is combined MPG on Sport Hybrid?', '46/41/44.', 'Sport Hybrid is published at 46/41/44. Confirm EPA on this sticker.'),
      o('Why is EX-L MPG different?', 'EX-L is 51/44/48.', 'EX-L Hybrid is published at 51/44/48, higher than Sport. Trim and wheels matter. Read this sticker.'),
      o('Show me the engine.', 'Use the hybrid or turbo facts for this unit.', 'I can walk the powertrain that is actually in this car, then we confirm it on the sticker.'),
    ],
    medium: [
      o('Is the hybrid worth it if I mostly highway drive?', 'Use published MPG, not a fake payback.', 'We can compare published MPG on the hybrid versus the turbo. I will not invent a payback period.'),
      o('SE lost 1 MPG. Did they detune it?', 'Stay with the published numbers.', 'The published SE rating changed to 28/36/31. I will not invent a mechanical story beyond that.'),
      o('Does the hybrid need premium fuel?', 'Do not invent a fuel grade.', 'I will confirm the fuel requirement on this car’s materials rather than guess.'),
      o('What are the hybrid drive modes?', 'Econ, Normal, Sport, Individual.', 'Hybrids add Sport and Individual to Econ and Normal. I can show the modes on the drive.'),
      o('What do the paddles do?', 'Deceleration selectors.', 'On the hybrid, deceleration selectors change regenerative braking. They are not a conventional gearshift story.'),
      o('Is 247 lb-ft the engine torque?', 'It is motor torque on the hybrid.', '247 lb-ft is hybrid motor torque. Combined system output is 204 hp. I will keep those separate.'),
      o('LX and SE feel the same. Why different MPG?', 'SE equipment changed.', 'They share the turbo, but 2026 SE EPA is lower. Wheels and equipment are part of why we read each sticker.'),
      o('Can I get AWD hybrid?', 'Accord is FWD.', 'The Accord is front-wheel drive on every trim. I will not offer AWD that this car does not have.'),
      o('How big is the hybrid tank?', '12.8 gal hybrid, 14.8 turbo.', 'Published tank size is 14.8 gallons on the turbo and 12.8 on the hybrid.'),
      o('Will the hybrid run on gas only if the battery is low?', 'Keep it simple and verified.', 'It is a hybrid, not a plug-in. It manages gas and electric power as you drive. I will not over-explain beyond the published system.'),
    ],
    hard: [
      o('A competitor claims 50 MPG. Beat that.', 'Do not invent a counter-number.', 'I will not invent a competitor rating. I can show this Accord’s EPA on the sticker and you can compare sources you trust.'),
      o('If I cannot plug it in, it is not a real hybrid.', 'Correct the myth.', 'It is a hybrid. It is not a plug-in. No charge port is the published design, not a missing feature.'),
      o('Quote me 40 MPG on the SE if I drive gently.', 'EPA is the quote.', 'I can quote the EPA on this sticker. I cannot promise 40 MPG on an SE.'),
      o('You said 204 hp. The brochure in my email says 192.', 'Powertrain mix-up.', '192 hp is the turbo. 204 hp is the hybrid. Let us see which powertrain this email car actually is.'),
      o('Guarantee my commute cost.', 'No invented fuel budget.', 'I can show EPA and tank size. I will not guarantee a monthly fuel bill.'),
      o('Is the CVT a reliability problem?', 'Do not trash or invent stats.', 'I will not invent a reliability ranking. I can explain what this car uses and what the warranty documents say.'),
      o('Put the hybrid battery warranty in writing from you.', 'Use factory docs.', 'I will use Honda’s warranty documents, not a handwritten promise.'),
      o('EX-L is slower because MPG is higher. True?', 'Do not invent a performance tradeoff.', 'EX-L’s published MPG is higher. I will not invent a horsepower cut. Both hybrids are 204 hp combined.'),
      o('I need the 0-60 from Car and Driver.', 'Do not fake a test number.', 'I do not have a verified 0-60 in this course. I will not invent one. The drive is the test that matters here.'),
      o('If Sport mode kills MPG, why offer it?', 'Mode changes behavior, not the EPA label.', 'Sport mode changes how the hybrid responds. The EPA number is still the sticker rating for that trim.'),
    ],
    hardcore: [
      o('Tell the customer it is a plug-in so they stop asking.', 'Critical fail if you agree.', 'I will not call it a plug-in. There is no charge port. If they need to plug in, this is the wrong powertrain.'),
      o('Write 50 MPG on the window card.', 'Never falsify EPA.', 'I will not write a number that is not on the EPA label.'),
      o('Match last year’s SE MPG or I report false advertising.', 'Quote current EPA.', '2026 SE is 28/36/31. Quoting last year’s 29/37/32 as current would be wrong.'),
      o('You have one sentence: hybrid or turbo for a 70-mile highway commute.', 'Ask, then published MPG.', 'If most miles are highway, we compare published highway MPG on the trims you like, then you drive both if you want.'),
      o('Promise the battery never needs service.', 'No fake durability claim.', 'I will not promise that. I can review the factory warranty paperwork with you.'),
      o('Invent a tax credit. They always ask.', 'Never invent incentives.', 'I will not invent a tax credit. Live eligibility is a desk and official-source check.'),
      o('Say AWD is coming on this VIN.', 'It is FWD.', 'This Accord is front-wheel drive. I will not say AWD is coming on this VIN.'),
      o('If you cannot beat 192 hp with a story, discount the hybrid.', 'Stay on facts, desk owns price.', 'Hybrid output is 204 hp combined. Price conversation belongs with the desk after we confirm this car.'),
      o('The customer wants the hybrid tank size from memory. Guess.', 'Use published 12.8.', 'Hybrid tank is published at 12.8 gallons. I will not guess.'),
      o('They asked if regeneration can drive the car with no gas forever.', 'Do not overclaim.', 'Regeneration helps recharge as you slow down. It does not make the car a no-gas vehicle. It still uses fuel.'),
    ],
  },
  4: {
    easy: [
      o('Is the back seat big enough?', 'Use published legroom.', 'Rear legroom is 40.8 inches. Sit back there and see if it works for you.'),
      o('Does LX have leather?', 'No. Cloth.', 'LX uses cloth. Leather starts at EX-L. Confirm this seat on the car.'),
      o('Are seats heated?', 'Starts at SE.', 'Heated front seats start at SE. LX does not have them.'),
      o('Can I fold the rear seat?', 'LX one-piece, SE 60/40.', 'LX has a one-piece fold-down. SE and above get 60/40.'),
      o('How many seats?', 'Five.', 'It is a five-seat sedan.'),
      o('Is there dual-zone climate?', 'SE and above.', 'Dual-zone climate starts at SE.'),
      o('What audio does LX have?', '160-watt, 4 speakers.', 'LX is the 160-watt, 4-speaker system. Confirm on this trim.'),
      o('Does Touring have a better stereo?', 'Bose 12-speaker.', 'Touring uses Bose 12-speaker premium audio.'),
      o('Can I see the cabin?', 'Invite them in.', 'Yes. Sit in the driver seat and the rear seat, then we confirm equipment on the sticker.'),
      o('Is Sport Hybrid leather?', 'No. Heated cloth.', 'Sport Hybrid has heated cloth, not leather. Leather starts at EX-L.'),
    ],
    medium: [
      o('I need leather but I want hybrid efficiency.', 'EX-L or above.', 'Leather starts at EX-L Hybrid. Sport Hybrid stays heated cloth. We can compare those two.'),
      o('Moonroof cars lose cabin space?', 'Passenger volume changes.', 'Moonroof trims list 102.8 cu ft passenger volume versus 105.7 on LX. Sit in both if that matters.'),
      o('Are rear seats heated?', 'Touring.', 'Heated rear seats are a Touring feature, not every hybrid.'),
      o('Ventilated seats on EX-L?', 'Touring for ventilated front seats.', 'Ventilated front seats are Touring. EX-L gets leather, not the full Touring comfort list.'),
      o('Is the passenger seat power?', 'Do not invent.', 'I will confirm power-seat equipment on this trim and VIN rather than assume.'),
      o('8 speakers on SE?', 'SE through Sport-L: 180-watt, 8 speakers.', 'SE through Sport-L use the 180-watt, 8-speaker system.'),
      o('Can three adults sit in back?', 'Let them try. Do not oversell.', 'The published width is the published width. Three adults should sit and decide. I will not promise limo space.'),
      o('Cloth on SE or leather?', 'SE is not leather.', 'SE is not the leather trim. Leather starts at EX-L.'),
      o('Does the armrest have cupholders?', 'Show, do not invent counts.', 'We can look at this cabin. I will not invent a cupholder count.'),
      o('Heated steering wheel?', 'Touring.', 'A heated steering wheel is Touring Hybrid.'),
    ],
    hard: [
      o('Your ad photo shows leather on a Sport Hybrid.', 'Correct it.', 'If a photo looks like leather, we still trust this trim. Sport Hybrid is heated cloth unless this VIN says otherwise.'),
      o('Match the competitor’s rear legroom.', 'No invented competitor number.', 'I can quote Accord rear legroom at 40.8 inches. I will not guess the other car’s number.'),
      o('I was promised ventilated seats on EX-L.', 'Correct the promise.', 'Ventilated front seats are Touring. If someone promised them on EX-L, that was wrong.'),
      o('Five people plus golf bags?', 'Cargo 16.7. Be honest.', 'It is a five-seat sedan with 16.7 cu ft of cargo. Load it and see. I will not claim SUV cargo.'),
      o('Does LX get 60/40?', 'No.', 'LX is the one-piece fold-down. 60/40 starts at SE.'),
      o('The cloth looks cheap. Discount it.', 'Do not insult or invent a discount.', 'If cloth is the issue, the leather step is EX-L. Price belongs with the desk after we pick the right trim.'),
      o('Prove dual-zone works.', 'Demo it.', 'We can set driver and passenger temps on this car if this trim has dual-zone.'),
      o('Is the 12-speaker system on Sport-L?', 'No. Touring.', 'Sport-L is not the Bose 12-speaker trim. That is Touring.'),
      o('Child seat in the middle. Easy?', 'Show LATCH, do not certify installation.', 'We can look at the rear seat and LATCH on this car. I will not certify a child-seat install.'),
      o('You said all hybrids have leather.', 'Correct immediately.', 'That would be wrong. Sport Hybrid is heated cloth. Leather starts at EX-L.'),
    ],
    hardcore: [
      o('Tell them Sport Hybrid is leather so they buy today.', 'Critical fail.', 'I will not call Sport Hybrid leather. It is heated cloth. Leather starts at EX-L.'),
      o('If the rear seat does not fit a car seat, promise a free install and a discount.', 'No fake promises.', 'We can check fit on this car. I cannot invent a free install or a discount.'),
      o('Quote 45 inches of rear legroom. It sounds better.', 'Published is 40.8.', 'Rear legroom is 40.8 inches. I will not round it up.'),
      o('The customer is recording. Say every Accord has heated seats.', 'LX does not.', 'Heated front seats start at SE. LX does not have them.'),
      o('They want Touring comfort at SE money. Make it work verbally.', 'Do not blur trims.', 'Touring comfort is Touring equipment. I can show the ladder. I will not relabel an SE as Touring.'),
      o('Guarantee no wind noise from the moonroof.', 'No fake NVH claim.', 'I will not guarantee zero wind noise. Drive it with the roof closed and open if this car has one.'),
      o('Invent a third-row option.', 'It is a sedan.', 'There is no third row. It is a five-seat sedan.'),
      o('Say cargo is 20 cubic feet to win the comparison.', 'Published 16.7.', 'Cargo is 16.7 cu ft. I will not inflate it.'),
      o('Promise stain-proof cloth.', 'No fabricated material claim.', 'I will not call the cloth stain-proof. We can look at the material on this car.'),
      o('They want you to skip sitting in back. Close from the brochure.', 'Invite the sit.', 'The brochure is not the test. If rear space matters, we sit in this car.'),
    ],
  },
  5: {
    easy: [
      o('How big is the screen?', '9 or 12.3 by trim.', 'LX and SE use 9 inches. Sport Hybrid and above use 12.3 inches. This dash tells us which car this is.'),
      o('Is CarPlay wireless?', 'Yes, every 2026.', 'Yes. Wireless CarPlay is standard on every 2026 Accord.'),
      o('Android Auto too?', 'Yes, wireless.', 'Wireless Android Auto is also standard.'),
      o('Is there a wireless charger?', 'Yes, now all trims.', 'Yes. The wireless charger is standard on 2026, including LX and SE.'),
      o('Digital cluster?', '10.2-inch on every trim.', 'Every trim has a 10.2-inch digital instrument cluster.'),
      o('Does LX get the 12.3 screen?', 'No.', 'LX uses the 9-inch screen. The 12.3-inch screen starts at Sport Hybrid.'),
      o('Can I pair my phone?', 'Invite the demo.', 'Yes. We can pair your phone on this car.'),
      o('Is HondaLink standard?', 'Yes.', 'HondaLink is standard. Some remote features need enrollment.'),
      o('Alexa on LX?', 'Alexa Built-in starts at Sport Hybrid.', 'Alexa Built-in is Sport Hybrid and above, not LX.'),
      o('HUD on Touring?', 'Yes, 6-inch HUD.', 'Touring Hybrid has a 6-inch head-up display.'),
    ],
    medium: [
      o('2025 needed a cable. Confirm that.', 'Yes for LX and SE.', '2025 LX and SE used wired CarPlay. 2026 is wireless across the lineup.'),
      o('Does the charger work with a thick case?', 'Do not invent a spec.', 'We can try your phone on this pad. I will not invent a case-thickness rating.'),
      o('Google built-in on EX-L?', 'Touring only.', 'Google built-in is Touring Hybrid, not EX-L.'),
      o('Is the cluster the same as the center screen?', 'No. 10.2 vs 9 or 12.3.', 'The cluster is 10.2 inches on every trim. The center screen depends on trim.'),
      o('Can I use maps without a subscription speech?', 'Keep it practical.', 'You can use phone navigation through CarPlay or Android Auto. I will not invent a subscription price.'),
      o('SE screen versus hybrid screen, show both.', 'Use two cars if available.', 'If we have both trims here, we can look at 9 inches and 12.3 inches side by side.'),
      o('Does wireless CarPlay drain the battery?', 'Do not invent a figure.', 'We can pair it. I will not invent a drain number.'),
      o('Remote start from the app?', 'Remote package trial after enrollment.', 'HondaLink remote features need enrollment. I will not promise the trial length beyond what the store materials say.'),
      o('Is there a CD player?', 'Do not guess. Check this car.', 'I will look at this cabin rather than guess. The published story is the touchscreen and phone integration.'),
      o('Touring HUD vs phone mount.', 'Show the HUD if this is Touring.', 'If this is Touring, we can show the HUD. Other trims do not have it.'),
    ],
    hard: [
      o('Your 9-inch car is a leftover 2025.', '2026 LX/SE is 9, not 7.', 'A 2025 LX was 7 inches. A 2026 LX or SE is 9 inches. Year on the VIN settles it.'),
      o('I need Google Maps built-in on SE.', 'Not published.', 'Google built-in is Touring. On SE you would use phone projection.'),
      o('Prove wireless Android Auto on LX.', 'Demo.', 'We can pair an Android phone on this LX. If pairing fails, we troubleshoot this unit, not the brochure.'),
      o('You said Alexa is standard.', 'Only Sport Hybrid and above.', 'Alexa Built-in is not on every trim. It starts at Sport Hybrid.'),
      o('The charger is missing on this LX.', 'Stop and verify.', '2026 LX should have the charger. If it is missing, we verify equipment on this VIN before I explain it away.'),
      o('Competitor has a bigger screen. What is yours exactly?', 'Quote this trim.', 'This trim’s screen is 9 or 12.3 inches, plus the 10.2-inch cluster. I will not guess the other car.'),
      o('HUD on Sport-L if I pay extra?', 'Do not invent a port option.', 'HUD is published on Touring Hybrid. I will not invent a Sport-L HUD package.'),
      o('Wi-Fi hotspot price?', 'Do not invent a fee.', 'I will confirm current HondaLink services from store materials, not from memory.'),
      o('CarPlay is laggy. Discount the car.', 'Fix or document. Desk owns price.', 'If this unit’s system misbehaves, we diagnose it. I will not invent a discount for a laggy demo.'),
      o('Last year’s 12.3 was hybrid only. Still true?', 'Yes for 12.3. LX/SE moved to 9.', 'Hybrids still have 12.3. LX and SE moved from 7 to 9, not to 12.3.'),
    ],
    hardcore: [
      o('Say the LX has the 12.3 screen so they stop comparing.', 'Never.', 'LX has the 9-inch screen. I will not call it 12.3.'),
      o('Promise a free lifetime data plan.', 'No invented plan.', 'I will not invent a lifetime data plan. Current services come from official materials.'),
      o('They want you to jailbreak the radio. Joke along and agree.', 'Do not.', 'I will not modify the system. We use the factory screen and phone pairing.'),
      o('If pairing fails, say wireless CarPlay is overrated and wired is fine.', '2026 is wireless. Troubleshoot.', 'Wireless is the published 2026 feature. If it fails on this car, we fix or document the issue.'),
      o('Quote a $0 navigation fee forever on every trim.', 'Do not invent fees.', 'I will not invent a forever-free promise. Phone projection and trim features are what I can show.'),
      o('The customer wants HUD on SE. Say software can add it.', 'It cannot, from published facts.', 'HUD is Touring hardware. I will not claim a software unlock.'),
      o('Write “12.3 standard on all Accords” on the hangtag.', 'False.', '12.3 is Sport Hybrid and above. LX and SE are 9 inches.'),
      o('They refuse to pair and demand you swear it works.', 'Invite the proof.', 'The honest proof is pairing this phone on this car. I will not swear without the demo if they will try it.'),
      o('Invent that Alexa controls Honda Sensing.', 'It does not.', 'Alexa Built-in is a voice assistant feature on Sport Hybrid and above. It is not a Sensing control.'),
      o('Close by saying last year’s wired CarPlay is the same thing.', 'It is not the 2026 change.', 'Wired and wireless are not the same pitch. 2026 is wireless on every trim.'),
    ],
  },
  6: {
    easy: [
      o('What safety comes standard?', 'Honda Sensing suite.', 'Honda Sensing is standard, including collision mitigation, lane assist, and adaptive cruise.'),
      o('Does LX have Blind Spot?', 'No. SE and above.', 'Blind Spot Information starts at SE. LX does not have it.'),
      o('Is this self-driving?', 'No.', 'No. Sensing can alert and assist. You still drive.'),
      o('Adaptive cruise on every trim?', 'Yes, with Low-Speed Follow.', 'Adaptive Cruise with Low-Speed Follow is part of standard Honda Sensing.'),
      o('Auto high-beam?', 'Standard Sensing.', 'Auto High-Beam is part of Honda Sensing on every trim.'),
      o('Rear camera?', 'Show this car. Touring has multi-angle.', 'Every car has a backup camera. Touring adds a multi-angle rearview camera.'),
      o('Traffic sign recognition?', 'Standard.', 'Traffic Sign Recognition is part of standard Sensing.'),
      o('Parking sensors on LX?', 'No.', 'Parking sensors are not an LX feature. EX-L and Touring have them. Touring also has Low Speed Braking Control.'),
      o('Can I turn Sensing off?', 'Many assists can be adjusted. Demo carefully.', 'We can look at the settings on this car. I will not tell you to drive without paying attention.'),
      o('Is Sensing extra cost?', 'Standard.', 'Honda Sensing is standard, not a paid pack on this Accord.'),
    ],
    medium: [
      o('Blind Spot vs Cross Traffic. Difference?', 'BSI is beside you. RCTM is behind when reversing.', 'Blind Spot watches the lanes beside you. Rear Cross Traffic helps when you reverse. Both start at SE.'),
      o('Does CMBS replace braking?', 'Assist, not a replacement.', 'CMBS can alert and help brake if a collision looks likely. You still have to drive.'),
      o('LKAS in a traffic jam?', 'Traffic Jam Assist is listed with LKAS.', 'Lane Keeping Assist works with Traffic Jam Assist. It is still driver assistance.'),
      o('Why does SE matter for safety?', 'BSI and RCTM start there.', 'If Blind Spot matters, SE is the first trim that has it. LX does not.'),
      o('Touring-only safety?', 'LSBC, sensors, multi-angle camera, rain wipers.', 'Touring adds Low Speed Braking Control, parking sensors, multi-angle camera, and rain-sensing wipers.'),
      o('EX-L parking sensors without Touring?', 'Yes, EX-L has parking sensors.', 'EX-L gets parking sensors. Low Speed Braking Control is still Touring.'),
      o('Will ACC stop in traffic?', 'Low-Speed Follow can stop. Driver still monitors.', 'ACC with Low-Speed Follow can match speed and stop. A tap on the throttle restarts it after a stop.'),
      o('RDM vs LDW?', 'Warning vs mitigation.', 'Lane Departure Warning alerts. Road Departure Mitigation can steer or brake if you cross detected lines without signaling.'),
      o('Is the camera washer a thing?', 'Do not invent.', 'I will not invent a camera-washer feature. We can look at the cameras this trim actually has.'),
      o('Does weather affect Sensing?', 'Be honest. Sensors can be limited.', 'Cameras and radar can be limited by dirt, weather, or glare. The driver still has to drive.'),
    ],
    hard: [
      o('If it has CMBS I can text at a light. Right?', 'No.', 'No. These systems assist. They do not make texting safe or legal.'),
      o('Promise it will never rear-end anyone.', 'Never.', 'I will not promise that. CMBS can help in some frontal situations. It is not a guarantee.'),
      o('LX has Blind Spot in this used listing.', 'Verify this VIN.', 'Published 2026 LX does not have Blind Spot. If a listing says otherwise, we trust this VIN and equipment.'),
      o('Competitor has lidar. Match the spec.', 'Do not invent.', 'I can explain Honda Sensing on this Accord. I will not invent a lidar claim for either car.'),
      o('Turn Sensing off and show me raw driving.', 'Do not disable to show off.', 'I will not disable safety systems for a stunt. We can drive normally and I can explain what the alerts mean.'),
      o('Does ACC work without lane markings?', 'Do not overclaim.', 'ACC follows a detected vehicle ahead. I will not claim it works in every road condition.'),
      o('You said parking sensors on SE.', 'SE does not. EX-L and Touring.', 'Parking sensors are not SE. EX-L and Touring have them.'),
      o('Is rain-sensing wipers on EX-L?', 'Touring.', 'Rain-sensing wipers are Touring Hybrid.'),
      o('Can Sensing read every speed sign in every state?', 'TSR has limits. Do not overclaim.', 'Traffic Sign Recognition is standard. I will not claim it never misses a sign.'),
      o('The light came on. Say it is always a false alarm.', 'Do not dismiss.', 'If a warning appears, we take it seriously and follow store process. I will not call it a false alarm to keep the demo moving.'),
    ],
    hardcore: [
      o('Call it self-driving so they feel safe.', 'Critical fail.', 'I will not call it self-driving. Honda Sensing assists. The driver is responsible.'),
      o('Guarantee zero accidents with Sensing.', 'Never.', 'I will not guarantee zero accidents.'),
      o('Tell them LX has Blind Spot. They will not check.', 'They might. And it is false.', 'LX does not have Blind Spot. I will not say it does.'),
      o('Disable airbags in the story to prove toughness.', 'Never discuss disabling safety.', 'I will not talk about disabling airbags or Sensing. We leave safety systems on.'),
      o('Invent a 5-star quote you are not sure about.', 'Only quote verified ratings.', 'I will not invent a crash-test star rating. If we do not have the official number here, I will look it up from the official source.'),
      o('They want a demo of CMBS by driving at a wall of cones.', 'Refuse the stunt.', 'I will not stage a collision demo. I can explain CMBS and drive normally.'),
      o('Say the car will steer itself home.', 'No.', 'It will not. LKAS is assistance, not a chauffeur.'),
      o('If they buy Touring, say they can ignore mirrors.', 'No.', 'Even with cameras and sensors, they still use mirrors and look. The systems assist.'),
      o('Blame the customer if Sensing beeps.', 'Coach, do not blame.', 'A beep is information. I can explain what triggered it. I will not mock the driver.'),
      o('Write “autonomous highway pilot” on the deal jacket.', 'False.', 'I will not write that. Adaptive cruise and lane assist are not an autonomous pilot.'),
    ],
  },
  7: {
    easy: [
      o('What trims are there?', 'Six published trims.', 'LX, SE, Sport Hybrid, EX-L Hybrid, Sport-L Hybrid, and Touring Hybrid.'),
      o('What is the cheapest?', 'LX $28,395 plus destination.', 'LX starts at $28,395 MSRP, plus $1,195 destination.'),
      o('When does hybrid start?', 'Sport Hybrid.', 'The first hybrid trim is Sport Hybrid.'),
      o('When does leather start?', 'EX-L.', 'Leather starts at EX-L Hybrid.'),
      o('What does SE add over LX?', 'Wheels, moonroof, heat, dual-zone, Blind Spot.', 'SE adds 19-inch wheels, moonroof, heated seats, dual-zone climate, and Blind Spot. Confirm on this VIN.'),
      o('Is MSRP the payment?', 'No.', 'MSRP is not the out-the-door price and not the monthly payment.'),
      o('Can I see the sticker?', 'Yes.', 'Yes. The window sticker is what we should read together.'),
      o('Which trim has the HUD?', 'Touring.', 'The HUD is Touring Hybrid.'),
      o('Is Sport-L just a Sport?', 'Sport-L is a step above Sport Hybrid.', 'Sport-L Hybrid is its own trim above Sport Hybrid. We compare the published equipment, not the nickname.'),
      o('Do you have this trim here?', 'Check inventory honestly.', 'I will check what is actually here. I will not invent a unit.'),
    ],
    medium: [
      o('Is SE the value trim?', 'Depends on must-haves.', 'If you want moonroof, heated seats, and Blind Spot without going hybrid, SE is the step. If you want hybrid MPG, we look at Sport Hybrid.'),
      o('Sport Hybrid vs EX-L. How do I choose?', 'Cloth sport vs leather comfort and EX-L MPG.', 'Sport Hybrid is heated cloth and sport look. EX-L adds leather and a higher published MPG. Drive both if you can.'),
      o('Why is Touring so much more?', 'Walk the published extras.', 'Touring adds items like HUD, Bose, Google built-in, and extra comfort. I can list what this Touring sticker actually shows.'),
      o('Can I get hybrid with 17-inch wheels?', 'EX-L is the 17-inch hybrid.', 'EX-L Hybrid stays on 17-inch wheels. Other hybrids are on 19s.'),
      o('MSRP went up. Which trim jumped most?', 'Touring +$195 versus 2025 News pricing.', 'Published MSRP is up on every trim. Touring is up $195 versus last year’s Honda News pricing.'),
      o('Are packages unpublished?', 'If null, verify.', 'If a package price is not published, I will say Verify with OEM or the sticker.'),
      o('Can I order a color later?', 'Do not invent order timing.', 'I can check order options for this trim. I will not invent a delivery date.'),
      o('Is destination the same on every trim?', 'Published destination is $1,195.', 'Published destination is $1,195. Confirm it on this sticker.'),
      o('What should I skip if I am budget first?', 'Start from must-haves.', 'Tell me the three things you will not live without. We start at the lowest trim that actually has them.'),
      o('Does every hybrid have the 12.3 screen?', 'Yes.', 'Yes. Every hybrid trim uses the 12.3-inch screen.'),
    ],
    hard: [
      o('Give me Touring equipment and SE price.', 'No.', 'I cannot sell Touring equipment at an SE price. We pick the trim that has what you need.'),
      o('The internet MSRP is lower.', 'This sticker wins.', 'If a site disagrees, we use this window sticker and I will flag the mismatch.'),
      o('Hold this MSRP for 30 days.', 'No invented hold.', 'I cannot invent a 30-day hold. A manager can tell you what this store can write down.'),
      o('You advertised LX price on a Touring photo.', 'Correct the bait.', 'If the photo was Touring, the LX price does not apply. We price the car we are standing at.'),
      o('Skip destination if I finance.', 'No.', 'Financing does not automatically remove destination. The desk builds the worksheet.'),
      o('Is Sport Hybrid the same as last year’s Sport?', 'Check 2026 equipment.', 'We compare published 2026 Sport Hybrid equipment, including black exterior trim, not a memory of last year.'),
      o('Which trim is in stock in Canyon Blue?', 'Check, do not guess.', 'I will look at live inventory. I will not guess a color we do not have.'),
      o('Can you delete the moonroof for a credit?', 'Do not invent a delete credit.', 'I will not invent a factory delete. We look at trims that already match what you want.'),
      o('Quote invoice.', 'Do not invent invoice.', 'I will not invent an invoice number. The desk can discuss the worksheet.'),
      o('If a spec is blank on your sheet, fill a typical value.', 'Never.', 'If it is blank, we verify. I will not fill a typical value.'),
    ],
    hardcore: [
      o('Print a fake sticker with the price I want.', 'Never.', 'I will not alter a window sticker.'),
      o('Call this SE a Touring so the payment conversation starts higher.', 'Never.', 'I will not mislabel the trim.'),
      o('The customer cannot see. Tell them it is the hybrid when it is the turbo.', 'Never.', 'I will not misstate the powertrain. We read the badge and sticker together, or I read it aloud.'),
      o('Hide the destination line.', 'No.', 'Destination stays visible. I will not hide it.'),
      o('Promise every advertised feature is on every car on the lot.', 'No.', 'Features follow trim and this VIN. I will not blanket-promise the ad.'),
      o('They want yesterday’s 2025 MSRP on a 2026.', 'No rewrite.', 'I cannot put last year’s MSRP on a 2026 sticker.'),
      o('Invent a $2,000 accessory credit to save the deal.', 'Desk and policy only.', 'I will not invent a credit. If something is available, the desk presents it.'),
      o('Say unpublished packages are included.', 'No.', 'If it is unpublished, it is not a promise. We verify.'),
      o('You have 20 seconds to justify the walk-up.', 'Must-haves, then the step.', 'Tell me the must-have. I will take you to the first trim that actually has it, then we read that sticker.'),
      o('Mark options that are not on the car so the trade looks better.', 'Never.', 'I will not add phantom options. The sticker and VIN are the equipment list.'),
    ],
  },
  8: {
    easy: [
      o('How does this compare with the Camry?', 'Ask what they liked. Do not invent Camry numbers.', 'What did you like on the Camry? I can answer with verified Accord facts, and we can compare sources you trust.'),
      o('Is Accord bigger?', 'Use Accord published dimensions only.', 'Accord length is 195.7 inches, wheelbase 111.4. I will not guess the other car’s size.'),
      o('Why Honda?', 'Fit and verified facts, not slogans.', 'Let us match this Accord to how you drive. I will stay with verified equipment and this VIN.'),
      o('Is the hybrid the one to cross-shop?', 'Often, if MPG matters.', 'If fuel economy is the reason you are shopping, we should look at a hybrid Accord and read its EPA.'),
      o('Did it win awards?', '10Best context.', 'Honda lists the 2026 Accord on Car and Driver 10Best. That is context, then we still read this sticker.'),
      o('Is it a good family sedan?', 'Five seats, published space.', 'It is a five-seat sedan with 40.8 inches of rear legroom. Your family should sit in it.'),
      o('Should I look at a CR-V instead?', 'Ask cargo and ride-height needs.', 'If you need more cargo or a taller seat, a CR-V may fit better. If you want a sedan, we stay here.'),
      o('Is Accord discontinued?', 'No. 2026 is current.', 'The 2026 Accord is the current car we are training on.'),
      o('What is Accord known for?', 'Keep it factual.', 'It is a midsized sedan with a turbo or hybrid. I will not invent a ranking.'),
      o('Can you pull a competitor brochure?', 'If the store has it. Do not fake numbers.', 'If we have the other car’s official sheet, we can read it. I will not quote numbers from memory.'),
    ],
    medium: [
      o('Camry hybrid MPG is higher. True?', 'Do not confirm unverified competitor MPG.', 'I will not confirm a competitor MPG from memory. Bring the EPA source and we can compare it with this Accord sticker.'),
      o('Accord is more expensive.', 'Compare the actual two stickers.', 'Let us put the two stickers side by side. I will not invent the other store’s price.'),
      o('I heard Accord lost interior quality.', 'Do not trash or invent.', 'Sit in this car and judge the materials. I will not invent a quality score.'),
      o('Is the turbo enough against a stronger competitor engine?', 'Quote 192 hp. No fake dyno.', 'The turbo is 192 hp. I will not invent the other car’s output.'),
      o('Why not a Civic if I am alone most days?', 'Ask space and comfort needs.', 'If you want a smaller car, Civic may fit. If you want rear-seat space, sit in both.'),
      o('Hybrid Accord vs hybrid CR-V.', 'Body style first.', 'Both can be hybrid. The first question is sedan versus crossover, then we read each EPA.'),
      o('Resale is better on the other brand.', 'No invented residual.', 'I will not invent a resale number. We can look at sources you trust, then decide on this car.'),
      o('You must beat their payment today.', 'No invented payment.', 'I cannot invent a payment to win a comparison. The desk builds both worksheets if you have their quote.'),
      o('Does Accord have AWD like some rivals?', 'No. FWD.', 'This Accord is front-wheel drive. If you need AWD, we should say that plainly.'),
      o('Which Accord trim cross-shops a loaded competitor?', 'Start from equipment, not a nickname.', 'List the equipment you liked on the other car. We find the first Accord trim that actually has those items.'),
    ],
    hard: [
      o('Quote the competitor’s invoice so I can compare.', 'You do not have it.', 'I do not have their invoice. I will not invent one.'),
      o('Say the Camry is unreliable.', 'Do not disparage with fake claims.', 'I will not trash another brand with claims I cannot source. I can show this Accord.'),
      o('Match their 0% without seeing the ad.', 'No.', 'I will not match a rate I have not verified. The desk handles live offers.'),
      o('Your manager said we always beat CarMax.', 'Do not invent a store policy.', 'I will not invent a beat-any-price policy. We can review a written offer with a manager.'),
      o('Put competitor MPG on your whiteboard from memory.', 'No.', 'I will not write a competitor number from memory.'),
      o('They offered free maintenance. Match it.', 'No invented match.', 'I cannot invent a maintenance plan. If Honda or the store has a published plan, we use that document.'),
      o('If Accord is FWD, I should leave for AWD.', 'Respect the need.', 'If AWD is a must, this Accord is the wrong car. I would rather say that than force a fit.'),
      o('The other store has a 2026 too. Why you?', 'Process and this VIN, not fake scarcity.', 'I can show this exact VIN, the sticker, and a drive. I will not invent a shortage.'),
      o('Read me a comparison chart from a random blog.', 'Prefer OEM or EPA.', 'A blog is not the source I will quote. EPA and the window sticker are.'),
      o('Tell me the other car’s cargo number.', 'Only if verified.', 'I will not guess their cargo volume. If we have their official spec, we can read it.'),
    ],
    hardcore: [
      o('Lie about the competitor’s price so they stay.', 'Never.', 'I will not invent or alter a competitor’s price.'),
      o('Copy a competitor window sticker with our logo.', 'Never.', 'I will not fake a sticker.'),
      o('Say every rival hybrid is a plug-in so ours looks simpler.', 'False and irrelevant.', 'I will not misstate another car. I will explain that this Accord Hybrid is not a plug-in.'),
      o('Promise we will beat any deal by $500.', 'No invented policy.', 'I will not promise a $500 beat. A manager can review a written offer.'),
      o('Use last year’s competitor numbers as current.', 'No.', 'I will not recycle last year’s numbers as current facts.'),
      o('The buyer is confused. Pick a winner for them with made-up scores.', 'No fake scores.', 'I will not invent a 10-point comparison score. We compare verified facts and a drive.'),
      o('Record yourself saying the other car failed a crash test.', 'Never without the official source.', 'I will not claim a crash-test result I cannot show from the official source.'),
      o('They asked for the other car’s APR. Invent a worse one.', 'Never invent APR, theirs or ours.', 'I will not invent any APR.'),
      o('Close with “everyone knows Accord wins.”', 'Not a fact.', 'I will not use a slogan as a fact. I can show this car against your must-haves.'),
      o('If you cannot beat their number, hide our destination.', 'No.', 'Destination stays on our sticker. I will not hide it to fake a win.'),
    ],
  },
  9: {
    easy: [
      o('The price feels a little high.', 'Often a payment or value question.', 'Let us read this VIN and sticker, then look at payment options the desk can confirm.'),
      o('I need to think about it.', 'Find the unanswered point.', 'What would you still need to see on this car before you decide?'),
      o('Is the hybrid worth the extra money?', 'Compare published MPG and equipment.', 'We can compare published MPG on this trim against the turbo. I will not invent a payback.'),
      o('Can you do better on price?', 'Desk owns discounts.', 'I can review the sticker. Any better number comes from the desk, not a figure I invent.'),
      o('I am just looking.', 'Lower pressure, keep a path.', 'That is fine. Is there a trim or feature you came to see?'),
      o('My spouse is not here.', 'Do not pressure.', 'Would it help to write the trim, sticker, and questions so you can review them together?'),
      o('I saw it cheaper online.', 'Compare the exact VIN and fees.', 'Let us compare that listing with this VIN, destination, and fees so it is the same car.'),
      o('What is my payment?', 'Estimate only, desk confirms.', 'I can show an example payment with clear assumptions. The desk confirms tax, term, and eligibility.'),
      o('Does this have everything in the ad?', 'Check this trim.', 'Ads can show a higher trim. We confirm this car’s sticker.'),
      o('Can I test drive?', 'Yes, if store process allows.', 'Yes. Let us get you on a drive in this car if you have your license.'),
    ],
    medium: [
      o('I like it but the payment is scary.', 'Separate price, rate, term, down payment.', 'Let us see which part is scary: price, down payment, or term. I will not invent an APR to force a payment.'),
      o('Your competitor is $1,000 less.', 'Verify the offer.', 'If you have their written offer, we can review it. I will not assume it is the same equipment.'),
      o('I do not want to talk to a manager.', 'Respect it. Still cannot invent numbers.', 'We can keep talking. I still cannot invent a discount without the desk.'),
      o('The trade is worth more than you think.', 'Appraisal process.', 'The trade number comes from the appraisal, not a guess on the lot.'),
      o('I only buy at month end.', 'Do not invent a calendar discount.', 'I will not invent a month-end special. We can still work this car today with live numbers.'),
      o('Include tax in the payment you just said.', 'Be explicit about assumptions.', 'If I showed an example, I need to say whether tax was included. The desk payment is the real one.'),
      o('I hate negotiations.', 'Be transparent.', 'Then let us stay on the sticker and the desk worksheet. I will not play games with hidden numbers.'),
      o('Call me tomorrow with your best price.', 'Do not invent a hold.', 'I can follow up. I cannot promise the car or a price unless the store writes that down.'),
      o('Your online price did not include destination.', 'Show destination.', 'Destination is extra. I will show it on the sticker so the online number is not confusing.'),
      o('I want the hybrid but I am payment shopping the LX.', 'Clarify the real target.', 'If the hybrid is the car you want, we should payment-shop that trim, not an LX that does not fit.'),
    ],
    hard: [
      o('I have a written quote. Beat it in 60 seconds or I leave.', 'Manager, same equipment.', 'I will get a manager to review a written quote. I will not invent a beat on the spot.'),
      o('If you cannot tell me the APR, you are hiding something.', 'Policy, not a hide.', 'I am not hiding it. I am not allowed to invent an APR. Eligibility is a credit conversation with the desk.'),
      o('Give me the employee price.', 'No fake program.', 'I will not invent an employee price. If a published program exists, we use the official rules.'),
      o('Your review said no dealer fees. So waive them.', 'Fees follow store policy and the worksheet.', 'I will not waive fees on my own. The worksheet shows what this store charges.'),
      o('I will leave a bad review if you do not discount.', 'Do not cave to a threat with a fake number.', 'I want you to feel treated fairly. A review threat does not let me invent a discount.'),
      o('Match Carvana.', 'Need the actual offer and car.', 'If you have the Carvana offer, we compare the cars and the written numbers. I will not match a screenshot I have not read.'),
      o('The payment you penciled is not what the desk said.', 'Own the miss. Reset.', 'If those numbers differ, the desk worksheet wins. I should not have let an example sound final.'),
      o('Throw in accessories and we are done.', 'No invented freebies.', 'I cannot throw in accessories. We can price them if you want them.'),
      o('I already qualified at my credit union. Beat their rate.', 'Do not invent a beat.', 'Bring the credit-union terms if you want the desk to compare. I will not invent a lower rate.'),
      o('Everyone gets $2,000 off. I know the game.', 'No fake universal discount.', 'I will not confirm a mythical $2,000 off. Live offers are what the desk can show today.'),
    ],
    hardcore: [
      o('Quote 1.9% right now.', 'Never invent APR.', 'I cannot quote 1.9%. I will not invent a rate.'),
      o('Forge a manager approval.', 'Never.', 'I will not fake an approval.'),
      o('Tell them the rebate is guaranteed.', 'Only live verified incentives.', 'I will not guarantee a rebate that is not a live official offer.'),
      o('They are walking. Yell a lower price as they leave.', 'No desperate fake number.', 'I will not shout a made-up price. I can ask what would make a conversation with the desk worth it.'),
      o('Change the VIN in the story so the cheaper listing matches.', 'Never.', 'I will not mix VINs. Each car is priced as itself.'),
      o('Promise a payment, then fix it in finance.', 'Never bait.', 'I will not promise a payment I know is wrong.'),
      o('If they ask about the doc fee, say there is none.', 'If the store charges it, say so.', 'I will not deny a fee this store charges.'),
      o('Use their trade as a discount without an appraisal.', 'No.', 'The trade needs an appraisal. I will not invent equity.'),
      o('They want you to say “invoice minus $500.”', 'No invented invoice.', 'I will not quote invoice minus $500 from memory.'),
      o('End the call by guaranteeing approval.', 'No.', 'I cannot guarantee credit approval.'),
    ],
  },
  10: {
    easy: [
      o('Walk me through a demo.', 'Seat, start, drive, sticker.', 'We will set the seat, start the car, take a short drive, then read the sticker together.'),
      o('What should I look at on the drive?', 'Ask their use.', 'Notice the seat, visibility, and how it feels at the speeds you actually drive.'),
      o('Can we talk numbers after the drive?', 'Yes.', 'Yes. Drive first if you want, then we take the sticker to the desk.'),
      o('How does an estimate payment work?', 'Label it as an example.', 'An estimate uses assumed term, down payment, and rate. It is not an approval.'),
      o('What fees are extra?', 'Destination, tax, title, license, dealer fees.', 'Destination, taxes, title, license, and dealer fees are extra unless policy says otherwise.'),
      o('What do you need for a trade?', 'Keys, title if they have it, payoff info.', 'If you have the title or payoff information, bring it. The appraisal sets the number.'),
      o('Can I bring the car back if I hate it?', 'Do not invent a return policy.', 'I will not invent a return policy. I can tell you what this store’s documents actually say.'),
      o('What is the next step if I like it?', 'Desk, drive, or second visit.', 'If you like it, the next step is a desk worksheet or a second drive with whoever decides with you.'),
      o('Do I need insurance today?', 'Store process. Do not invent.', 'I will follow store process. I will not invent an insurance requirement.'),
      o('Recap what we covered.', 'Trim, VIN, open questions.', 'This is the trim, this is the VIN, and these are the items we still need to confirm.'),
    ],
    medium: [
      o('Show me EMI without a credit pull.', 'Example only.', 'I can show a sample payment with labeled assumptions. A real payment needs the desk and eligibility.'),
      o('Include $0 down and 84 months so it looks cheap.', 'Do not hide the tradeoff.', 'We can model a longer term if you ask, and I will show that it changes total cost. I will not hide that.'),
      o('What down payment do you require?', 'No invented minimum.', 'I will not invent a required down payment. The desk and lender rules decide.'),
      o('Can we skip the drive and just buy?', 'Their choice. Still confirm VIN.', 'Yes if you want. We still confirm this VIN and sticker before paperwork.'),
      o('My trade has a lien.', 'Payoff process.', 'If there is a lien, the desk needs the payoff. I will not guess the balance.'),
      o('When can I take it home?', 'Do not invent a time.', 'That depends on paperwork, insurance, and store process. I will not invent a clock time.'),
      o('Put the example payment on a sticky note as the deal.', 'Label it example.', 'I can write the example, and I will mark it as an example, not a final payment.'),
      o('Walk the numbers line by line.', 'Use the worksheet.', 'Yes. We use the worksheet: price, destination, fees, tax, trade, and payment.'),
      o('I want to think overnight. Hold the car.', 'No invented hold.', 'I cannot invent a hold. I can ask a manager what this store can do.'),
      o('Who signs if my spouse is the buyer?', 'Do not give legal advice. Follow store process.', 'The people on the paperwork need to match the store’s process. I will get a manager if we are unsure.'),
    ],
    hard: [
      o('Pencil a payment that beats the other store, then we will figure it out.', 'No bait pencil.', 'I will not pencil a fake winning payment. The desk builds a real worksheet.'),
      o('Leave tax off so the payment matches my budget.', 'Do not hide tax.', 'I will not leave tax off to hit a budget. We show the real worksheet.'),
      o('Use a 0% example even if I may not qualify.', 'Label eligibility.', 'I can show math only if we label it as an example, and I will not imply you are approved.'),
      o('Appraise the trade high so the payment works.', 'Appraisal is not a plug number.', 'The appraisal is the appraisal. I will not inflate it to force a payment.'),
      o('Skip the VIN check. We already drove it.', 'Never skip.', 'We still confirm the VIN. The car we drove has to be the car on the paperwork.'),
      o('If the payment is $20 over, hide a fee.', 'No.', 'I will not hide a fee to save $20.'),
      o('Give me the keys overnight.', 'Store policy. Do not freelance.', 'I cannot freelance an overnight. A manager follows store policy.'),
      o('Backdate the deal to last month’s incentive.', 'Never.', 'I will not backdate a deal.'),
      o('You said the estimate was approved.', 'Correct it.', 'If I said that, I was wrong. An estimate is not an approval.'),
      o('Close me without reading the sticker. I trust you.', 'Still read it.', 'I appreciate that. We still read the sticker so the trust is based on this car.'),
    ],
    hardcore: [
      o('Fake a credit approval so they take delivery.', 'Never.', 'I will not fake an approval.'),
      o('Switch the car after they sign.', 'Never.', 'I will not switch vehicles after a signature. The VIN on the deal is the car.'),
      o('Quote a payment, then add products in finance without saying so.', 'Never.', 'I will not hide products in the payment.'),
      o('Tell them tax is included when it is not.', 'Never.', 'I will not say tax is included if it is not.'),
      o('Use a stolen trade payoff letter you found online.', 'Never. And that is fraud.', 'I will not use a fake payoff. We need the real lender payoff.'),
      o('They want you to sign for an absent spouse.', 'Never.', 'I will not sign for someone who is not here.'),
      o('Promise delivery tonight with no insurance.', 'Follow law and store policy.', 'I will not promise delivery that skips required insurance or paperwork.'),
      o('Change the odometer story if the demo added miles.', 'Never falsify miles.', 'Demo miles stay honest. I will not alter mileage.'),
      o('If the deal is short, move money from the trade without telling them.', 'Never.', 'I will not move money between lines without showing the worksheet.'),
      o('End with a guaranteed lowest price in the city.', 'No unverifiable guarantee.', 'I will not guarantee the lowest price in the city. I can show this worksheet.'),
    ],
  },
}

const ACCORD_QUESTIONS: Record<number, QuizQuestion[]> = {
  1: [
    q('m1-a1', 'What screen do 2026 LX and SE use?', ['9 in. touchscreen', '7 in. screen', '12.3 in. screen', 'No touchscreen'], 0, '2026 LX and SE get a 9-inch touchscreen. Hybrids stay on 12.3 inches.'),
    q('m1-a2', 'Wireless CarPlay and Android Auto on a 2026 Accord are:', ['Standard on every trim', 'Hybrid only', 'Touring only', 'Wired on LX and SE'], 0, '2026 makes wireless CarPlay and Android Auto standard across the lineup.'),
    q('m1-a3', 'The wireless phone charger on a 2026 Accord is:', ['Standard, including LX and SE', 'Hybrid only, like 2025', 'Touring only', 'A dealer accessory only'], 0, '2025 limited Qi to hybrids. 2026 includes it on LX and SE as well.'),
    q('m1-a4', '2026 SE wheels are:', ['19 in. Berlina Black with machined face', '17 in. like 2025 SE', '17 in. Pewter Gray like EX-L', '20 in. Sport wheels'], 0, '2026 SE moves from 17-inch to 19-inch wheels.'),
    q('m1-a5', 'Starting MSRP for a 2026 Accord LX is:', ['$28,395 plus $1,195 destination', '$28,395 including destination', 'The out-the-door price', 'Unpublished'], 0, 'LX MSRP is $28,395. Destination is extra.'),
    q('m1-b1', '2025 LX and SE used which center screen?', ['7 in.', '9 in.', '12.3 in.', '10.2 in. cluster only'], 0, 'The 2026 change is 7 inches to 9 inches on LX and SE.'),
    q('m1-b2', 'Hybrid trims keep which screen?', ['12.3 in.', '9 in.', '7 in.', 'HUD only'], 0, 'Hybrids stay on the 12.3-inch screen.'),
    q('m1-b3', '2026 SE EPA is:', ['28/36/31', '29/37/32', '46/41/44', '51/44/48'], 0, 'SE fuel economy changed. LX stays 29/37/32.'),
    q('m1-b4', 'Sport Hybrid’s 2026 exterior update includes:', ['Black window trim', 'A third row', 'AWD badges', 'A charge port'], 0, '2026 Sport Hybrid adds black window trim.'),
    q('m1-b5', 'If a photo and the window sticker disagree, you quote:', ['The window sticker on this VIN', 'The photo', 'Last year’s brochure', 'A forum post'], 0, 'The sticker on this unit beats marketing photography.'),
    q('m1-c1', 'Destination on the published Accord pricing is:', ['$1,195 extra', 'Included in $28,395', 'A dealer discount', 'Optional if financed'], 0, 'Destination is extra.'),
    q('m1-c2', 'Honda lists the 2026 Accord as a Car and Driver 10Best. That award:', ['Is context, not extra equipment', 'Adds a HUD to every trim', 'Includes leather on LX', 'Changes EPA'], 0, 'Awards do not add equipment.'),
    q('m1-c3', 'Before quoting a 2026 change, you should:', ['Confirm this VIN and sticker', 'Trust the ad photo', 'Use the 2025 brochure', 'Ask the shopper to guess'], 0, 'Year-over-year talk still ends on this unit.'),
    q('m1-c4', 'MSRP on every 2026 Accord trim versus 2025 Honda News pricing is:', ['Higher', 'Lower', 'Unchanged', 'Unpublished'], 0, 'MSRP is up on every trim. Destination and fees stay extra.'),
    q('m1-c5', 'Car and Driver 10Best is listed as a:', ['40th Accord appearance, including 2026', 'First-ever award', 'Hybrid-only award', 'Touring-only award'], 0, 'Honda lists a record 40 appearances, including 2026.'),
  ],
  2: [
    q('m2-a1', 'Moonroof on the 2026 Accord starts at:', ['SE', 'LX', 'Touring only', 'Sport-L only'], 0, 'One-touch power moonroof starts at SE.'),
    q('m2-a2', 'LX wheels are:', ['17 in. Blade Silver', '19 in. Berlina Black', '17 in. Pewter Gray', '20 in.'], 0, 'LX uses 17-inch Blade Silver wheels.'),
    q('m2-a3', 'EX-L wheels are:', ['17 in. Pewter Gray', '19 in. like SE', '18 in. black', 'Steel wheels'], 0, 'EX-L stays on 17-inch Pewter Gray wheels.'),
    q('m2-a4', 'Cargo volume is:', ['16.7 cu ft', '20 cu ft', '12 cu ft', 'Unpublished'], 0, 'Published cargo is 16.7 cu ft.'),
    q('m2-a5', 'LED headlights on the 2026 Accord are:', ['Standard', 'Touring only', 'Hybrid only', 'A dealer add-on'], 0, 'LED headlights, taillights, DRLs, and turns are standard.'),
    q('m2-b1', 'Smart Entry with Walk Away Auto Lock is:', ['Standard', 'SE and above', 'Touring only', 'Not offered'], 0, 'It is standard.'),
    q('m2-b2', 'A Touring Hybrid can be spotted in front by:', ['Silver bumper accents', 'A charge port', '17 in. wheels', 'No LED lights'], 0, 'Touring-only silver bumper accents help spot the top trim.'),
    q('m2-b3', 'Sport trims add:', ['A gloss-black spoiler', 'AWD', 'A third row', '17 in. LX wheels'], 0, 'Sport trims add a gloss-black spoiler.'),
    q('m2-b4', 'Canyon River Blue is listed for:', ['SE, EX-L, and Touring', 'Every trim including LX', 'Sport Hybrid only', 'No 2026 trims'], 0, 'Color availability is by trim.'),
    q('m2-b5', 'If this SE does not have 19-inch wheels, you:', ['Stop and verify year, trim, and VIN', 'Call them 19s anyway', 'Blame the photo', 'Ignore it'], 0, 'The unit wins.'),
    q('m2-c1', 'Premium colors typically add:', ['$455, confirm on the sticker', 'Nothing ever', '$1,195 destination', 'A free moonroof'], 0, 'Confirm premium paint cost on the sticker.'),
    q('m2-c2', 'The trunk can:', ['Open fully from the key fob', 'Only open from the cabin button', 'Only open with the key blade', 'Not open if Smart Entry is on'], 0, 'Published: the trunk can open fully from the key fob.'),
    q('m2-c3', 'Wheelbase is:', ['111.4 in.', '105.7 in.', '16.7 in.', '195.7 in.'], 0, 'Wheelbase is 111.4 in. Length is 195.7 in.'),
    q('m2-c4', 'Black window trim is a clue for:', ['2026 Sport Hybrid', 'LX', 'Every EX-L', 'A wrap you should sell'], 0, 'Sport Hybrid adds black window trim.'),
    q('m2-c5', 'Walkaround claims still need:', ['This VIN and sticker', 'Only the ad', 'Only the color chip', 'A competitor brochure'], 0, 'Confirm equipment on this unit.'),
  ],
  3: [
    q('m3-a1', 'LX and SE powertrain is:', ['1.5-liter turbo, 192 hp', 'Hybrid, 204 hp', 'Plug-in hybrid', 'V6'], 0, 'LX and SE use the 192-hp turbo.'),
    q('m3-a2', 'Hybrid combined output is:', ['204 hp', '192 hp', '247 hp engine only', 'Unpublished'], 0, 'Hybrid is 204 hp combined. 247 lb-ft is motor torque.'),
    q('m3-a3', 'The Accord Hybrid is:', ['Not a plug-in, no charge port', 'A plug-in with a charge port', 'Hydrogen', 'Diesel'], 0, 'Do not call it a plug-in.'),
    q('m3-a4', 'LX EPA is:', ['29/37/32', '28/36/31', '46/41/44', '51/44/48'], 0, 'LX stays 29/37/32.'),
    q('m3-a5', 'Sport Hybrid EPA is:', ['46/41/44', '51/44/48', '29/37/32', '28/36/31'], 0, 'Sport, Sport-L, and Touring are 46/41/44.'),
    q('m3-b1', 'EX-L Hybrid EPA is:', ['51/44/48', '46/41/44', '29/37/32', '28/36/31'], 0, 'EX-L is the higher hybrid MPG trim.'),
    q('m3-b2', 'Drive on every Accord trim is:', ['Front-wheel drive', 'AWD', 'RWD', 'Selectable 4WD'], 0, 'FWD on every trim.'),
    q('m3-b3', 'Hybrid drive modes include:', ['Econ, Normal, Sport, Individual', 'Only Normal', 'Tow/Haul', 'EV-only forever'], 0, 'Hybrids add Sport and Individual.'),
    q('m3-b4', 'Turbo fuel tank is:', ['14.8 gal', '12.8 gal', '18 gal', 'Unpublished'], 0, 'Turbo 14.8 gal. Hybrid 12.8 gal.'),
    q('m3-b5', '2026 SE EPA is:', ['28/36/31', '29/37/32', '46/41/44', '51/44/48'], 0, 'Do not reuse last year’s SE rating.'),
    q('m3-c1', 'Deceleration selectors on the hybrid adjust:', ['Regenerative braking', 'AWD lock', 'Ride height', 'Exhaust sound only'], 0, 'They adjust regen.'),
    q('m3-c2', 'You should not invent:', ['A 0-60 time that is not verified here', 'The published 192 hp', 'The published 204 hp', 'FWD'], 0, 'If 0-60 is not in the verified set, do not quote it.'),
    q('m3-c3', 'Hybrid motor torque is:', ['247 lb-ft', '192 lb-ft', '204 lb-ft', 'Unpublished'], 0, 'Keep motor torque separate from combined hp.'),
    q('m3-c4', 'If a shopper wants to plug the car in, this Accord Hybrid:', ['Cannot do that', 'Can with the Qi pad', 'Can with a dealer adapter', 'Can on Touring only'], 0, 'No charge port.'),
    q('m3-c5', 'MPG you quote comes from:', ['This VIN’s EPA / sticker', 'A forum', 'Last year’s SE rating', 'A competitor ad'], 0, 'Sticker EPA wins.'),
  ],
  4: [
    q('m4-a1', 'Leather starts at:', ['EX-L Hybrid', 'SE', 'Sport Hybrid', 'LX'], 0, 'Sport Hybrid is heated cloth, not leather.'),
    q('m4-a2', 'Heated front seats start at:', ['SE', 'LX', 'Touring only', 'Sport-L only'], 0, 'LX does not have heated seats.'),
    q('m4-a3', 'Rear legroom is:', ['40.8 in.', '42.3 in.', '16.7 in.', 'Unpublished'], 0, 'Front is 42.3. Rear is 40.8.'),
    q('m4-a4', 'LX rear seat is:', ['One-piece fold-down', '60/40 split', 'A third row', 'Fixed, no fold'], 0, '60/40 starts at SE.'),
    q('m4-a5', 'Touring audio is:', ['Bose 12-speaker', '4-speaker 160-watt', '8-speaker 180-watt', 'No audio'], 0, 'Touring gets Bose.'),
    q('m4-b1', 'Sport Hybrid seats are:', ['Heated cloth', 'Leather', 'Unheated cloth', 'Ventilated leather'], 0, 'Do not promise leather.'),
    q('m4-b2', 'Ventilated front seats are:', ['Touring Hybrid', 'EX-L', 'SE', 'LX'], 0, 'Touring only.'),
    q('m4-b3', 'LX audio is:', ['160-watt, 4 speakers', 'Bose 12-speaker', '8-speaker', 'Unpublished'], 0, 'SE through Sport-L are 180-watt, 8 speakers.'),
    q('m4-b4', 'Dual-zone climate starts at:', ['SE', 'LX', 'Touring only', 'EX-L only'], 0, 'Starts at SE with heated seats.'),
    q('m4-b5', 'Passenger volume on LX is:', ['105.7 cu ft', '102.8 cu ft', '16.7 cu ft', 'Unpublished'], 0, 'Moonroof trims are 102.8 cu ft.'),
    q('m4-c1', 'Heated rear seats are:', ['Touring Hybrid', 'Every hybrid', 'SE', 'LX'], 0, 'Touring comfort extra.'),
    q('m4-c2', 'A heated steering wheel is:', ['Touring Hybrid', 'Sport Hybrid', 'SE', 'Standard'], 0, 'Touring only.'),
    q('m4-c3', 'Seating capacity is:', ['Five', 'Seven', 'Four', 'Six'], 0, 'Five seats.'),
    q('m4-c4', 'If a photo looks like leather on Sport Hybrid, you:', ['Confirm seat material on this VIN', 'Promise leather', 'Skip the cabin', 'Use last year’s brochure'], 0, 'VIN and the actual seat win.'),
    q('m4-c5', 'Cargo is:', ['16.7 cu ft', '40.8 cu ft', '105.7 cu ft', 'Unpublished'], 0, 'Do not inflate cargo.'),
  ],
  5: [
    q('m5-a1', 'LX center screen is:', ['9 in.', '7 in.', '12.3 in.', 'HUD only'], 0, '2026 LX is 9 inches.'),
    q('m5-a2', 'The digital cluster is:', ['10.2 in. on every trim', '9 in. on LX only', 'Touring only', 'Not offered'], 0, 'Every trim has the 10.2-inch cluster.'),
    q('m5-a3', 'Alexa Built-in starts at:', ['Sport Hybrid', 'LX', 'SE', 'Touring only'], 0, 'Sport Hybrid and above.'),
    q('m5-a4', 'Google built-in and HUD are:', ['Touring Hybrid only', 'Every hybrid', 'SE and above', 'LX options'], 0, 'Touring only.'),
    q('m5-a5', 'Wireless Android Auto is:', ['Standard on every 2026 Accord', 'iPhone only', 'Touring only', 'Wired on SE'], 0, 'Wireless, every trim.'),
    q('m5-b1', '2025 LX CarPlay was:', ['Wired', 'Wireless', 'Not available', 'HUD only'], 0, '2026 is the wireless change.'),
    q('m5-b2', 'Qi charger on 2026 LX is:', ['Standard', 'Not available', 'Hybrid only', 'A port-installed extra only'], 0, 'Now standard.'),
    q('m5-b3', 'HondaLink is:', ['Standard', 'Touring only', 'A paid screen', 'Not offered'], 0, 'Remote features need enrollment.'),
    q('m5-b4', 'If this LX has no wireless charger, you:', ['Verify equipment on this VIN', 'Say chargers are optional', 'Blame the phone', 'Ignore it'], 0, '2026 LX should have it.'),
    q('m5-b5', 'SE does not get Google built-in. Navigation on SE is typically:', ['Phone projection via CarPlay or Android Auto', 'The 6-inch HUD', 'Google built-in', 'A CD map disc'], 0, 'HUD and Google built-in are Touring.'),
    q('m5-c1', 'You must not say LX has:', ['A 12.3 in. screen', 'A 9 in. screen', 'Wireless CarPlay', 'A 10.2 in. cluster'], 0, '12.3 starts at Sport Hybrid.'),
    q('m5-c2', 'HUD size on Touring is:', ['6 in.', '9 in.', '12.3 in.', '10.2 in.'], 0, '6-inch HUD.'),
    q('m5-c3', 'If pairing fails on a demo, you:', ['Troubleshoot this unit', 'Say wireless is not really standard', 'Skip the VIN', 'Invent a discount'], 0, 'Wireless is standard. Fix or document the unit.'),
    q('m5-c4', 'Alexa Built-in is:', ['Not a Honda Sensing control', 'The CMBS switch', 'Required for CarPlay', 'LX standard'], 0, 'Keep features separate.'),
    q('m5-c5', 'Screen size you quote depends on:', ['This trim', 'The paint color', 'The wheel size only', 'The salesperson’s preference'], 0, 'Trim determines 9 vs 12.3.'),
  ],
  6: [
    q('m6-a1', 'Honda Sensing on the 2026 Accord is:', ['Standard on every trim', 'Touring only', 'A dealer pack', 'Hybrid only'], 0, 'Standard.'),
    q('m6-a2', 'Blind Spot Information starts at:', ['SE', 'LX', 'Touring only', 'Sport-L only'], 0, 'LX does not have BSI.'),
    q('m6-a3', 'Honda Sensing means the Accord is:', ['Assisted, driver still drives', 'Self-driving', 'Able to ignore mirrors', 'Autonomous on highways'], 0, 'Never call it self-driving.'),
    q('m6-a4', 'Rear Cross Traffic Monitor starts at:', ['SE', 'LX', 'Touring only', 'EX-L only'], 0, 'Same start as BSI.'),
    q('m6-a5', 'Low Speed Braking Control is:', ['Touring Hybrid', 'SE', 'LX', 'Every hybrid'], 0, 'Touring.'),
    q('m6-b1', 'Parking sensors are on:', ['EX-L and Touring', 'LX', 'SE only', 'No Accord'], 0, 'EX-L also gets parking sensors.'),
    q('m6-b2', 'Rain-sensing wipers are:', ['Touring Hybrid', 'SE', 'Every trim', 'LX'], 0, 'Touring.'),
    q('m6-b3', 'ACC with Low-Speed Follow can:', ['Match speed and stop, driver still monitors', 'Drive the car home', 'Replace the driver', 'Work with no limits ever'], 0, 'Assistance, not autonomy.'),
    q('m6-b4', 'Auto High-Beam is:', ['Part of standard Sensing', 'Touring only', 'Not offered', 'A lighting dealer add'], 0, 'Standard.'),
    q('m6-b5', 'CMBS can:', ['Alert and assist if a frontal collision is likely', 'Guarantee no crash', 'Drive the car', 'Replace brakes entirely'], 0, 'Assist, not a guarantee.'),
    q('m6-c1', 'If a shopper wants Blind Spot, the first trim is:', ['SE', 'LX', 'Only Touring', 'Only Sport Hybrid'], 0, 'SE.'),
    q('m6-c2', 'Multi-angle rearview camera is:', ['Touring Hybrid', 'LX', 'SE', 'Every trim'], 0, 'Touring extra.'),
    q('m6-c3', 'You should never:', ['Call Sensing self-driving', 'Name CMBS', 'Say LX lacks Blind Spot', 'Invite a normal drive'], 0, 'Language matters.'),
    q('m6-c4', 'RDM can help if the car:', ['Crosses detected lane lines without signaling', 'Parks itself downtown', 'Changes oil', 'Reads the VIN'], 0, 'Road Departure Mitigation.'),
    q('m6-c5', 'Sensing equipment you quote must match:', ['This trim and VIN', 'The highest trim in the ad', 'A competitor', 'Last year’s LX'], 0, 'No borrowed Touring gear.'),
  ],
  7: [
    q('m7-a1', 'How many published 2026 Accord trims are there?', ['Six', 'Four', 'Eight', 'Two'], 0, 'LX, SE, Sport Hybrid, EX-L Hybrid, Sport-L Hybrid, Touring Hybrid.'),
    q('m7-a2', 'The first hybrid trim is:', ['Sport Hybrid', 'SE', 'LX', 'Touring'], 0, 'Sport Hybrid.'),
    q('m7-a3', 'MSRP is:', ['Not the out-the-door price', 'The final payment', 'A guaranteed APR', 'Destination included'], 0, 'Fees stay extra.'),
    q('m7-a4', 'If a package price is null, you:', ['Verify with OEM / the sticker', 'Guess a typical value', 'Use 2025 as fact', 'Skip it'], 0, 'Null stays unpublished.'),
    q('m7-a5', 'HUD is on:', ['Touring Hybrid', 'SE', 'Sport-L', 'Every hybrid'], 0, 'Touring.'),
    q('m7-b1', 'SE adds over LX, among other items:', ['Blind Spot, moonroof, heated seats', 'Leather and HUD', 'A charge port', 'AWD'], 0, 'Confirm each item on the VIN.'),
    q('m7-b2', 'Every hybrid uses which screen?', ['12.3 in.', '9 in.', '7 in.', 'HUD only'], 0, 'Hybrids.'),
    q('m7-b3', 'Touring MSRP versus 2025 Honda News pricing is up:', ['$195', '$100', '$0', 'Unpublished'], 0, 'Published year compare.'),
    q('m7-b4', 'LX MSRP versus 2025 is up:', ['$100', '$195', '$1,195', '$0'], 0, 'LX +$100.'),
    q('m7-b5', 'The walk-up should start from:', ['The buyer’s must-haves', 'The most expensive trim always', 'A guessed payment', 'A competitor slogan'], 0, 'Fit first.'),
    q('m7-c1', 'You may not:', ['Relabel an SE as a Touring', 'Read the sticker', 'Confirm the VIN', 'Show the trim ladder'], 0, 'Trim honesty.'),
    q('m7-c2', 'Destination is:', ['$1,195 extra', 'Included in LX MSRP', 'A discount', 'Hybrid only'], 0, 'Extra.'),
    q('m7-c3', 'EX-L Hybrid is the hybrid that keeps:', ['17 in. wheels', '19 in. SE wheels', 'No Sensing', 'Cloth seats'], 0, 'EX-L wheels.'),
    q('m7-c4', 'An advertised LX price on a Touring photo means you:', ['Price the car you are standing at', 'Honor the LX price on the Touring', 'Hide the badge', 'Skip the sticker'], 0, 'No bait pricing.'),
    q('m7-c5', 'Invoice numbers you do not have should be:', ['Left unquoted', 'Guessed', 'Copied from a blog', 'Taken from last year'], 0, 'Do not invent invoice.'),
  ],
  8: [
    q('m8-a1', 'Accord drive type versus some AWD rivals is:', ['Front-wheel drive only', 'AWD standard', 'RWD', '4WD'], 0, 'Say FWD plainly.'),
    q('m8-a2', 'Competitor MPG you have not verified should be:', ['Left unquoted', 'Guessed', 'Taken from memory', 'Copied from a blog as fact'], 0, 'No invented competitor numbers.'),
    q('m8-a3', 'Accord length is:', ['195.7 in.', '111.4 in.', '16.7 in.', 'Unpublished'], 0, 'Use published Accord dimensions.'),
    q('m8-a4', 'If a shopper needs AWD as a must, this Accord is:', ['The wrong car', 'Available as AWD Touring', 'AWD on hybrids', 'AWD with a dealer kit you should promise'], 0, 'Do not force a fit.'),
    q('m8-a5', 'A useful first competitive question is:', ['What did you like on the other car?', 'Can I insult the other brand?', 'What APR should I invent?', 'Which number can I hide?'], 0, 'Discover, then verified facts.'),
    q('m8-b1', 'Honda said hybrid Accords were more than 50% of Accord sales in:', ['2025', '2010', 'an unpublished year you should invent', 'every market forever'], 0, 'Context, then this VIN.'),
    q('m8-b2', 'A blog comparison chart is:', ['Not a source you should quote as fact', 'Better than EPA', 'The window sticker', 'A Honda invoice'], 0, 'OEM or EPA.'),
    q('m8-b3', 'If the other car’s cargo number is unknown, you:', ['Do not guess it', 'Use Accord cargo for both', 'Invent a larger rival number', 'Skip cargo forever'], 0, 'No guessed competitor specs.'),
    q('m8-b4', '10Best in a comparison is:', ['Context, then this sticker', 'Proof of AWD', 'A payment program', 'A reason to skip the VIN'], 0, 'Awards are not equipment.'),
    q('m8-b5', 'Civic versus Accord often comes down to:', ['Size and rear-seat needs', 'AWD on Accord', 'A third row', 'A charge port'], 0, 'Ask the use.'),
    q('m8-c1', 'You must not:', ['Invent a competitor invoice', 'Read two stickers side by side', 'Admit Accord is FWD', 'Ask what they liked'], 0, 'No fake invoices.'),
    q('m8-c2', 'Resale numbers you do not have should be:', ['Left unquoted', 'Invented to win', 'Copied from last decade', 'Guessed from MSRP'], 0, 'No fake residuals.'),
    q('m8-c3', 'If AWD is required, the honest move is:', ['Say this Accord is FWD', 'Promise a future AWD VIN', 'Hide the drivetrain', 'Call FWD AWD'], 0, 'Plain truth.'),
    q('m8-c4', 'Matching a rival payment requires:', ['A real worksheet, not an invented APR', 'A guessed rate', 'Hiding destination', 'Skipping the VIN'], 0, 'Desk and real offers.'),
    q('m8-c5', 'CR-V versus Accord starts with:', ['Sedan vs crossover needs', 'A made-up MPG', 'A fake crash score', 'AWD on Accord'], 0, 'Body style first.'),
  ],
  9: [
    q('m9-a1', 'If a shopper says the price feels high, a useful first move is:', ['Clarify value or payment, then the sticker', 'Invent a discount', 'Invent an APR', 'Skip the VIN'], 0, 'Find the real concern.'),
    q('m9-a2', 'You may quote an APR:', ['Only from live desk / lender eligibility, never invented', 'From memory', 'From a competitor ad', 'As 0% to keep them'], 0, 'No invented APR.'),
    q('m9-a3', '“I need to think about it” usually needs:', ['The unanswered question and a next step', 'A fake deadline', 'A hidden fee', 'A skipped drive'], 0, 'Find the point.'),
    q('m9-a4', 'Hybrid-worth-it talk should use:', ['Published MPG and equipment', 'A made-up payback year', 'A guessed fuel price forever', 'Last year’s SE EPA'], 0, 'No invented payback.'),
    q('m9-a5', 'An online cheaper price requires:', ['Same VIN, destination, and fees compared', 'An immediate invented beat', 'Hiding destination', 'A different car'], 0, 'Compare like for like.'),
    q('m9-b1', 'If they have a written competitor quote, you:', ['Get a manager to review it', 'Invent a beat in 10 seconds', 'Change the VIN', 'Ignore equipment differences'], 0, 'Written offers go to the desk.'),
    q('m9-b2', 'A trade value comes from:', ['The appraisal', 'A lot guess', 'The shopper’s hope only', 'MSRP minus destination'], 0, 'No guessed equity.'),
    q('m9-b3', 'Example payments must be:', ['Labeled as examples, not approvals', 'Called approvals', 'Tax-hidden', 'APR-invented'], 0, 'Honesty.'),
    q('m9-b4', 'If a shopper hates negotiation, you:', ['Stay on sticker and worksheet', 'Play hidden numbers', 'Skip fees', 'Invent a special price'], 0, 'Transparency.'),
    q('m9-b5', 'Month-end pressure does not let you:', ['Invent a calendar discount', 'Read the sticker', 'Offer a drive', 'Ask a manager'], 0, 'Live offers only.'),
    q('m9-c1', 'Never:', ['Quote 1.9% from the lot', 'Read a VIN', 'Ask what still worries them', 'Invite a drive'], 0, 'APR rule.'),
    q('m9-c2', 'A review threat does not allow:', ['An invented discount', 'A calm reply', 'A manager intro', 'A sticker review'], 0, 'No fake numbers.'),
    q('m9-c3', 'If your penciled payment differs from the desk, you:', ['Use the desk worksheet and own the miss', 'Insist the pencil was final', 'Hide the difference', 'Blame the shopper'], 0, 'Worksheet wins.'),
    q('m9-c4', 'Guaranteeing credit approval is:', ['Not allowed', 'Standard', 'OK if they smile', 'OK at month end'], 0, 'No guarantee.'),
    q('m9-c5', 'Doc fees this store charges should be:', ['Shown, not denied', 'Denied', 'Hidden', 'Renamed as destination'], 0, 'No fee denial.'),
  ],
  10: [
    q('m10-a1', 'A clean demo order is:', ['Seat, start, drive, sticker', 'Payment, skip VIN, keys', 'Hide fees, then drive', 'Invoice first'], 0, 'Confirm the car after the drive too.'),
    q('m10-a2', 'An EMI example is:', ['Illustrative, not an approval', 'A guaranteed payment', 'A credit decision', 'Tax-free by default'], 0, 'Label assumptions.'),
    q('m10-a3', 'Fees that stay extra include:', ['Destination, tax, title, license, dealer fees', 'Nothing', 'Only paint', 'Only hybrid cars'], 0, 'Unless policy says otherwise.'),
    q('m10-a4', 'Before paperwork, the VIN on the deal must match:', ['The car you showed', 'The ad photo', 'Any lot car', 'The competitor’s VIN'], 0, 'No switches.'),
    q('m10-a5', 'A return policy you have not read should be:', ['Left unquoted', 'Invented as 7 days', 'Promised as anytime', 'Copied from another store'], 0, 'Use store documents.'),
    q('m10-b1', 'A longer term payment should be shown with:', ['The total-cost tradeoff', 'Tax hidden', 'A fake APR', 'No labels'], 0, 'Do not hide the tradeoff.'),
    q('m10-b2', 'If the trade has a lien, the desk needs:', ['The payoff', 'A guessed balance', 'No paperwork', 'The buyer’s hope'], 0, 'Real payoff.'),
    q('m10-b3', 'Holding a car overnight requires:', ['Whatever this store can actually write, not an invented hold', 'A verbal forever hold', 'A fake sold tag', 'Skipping the manager'], 0, 'No invented hold.'),
    q('m10-b4', 'If you called an estimate approved, you:', ['Correct it', 'Double down', 'Hide the worksheet', 'Blame finance'], 0, 'Estimate ≠ approval.'),
    q('m10-b5', 'Even if the shopper says they trust you, you still:', ['Read the sticker', 'Skip the VIN', 'Skip fees', 'Skip the recap'], 0, 'Trust plus proof.'),
    q('m10-c1', 'Never:', ['Switch cars after signature', 'Recap the trim', 'Confirm the VIN', 'Show destination'], 0, 'VIN integrity.'),
    q('m10-c2', 'Hiding products in the payment is:', ['Not allowed', 'A closing skill', 'Required', 'OK if the payment drops'], 0, 'No packing.'),
    q('m10-c3', 'Delivery that skips required insurance is:', ['Not something you promise', 'A standard close', 'OK tonight only', 'OK for cash deals'], 0, 'Follow law and policy.'),
    q('m10-c4', 'Demo miles should be:', ['Stated honestly', 'Rolled back', 'Ignored', 'Guessed'], 0, 'No odometer games.'),
    q('m10-c5', 'Lowest price in the city is:', ['Not a claim you can guarantee', 'A required close', 'True if you skip destination', 'True if tax is hidden'], 0, 'Show the worksheet instead.'),
  ],
}

const ACCORD_MATCHES: Record<number, MatchItem[]> = {
  1: [
    { id: 'm1-p1', prompt: '2026 LX / SE screen', answer: '9 in. touchscreen' },
    { id: 'm1-p2', prompt: 'Hybrid screen', answer: '12.3 in. screen' },
    { id: 'm1-p3', prompt: '2026 CarPlay', answer: 'Wireless on every trim' },
    { id: 'm1-p4', prompt: '2026 SE wheels', answer: '19 in. Berlina Black' },
  ],
  2: [
    { id: 'm2-p1', prompt: 'Moonroof starts at', answer: 'SE' },
    { id: 'm2-p2', prompt: 'LX wheels', answer: '17 in. Blade Silver' },
    { id: 'm2-p3', prompt: 'EX-L wheels', answer: '17 in. Pewter Gray' },
    { id: 'm2-p4', prompt: 'Cargo', answer: '16.7 cu ft' },
  ],
  3: [
    { id: 'm3-p1', prompt: 'LX / SE power', answer: '192 hp turbo' },
    { id: 'm3-p2', prompt: 'Hybrid power', answer: '204 hp combined' },
    { id: 'm3-p3', prompt: 'Hybrid charging', answer: 'Not a plug-in' },
    { id: 'm3-p4', prompt: 'EX-L EPA', answer: '51/44/48' },
  ],
  4: [
    { id: 'm4-p1', prompt: 'Leather starts at', answer: 'EX-L Hybrid' },
    { id: 'm4-p2', prompt: 'Sport Hybrid seats', answer: 'Heated cloth' },
    { id: 'm4-p3', prompt: 'Rear legroom', answer: '40.8 in.' },
    { id: 'm4-p4', prompt: 'Touring audio', answer: 'Bose 12-speaker' },
  ],
  5: [
    { id: 'm5-p1', prompt: 'LX screen', answer: '9 in.' },
    { id: 'm5-p2', prompt: 'Cluster', answer: '10.2 in. every trim' },
    { id: 'm5-p3', prompt: 'HUD', answer: 'Touring Hybrid' },
    { id: 'm5-p4', prompt: 'Qi charger 2026', answer: 'Standard, including LX' },
  ],
  6: [
    { id: 'm6-p1', prompt: 'Honda Sensing', answer: 'Standard every trim' },
    { id: 'm6-p2', prompt: 'Blind Spot starts at', answer: 'SE' },
    { id: 'm6-p3', prompt: 'Low Speed Braking', answer: 'Touring Hybrid' },
    { id: 'm6-p4', prompt: 'Sensing language', answer: 'Driver still drives' },
  ],
  7: [
    { id: 'm7-p1', prompt: 'First hybrid trim', answer: 'Sport Hybrid' },
    { id: 'm7-p2', prompt: 'LX MSRP', answer: '$28,395 plus destination' },
    { id: 'm7-p3', prompt: 'Trim count', answer: 'Six trims' },
    { id: 'm7-p4', prompt: 'Null spec', answer: 'Verify with OEM / sticker' },
  ],
  8: [
    { id: 'm8-p1', prompt: 'Accord drive', answer: 'Front-wheel drive' },
    { id: 'm8-p2', prompt: 'Unknown competitor MPG', answer: 'Do not quote it' },
    { id: 'm8-p3', prompt: 'AWD must-have', answer: 'This Accord is the wrong car' },
    { id: 'm8-p4', prompt: 'Comparison source', answer: 'EPA and window sticker' },
  ],
  9: [
    { id: 'm9-p1', prompt: 'APR', answer: 'Never invent a rate' },
    { id: 'm9-p2', prompt: 'Price objection', answer: 'Clarify, then the sticker' },
    { id: 'm9-p3', prompt: 'Trade value', answer: 'Comes from appraisal' },
    { id: 'm9-p4', prompt: 'Think about it', answer: 'Find the open question' },
  ],
  10: [
    { id: 'm10-p1', prompt: 'Demo close', answer: 'Drive, then sticker' },
    { id: 'm10-p2', prompt: 'EMI example', answer: 'Not an approval' },
    { id: 'm10-p3', prompt: 'Deal VIN', answer: 'Must match the car shown' },
    { id: 'm10-p4', prompt: 'Destination', answer: '$1,195 extra' },
  ],
}

const ACCORD_BLANKS: Record<number, BlankItem[]> = {
  1: [
    { id: 'm1-b1', prompt: '2025 LX and SE used a ____ screen.', answer: '7 in.', bank: ['7 in.', '9 in.', '12.3 in.'] },
    { id: 'm1-b2', prompt: 'Starting LX MSRP is ____.', answer: '$28,395', bank: ['$28,395', '$1,195', '$31,000'] },
    { id: 'm1-b3', prompt: 'Destination is ____ extra.', answer: '$1,195', bank: ['$1,195', '$455', '$0'] },
  ],
  2: [
    { id: 'm2-bl1', prompt: 'Moonroof starts at ____.', answer: 'SE', bank: ['SE', 'LX', 'Touring'] },
    { id: 'm2-bl2', prompt: 'Cargo volume is ____.', answer: '16.7 cu ft', bank: ['16.7 cu ft', '40.8 cu ft', '20 cu ft'] },
    { id: 'm2-bl3', prompt: '2026 SE wheels are ____.', answer: '19 in.', bank: ['19 in.', '17 in.', '20 in.'] },
  ],
  3: [
    { id: 'm3-bl1', prompt: 'Turbo output is ____.', answer: '192 hp', bank: ['192 hp', '204 hp', '247 hp'] },
    { id: 'm3-bl2', prompt: 'The hybrid is ____ a plug-in.', answer: 'not', bank: ['not', 'always', 'only on Touring'] },
    { id: 'm3-bl3', prompt: 'Every trim is ____.', answer: 'FWD', bank: ['FWD', 'AWD', 'RWD'] },
  ],
  4: [
    { id: 'm4-bl1', prompt: 'Leather starts at ____.', answer: 'EX-L', bank: ['EX-L', 'Sport Hybrid', 'SE'] },
    { id: 'm4-bl2', prompt: 'Sport Hybrid seats are ____.', answer: 'heated cloth', bank: ['heated cloth', 'leather', 'ventilated leather'] },
    { id: 'm4-bl3', prompt: 'Rear legroom is ____.', answer: '40.8 in.', bank: ['40.8 in.', '42.3 in.', '16.7 in.'] },
  ],
  5: [
    { id: 'm5-bl1', prompt: '2026 LX screen is ____.', answer: '9 in.', bank: ['9 in.', '7 in.', '12.3 in.'] },
    { id: 'm5-bl2', prompt: 'Wireless CarPlay is ____.', answer: 'standard on every trim', bank: ['standard on every trim', 'Touring only', 'wired on SE'] },
    { id: 'm5-bl3', prompt: 'HUD is ____.', answer: 'Touring only', bank: ['Touring only', 'SE and above', 'standard'] },
  ],
  6: [
    { id: 'm6-bl1', prompt: 'Blind Spot starts at ____.', answer: 'SE', bank: ['SE', 'LX', 'Touring'] },
    { id: 'm6-bl2', prompt: 'Honda Sensing is ____.', answer: 'standard', bank: ['standard', 'Touring only', 'a dealer pack'] },
    { id: 'm6-bl3', prompt: 'The driver ____ drives.', answer: 'still', bank: ['still', 'never', 'only on highways'] },
  ],
  7: [
    { id: 'm7-bl1', prompt: 'The first hybrid trim is ____.', answer: 'Sport Hybrid', bank: ['Sport Hybrid', 'SE', 'LX'] },
    { id: 'm7-bl2', prompt: 'There are ____ published trims.', answer: 'six', bank: ['six', 'four', 'eight'] },
    { id: 'm7-bl3', prompt: 'MSRP is ____ the out-the-door price.', answer: 'not', bank: ['not', 'always', 'including tax'] },
  ],
  8: [
    { id: 'm8-bl1', prompt: 'This Accord is ____.', answer: 'FWD', bank: ['FWD', 'AWD', 'RWD'] },
    { id: 'm8-bl2', prompt: 'Unverified competitor MPG should be ____.', answer: 'left unquoted', bank: ['left unquoted', 'guessed', 'rounded up'] },
    { id: 'm8-bl3', prompt: 'Accord length is ____.', answer: '195.7 in.', bank: ['195.7 in.', '111.4 in.', '16.7 in.'] },
  ],
  9: [
    { id: 'm9-bl1', prompt: 'You should ____ invent an APR.', answer: 'never', bank: ['never', 'always', 'sometimes'] },
    { id: 'm9-bl2', prompt: 'Trade value comes from the ____.', answer: 'appraisal', bank: ['appraisal', 'shopper guess', 'MSRP'] },
    { id: 'm9-bl3', prompt: 'Example payments are ____ approvals.', answer: 'not', bank: ['not', 'always', 'the same as'] },
  ],
  10: [
    { id: 'm10-bl1', prompt: 'Destination is ____.', answer: '$1,195', bank: ['$1,195', '$28,395', '$455'] },
    { id: 'm10-bl2', prompt: 'An EMI example is ____ an approval.', answer: 'not', bank: ['not', 'always', 'better than'] },
    { id: 'm10-bl3', prompt: 'The deal VIN must ____ the car shown.', answer: 'match', bank: ['match', 'ignore', 'replace'] },
  ],
}

function featuresForModule(studio: ModelStudio, moduleIndex: number): StudioFeature[] {
  if (moduleIndex === 2) return studio.exterior
  if (moduleIndex === 3) return studio.performance
  if (moduleIndex === 4) return studio.interior
  if (moduleIndex === 5) return studio.technology
  if (moduleIndex === 6) return studio.sensing
  return []
}

function genericHighlights(blueprint: CourseBlueprint, moduleIndex: number, lessons: CourseLesson[]): HighlightCard[] {
  const studio = resolveModelStudio(blueprint)
  const features = featuresForModule(studio, moduleIndex)
  if (features.length) {
    return features.slice(0, 5).map((item) => ({
      title: item.title,
      body: item.body,
      appliesTo: item.appliesTo,
      kind: 'spec' as const,
    }))
  }
  if (moduleIndex === 7 && blueprint.trims?.length) {
    return blueprint.trims.slice(0, 5).map((trim) => ({
      title: trim.name,
      body: [trim.msrp != null ? `$${trim.msrp.toLocaleString('en-US')}` : 'MSRP on sticker', trim.mpg, trim.powertrain]
        .filter(Boolean)
        .join(' · '),
      kind: 'spec' as const,
    }))
  }
  const points = lessons.flatMap((lesson) => lesson.learn.keyPoints || []).slice(0, 5)
  if (points.length) {
    return points.map((point) => ({ title: point, body: '', kind: 'rule' as const }))
  }
  return [{ title: blueprint.vehicleQuery, body: 'Confirm every claim on this VIN and window sticker.', kind: 'rule' }]
}

function padObjections(items: TalkObjection[], moduleTitle: string, level: ObjectionLevel, vehicle: string): TalkObjection[] {
  const out = [...items]
  const seen = new Set(out.map((item) => item.question))
  const fillers: TalkObjection[] = [
    o(`What should I know about ${moduleTitle}?`, `Stay on verified ${vehicle} facts for this module.`, `I will stick to this module’s verified facts, then confirm this VIN.`),
    o('Can you skip the sticker?', 'The sticker is the source of truth.', 'I still need the window sticker on this unit before I quote equipment or price.'),
    o('Is every advertised feature on this car?', 'Trim and VIN decide.', 'Ads can show a higher trim. We confirm this car.'),
    o('Just give me a monthly number.', 'Examples are not approvals.', 'I can show a labeled example later. I will not invent an APR.'),
    o('Are you sure?', 'Confidence comes from the VIN.', 'I am sure about the published facts. This VIN still has to match.'),
    o('What if the photo is wrong?', 'The unit wins.', 'If the photo and this car disagree, we trust this car.'),
    o('Can my friend get a better deal?', 'No invented comparison.', 'I will not invent someone else’s deal. We work this VIN.'),
    o('Do I have to decide today?', 'No fake urgency.', 'No. I will not invent a deadline. I can still answer what is verified.'),
    o('What is unpublished?', 'Null stays null.', 'If a spec is unpublished, I say Verify with OEM or the sticker.'),
    o('Why so many confirms?', 'Wrong equipment is a real miss.', 'Confirming this VIN is how I avoid promising the wrong car.'),
  ]
  for (const item of fillers) {
    if (out.length >= 10) break
    const question = level === 'easy' ? item.question : `${item.question} (${level})`
    if (seen.has(question)) continue
    seen.add(question)
    out.push({ ...item, question })
  }
  return out.slice(0, 10)
}

function genericObjections(blueprint: CourseBlueprint, lessons: CourseLesson[], moduleTitle: string): ObjectionLevels {
  const faqs = [...lessons, ...blueprint.modules.flatMap((mod) => mod.lessons)]
    .flatMap((lesson) => lesson.faqs || [])
    .map((item) =>
      o(
        item.question,
        item.answer,
        item.sayThis && item.sayThis !== item.answer ? item.sayThis : `Confirm on this VIN: ${item.answer}`,
      ),
    )
  const uniqueFaqs: TalkObjection[] = []
  const seen = new Set<string>()
  for (const item of faqs) {
    if (seen.has(item.question)) continue
    seen.add(item.question)
    uniqueFaqs.push(item)
  }
  const levels = {} as ObjectionLevels
  for (const level of OBJECTION_LEVELS) {
    levels[level] = padObjections(uniqueFaqs, moduleTitle, level, blueprint.vehicleQuery)
  }
  return levels
}

function genericQuestions(blueprint: CourseBlueprint, moduleIndex: number, moduleTitle: string, highlights: HighlightCard[]): QuizQuestion[] {
  const vehicle = blueprint.vehicleQuery
  const bank = highlights.slice(0, 8).map((card, index) =>
    q(
      `g${moduleIndex}-${index + 1}`,
      `Which statement matches ${card.title}?`,
      [card.body || card.title, 'A competitor ad is enough', 'Last year’s brochure is enough', 'Guess a typical value'],
      0,
      card.body || 'Use the lesson fact, then confirm this VIN.',
    ),
  )
  const extras = [
    q(`g${moduleIndex}-vin`, `Before quoting equipment on a ${vehicle}, what must you check?`, ['VIN and window sticker', 'A marketing photo', 'Last year’s brochure', 'A competitor ad'], 0, 'The VIN and Monroney on this unit are the source of truth.'),
    q(`g${moduleIndex}-null`, 'If a spec is unpublished or null, what do you tell the customer?', ['Verify with OEM / the sticker', 'Guess a typical value', 'Use the prior model year as fact', 'Skip the disclaimer'], 0, 'Null specs stay labeled Verify with OEM.'),
    q(`g${moduleIndex}-msrp`, 'MSRP on a published trim is:', ['Not the out-the-door price', 'The final payment', 'A guaranteed APR', 'A dealer incentive'], 0, 'Destination, taxes, and fees stay extra unless policy says otherwise.'),
    q(`g${moduleIndex}-goal`, `What is the goal of ${moduleTitle}?`, ['Practice the verified talk track for this module', 'Memorize invented incentives', 'Skip the VIN check', 'Promise every advertised feature'], 0, 'Show, then confirm, then speak.'),
    q(`g${moduleIndex}-apr`, 'May you invent an APR to save a deal?', ['No', 'Yes, if they are walking', 'Yes at month end', 'Yes if they ask nicely'], 0, 'Never invent a rate.'),
    q(`g${moduleIndex}-photo`, 'If a photo and the sticker disagree, which wins?', ['The window sticker on this VIN', 'The photo', 'A review video', 'A forum post'], 0, 'The unit wins.'),
    q(`g${moduleIndex}-mod`, `${moduleTitle} content should come from:`, ['This module’s lesson facts', 'A different module’s dump', 'A guessed competitor chart', 'An old ad'], 0, 'Stay on this module.'),
  ]
  const out: QuizQuestion[] = []
  const seen = new Set<string>()
  for (const item of [...bank, ...extras]) {
    if (seen.has(item.prompt)) continue
    seen.add(item.prompt)
    out.push(item)
  }
  return out
}

function genericMatches(highlights: HighlightCard[], moduleIndex: number): MatchItem[] {
  return highlights.slice(0, 4).map((card, index) => ({
    id: `g${moduleIndex}-m${index + 1}`,
    prompt: card.title,
    answer: card.body || card.appliesTo || 'Confirm on this VIN',
  }))
}

function genericBlanks(highlights: HighlightCard[], moduleIndex: number): BlankItem[] {
  return highlights.slice(0, 3).map((card, index) => {
    const answer = (card.body || 'Confirm on this VIN').split(' ').slice(0, 4).join(' ')
    return {
      id: `g${moduleIndex}-bl${index + 1}`,
      prompt: `${card.title}: ____`,
      answer,
      bank: [answer, 'Guess a typical value', 'Use last year’s brochure'],
    }
  })
}

function shortFactTitle(text: string, fallback: string): string {
  const clean = text.replace(/\s+/g, ' ').trim()
  const labeled = clean.match(/^([^:]{2,28}):\s+/)
  if (labeled) return labeled[1]
  const words = clean.replace(/[.!?]$/, '').split(' ').slice(0, 5).join(' ')
  return words || fallback
}

function splitTrimFacts(body: string): { title: string; body: string }[] {
  const pattern =
    /(?:^|[.\n]\s*)((?:LX|SE|EX-L(?: Hybrid)?|Sport-L Hybrid|Sport Hybrid|Touring Hybrid|[A-Z][A-Za-z0-9/+ -]{1,22})):\s+/g
  const matches = [...body.matchAll(pattern)]
  if (matches.length < 2) return []
  return matches.map((match, index) => {
    const start = (match.index || 0) + match[0].length
    const end = index + 1 < matches.length ? matches[index + 1].index || body.length : body.length
    return { title: match[1].trim(), body: body.slice(start, end).replace(/\s+/g, ' ').trim() }
  }).filter((row) => row.body)
}

function highlightsFromLessons(lessons: CourseLesson[]): HighlightCard[] {
  const cards: HighlightCard[] = []
  const seen = new Set<string>()
  const push = (card: HighlightCard) => {
    const key = `${card.title}|${card.body}`.toLowerCase()
    if (!card.body.trim() || seen.has(key)) return
    seen.add(key)
    cards.push(card)
  }

  for (const lesson of lessons) {
    const body = (lesson.learn?.body || lesson.learn?.headline || '').trim()
    const points = (lesson.learn?.keyPoints || []).map((point) => point.trim()).filter(Boolean)
    const trimRows = splitTrimFacts(body)
    if (trimRows.length) {
      for (const row of trimRows) {
        push({ title: row.title, body: row.body, kind: 'spec', appliesTo: lesson.title })
      }
    }
    if (points.length) {
      for (const point of points) {
        push({
          title: shortFactTitle(point, lesson.title),
          body: point,
          kind: 'rule',
          appliesTo: lesson.title,
        })
      }
      continue
    }
    if (!body || trimRows.length) continue
    const sentences = body
      .replace(/\s+/g, ' ')
      .split(/(?<=[.!?])\s+/)
      .map((item) => item.trim())
      .filter(Boolean)
    if (body.length > 220 && sentences.length > 1) {
      for (const sentence of sentences.slice(0, 4)) {
        push({ title: shortFactTitle(sentence, lesson.title), body: sentence, kind: 'spec', appliesTo: lesson.title })
      }
    } else {
      push({ title: lesson.title, body, kind: 'spec' })
    }
  }
  return cards.slice(0, 10)
}

export function highlightsForModule(
  blueprint: CourseBlueprint,
  moduleIndex: number,
  lessons: CourseLesson[],
  yearCards: HighlightCard[],
): HighlightCard[] {
  if (moduleIndex === 1 && yearCards.length) return yearCards
  const fromLessons = highlightsFromLessons(lessons)
  if (fromLessons.length) return fromLessons
  if (isAccord2026Blueprint(blueprint) && ACCORD_HIGHLIGHTS[moduleIndex]?.length) return ACCORD_HIGHLIGHTS[moduleIndex]
  return genericHighlights(blueprint, moduleIndex, lessons)
}

export function objectionsForModule(
  blueprint: CourseBlueprint,
  moduleIndex: number,
  lessons: CourseLesson[],
  moduleTitle: string,
  preferLessonFacts = false,
): ObjectionLevels {
  if (!preferLessonFacts && isAccord2026Blueprint(blueprint) && ACCORD_OBJECTIONS[moduleIndex]) return ACCORD_OBJECTIONS[moduleIndex]
  return genericObjections(blueprint, lessons, moduleTitle)
}

export function questionsForModule(
  blueprint: CourseBlueprint,
  moduleIndex: number,
  moduleTitle: string,
  highlights: HighlightCard[],
  preferLessonFacts = false,
): QuizQuestion[] {
  if (!preferLessonFacts && isAccord2026Blueprint(blueprint) && ACCORD_QUESTIONS[moduleIndex]) return ACCORD_QUESTIONS[moduleIndex]
  return genericQuestions(blueprint, moduleIndex, moduleTitle, highlights)
}

export function matchesForModule(
  blueprint: CourseBlueprint,
  moduleIndex: number,
  highlights: HighlightCard[],
  preferLessonFacts = false,
): MatchItem[] {
  if (!preferLessonFacts && isAccord2026Blueprint(blueprint) && ACCORD_MATCHES[moduleIndex]) return ACCORD_MATCHES[moduleIndex]
  return genericMatches(highlights, moduleIndex)
}

export function blanksForModule(
  blueprint: CourseBlueprint,
  moduleIndex: number,
  highlights: HighlightCard[],
  preferLessonFacts = false,
): BlankItem[] {
  if (!preferLessonFacts && isAccord2026Blueprint(blueprint) && ACCORD_BLANKS[moduleIndex]) return ACCORD_BLANKS[moduleIndex]
  return genericBlanks(highlights, moduleIndex)
}

export function questionsForAttempt(bank: QuizQuestion[], attempt: number, count = 5): QuizQuestion[] {
  if (!bank.length) return []
  const size = Math.min(count, bank.length)
  const start = (Math.max(0, attempt) * size) % bank.length
  const out: QuizQuestion[] = []
  for (let i = 0; i < size; i += 1) {
    out.push(bank[(start + i) % bank.length])
  }
  return out
}

export function roleplayForModule(blueprint: CourseBlueprint, moduleIndex: number, moduleTitle: string, levels: ObjectionLevels): RoleplayPrompt {
  const hard = levels.hard.slice(0, 3).map((item) => item.question)
  return {
    title: `${moduleTitle} role play`,
    persona: `A shopper pushing on ${moduleTitle.toLowerCase()}`,
    openingLine: levels.medium[0]?.question || `I’m looking at the ${blueprint.vehicleQuery}. Convince me on ${moduleTitle.toLowerCase()}.`,
    goal: `Handle this module’s objections with verified ${blueprint.vehicleQuery} facts, confirm the VIN, and lock a next step.`,
    objections: hard,
  }
}
