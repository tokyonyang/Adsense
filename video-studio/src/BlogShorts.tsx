import React from 'react';
import {
  AbsoluteFill,
  Easing,
  interpolate,
  Sequence,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import type {BlogShortProps, CompareCard} from './props';
import {defaultProps} from './props';

/** 장면 길이 (30fps 기준) — 합계 450프레임 = 15초 */
export const HOOK_DUR = 150;
export const COMPARE_DUR = 180;
export const TAKEAWAY_DUR = 120;
export const TOTAL_DUR = HOOK_DUR + COMPARE_DUR + TAKEAWAY_DUR;

/** GitHub Actions 러너에 apt로 설치하는 Noto Sans CJK KR을 최우선으로 쓴다. */
const FONT =
  '"Noto Sans CJK KR", "Noto Sans KR", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';

const clamp = (value: number) => Math.min(1, Math.max(0, value));

const fade = (frame: number, from: number, to: number) =>
  interpolate(frame, [from, to], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.out(Easing.cubic),
  });

/** 아래에서 위로 올라오며 나타나는 텍스트 */
const Rise: React.FC<{
  progress: number;
  children: React.ReactNode;
  style?: React.CSSProperties;
  distance?: number;
}> = ({progress, children, style, distance = 60}) => {
  const p = clamp(progress);
  return (
    <div style={{overflow: 'hidden', ...style}}>
      <div
        style={{
          transform: `translateY(${(1 - p) * distance}px)`,
          opacity: p,
        }}
      >
        {children}
      </div>
    </div>
  );
};

const Backdrop: React.FC<{accent: string}> = ({accent}) => {
  const frame = useCurrentFrame();
  const t = interpolate(frame, [0, TOTAL_DUR], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  return (
    <AbsoluteFill
      style={{
        background: 'linear-gradient(168deg, #080D18 0%, #0D1A2E 46%, #06090F 100%)',
      }}
    >
      <div
        style={{
          position: 'absolute',
          top: -320 + t * 60,
          right: -280,
          width: 980,
          height: 980,
          borderRadius: '50%',
          background: `radial-gradient(circle, ${accent}2E 0%, ${accent}00 66%)`,
        }}
      />
      <div
        style={{
          position: 'absolute',
          bottom: -360 - t * 50,
          left: -300,
          width: 1080,
          height: 1080,
          borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(96,165,250,0.22) 0%, rgba(96,165,250,0) 66%)',
        }}
      />
      <div
        style={{
          position: 'absolute',
          inset: 0,
          backgroundImage:
            'linear-gradient(rgba(255,255,255,0.03) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.03) 1px, transparent 1px)',
          backgroundSize: '96px 96px',
          WebkitMaskImage: 'radial-gradient(circle at 50% 42%, #000 0%, transparent 72%)',
          maskImage: 'radial-gradient(circle at 50% 42%, #000 0%, transparent 72%)',
        }}
      />
    </AbsoluteFill>
  );
};

const TopBar: React.FC<{brand: string; category: string; accent: string}> = ({
  brand,
  category,
  accent,
}) => (
  <div
    style={{
      position: 'absolute',
      top: 104,
      left: 84,
      right: 84,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      fontFamily: FONT,
    }}
  >
    <div style={{display: 'flex', alignItems: 'center', gap: 16}}>
      <div
        style={{
          width: 22,
          height: 22,
          borderRadius: 6,
          background: accent,
          boxShadow: `0 0 24px ${accent}80`,
        }}
      />
      <div style={{fontSize: 38, fontWeight: 800, color: '#F4F8FF', letterSpacing: -0.5}}>
        {brand}
      </div>
    </div>
    <div
      style={{
        fontSize: 28,
        fontWeight: 700,
        color: accent,
        border: `2px solid ${accent}55`,
        background: `${accent}14`,
        padding: '10px 24px',
        borderRadius: 999,
      }}
    >
      {category}
    </div>
  </div>
);

