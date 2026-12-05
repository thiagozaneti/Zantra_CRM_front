import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import Notice from '../components/Notice';
import TextSizeToggle from '../components/TextSizeToggle';

afterEach(() => {
  cleanup();
  localStorage.removeItem('zantra_large_text');
});

it('alterna a letra e restaura a preferência ao voltar ao sistema', () => {
  const { unmount } = render(<TextSizeToggle />);
  const toggle = screen.getByRole('button', { name: 'Letra maior' });
  expect(toggle.getAttribute('aria-pressed')).toBe('false');

  fireEvent.click(toggle);
  expect(toggle.getAttribute('aria-pressed')).toBe('true');
  expect(document.documentElement.classList.contains('large-text')).toBe(true);

  unmount();
  render(<TextSizeToggle />);
  const restored = screen.getByRole('button', { name: 'Letra maior' });
  expect(restored.getAttribute('aria-pressed')).toBe('true');
  fireEvent.click(restored);
  expect(document.documentElement.classList.contains('large-text')).toBe(false);
});

it('distingue aviso e erro por texto e semântica, não só por cor', () => {
  render(<>
    <Notice tone="warning" compact>Impressora desconectada</Notice>
    <Notice tone="error">Venda não registrada</Notice>
  </>);
  expect(screen.getByRole('status').textContent).toContain('Atenção: Impressora desconectada');
  expect(screen.getByRole('alert').textContent).toContain('Erro: Venda não registrada');
});
