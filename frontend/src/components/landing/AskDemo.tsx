"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { useLocale } from "@/lib/i18n/useLocale";
import { usePrefersReducedMotion } from "@/lib/usePrefersReducedMotion";

const TYPE_DELAY_MS = 150;
const CHAR_MS = 32;
const ANSWER_DELAY_MS = 350;

/** Relative bar heights of the synthetic mini chart; the third bar is the answer. */
const BARS = [45, 58, 92, 50, 66];

/**
 * The example AI prompt. When `active` turns true it types the question,
 * then shows the answer card; when `active` turns false it resets.
 * Text is written straight to the DOM (no React state), so typing does not
 * re-render the page every 32 ms. Screen readers get the full question.
 */
export function AskDemo({ active }: { active: boolean }) {
  const { t } = useLocale();
  const reduced = usePrefersReducedMotion();
  const typedRef = useRef<HTMLSpanElement>(null);
  const answerRef = useRef<HTMLDivElement>(null);
  const question = t.ask.question;

  useEffect(() => {
    const typed = typedRef.current;
    const answer = answerRef.current;
    if (!typed || !answer || !active) return;

    if (reduced) {
      typed.textContent = question;
      answer.dataset.on = "";
      return () => {
        typed.textContent = "";
        delete answer.dataset.on;
      };
    }

    let timer: ReturnType<typeof setTimeout>;
    let i = 0;
    const tick = () => {
      typed.textContent = question.slice(0, i);
      if (i++ < question.length) timer = setTimeout(tick, CHAR_MS);
      else timer = setTimeout(() => (answer.dataset.on = ""), ANSWER_DELAY_MS);
    };
    timer = setTimeout(tick, TYPE_DELAY_MS);
    return () => {
      clearTimeout(timer);
      typed.textContent = "";
      delete answer.dataset.on;
    };
  }, [active, question, reduced]);

  return (
    <div className="ld-askdemo">
      <div className="ld-box glass">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
          <path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1" />
        </svg>
        <p className="ld-q">
          <span className="sr-only">{question}</span>
          <span ref={typedRef} aria-hidden="true" />
          <span className="ld-caret" aria-hidden="true" />
        </p>
        <Link href="/upload" className="ld-btn ld-btn--primary">
          {t.ask.button}
        </Link>
      </div>

      <ul className="ld-chips">
        <li className="glass">{t.ask.chipRegion}</li>
        <li className="glass">{t.ask.chipMargin}</li>
        <li className="glass">{t.ask.chipCompare}</li>
      </ul>

      <div ref={answerRef} className="ld-answer glass">
        <div>
          <small className="ld-kicker">{t.ask.answerLabel}</small>
          <b>{t.ask.answerValue}</b>
          <small>{t.ask.answerDetail}</small>
          <small className="ld-synthetic">{t.common.synthetic}</small>
        </div>
        <div className="ld-bars" aria-hidden="true">
          {BARS.map((h, i) => (
            <i key={i} className={i === 2 ? "ld-bar-hi" : undefined} style={{ height: `${h}%` }} />
          ))}
        </div>
      </div>
    </div>
  );
}