const BottomAnchor: React.FC<{url: string}> = ({url}) => (
  <div
    style={{
      position: 'absolute',
      bottom: 52,
      left: 0,
      right: 0,
      textAlign: 'center',
      fontFamily: FONT,
      fontSize: 26,
      fontWeight: 600,
      letterSpacing: 2,
      color: 'rgba(160,180,205,0.45)',
    }}
  >
    {url}
  </div>
);

const Progress: React.FC<{accent: string}> = ({accent}) => {
  const frame = useCurrentFrame();
  const width = clamp(frame / TOTAL_DUR) * 100;
  return (
    <div
      style={{
        position: 'absolute',
        left: 0,
        bottom: 0,
        width: '100%',
        height: 10,
        background: 'rgba(255,255,255,0.07)',
      }}
    >
      <div
        style={{
          width: `${width}%`,
          height: '100%',
          background: `linear-gradient(90deg, ${accent}, #60A5FA)`,
        }}
      />
    </div>
  );
};

const HookScene: React.FC<{p: BlogShortProps}> = ({p}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const accent = p.accent;

  const numPop = spring({frame: frame - 20, fps, config: {damping: 16, stiffness: 90, mass: 1}});
  const exit = interpolate(frame, [HOOK_DUR - 12, HOOK_DUR], [1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  return (
    <AbsoluteFill
      style={{
        fontFamily: FONT,
        padding: '210px 84px 150px',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        opacity: exit,
      }}
    >
      <Rise progress={fade(frame, 2, 26)}>
        <div style={{fontSize: 34, fontWeight: 700, color: accent, letterSpacing: 3}}>
          퇴직금 계산, 이 한 장면
        </div>
      </Rise>

      <Rise progress={fade(frame, 8, 34)} style={{marginTop: 34}}>
        <div style={{fontSize: 66, fontWeight: 700, color: '#C3D0E2', letterSpacing: -1.6}}>
          {p.hookTop}
        </div>
      </Rise>

      <div
        style={{
          marginTop: 18,
          display: 'flex',
          alignItems: 'flex-end',
          gap: 18,
          transform: `scale(${0.86 + numPop * 0.14})`,
          transformOrigin: 'left bottom',
          opacity: clamp(numPop * 1.4),
        }}
      >
        <div
          style={{
            fontSize: 244,
            fontWeight: 900,
            color: '#FFFFFF',
            lineHeight: 1,
            letterSpacing: -8,
          }}
        >
          {p.hookBigNumber}
        </div>
        <div
          style={{
            fontSize: 86,
            fontWeight: 800,
            color: accent,
            lineHeight: 1.15,
            paddingBottom: 24,
          }}
        >
          {p.hookUnit}
        </div>
      </div>

      <Rise progress={fade(frame, 34, 54)} style={{marginTop: 10}}>
        <div style={{fontSize: 40, fontWeight: 600, color: '#8598B0', letterSpacing: -0.4}}>
          {p.hookLabel}
        </div>
      </Rise>

      <div
        style={{
          marginTop: 62,
          height: 4,
          width: 110,
          background: accent,
          borderRadius: 4,
          opacity: fade(frame, 40, 60),
          transform: `scaleX(${fade(frame, 40, 64)})`,
          transformOrigin: 'left',
        }}
      />

      <Rise progress={fade(frame, 50, 76)} style={{marginTop: 56}}>
        <div
          style={{
            background: 'rgba(255,255,255,0.055)',
            borderLeft: `8px solid ${accent}`,
            borderRadius: 26,
            padding: '40px 44px',
            fontSize: 48,
            fontWeight: 600,
            color: '#E8EFF8',
            lineHeight: 1.5,
            whiteSpace: 'pre-line',
            wordBreak: 'keep-all',
            letterSpacing: -0.8,
          }}
        >
          {p.hookSub}
        </div>
      </Rise>
    </AbsoluteFill>
  );
};

const Card: React.FC<{
  card: CompareCard;
  index: number;
  progress: number;
  accent: string;
}> = ({card, index, progress, accent}) => {
  const enter = clamp(progress);
  const grow = clamp((progress - 0.25) / 0.75);
  const isHi = Boolean(card.highlight);

  return (
    <div
      style={{
        opacity: enter,
        transform: `translateY(${(1 - enter) * 46}px)`,
        background: isHi
          ? `linear-gradient(120deg, ${accent}24 0%, rgba(255,255,255,0.05) 100%)`
          : 'rgba(255,255,255,0.05)',
        border: `2px solid ${isHi ? `${accent}88` : 'rgba(255,255,255,0.09)'}`,
        borderRadius: 30,
        padding: '38px 40px 34px',
        boxShadow: isHi ? `0 18px 60px ${accent}1F` : 'none',
      }}
    >
      <div style={{display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between'}}>
        <div style={{display: 'flex', flexDirection: 'column', gap: 8, maxWidth: 520}}>
          <div
            style={{
              fontSize: 42,
              fontWeight: 800,
              color: isHi ? '#FFFFFF' : '#DCE6F3',
              letterSpacing: -0.8,
            }}
          >
            {card.label}
          </div>
          <div style={{fontSize: 28, fontWeight: 600, color: '#8397AF', letterSpacing: -0.3}}>
            {card.note}
          </div>
        </div>
        <div style={{display: 'flex', alignItems: 'flex-end', gap: 8, paddingBottom: 2}}>
          <div
            style={{
              fontSize: 80,
              fontWeight: 900,
              lineHeight: 1,
              color: isHi ? accent : '#FFFFFF',
              letterSpacing: -3,
            }}
          >
            {card.amount}
          </div>
          <div
            style={{
              fontSize: 30,
              fontWeight: 700,
              color: isHi ? accent : '#9FB0C6',
              paddingBottom: 8,
            }}
          >
            {card.unit}
          </div>
        </div>
      </div>

      <div
        style={{
          marginTop: 32,
          height: 14,
          borderRadius: 999,
          background: 'rgba(255,255,255,0.08)',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            width: `${clamp(card.ratio) * 100 * grow}%`,
            height: '100%',
            borderRadius: 999,
            background: isHi
              ? `linear-gradient(90deg, ${accent}, #B9FFE0)`
              : 'linear-gradient(90deg, rgba(255,255,255,0.55), rgba(255,255,255,0.25))',
          }}
        />
      </div>
    </div>
  );
};

const CompareScene: React.FC<{p: BlogShortProps}> = ({p}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const accent = p.accent;
  const exit = interpolate(frame, [COMPARE_DUR - 10, COMPARE_DUR], [1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  return (
    <AbsoluteFill
      style={{
        fontFamily: FONT,
        padding: '190px 84px 150px',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        opacity: exit,
      }}
    >
      <Rise progress={fade(frame, 0, 22)}>
        <div style={{fontSize: 30, fontWeight: 800, color: accent, letterSpacing: 4}}>
          {p.compareKicker}
        </div>
      </Rise>
      <Rise progress={fade(frame, 6, 30)} style={{marginTop: 18}}>
        <div
          style={{
            fontSize: 62,
            fontWeight: 800,
            color: '#FFFFFF',
            lineHeight: 1.28,
            letterSpacing: -1.6,
            whiteSpace: 'pre-line',
            wordBreak: 'keep-all',
          }}
        >
          {p.compareTitle}
        </div>
      </Rise>

      <div style={{marginTop: 52, display: 'flex', flexDirection: 'column', gap: 26}}>
        {p.cards.map((card, i) => {
          const start = 24 + i * 14;
          const s = spring({
            frame: frame - start,
            fps,
            config: {damping: 200, stiffness: 90, mass: 1},
          });
          return <Card key={card.label} card={card} index={i} progress={s} accent={accent} />;
        })}
      </div>

      <Rise progress={fade(frame, 96, 120)} style={{marginTop: 40}}>
        <div
          style={{
            display: 'flex',
            gap: 18,
            fontSize: 30,
            fontWeight: 600,
            color: '#91A4BC',
            lineHeight: 1.5,
            wordBreak: 'keep-all',
            letterSpacing: -0.3,
          }}
        >
          <div style={{color: accent, fontWeight: 900}}>!</div>
          <div>{p.compareFootnote}</div>
        </div>
      </Rise>
    </AbsoluteFill>
  );
};

const TakeawayScene: React.FC<{p: BlogShortProps}> = ({p}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const accent = p.accent;
  const cta = spring({frame: frame - 62, fps, config: {damping: 200, stiffness: 80}});

  return (
    <AbsoluteFill
      style={{
        fontFamily: FONT,
        padding: '200px 84px 150px',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
      }}
    >
      <Rise progress={fade(frame, 0, 20)}>
        <div
          style={{
            display: 'inline-flex',
            alignSelf: 'flex-start',
            fontSize: 28,
            fontWeight: 800,
            color: accent,
            border: `2px solid ${accent}66`,
            background: `${accent}14`,
            padding: '10px 26px',
            borderRadius: 999,
            letterSpacing: 2,
          }}
        >
          {p.takeawayKicker}
        </div>
      </Rise>

      <Rise progress={fade(frame, 8, 36)} style={{marginTop: 40}}>
        <div
          style={{
            fontSize: 86,
            fontWeight: 900,
            color: '#FFFFFF',
            lineHeight: 1.3,
            letterSpacing: -2.6,
            whiteSpace: 'pre-line',
            wordBreak: 'keep-all',
          }}
        >
          {p.takeawayTitle}
        </div>
      </Rise>

      <div
        style={{
          marginTop: 44,
          height: 5,
          width: 150,
          borderRadius: 4,
          background: accent,
          opacity: fade(frame, 30, 50),
          transform: `scaleX(${fade(frame, 30, 56)})`,
          transformOrigin: 'left',
        }}
      />

      <Rise progress={fade(frame, 40, 64)} style={{marginTop: 40}}>
        <div
          style={{
            fontSize: 42,
            fontWeight: 600,
            color: '#C6D3E4',
            lineHeight: 1.58,
            letterSpacing: -0.8,
            whiteSpace: 'pre-line',
            wordBreak: 'keep-all',
          }}
        >
          {p.takeawaySub}
        </div>
      </Rise>

      <div
        style={{
          marginTop: 74,
          opacity: clamp(cta),
          transform: `translateY(${(1 - clamp(cta)) * 40}px)`,
          background: 'rgba(255,255,255,0.055)',
          border: '2px solid rgba(255,255,255,0.10)',
          borderRadius: 30,
          padding: '36px 40px',
        }}
      >
        <div style={{fontSize: 27, fontWeight: 700, color: '#8397AF', letterSpacing: 3}}>
          전체 계산표 · 표 6개
        </div>
        <div style={{fontSize: 52, fontWeight: 900, color: accent, marginTop: 10, letterSpacing: -1}}>
          {p.url}
        </div>
      </div>

      <div
        style={{
          marginTop: 34,
          fontSize: 25,
          fontWeight: 500,
          color: '#5F7288',
          lineHeight: 1.5,
          opacity: fade(frame, 80, 105),
        }}
      >
        {p.source}
      </div>
    </AbsoluteFill>
  );
};

export const BlogShorts: React.FC<BlogShortProps> = (props) => {
  const frame = useCurrentFrame();
  const p = {...defaultProps, ...props};
  const accent = p.accent || defaultProps.accent;

  return (
    <AbsoluteFill style={{backgroundColor: '#070B14'}}>
      <Backdrop accent={accent} />
      <TopBar brand={p.brand} category={p.category} accent={accent} />
      <Sequence name="Hook" from={0} durationInFrames={HOOK_DUR} layout="none">
        <HookScene p={p} />
      </Sequence>
      <Sequence name="Compare" from={HOOK_DUR} durationInFrames={COMPARE_DUR} layout="none">
        <CompareScene p={p} />
      </Sequence>
      <Sequence
        name="Takeaway"
        from={HOOK_DUR + COMPARE_DUR}
        durationInFrames={TAKEAWAY_DUR}
        layout="none"
      >
        <TakeawayScene p={p} />
      </Sequence>
      {frame < HOOK_DUR + COMPARE_DUR ? <BottomAnchor url={p.url} /> : null}
      <Progress accent={accent} />
    </AbsoluteFill>
  );
};
