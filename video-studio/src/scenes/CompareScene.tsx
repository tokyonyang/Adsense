import React from 'react';
import {useCurrentFrame} from 'remotion';
import type {BlogShortProps, CompareCard} from '../props';
import {C, TONES, type Tone} from '../theme';
import {AlertIcon, Kicker, Reveal, SceneShell, ease} from '../ui';
import {compareCardAt, compareFootnoteAt} from '../beats';
import type {SceneProps} from './types';

const DEFAULT_TONES: Tone[] = ['coral', 'blue', 'emerald'];

const Card: React.FC<{card: CompareCard; index: number; at: number}> = ({card, index, at}) => {
  const frame = useCurrentFrame();
  const enter = ease(frame, at, at + 16);
  const grow = ease(frame, at + 10, at + 38);
  const tone = TONES[card.tone ?? DEFAULT_TONES[index % DEFAULT_TONES.length]];
  const isHi = Boolean(card.highlight);

  return (
    <div
      style={{
        opacity: enter,
        transform: `translateY(${(1 - enter) * 22}px)`,
        background: isHi
          ? `linear-gradient(92deg, ${tone.soft} 0%, ${C.surface} 62%)`
          : C.surface,
        border: isHi ? `2px solid ${tone.solid}37` : `1px solid ${C.line}`,
        borderRadius: 26,
        padding: '34px 38px 32px',
        boxShadow: isHi ? '0 16px 40px rgba(5, 150, 105, 0.10)' : '0 8px 26px rgba(15, 23, 42, 0.05)',
      }}
    >
      <div style={{display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 20}}>
        <div style={{minWidth: 0}}>
          <div
            style={{
              fontSize: 42,
              fontWeight: 800,
              color: C.ink,
              letterSpacing: -1.1,
              whiteSpace: 'nowrap',
            }}
          >
            {card.label}
          </div>
          <div
            style={{
              marginTop: 8,
              fontSize: 26,
              fontWeight: 600,
              color: isHi ? tone.solid : C.inkMuted,
              letterSpacing: -0.3,
              whiteSpace: 'nowrap',
            }}
          >
            {card.note}
          </div>
        </div>
        <div style={{display: 'flex', alignItems: 'flex-end', gap: 14, flex: 'none'}}>
          <div
            style={{
              fontSize: 78,
              fontWeight: 900,
              lineHeight: 0.95,
              color: isHi ? tone.solid : C.ink,
              letterSpacing: -3.4,
              fontVariantNumeric: 'tabular-nums',
            }}
          >
            {card.amount}
          </div>
          <div
            style={{
              fontSize: 27,
              fontWeight: 700,
              color: isHi ? tone.solid : C.inkSoft,
              paddingBottom: 6,
            }}
          >
            {card.unit}
          </div>
        </div>
      </div>

      <div
        style={{
          marginTop: 28,
          height: 16,
          borderRadius: 999,
          background: C.track,
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            width: `${Math.min(1, Math.max(0, card.ratio)) * 100 * grow}%`,
            height: '100%',
            borderRadius: 999,
            background: tone.solid,
          }}
        />
      </div>
    </div>
  );
};

export const CompareScene: React.FC<SceneProps> = ({p, dur, at}) => {
  const cardAt = [0, 1, 2].map((i) => compareCardAt(i, dur, at));
  const footnoteAt = compareFootnoteAt(dur, at);

  return (
    <SceneShell dur={dur} padding="150px 88px 170px">
      <Reveal at={0} distance={18}>
        <Kicker color={C.blue}>{p.compareKicker}</Kicker>
      </Reveal>

      <Reveal at={4} distance={24} style={{marginTop: 28}}>
        <div
          style={{
            fontSize: 64,
            fontWeight: 800,
            color: C.ink,
            lineHeight: 1.24,
            letterSpacing: -1.9,
            whiteSpace: 'pre-line',
            wordBreak: 'keep-all',
          }}
        >
          {p.compareTitle}
        </div>
      </Reveal>

      <div style={{marginTop: 48, display: 'flex', flexDirection: 'column', gap: 26}}>
        {p.cards.map((card, i) => (
          <Card key={card.label} card={card} index={i} at={cardAt[i]} />
        ))}
      </div>

      <Reveal at={footnoteAt} distance={16} style={{marginTop: 44}}>
        <div style={{display: 'flex', gap: 16, alignItems: 'flex-start'}}>
          <AlertIcon color={C.blue} />
          <div
            style={{
              fontSize: 29,
              fontWeight: 500,
              color: C.inkMuted,
              lineHeight: 1.5,
              letterSpacing: -0.2,
              wordBreak: 'keep-all',
            }}
          >
            {p.compareFootnote}
          </div>
        </div>
      </Reveal>
    </SceneShell>
  );
};
