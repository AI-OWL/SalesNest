/** Format / parse helpers for condensed onboarding wizards (legacy draft fields preserved). */

import { formatAcvRange, pricingModelLabel, type PricingModelValue } from '@/features/onboarding/TeamWhatYouSellStep';
import { formatPrimaryBuyerPersona, parsePrimaryBuyerPersona } from '@/features/onboarding/teamIcpFieldHelpers';

export function pitchFromCoreOffer(core: string): string {
  const t = core.trim();
  if (!t) return '';
  const firstLine = t.split(/\n/)[0]?.trim() ?? '';
  return (firstLine.length > 240 ? `${firstLine.slice(0, 240)}…` : firstLine) || t.slice(0, 240);
}

export function formatDealEconomicsFromParts(input: {
  pricingModel: PricingModelValue | '';
  pricingModelCustom: string;
  acvRange: string;
  salesCycle: string;
  dealEconomicsNotes?: string;
}): string {
  if (input.dealEconomicsNotes?.trim()) return input.dealEconomicsNotes.trim();
  const lines: string[] = [];
  const price = pricingModelLabel(input.pricingModel, input.pricingModelCustom);
  if (price && price !== '·') lines.push(`Pricing: ${price}`);
  const t = input.acvRange.trim();
  const parts = t.split(/\s*[, -]\s*/);
  const low = parts[0]?.trim() ?? '';
  const high = parts.length >= 2 ? parts.slice(1).join('-').trim() : '';
  const range = formatAcvRange(low, high) || t;
  if (range) lines.push(`Typical deal size: ${range}`);
  if (input.salesCycle.trim()) lines.push(`Sales cycle: ${input.salesCycle.trim()}`);
  return lines.join('\n');
}

export function formatIcpAndBuyer(
  icpSummary: string,
  buyerRole: string,
  buyerCares: string,
  combined?: string,
): string {
  if (combined?.trim()) return combined.trim();
  const icp = icpSummary.trim();
  const buyer = formatPrimaryBuyerPersona(buyerRole, buyerCares);
  return [icp && `Ideal account:\n${icp}`, buyer && `Primary buyer:\n${buyer}`].filter(Boolean).join('\n\n');
}

export function parseIcpAndBuyer(
  stored: string,
  splitIcp?: string,
  splitRole?: string,
  splitCares?: string,
): { icp: string; role: string; cares: string } {
  if (splitIcp?.trim() || splitRole?.trim() || splitCares?.trim()) {
    const { role, cares } = parsePrimaryBuyerPersona(
      '',
      splitRole,
      splitCares,
    );
    return { icp: (splitIcp ?? '').trim(), role, cares };
  }
  const t = stored.trim();
  if (!t) return { icp: '', role: '', cares: '' };
  const icpMatch = t.match(/Ideal account:\s*([\s\S]*?)(?=\n\nPrimary buyer:|$)/i);
  const buyerMatch = t.match(/Primary buyer:\s*([\s\S]+)/i);
  if (icpMatch || buyerMatch) {
    const icp = (icpMatch?.[1] ?? '').trim();
    const buyerBlob = (buyerMatch?.[1] ?? '').trim();
    const { role, cares } = parsePrimaryBuyerPersona(buyerBlob);
    return { icp, role, cares };
  }
  return { icp: t, role: '', cares: '' };
}

export function formatBuyerNuance(secondary: string, triggers: string, combined?: string): string {
  if (combined?.trim()) return combined.trim();
  const lines = [
    secondary.trim() && `Others in the deal:\n${secondary.trim()}`,
    triggers.trim() && `Trigger events:\n${triggers.trim()}`,
  ].filter(Boolean);
  return lines.join('\n\n');
}

