// ---------------------------------------------------------------------------
// PixelCard — exact TypeScript port of ReactBits PixelCard
// Shape: 300×400 px, 4/5 aspect-ratio, 25px radius, dark border
// On hover: coloured pixel squares bloom outward from centre via canvas.
// On leave:  pixels shrink back and idle.
// A radial-gradient ::before darkens the centre on hover (pure CSS via class).
// ---------------------------------------------------------------------------

import { useEffect, useRef } from 'react';

// ── Pixel particle ────────────────────────────────────────────────────────────

class Pixel {
  width: number;
  height: number;
  ctx: CanvasRenderingContext2D;
  x: number;
  y: number;
  color: string;
  speed: number;
  size: number;
  sizeStep: number;
  minSize: number;
  maxSizeInteger: number;
  maxSize: number;
  delay: number;
  counter: number;
  counterStep: number;
  isIdle: boolean;
  isReverse: boolean;
  isShimmer: boolean;

  constructor(
    canvas: HTMLCanvasElement,
    context: CanvasRenderingContext2D,
    x: number,
    y: number,
    color: string,
    speed: number,
    delay: number,
  ) {
    this.width = canvas.width;
    this.height = canvas.height;
    this.ctx = context;
    this.x = x;
    this.y = y;
    this.color = color;
    this.speed = this.getRandomValue(0.1, 0.9) * speed;
    this.size = 0;
    this.sizeStep = Math.random() * 0.4;
    this.minSize = 0.5;
    this.maxSizeInteger = 2;
    this.maxSize = this.getRandomValue(this.minSize, this.maxSizeInteger);
    this.delay = delay;
    this.counter = 0;
    this.counterStep = Math.random() * 4 + (this.width + this.height) * 0.01;
    this.isIdle = false;
    this.isReverse = false;
    this.isShimmer = false;
  }

  getRandomValue(min: number, max: number) {
    return Math.random() * (max - min) + min;
  }

  draw() {
    const centerOffset = this.maxSizeInteger * 0.5 - this.size * 0.5;
    this.ctx.fillStyle = this.color;
    this.ctx.fillRect(this.x + centerOffset, this.y + centerOffset, this.size, this.size);
  }

  appear() {
    this.isIdle = false;
    if (this.counter <= this.delay) {
      this.counter += this.counterStep;
      return;
    }
    if (this.size >= this.maxSize) {
      this.isShimmer = true;
    }
    if (this.isShimmer) {
      this.shimmer();
    } else {
      this.size += this.sizeStep;
    }
    this.draw();
  }

  disappear() {
    this.isShimmer = false;
    this.counter = 0;
    if (this.size <= 0) {
      this.isIdle = true;
      return;
    } else {
      this.size -= 0.1;
    }
    this.draw();
  }

  shimmer() {
    if (this.size >= this.maxSize) {
      this.isReverse = true;
    } else if (this.size <= this.minSize) {
      this.isReverse = false;
    }
    if (this.isReverse) {
      this.size -= this.speed;
    } else {
      this.size += this.speed;
    }
  }
}

function getEffectiveSpeed(value: number, reducedMotion: boolean): number {
  const throttle = 0.001;
  if (value <= 0 || reducedMotion) return 0;
  if (value >= 100) return 100 * throttle;
  return value * throttle;
}

// ── Props ─────────────────────────────────────────────────────────────────────

export interface PixelCardProps {
  gap?: number;
  speed?: number;
  colors?: string;
  noFocus?: boolean;
  className?: string;
  style?: React.CSSProperties;
  children?: React.ReactNode;
}

// ── Component ─────────────────────────────────────────────────────────────────

export function PixelCard({
  gap = 5,
  speed = 35,
  colors = '#f8fafc,#f1f5f9,#cbd5e1',
  noFocus = false,
  className = '',
  style,
  children,
}: PixelCardProps) {
  const containerRef   = useRef<HTMLDivElement>(null);
  const canvasRef      = useRef<HTMLCanvasElement>(null);
  const pixelsRef      = useRef<Pixel[]>([]);
  const animationRef   = useRef<number>(0);
  const timePrevRef    = useRef<number>(performance.now());
  const reducedMotion  = useRef(
    window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  ).current;

  const initPixels = () => {
    if (!containerRef.current || !canvasRef.current) return;
    const rect   = containerRef.current.getBoundingClientRect();
    const width  = Math.floor(rect.width);
    const height = Math.floor(rect.height);
    const ctx    = canvasRef.current.getContext('2d');
    if (!ctx) return;

    canvasRef.current.width  = width;
    canvasRef.current.height = height;
    canvasRef.current.style.width  = `${width}px`;
    canvasRef.current.style.height = `${height}px`;

    const colorsArray = colors.split(',');
    const pxs: Pixel[] = [];
    const effSpeed = getEffectiveSpeed(speed, reducedMotion);

    for (let x = 0; x < width; x += gap) {
      for (let y = 0; y < height; y += gap) {
        const color    = colorsArray[Math.floor(Math.random() * colorsArray.length)]!;
        const dx       = x - width  / 2;
        const dy       = y - height / 2;
        const distance = Math.sqrt(dx * dx + dy * dy);
        const delay    = reducedMotion ? 0 : distance;
        pxs.push(new Pixel(canvasRef.current, ctx, x, y, color, effSpeed, delay));
      }
    }
    pixelsRef.current = pxs;
  };

  const doAnimate = (fnName: 'appear' | 'disappear') => {
    animationRef.current = requestAnimationFrame(() => doAnimate(fnName));
    const now     = performance.now();
    const elapsed = now - timePrevRef.current;
    if (elapsed < 1000 / 60) return;
    timePrevRef.current = now - (elapsed % (1000 / 60));

    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx || !canvasRef.current) return;
    ctx.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);

    let allIdle = true;
    for (const pixel of pixelsRef.current) {
      pixel[fnName]();
      if (!pixel.isIdle) allIdle = false;
    }
    if (allIdle) cancelAnimationFrame(animationRef.current);
  };

  const handleAnimation = (name: 'appear' | 'disappear') => {
    cancelAnimationFrame(animationRef.current);
    animationRef.current = requestAnimationFrame(() => doAnimate(name));
  };

  const onMouseEnter = () => handleAnimation('appear');
  const onMouseLeave = () => handleAnimation('disappear');
  const onFocus = (e: React.FocusEvent<HTMLDivElement>) => {
    if (e.currentTarget.contains(e.relatedTarget as Node)) return;
    handleAnimation('appear');
  };
  const onBlur = (e: React.FocusEvent<HTMLDivElement>) => {
    if (e.currentTarget.contains(e.relatedTarget as Node)) return;
    handleAnimation('disappear');
  };

  useEffect(() => {
    initPixels();
    const observer = new ResizeObserver(initPixels);
    if (containerRef.current) observer.observe(containerRef.current);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(animationRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gap, speed, colors, noFocus]);

  return (
    <div
      ref={containerRef}
      className={`pixel-card ${className}`}
      style={style}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      onFocus={noFocus ? undefined : onFocus}
      onBlur={noFocus ? undefined : onBlur}
      tabIndex={noFocus ? -1 : 0}
    >
      <canvas
        ref={canvasRef}
        className="pixel-canvas"
      />
      {children}
    </div>
  );
}
