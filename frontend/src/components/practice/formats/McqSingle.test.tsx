import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { McqSingle } from './McqSingle';

describe('McqSingle', () => {
  it('selects an option', () => {
    const onChange = vi.fn();
    render(<McqSingle options={['Alpha', 'Beta']} value={null} onChange={onChange} />);
    fireEvent.click(screen.getByRole('radio', { name: /Beta/i }));
    expect(onChange).toHaveBeenCalledWith(1);
  });
});
