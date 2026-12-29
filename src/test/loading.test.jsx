import { act, render, screen } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import LoadingState from '../components/LoadingState';
import CampusResources from '../components/CampusResources';

test('ожидание сообщает о задержке и очищает таймер при закрытии', () => {
  vi.useFakeTimers();
  try {
    const view = render(<LoadingState />);
    expect(screen.getByRole('status').textContent).toContain('Открываем кампус');
    act(() => vi.advanceTimersByTime(8000));
    expect(screen.getByRole('status').textContent).toContain('дольше обычного');
    view.unmount();
    expect(vi.getTimerCount()).toBe(0);
  } finally { vi.useRealTimers(); }
});

test('ссылки на сторонние сервисы подписаны и открываются отдельно', () => {
  render(<CampusResources />);
  expect(screen.getAllByRole('link')).toHaveLength(2);
  const link = screen.getByRole('link', { name: /Планы этажей/ });
  expect(link.getAttribute('href')).toBe('https://mpunav.ru/');
  expect(link.getAttribute('target')).toBe('_blank');
  expect(link.getAttribute('rel')).toContain('noopener');
});
