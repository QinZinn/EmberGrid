'use client';

import { useEffect, useRef, useState } from 'react';
import { CheckCircle, CircleNotch, Fire, Lightning, PaperPlaneRight, Sparkle } from '@phosphor-icons/react';
import { useEmberGrid } from '@/context/EmberGridContext';
import { cn, formatHourLabel } from '@/lib/utils';

const providers = {
  gemini: 'Gemini 2.5 Flash',
  openai: 'OpenAI GPT-4o-mini',
  deterministic: 'Deterministic Engine',
};

const questions = [
  'Which neighborhood needs help most?',
  'Why is North Library optimal?',
  'Summarize the next 6 hours',
  'Which shelter fills first?',
  'Compare current vs recommended',
];

function sameSites(a: string[], b: string[]) {
  return a.length === b.length && a.every(id => b.includes(id));
}

export function EmberAdvisorPanel() {
  const {
    state, optimization, applyOptimalAllocation, advisorProvider, advisorMessages,
    askAdvisor, advisorLoading,
  } = useEmberGrid();
  const [draft, setDraft] = useState('');
  const thread = useRef<HTMLDivElement>(null);
  const recommended = optimization.best.deployedShelterIds;
  const active = sameSites(state.deployedGeneratorShelterIds, recommended);

  useEffect(() => {
    const container = thread.current;
    if (container && advisorMessages.length) container.scrollTop = container.scrollHeight;
  }, [advisorMessages, advisorLoading]);

  return (
    <aside className="ember-panel eg-rail" aria-label="Ember AI advisor">
      <div className="flex flex-wrap items-center gap-2 border-b border-white/10 p-4">
        <span className="rounded-xl border border-ember/20 bg-ember/10 p-2 text-ember">
          <Fire aria-hidden="true" size={22} weight="fill" />
        </span>
        <div>
          <h2 className="text-base font-bold">Ember AI</h2>
          <p className="text-[11px] text-muted">Grounded in live simulation</p>
        </div>
        <span className="eg-chip text-ice">{providers[advisorProvider]}</span>
      </div>
      <div className="eg-scroll" ref={thread}>
        <section className="space-y-3 rounded-xl border border-ember/25 bg-gradient-to-br from-ember/10 to-midnight/50 p-3">
          <h3 className="eg-caption flex-wrap text-orange-200">
            <Sparkle size={16} aria-hidden="true" />Automatic briefing
            <span className="eg-chip ml-auto font-mono">
              {optimization.fallbackToPeakHour && 'Peak · '}{formatHourLabel(optimization.evaluatedHour)}
            </span>
          </h3>
          <p className="leading-relaxed">{optimization.causalSummary}</p>
          <button disabled={active} onClick={applyOptimalAllocation}
            className={cn('w-full', active ? 'eg-btn disabled:border-resolved/30 disabled:bg-resolved/10 disabled:text-resolved' : 'eg-primary')}>
            {active ? <><CheckCircle aria-hidden="true" size={17} />Optimal Active</>
              : <><Lightning aria-hidden="true" size={17} />Apply Recommended Strategy</>}
          </button>
        </section>
        <section>
          <h3 className="eg-caption mb-2">Quick questions</h3>
          <div className="flex flex-wrap gap-1.5">
            {questions.map(question => (
              <button className="eg-btn min-h-8 rounded-2xl py-1.5 text-left font-medium text-slate-200"
                key={question} disabled={advisorLoading} onClick={() => void askAdvisor(question)}>{question}</button>
            ))}
          </div>
        </section>
        <div role="log" aria-label="Conversation" className="space-y-3 leading-relaxed wrap-anywhere">
          {advisorMessages.map(message => {
            const user = message.role === 'user';
            return (
              <article key={message.id} className={cn('rounded-xl border p-3', user
                ? 'ml-5 border-ice/20 bg-ice/10' : 'border-white/10 bg-midnight/60')}>
                <h3 className="mb-2 flex items-center justify-between gap-2 text-xs font-semibold text-muted">
                  {user ? 'You' : 'Ember AI'} <span className="font-mono text-[11px] font-normal">{message.timestamp}</span>
                </h3>
                <p className="whitespace-pre-line">{message.content}</p>
                {!!message.highlights?.length && (
                  <ul className="mt-2 list-disc space-y-1 pl-4 text-xs leading-relaxed text-slate-300 marker:text-ice">
                    {message.highlights.map((point, index) => <li key={index}>{point}</li>)}
                  </ul>
                )}
                {!active && !!message.recommendedShelterIds?.length && sameSites(message.recommendedShelterIds, recommended) && (
                  <button className="eg-btn mt-3 text-orange-200" onClick={applyOptimalAllocation}>Apply Recommended Strategy</button>
                )}
              </article>
            );
          })}
          {advisorLoading && <p role="status" className="flex animate-pulse items-center gap-2 text-ice">
            <CircleNotch aria-hidden="true" size={16} className="animate-spin" />Analyzing the simulation…
          </p>}
        </div>
      </div>
      <form className="eg-footer" onSubmit={event => {
        event.preventDefault();
        if (!draft.trim() || advisorLoading) return;
        void askAdvisor(draft);
        setDraft('');
      }}>
        <input aria-label="Ask Ember AI" placeholder="Ask Ember AI…" value={draft} onChange={event => setDraft(event.target.value)}
          className="min-w-0 flex-1 rounded-lg border border-divider bg-midnight px-3 placeholder:text-muted" />
        <button className="eg-primary" aria-label="Send question" disabled={advisorLoading || !draft.trim()}>
          <PaperPlaneRight aria-hidden="true" size={18} />
        </button>
      </form>
    </aside>
  );
}

export default EmberAdvisorPanel;
