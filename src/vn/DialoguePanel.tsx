import { useGameStore } from '../store/useGameStore';

/**
 * 对话面板（阶段六静态稿：极简情境 + 淡入半透明轻对话框）。
 * 保留现有选项逻辑、请求中禁用、错误态与碎片提示；视觉改用设计 token。
 * 布局：全视口场景底 + 宽幅剧情区（宽屏左右分栏：左侧剧情正文/碎片，右侧互动选项），
 * 不再被外层居中窄容器或小卡片限制。
 */
export function DialoguePanel() {
  const playthrough = useGameStore((state) => state.playthrough);
  const completedNotice = useGameStore((state) => state.completedNotice);
  const loading = useGameStore((state) => state.loading);
  const pendingChoice = useGameStore((state) => state.pendingChoice);
  const submitChoice = useGameStore((state) => state.submitChoice);
  const dismissCompletedNotice = useGameStore(
    (state) => state.dismissCompletedNotice,
  );
  const busy = loading || pendingChoice !== null;

  if (!playthrough) {
    return null;
  }

  if (completedNotice) {
    return (
      <section
        aria-label="对话"
        className="vn-scene vn-page flex flex-col overflow-hidden"
      >
        <div
          className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(6,8,10,0.5)_0%,transparent_22%,transparent_45%,rgba(6,8,10,0.9)_100%)]"
          aria-hidden="true"
        />
        <div className="vn-page-pad relative flex flex-1 items-center">
          <div className="vn-dialogue-in relative w-full border border-[rgba(241,233,216,0.16)] bg-[linear-gradient(180deg,rgba(10,11,13,0.46),rgba(10,11,13,0.68))] px-[clamp(20px,3vw,52px)] py-[clamp(24px,4vh,48px)] backdrop-blur-[3px]">
            <span
              className="absolute inset-y-0 left-0 w-[2px] bg-[var(--vn-color-accent)] opacity-70"
              aria-hidden="true"
            />
            <div className="flex items-center gap-3 text-[11px] tracking-[0.18em] text-[var(--vn-color-text-muted)]">
              <span className="text-[var(--vn-color-accent-strong)]">回忆片段</span>
              <span className="h-px w-8 bg-[var(--vn-color-accent)]" aria-hidden="true" />
              <span>已完成</span>
            </div>
            <div className="mt-3 grid gap-6 lg:grid-cols-[minmax(0,1.6fr)_auto] lg:items-end lg:gap-12">
              <p className="w-full text-[clamp(18px,1.9vw,30px)] leading-[1.75] tracking-[0.02em] text-[var(--vn-color-text-strong)]">
                {completedNotice.text}
              </p>
              <button
                type="button"
                disabled={busy}
                onClick={dismissCompletedNotice}
                className="w-fit shrink-0 border border-[var(--vn-color-line-strong)] bg-transparent px-5 py-2.5 text-sm font-semibold tracking-[0.08em] text-[var(--vn-color-text)] transition-colors hover:border-[var(--vn-color-accent-strong)] hover:text-[var(--vn-color-text-strong)] disabled:opacity-50"
              >
                返回漫游
              </button>
            </div>
          </div>
        </div>
      </section>
    );
  }

  const node = playthrough.visibleNode;
  const nodeId = playthrough.currentNodeId ?? node?.id ?? null;

  return (
    <section
      aria-label="对话"
      className="vn-scene vn-page flex flex-col overflow-hidden"
    >
      <div
        className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(6,8,10,0.5)_0%,transparent_22%,transparent_45%,rgba(6,8,10,0.9)_100%)]"
        aria-hidden="true"
      />
      <header className="relative z-10 flex flex-wrap items-center justify-between gap-3 border-b border-[rgba(241,233,216,0.1)] px-[clamp(20px,4.5vw,72px)] py-[clamp(14px,2.2vh,26px)] text-xs tracking-[0.16em] text-[var(--vn-color-text)]">
        <div className="flex items-baseline gap-2.5">
          <b className="font-[var(--vn-font-serif)] text-[clamp(15px,1.4vw,20px)] font-medium tracking-[0.1em]">
            {playthrough.location.name}
          </b>
          <i
            className="inline-block h-1 w-1 rounded-full bg-[var(--vn-color-accent)]"
            aria-hidden="true"
          />
          <span className="font-[var(--vn-font-display)] text-[10px] tracking-[0.22em] text-[var(--vn-color-text-muted)]">
            {playthrough.currentNodeId ?? node?.id ?? 'NODE'}
          </span>
        </div>
        <span className="font-[var(--vn-font-display)] text-[10px] tracking-[0.24em] text-[var(--vn-color-text-muted)]">
          MEMORY FRAGMENT
        </span>
      </header>

      <div className="vn-page-pad relative flex flex-1 items-center">
        <div className="vn-dialogue-in relative w-full border border-[rgba(241,233,216,0.16)] bg-[linear-gradient(180deg,rgba(10,11,13,0.46),rgba(10,11,13,0.68))] px-[clamp(20px,3vw,52px)] py-[clamp(22px,3.5vh,44px)] backdrop-blur-[3px]">
          <span
            className="absolute inset-y-0 left-0 w-[2px] bg-[var(--vn-color-accent)] opacity-70"
            aria-hidden="true"
          />
          <div className="flex items-center gap-3 text-[11px] tracking-[0.18em] text-[var(--vn-color-text-muted)]">
            <span className="text-[var(--vn-color-accent-strong)]">回忆片段</span>
            <span className="h-px w-8 bg-[var(--vn-color-accent)]" aria-hidden="true" />
            {node?.speaker ? (
              <span className="text-[var(--vn-color-text)]">{node.speaker}</span>
            ) : (
              <span>独白</span>
            )}
          </div>

          <div className="mt-3 grid gap-6 lg:grid-cols-[minmax(0,1.55fr)_minmax(300px,1fr)] lg:items-center lg:gap-12">
            <div className="min-w-0">
              <p className="w-full text-[clamp(19px,1.9vw,30px)] leading-[1.75] tracking-[0.02em] text-[var(--vn-color-text-strong)]">
                {node?.text ?? '正在读取剧情…'}
              </p>

              {playthrough.fragments.length > 0 ? (
                <p className="mt-5 flex flex-wrap items-center gap-2 text-xs tracking-[0.1em] text-[var(--vn-color-text)]">
                  <i
                    className="inline-block h-1.5 w-1.5 rotate-45 bg-[var(--vn-color-accent)]"
                    aria-hidden="true"
                  />
                  已获得碎片：{playthrough.fragments.map((fragment) => fragment.name).join('、')}
                </p>
              ) : null}
              {playthrough.newFragmentIds.length > 0 ? (
                <p className="mt-2 flex flex-wrap items-center gap-2 text-xs tracking-[0.1em] text-[var(--vn-color-accent-strong)]">
                  <i
                    className="inline-block h-1.5 w-1.5 rotate-45 bg-[var(--vn-color-accent)]"
                    aria-hidden="true"
                  />
                  新碎片：{playthrough.newFragmentIds.join('、')}
                </p>
              ) : null}
            </div>

            <div className="flex min-w-0 flex-col">
              {playthrough.visibleChoices.map((choice, index) => (
                <button
                  key={choice.id}
                  type="button"
                  disabled={busy || !nodeId}
                  onClick={() => {
                    if (nodeId) {
                      void submitChoice(nodeId, choice.id);
                    }
                  }}
                  className="flex w-full items-center gap-4 border-0 border-t border-[var(--vn-color-line)] bg-transparent px-1 py-[clamp(14px,1.8vh,20px)] text-left text-[clamp(14px,1.1vw,17px)] tracking-[0.04em] text-[var(--vn-color-text)] transition-[color,padding] duration-[120ms] hover:pl-3 hover:text-[var(--vn-color-text-strong)] focus-visible:pl-3 focus-visible:text-[var(--vn-color-text-strong)] focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <span
                    aria-hidden="true"
                    className="font-[var(--vn-font-display)] text-[11px] tracking-[0.12em] text-[var(--vn-color-accent-strong)]"
                  >
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  <span className="min-w-0">{choice.text}</span>
                  <span
                    className="ml-auto text-[var(--vn-color-accent-strong)] opacity-70"
                    aria-hidden="true"
                  >
                    →
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
