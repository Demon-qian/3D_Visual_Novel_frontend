import { useState, type ReactNode } from 'react';
import { useGameStore } from '../store/useGameStore';
import { ErrorBanner } from './ErrorBanner';

export interface AuthPanelProps {
  /** 表单下方的辅助区（例如后端连接检查），不参与登录逻辑。 */
  footer?: ReactNode;
}

/**
 * 登录页（阶段六静态稿：档案册封面 + 米纸表单）。
 * 未认证时唯一入口，整页直接铺满浏览器视口（100vw × 100vh）；
 * 登录后直接进入 3D 校园（预览或继续存档）。
 */
export function AuthPanel({ footer }: AuthPanelProps) {
  const login = useGameStore((state) => state.login);
  const loading = useGameStore((state) => state.loading);
  const pendingChoice = useGameStore((state) => state.pendingChoice);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const busy = loading || pendingChoice !== null;

  return (
    <main
      aria-label="登录页"
      className="relative min-h-screen w-full overflow-hidden bg-[var(--vn-color-ink-950)]"
    >
      <div className="vn-scene pointer-events-none absolute inset-0" aria-hidden="true" />
      <div className="relative mx-auto grid min-h-screen w-full max-w-[1720px] gap-0 md:grid-cols-[1.15fr_0.85fr]">
        <div className="hidden flex-col justify-between gap-8 px-[clamp(32px,5vw,80px)] py-[clamp(28px,4.5vh,56px)] md:flex">
          <div className="flex items-baseline justify-between gap-4">
            <div className="flex items-baseline gap-3">
              <strong className="font-[var(--vn-font-serif)] text-[17px] tracking-[0.14em] text-[var(--vn-color-text-strong)]">
                校园回忆档案
              </strong>
              <span className="font-[var(--vn-font-display)] text-[10px] tracking-[0.26em] text-[var(--vn-color-text-muted)]">
                CAMPUS MEMORY ARCHIVE
              </span>
            </div>
            <span className="font-[var(--vn-font-display)] text-xs tracking-[0.18em] text-[var(--vn-color-text-muted)]">
              ISSUE 01 / 2026
            </span>
          </div>

          <div className="relative max-w-[600px] py-6">
            <span
              className="absolute left-0 top-0 h-[2px] w-11 bg-[var(--vn-color-accent)]"
              aria-hidden="true"
            />
            <span className="vn-eyebrow block pt-4">Archive of Campus Days</span>
            <h2 className="mt-3 font-[var(--vn-font-serif)] text-[clamp(36px,4.2vw,64px)] font-semibold leading-[1.16] tracking-[0.06em] text-[var(--vn-color-text-strong)]">
              走回那年夏天
              <br />
              把旧档案翻开
              <small className="mt-3 block font-[var(--vn-font-display)] text-[11px] font-normal tracking-[0.34em] text-[var(--vn-color-text-muted)]">
                3D VISUAL NOVEL · FIRST PERSON
              </small>
            </h2>
            <p className="mt-4 max-w-[30em] text-sm leading-relaxed text-[var(--vn-color-text)]">
              校园与三处旧地、五件遗落的碎片，等你重新编号归卷。登录后直接走进 3D 校园，在门口推开每一段被尘封的回忆。
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[var(--vn-color-text-muted)]">
            <span>
              <b className="mr-1 font-[var(--vn-font-display)] text-sm font-normal text-[var(--vn-color-text)]">
                04
              </b>
              地点
            </span>
            <span>
              <b className="mr-1 font-[var(--vn-font-display)] text-sm font-normal text-[var(--vn-color-text)]">
                05
              </b>
              碎片
            </span>
            <span>
              <b className="mr-1 font-[var(--vn-font-display)] text-sm font-normal text-[var(--vn-color-text)]">
                32
              </b>
              剧情节点
            </span>
            <span>
              <b className="mr-1 font-[var(--vn-font-display)] text-sm font-normal text-[var(--vn-color-text)]">
                02
              </b>
              结局
            </span>
            <span>内容 2.3.0 · 阶段六</span>
          </div>
        </div>

        <div className="flex items-center justify-center px-6 py-[clamp(32px,5vh,64px)] md:border-l md:border-[var(--vn-color-line)] md:bg-[rgba(8,9,11,0.35)] md:px-[clamp(24px,4vw,56px)]">
          <div className="w-full max-w-[392px]">
            <ErrorBanner />
            <form
              aria-label="登录"
              className="vn-paper vn-cut-tr relative w-full px-7 py-7"
              onSubmit={(event) => {
                event.preventDefault();
                void login(username, password);
              }}
            >
              <span
                className="absolute inset-y-0 left-0 w-[3px] bg-[var(--vn-color-accent)]"
                aria-hidden="true"
              />
              <span className="vn-eyebrow">Reader Registration</span>
              <h3 className="mt-2 font-[var(--vn-font-serif)] text-[24px] font-semibold tracking-[0.08em]">
                登录档案室
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-[var(--vn-color-paper-ink-soft)]">
                使用校内归档账号登记后，即可进入校园漫游与图鉴。
              </p>

              <label className="mt-6 block text-[11px] tracking-[0.14em] text-[var(--vn-color-paper-ink-soft)]">
                <span>用户名<span aria-hidden="true"> / USERNAME</span></span>
                <input
                  aria-label="用户名"
                  className="mt-1 w-full border-0 border-b border-[var(--vn-color-paper-line)] bg-transparent px-0.5 py-2 text-[15px] text-[var(--vn-color-paper-ink)] outline-none transition-colors placeholder:text-[rgba(38,33,26,0.36)] focus:border-[var(--vn-color-accent)]"
                  value={username}
                  onChange={(event) => setUsername(event.target.value)}
                  name="username"
                  autoComplete="username"
                  placeholder="输入用户名"
                />
              </label>
              <label className="mt-5 block text-[11px] tracking-[0.14em] text-[var(--vn-color-paper-ink-soft)]">
                <span>密码<span aria-hidden="true"> / PASSWORD</span></span>
                <input
                  aria-label="密码"
                  className="mt-1 w-full border-0 border-b border-[var(--vn-color-paper-line)] bg-transparent px-0.5 py-2 text-[15px] text-[var(--vn-color-paper-ink)] outline-none transition-colors placeholder:text-[rgba(38,33,26,0.36)] focus:border-[var(--vn-color-accent)]"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  placeholder="输入密码"
                />
              </label>

              <div className="mt-6 flex items-center gap-3">
                <button
                  type="submit"
                  disabled={busy}
                  className="vn-btn-archive vn-btn-archive-primary vn-cut-tr flex-1"
                >
                  进入档案
                  <span aria-hidden="true">→</span>
                </button>
              </div>

              <p className="mt-4 border-t border-[var(--vn-color-paper-line)] pt-3 text-[11px] leading-relaxed text-[var(--vn-color-paper-ink-soft)]">
                档案编号 VN-1.0 · 仅限校内归档账号
                <br />
                登录信息与错误码会在此处下方显示。
              </p>
            </form>
            {footer}
          </div>
        </div>
      </div>
    </main>
  );
}
