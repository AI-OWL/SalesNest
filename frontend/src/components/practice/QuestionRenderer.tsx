'use client';

import { useMemo, useState } from 'react';
import type { PracticeQuestion } from '@/features/adaptive-review/api';
import { FillBlank } from './formats/FillBlank';
import { McqSingle } from './formats/McqSingle';
import { OrderSteps } from './formats/OrderSteps';
import { ShortText } from './formats/ShortText';
import { TrueFalse } from './formats/TrueFalse';

type Props = {
  question: PracticeQuestion;
  disabled?: boolean;
  onSubmit: (answer: unknown) => void;
};

export function QuestionRenderer({ question, disabled, onSubmit }: Props) {
  const payload = useMemo(() => question.payload || {}, [question.payload]);
  const options = useMemo(() => (payload.options as string[]) || [], [payload]);
  const [mcq, setMcq] = useState<number | null>(null);
  const [tf, setTf] = useState<boolean | null>(null);
  const [text, setText] = useState('');
  const steps = useMemo(() => {
    const s = (payload.steps as string[]) || (payload.left as string[]) || options;
    return s;
  }, [payload, options]);
  const [order, setOrder] = useState<string[]>(() => [...steps]);

  const canSubmit = () => {
    switch (question.format) {
      case 'mcq_single':
      case 'scenario_choice':
      case 'spot_the_mistake':
        return mcq !== null;
      case 'true_false':
        return tf !== null;
      case 'fill_blank':
      case 'short_text':
      case 'scenario_open':
      case 'explain_in_own_words':
        return text.trim().length > 0;
      case 'order_steps':
      case 'word_bank':
        return order.length > 0;
      default:
        return text.trim().length > 0 || mcq !== null;
    }
  };

  const buildAnswer = () => {
    switch (question.format) {
      case 'mcq_single':
      case 'scenario_choice':
      case 'spot_the_mistake':
        return { index: mcq };
      case 'true_false':
        return { value: tf };
      case 'fill_blank':
        return { text };
      case 'short_text':
      case 'scenario_open':
      case 'explain_in_own_words':
        return { text };
      case 'order_steps':
      case 'word_bank':
        return { order };
      case 'mcq_multi':
        return { indices: mcq !== null ? [mcq] : [] };
      case 'match_pairs':
        return { matches: {} };
      default:
        return { text, index: mcq };
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <p className="text-sn-base leading-relaxed text-[color:var(--t1)]">{question.prompt}</p>

      {(question.format === 'mcq_single' ||
        question.format === 'scenario_choice' ||
        question.format === 'spot_the_mistake') && (
        <McqSingle options={options} value={mcq} onChange={setMcq} disabled={disabled} />
      )}
      {question.format === 'true_false' && (
        <TrueFalse value={tf} onChange={setTf} disabled={disabled} />
      )}
      {question.format === 'fill_blank' && (
        <FillBlank value={text} onChange={setText} disabled={disabled} />
      )}
      {(question.format === 'short_text' ||
        question.format === 'scenario_open' ||
        question.format === 'explain_in_own_words') && (
        <ShortText value={text} onChange={setText} disabled={disabled} />
      )}
      {(question.format === 'order_steps' || question.format === 'word_bank') && (
        <OrderSteps steps={steps} order={order} onChange={setOrder} disabled={disabled} />
      )}
      {question.format === 'match_pairs' && (
        <p className="text-sn-sm text-[color:var(--t2)]">
          Match each left item to a right option (tap pairs coming soon — use short text for now).
        </p>
      )}
      {question.format === 'mcq_multi' && (
        <McqSingle options={options} value={mcq} onChange={setMcq} disabled={disabled} />
      )}

      {typeof payload.scenario === 'string' && payload.scenario ? (
        <p className="rounded-[14px] bg-[color:var(--s2)] px-4 py-3 text-sn-sm text-[color:var(--t2)]">
          {payload.scenario}
        </p>
      ) : null}

      <button
        type="button"
        disabled={disabled || !canSubmit()}
        onClick={() => onSubmit(buildAnswer())}
        className="rounded-[14px] bg-[color:var(--blue)] px-4 py-3 text-sn-sm font-medium text-[color:var(--bt)] transition hover:opacity-90 disabled:opacity-40"
      >
        Check answer
      </button>
    </div>
  );
}
