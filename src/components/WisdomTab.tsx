import { useState } from 'react';
import { BookOpen, Sparkles } from 'lucide-react';
import { api } from '../lib/api.js';
import { WISDOM_LIBRARY, type WisdomEntry } from '../lib/clinical-data.js';
import type { UserProfile } from '../lib/types.js';

interface WisdomTabProps {
  profile: UserProfile;
}

const SUGGESTED_QUESTIONS = [
  'Is constipation normal at 2.5 mg Zepbound?',
  'What to ask before changing dose?',
  'Long-term Ozempic use?',
  'Why did I stop losing weight?'
];

export function WisdomTab({ profile }: WisdomTabProps) {
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [answer, setAnswer] = useState<{
    source: string;
    shortAnswer: string;
    evidenceDetails: string;
    citation: string;
    related: Array<{
      id: string;
      category: string;
      question: string;
      shortAnswer: string;
      evidenceDetails: string;
      citation: string;
    }>;
  } | null>(null);
  const [activeCategory, setActiveCategory] = useState<string>('All');

  const accent = profile.appearance.accentColor;

  async function submitQuestion(qText: string) {
    const trimmed = qText.trim();
    if (!trimmed) return;
    setQuestion(trimmed);
    setLoading(true);
    try {
      const res = await api.askWisdom(trimmed);
      setAnswer(res);
    } finally {
      setLoading(false);
    }
  }

  const categories = ['All', 'Side Effects', 'Dosing & Titration', 'Plateaus & Progress', 'Nutrition & Supply'];
  const visibleLibrary: WisdomEntry[] =
    activeCategory === 'All'
      ? WISDOM_LIBRARY
      : WISDOM_LIBRARY.filter((w) => w.category === activeCategory);

  return (
    <div className="space-y-6 max-w-2xl mx-auto">
      <section className="text-center space-y-2 pt-2">
        <h2 className="text-3xl font-bold tracking-tight">Instant GLP-1 answers</h2>
        <p className="text-sm text-[var(--dc-muted)] max-w-md mx-auto">
          Search peer-reviewed trial summaries &amp; clinical guidelines
          {profile.aiConfig.provider !== 'offline'
            ? ` · Connected to ${profile.aiConfig.provider}`
            : ' · Offline clinical library (AI optional in Settings)'}
        </p>
      </section>

      {/* Ask Form */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submitQuestion(question);
        }}
        className="space-y-3"
      >
        <textarea
          rows={3}
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask your question about GLP-1 therapy"
          className="w-full dc-card rounded-3xl p-4 text-sm placeholder:text-[var(--dc-muted)] focus:outline-none focus:border-[var(--dc-accent)]"
        />
        <button
          type="submit"
          disabled={loading || !question.trim()}
          style={{ backgroundColor: accent }}
          className="w-full py-3.5 rounded-full text-white font-semibold text-sm flex items-center justify-center gap-2 hover:opacity-95 transition disabled:opacity-50"
        >
          <Sparkles className="w-4 h-4" />
          {loading ? 'Searching clinical evidence...' : 'Get Wisdom'}
        </button>
      </form>

      {/* Answer Card */}
      {answer && (
        <section className="dc-card rounded-3xl p-5 space-y-3 border-[var(--dc-accent)]">
          <div className="flex items-center justify-between text-xs text-[var(--dc-muted)]">
            <span className="font-semibold" style={{ color: profile.appearance.accentLightColor }}>
              {answer.source}
            </span>
            <span>{answer.citation}</span>
          </div>
          <p className="text-sm font-medium leading-relaxed whitespace-pre-wrap">
            {answer.shortAnswer}
          </p>
          {answer.evidenceDetails && (
            <p className="text-xs text-[var(--dc-muted)] leading-relaxed border-t border-[var(--dc-border)] pt-3">
              {answer.evidenceDetails}
            </p>
          )}
        </section>
      )}

      {/* Quick Questions */}
      <section className="space-y-2.5 text-center">
        <p className="text-xs text-[var(--dc-muted)]">Ask these or any other GLP-1 related questions</p>
        <div className="space-y-2">
          {SUGGESTED_QUESTIONS.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => submitQuestion(q)}
              className="w-full py-3 px-4 rounded-full border border-[var(--dc-border-strong)] hover:border-[var(--dc-accent)] text-sm font-medium transition cursor-pointer"
            >
              {q}
            </button>
          ))}
        </div>
        <p className="text-xs text-[var(--dc-muted)] pt-1">
          Offline &amp; AI summaries can be incomplete, and this isn&apos;t medical advice.
        </p>
      </section>

      {/* Browse Curated Clinical Library */}
      <section className="space-y-3 pt-2">
        <div className="flex items-center gap-2">
          <BookOpen className="w-4 h-4" style={{ color: accent }} />
          <h3 className="text-base font-bold">Evidence Library</h3>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setActiveCategory(cat)}
              className="px-3 py-1 rounded-full text-xs border transition"
              style={
                activeCategory === cat
                  ? { borderColor: accent, backgroundColor: 'var(--dc-accent-soft)' }
                  : { borderColor: 'var(--dc-border)', color: 'var(--dc-muted)' }
              }
            >
              {cat}
            </button>
          ))}
        </div>
        <div className="space-y-2.5">
          {visibleLibrary.map((entry) => (
            <details key={entry.id} className="dc-card rounded-2xl p-4 group">
              <summary className="font-semibold text-sm cursor-pointer list-none flex items-center justify-between gap-2">
                <span>{entry.question}</span>
                <span className="text-xs text-[var(--dc-muted)] shrink-0">{entry.category}</span>
              </summary>
              <div className="mt-3 space-y-2 text-xs leading-relaxed border-t border-[var(--dc-border)] pt-3">
                <p className="text-[var(--dc-text)]">{entry.shortAnswer}</p>
                <p className="text-[var(--dc-muted)]">{entry.evidenceDetails}</p>
                <div className="text-[11px] text-[var(--dc-muted)] italic">Source: {entry.citation}</div>
              </div>
            </details>
          ))}
        </div>
      </section>
    </div>
  );
}
