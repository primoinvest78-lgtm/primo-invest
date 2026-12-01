"use client";

import { gsap } from "gsap";
import { useEffect, useRef } from "react";


/**
 * Contagem crescente (count up) padrão do Primo Invest para indicadores de
 * destaque: começa em zero e conta até o valor real, com desaceleração
 * suave (ease-out), terminando exatamente no texto original recebido.
 *
 * Regras de comportamento:
 * - Só começa quando o número entra na tela (no celular os cartões ficam
 *   empilhados — sem isso a contagem terminava antes de o usuário rolar).
 * - Uma vez por visita ao módulo: ao navegar e voltar, o componente é
 *   montado de novo e conta outra vez.
 * - Se o valor muda depois (atualização automática), vai do número atual
 *   ao novo, sem voltar a zero.
 * - "Reduzir movimento" do aparelho: ver RESPECT_REDUCED_MOTION.
 * - Não mexe no layout: o valor final fica reservado de forma invisível e a
 *   contagem é desenhada por cima, no mesmo espaço.
 * - Texto que não é um número simples ("3 de 5", "—") aparece direto.
 */

type Parsed = {
  sign: 1 | -1;
  prefix: string;
  suffix: string;
  target: number;
  decimals: number;
  grouping: boolean;
};

function parseValue(value: string): Parsed | null {
  const prefixMatch = value.match(/^[^\d]*/);
  let prefix = prefixMatch ? prefixMatch[0] : "";
  const suffixMatch = value.slice(prefix.length).match(/[^\d]*$/);
  const suffix = suffixMatch ? suffixMatch[0] : "";
  const numericPortion = value.slice(prefix.length, value.length - suffix.length);

  // Só números no padrão pt-BR: dígitos, "." de milhar e "," decimal.
  if (!numericPortion || !/^\d{1,3}(\.\d{3})*(,\d+)?$|^\d+(,\d+)?$/.test(numericPortion)) {
    return null;
  }

  let sign: 1 | -1 = 1;
  const minus = prefix.match(/^\s*[-−]/);
  if (minus) {
    sign = -1;
    prefix = prefix.slice(minus[0].length);
  }

  const decimalMatch = numericPortion.match(/,(\d+)$/);
  const decimals = decimalMatch ? decimalMatch[1].length : 0;
  const target = Number(numericPortion.replace(/\./g, "").replace(",", "."));
  if (!Number.isFinite(target) || target === 0) return null;

  return {
    sign,
    prefix,
    suffix,
    target: target * sign,
    decimals,
    grouping: numericPortion.includes(".") || target < 1000,
  };
}

function formatFrame(p: Parsed, n: number) {
  const abs = new Intl.NumberFormat("pt-BR", {
    minimumFractionDigits: p.decimals,
    maximumFractionDigits: p.decimals,
    useGrouping: p.grouping,
  }).format(Math.abs(n));
  const negative = n < 0 && Number(abs.replace(/\D/g, "")) !== 0;
  return `${negative ? "-" : ""}${p.prefix}${abs}${p.suffix}`;
}

/**
 * Respeitar "reduzir movimento" do aparelho? Desligado por decisão do
 * negócio: com a opção ligada (comum no Windows), ninguém via a contagem.
 * Para respeitar, troque para `true`.
 */
const RESPECT_REDUCED_MOTION = false;

function prefersReducedMotion() {
  return (
    RESPECT_REDUCED_MOTION &&
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
  );
}

export function AnimatedNumber({
  value,
  className,
  duration = 1.4,
}: {
  /** Valor já formatado (ex: "R$ 48.750.320,00", "184", "18,75%", "-R$ 1.200,00"). */
  value: string;
  className?: string;
  /** Segundos (padrão 1,4 s — faixa executiva de 1,0 a 1,6 s). */
  duration?: number;
}) {
  const wrapRef = useRef<HTMLSpanElement>(null);
  const textRef = useRef<HTMLSpanElement>(null);
  const shown = useRef(0); // número desenhado agora
  const started = useRef(false); // já entrou na tela nesta visita
  const tweenRef = useRef<gsap.core.Tween | null>(null);

  const parsed = parseValue(value);

  useEffect(() => {
    const el = textRef.current;
    const wrap = wrapRef.current;
    if (!el || !wrap) return;

    tweenRef.current?.kill();

    if (!parsed) {
      el.textContent = value;
      return;
    }

    if (prefersReducedMotion()) {
      el.textContent = value;
      shown.current = parsed.target;
      started.current = true;
      return;
    }

    const run = () => {
      const counter = { n: shown.current };
      tweenRef.current = gsap.to(counter, {
        n: parsed.target,
        duration,
        ease: "power2.out",
        onUpdate: () => {
          shown.current = counter.n;
          el.textContent = formatFrame(parsed, counter.n);
        },
        onComplete: () => {
          shown.current = parsed.target;
          el.textContent = value; // termina exatamente no texto original
        },
      });
    };

    // Valor mudou depois de já ter contado: segue do número atual.
    if (started.current) {
      run();
      return () => {
        tweenRef.current?.kill();
      };
    }

    // Primeira vez: espera o número aparecer na tela.
    if (typeof IntersectionObserver === "undefined") {
      started.current = true;
      run();
      return () => {
        tweenRef.current?.kill();
      };
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          observer.disconnect();
          started.current = true;
          run();
        }
      },
      { threshold: 0.35 },
    );
    observer.observe(wrap);

    return () => {
      observer.disconnect();
      tweenRef.current?.kill();
    };
    // `parsed` deriva de `value`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, duration]);

  if (!parsed) {
    return <span className={className}>{value}</span>;
  }

  return (
    <span ref={wrapRef} className={`relative inline-grid max-w-full grid-cols-[minmax(0,1fr)]${className ? ` ${className}` : ""}`}>
      {/* Reserva o espaço do valor final (sem pulo de layout). */}
      <span
        aria-hidden
        className="invisible col-start-1 row-start-1 min-w-0"
      >
        {value}
      </span>
      <span
        ref={textRef}
        aria-hidden
        className="col-start-1 row-start-1 min-w-0"
      >
        {formatFrame(parsed, 0)}
      </span>
      <span className="sr-only">{value}</span>
    </span>
  );
}
