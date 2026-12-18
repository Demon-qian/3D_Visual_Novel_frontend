import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import { useAppStore } from '../store/useAppStore';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  useAppStore.setState({ backendStatus: 'idle', backendMessage: null });
});

describe('App', () => {
  it('renders the baseline page', () => {
    render(<App />);

    expect(screen.getByRole('heading', { name: '3D 视觉小说' })).toBeTruthy();
    expect(screen.getByText('工程底座已就绪')).toBeTruthy();
    expect(screen.getByRole('button', { name: '检查后端连接' })).toBeTruthy();
  });

  it('shows backend health result after clicking the check button', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: () => Promise.resolve({ status: 'ok', service: '3d-visual-novel-backend' }),
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: '检查后端连接' }));

    expect(await screen.findByText('后端已连接')).toBeTruthy();
    expect(screen.getByText('ok · 3d-visual-novel-backend')).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/health',
      expect.objectContaining({ method: 'GET' }),
    );
  });
});