export function parseBuyerNuance(
  stored: string,
  splitSecondary?: string,
  splitTriggers?: string,
): { secondary: string; triggers: string } {
  if (splitSecondary?.trim() || splitTriggers?.trim()) {
    return { secondary: (splitSecondary ?? '').trim(), triggers: (splitTriggers ?? '').trim() };
  }
  const t = stored.trim();
  if (!t) return { secondary: '', triggers: '' };
  const sec = t.match(/Others in the deal:\s*([\s\S]*?)(?=\n\nTrigger events:|$)/i);
  const trig = t.match(/Trigger events:\s*([\s\S]+)/i);
  if (sec || trig) {
    return {
      secondary: (sec?.[1] ?? '').trim(),
      triggers: (trig?.[1] ?? '').trim(),
    };
  }
  return { secondary: '', triggers: t };
}

export function formatTopPerformerWithMetrics(
  topPerformer: string,
  keyMetrics: string,
  combined?: string,
): string {
  if (combined?.trim()) return combined.trim();
  const tp = topPerformer.trim();
  const km = keyMetrics.trim();
  return [tp && `Behaviors:\n${tp}`, km && `Measured on:\n${km}`].filter(Boolean).join('\n\n');
}

export function parseTopPerformerWithMetrics(
  stored: string,
  splitTop?: string,
  splitMetrics?: string,
): { topPerformer: string; keyMetrics: string } {
  if (splitTop?.trim() || splitMetrics?.trim()) {
    return { topPerformer: (splitTop ?? '').trim(), keyMetrics: (splitMetrics ?? '').trim() };
  }
  const t = stored.trim();
  if (!t) return { topPerformer: '', keyMetrics: '' };
  const beh = t.match(/Behaviors:\s*([\s\S]*?)(?=\n\nMeasured on:|$)/i);
  const met = t.match(/Measured on:\s*([\s\S]+)/i);
  if (beh || met) {
    return {
      topPerformer: (beh?.[1] ?? '').trim(),
      keyMetrics: (met?.[1] ?? '').trim(),
    };
  }
  return { topPerformer: t, keyMetrics: '' };
}

export function formatWinLossStory(win: string, loss: string, combined?: string): string {
  if (combined?.trim()) return combined.trim();
  const lines = [
    win.trim() && `Won / success:\n${win.trim()}`,
    loss.trim() && `Lost / miss:\n${loss.trim()}`,
  ].filter(Boolean);
  return lines.join('\n\n');
}

export function parseWinLossStory(
  stored: string,
  splitWin?: string,
  splitLoss?: string,
): { win: string; loss: string } {
  if (splitWin?.trim() || splitLoss?.trim()) {
    return { win: (splitWin ?? '').trim(), loss: (splitLoss ?? '').trim() };
  }
  const t = stored.trim();
  if (!t) return { win: '', loss: '' };
  const w = t.match(/Won \/ success:\s*([\s\S]*?)(?=\n\nLost \/ miss:|$)/i);
  const l = t.match(/Lost \/ miss:\s*([\s\S]+)/i);
  if (w || l) {
    return { win: (w?.[1] ?? '').trim(), loss: (l?.[1] ?? '').trim() };
  }
  return { win: t, loss: '' };
}

export function formatCultureFoundation(
  coreValues: string,
  dayOnePride: string,
  combined?: string,
): string {
  if (combined?.trim()) return combined.trim();
  const lines = [
    coreValues.trim() && `Values:\n${coreValues.trim()}`,
    dayOnePride.trim() && `Day-one message:\n${dayOnePride.trim()}`,
  ].filter(Boolean);
  return lines.join('\n\n');
}

export function parseCultureFoundation(
  stored: string,
  splitValues?: string,
  splitDayOne?: string,
): { coreValues: string; dayOnePride: string } {
  if (splitValues?.trim() || splitDayOne?.trim()) {
    return { coreValues: (splitValues ?? '').trim(), dayOnePride: (splitDayOne ?? '').trim() };
  }
  const t = stored.trim();
  if (!t) return { coreValues: '', dayOnePride: '' };
  const v = t.match(/Values:\s*([\s\S]*?)(?=\n\nDay-one message:|$)/i);
  const d = t.match(/Day-one message:\s*([\s\S]+)/i);
  if (v || d) {
    return {
      coreValues: (v?.[1] ?? '').trim(),
      dayOnePride: (d?.[1] ?? '').trim(),
    };
  }
  return { coreValues: t, dayOnePride: '' };
}
