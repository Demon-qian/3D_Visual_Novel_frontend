import { useState } from 'react';
import { useGameStore } from '../store/useGameStore';

export function AuthPanel() {
  const login = useGameStore((state) => state.login);
  const loading = useGameStore((state) => state.loading);
  const pendingChoice = useGameStore((state) => state.pendingChoice);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const busy = loading || pendingChoice !== null;

  return (
    <form
      aria-label="登录"
      className="mt-6 rounded-lg border border-slate-800 p-4"
      onSubmit={(event) => {
        event.preventDefault();
        void login(username, password);
      }}
    >
      <p className="text-sm font-semibold text-slate-200">登录</p>
      <label className="mt-3 block text-xs text-slate-400">
        用户名
        <input
          className="mt-1 w-full rounded bg-slate-950 px-3 py-2 text-sm text-slate-100"
          value={username}
          onChange={(event) => setUsername(event.target.value)}
          name="username"
          autoComplete="username"
        />
      </label>
      <label className="mt-3 block text-xs text-slate-400">
        密码
        <input
          className="mt-1 w-full rounded bg-slate-950 px-3 py-2 text-sm text-slate-100"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          name="password"
          type="password"
          autoComplete="current-password"
        />
      </label>
      <button
        type="submit"
        disabled={busy}
        className="mt-4 rounded-lg bg-cyan-500 px-4 py-2 text-sm font-semibold text-slate-950 disabled:cursor-not-allowed disabled:opacity-60"
      >
        登录
      </button>
    </form>
  );
}
