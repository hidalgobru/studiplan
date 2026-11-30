// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { App } from '../src/ui/App';

afterEach(cleanup);

describe('App', () => {
  it('mostra o nome do app', () => {
    render(<App />);
    expect(screen.getByRole('heading', { name: 'StudiPlan' })).toBeTruthy();
  });
});
