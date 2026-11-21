import { useEffect, useState } from 'react';

interface ConfettiBurstProps {
  triggerKey: number;
  styleMode?: 'fountain' | 'burst' | 'rain';
}

interface Particle {
  id: number;
  left: number;
  color: string;
  delay: number;
  dx: number;
  dy: number;
  rotate: number;
}

const COLORS = ['#F97316', '#FB7185', '#10B981', '#06B6D4', '#A855F7', '#FACC15'];

export function ConfettiBurst({ triggerKey, styleMode = 'fountain' }: ConfettiBurstProps) {
  const [particles, setParticles] = useState<Particle[]>([]);

  useEffect(() => {
    if (triggerKey <= 0) return;
    const generated: Particle[] = Array.from({ length: 28 }, (_, i) => ({
      id: i,
      left: styleMode === 'rain' ? Math.random() * 100 : 35 + Math.random() * 30,
      color: COLORS[i % COLORS.length],
      delay: Math.random() * 180,
      dx: (Math.random() - 0.5) * 240,
      dy: styleMode === 'rain' ? 340 + Math.random() * 160 : -(160 + Math.random() * 180),
      rotate: Math.random() * 540
    }));
    setParticles(generated);
    const timer = setTimeout(() => setParticles([]), 1300);
    return () => clearTimeout(timer);
  }, [triggerKey, styleMode]);

  if (!particles.length) return null;

  return (
    <div className="pointer-events-none fixed inset-0 z-50 overflow-hidden">
      {particles.map((p) => (
        <span
          key={p.id}
          className="absolute block w-2.5 h-2.5 rounded-sm transition-all duration-1000 ease-out"
          style={{
            left: `${p.left}%`,
            top: styleMode === 'rain' ? '8%' : '75%',
            backgroundColor: p.color,
            transform: `translate(${p.dx}px, ${p.dy}px) rotate(${p.rotate}deg)`,
            opacity: 0,
            transitionDelay: `${p.delay}ms`,
            animation: 'none'
          }}
          ref={(el) => {
            if (!el) return;
            requestAnimationFrame(() => {
              el.style.opacity = '1';
              requestAnimationFrame(() => {
                el.style.opacity = '0';
              });
            });
          }}
        />
      ))}
    </div>
  );
}
