import React from 'react';
import {useCurrentFrame} from 'remotion';
import {C} from '../theme';
import {ArrowIcon, Pill, Reveal, SceneShell, ease} from '../ui';
import {takeawayCtaAt, takeawaySubAt} from '../beats';
import type {SceneProps} from './types';

/** takeawayTitle 안의 특정 문구만 형광펜처럼 칠한다. */
const Highlight: React.FC<{text: string; highlight?: string}> = ({text, highlight}) => {
  const lines = text.split('\n');
  return (
    <>
      {lines.map((line, li) => {
        const parts =
          highlight && line.includes(highlight) ? line.split(highlight) : [line];
        return (
          <div key={li}>
            {parts.map((part, pi) => (
              <React.Fragment key={pi}>
                {part}
                {pi < parts.length - 1 ? (
                  <span
                    style={{
                      backgroundColor: C.emeraldSoft,
                      borderRadius: 14,
                      padding: '0 10px',
                      boxDecorationBreak: 'clone',
                      WebkitBoxDecorationBreak: 'clone',
                    }}
                  >
                    {highlight}
                  </span>
                ) : null}
              </React.Fragment>
            ))}
          </div>
        );
      })}
    </>
  );
};

export const TakeawayScene: React.FC<SceneProps> = ({p, dur, at}) => {
  const frame = useCurrentFrame();
  const subAt = takeawaySubAt(dur, at);
  const ctaAt = takeawayCtaAt(dur, at);

  return (
    <SceneShell dur={dur} padding="160px 88px 170px">
      <Reveal at={0} distance={18}>
        <Pill color={C.emerald} background={C.emeraldSoft} border={`${C.emerald}33`}>
          {p.takeawayKicker}
        </Pill>
      </Reveal>

      <Reveal at={6} distance={26} style={{marginTop: 38}}>
        <div
          style={{
            fontSize: 92,
            fontWeight: 900,
            color: C.ink,
            lineHeight: 1.36,
            letterSpacing: -3.4,
            wordBreak: 'keep-all',
          }}
        >
          <Highlight text={p.takeawayTitle} highlight={p.takeawayHighlight} />
        </div>
      </Reveal>

      <div
        style={{
          marginTop: 42,
          height: 6,
          width: 140,
          borderRadius: 3,
          background: C.emerald,
          opacity: ease(frame, 26, 42),
          transform: `scaleX(${ease(frame, 26, 50)})`,
          transformOrigin: 'left',
        }}
      />

      <Reveal at={subAt} distance={22} style={{marginTop: 40}}>
        <div
          style={{
            fontSize: 42,
            fontWeight: 600,
            color: C.inkSoft,
            lineHeight: 1.55,
            letterSpacing: -0.9,
            whiteSpace: 'pre-line',
            wordBreak: 'keep-all',
          }}
        >
          {p.takeawaySub}
        </div>
      </Reveal>

      <Reveal at={ctaAt} distance={24} style={{marginTop: 76}}>
        <div
          style={{
            background: C.ink,
            borderRadius: 28,
            padding: '34px 38px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 24,
            boxShadow: '0 22px 50px rgba(11, 18, 32, 0.22)',
          }}
        >
          <div style={{minWidth: 0}}>
            <div
              style={{
                fontSize: 24,
                fontWeight: 700,
                color: '#8FA0BC',
                letterSpacing: 2.2,
              }}
            >
              {p.ctaLabel}
            </div>
            <div
              style={{
                marginTop: 10,
                fontSize: 46,
                fontWeight: 800,
                color: '#FFFFFF',
                letterSpacing: -1.4,
                whiteSpace: 'nowrap',
              }}
            >
              {p.url}
            </div>
          </div>
          <div
            style={{
              flex: 'none',
              width: 62,
              height: 62,
              borderRadius: 999,
              background: C.blue,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <ArrowIcon color="#FFFFFF" size={28} />
          </div>
        </div>
      </Reveal>

      <Reveal at={ctaAt + 22} distance={12} style={{marginTop: 30}}>
        <div style={{display: 'flex', gap: 14, alignItems: 'center'}}>
          <div style={{width: 26, height: 3, borderRadius: 2, background: '#CFD8E5', flex: 'none'}} />
          <div
            style={{
              fontSize: 23,
              fontWeight: 500,
              color: C.inkMuted,
              lineHeight: 1.5,
              letterSpacing: -0.1,
              wordBreak: 'keep-all',
            }}
          >
            {p.source}
          </div>
        </div>
      </Reveal>
    </SceneShell>
  );
};
