"use client";

import { useEffect, useRef } from "react";
import { createChipScene, type ChipTone } from "./liveChipScene";
import { subscribeQuotes } from "./quotesFeed";
import styles from "./LiveChip.module.css";

/*
 * Animated chip illustration. The canvas is decorative. Under reduced motion
 * it draws one still frame.
 *
 * tone="light" (default) is the cream boxed version. tone="dark" is for a dark
 * photo: no background, white ink, and the wires, dot grid and bits fade out
 * toward the edges. Its ticker tags draw on a second canvas outside that fade.
 */

type Props = { tone?: ChipTone };

export default function LiveChip({ tone = "light" }: Props) {
  const dark = tone === "dark";
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const tagCanvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const stage = stageRef.current;
    const cv = canvasRef.current;
    if (!stage || !cv) return;
    const mono =
      getComputedStyle(document.documentElement).getPropertyValue("--font-mono").trim() ||
      "ui-monospace, Menlo, monospace";
    const scene = createChipScene(cv, mono, { tone, tagCanvas: tagCanvasRef.current });
    if (!scene) return;

    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let paused = motion.matches;
    let onScreen = false;
    let raf = 0;
    let last = 0;

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - (last || now)) / 1000);
      last = now;
      scene.step(dt);
      raf = requestAnimationFrame(frame);
    };
    // Run the loop only without reduced motion, on screen and in a visible tab.
    const sync = () => {
      const run = !paused && onScreen && !document.hidden;
      if (run && !raf) {
        last = 0;
        raf = requestAnimationFrame(frame);
      } else if (!run && raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
    };

    scene.resize();
    if (paused) scene.still();
    else scene.redraw();

    const onMotionChange = () => {
      paused = motion.matches;
      sync();
    };
    motion.addEventListener("change", onMotionChange);

    const resizeObserver = new ResizeObserver(() => {
      scene.resize();
      if (!raf) scene.redraw();
    });
    resizeObserver.observe(cv);

    const intersectionObserver = new IntersectionObserver((entries) => {
      onScreen = entries[entries.length - 1].isIntersecting;
      sync();
    });
    intersectionObserver.observe(stage);

    document.addEventListener("visibilitychange", sync);

    // The canvas only picks up the web font once it has loaded.
    let alive = true;
    Promise.all([document.fonts.load(`600 12px ${mono}`), document.fonts.load(`700 11px ${mono}`)])
      .catch(() => undefined)
      .then(() => {
        if (alive && !raf) scene.redraw();
      });

    // Real quotes for the ticker chips. Without any, the chips stay hidden.
    const stopQuotes = subscribeQuotes((quotes) => {
      scene.setQuotes(quotes);
      if (!raf) scene.redraw();
    });

    const onMove = (e: PointerEvent) => scene.pointerMove(e);
    const onLeave = () => scene.pointerLeave();
    const onUp = (e: PointerEvent) => scene.pointerUp(e);
    cv.addEventListener("pointermove", onMove);
    cv.addEventListener("pointerdown", onMove);
    cv.addEventListener("pointerleave", onLeave);
    cv.addEventListener("pointercancel", onLeave);
    cv.addEventListener("pointerup", onUp);

    return () => {
      alive = false;
      stopQuotes();
      cancelAnimationFrame(raf);
      raf = 0;
      motion.removeEventListener("change", onMotionChange);
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
      document.removeEventListener("visibilitychange", sync);
      cv.removeEventListener("pointermove", onMove);
      cv.removeEventListener("pointerdown", onMove);
      cv.removeEventListener("pointerleave", onLeave);
      cv.removeEventListener("pointercancel", onLeave);
      cv.removeEventListener("pointerup", onUp);
    };
  }, [tone]);

  return (
    <div className={`${styles.wrap} ${dark ? styles.dark : ""}`} data-reveal="off">
      <div ref={stageRef} className={styles.stage}>
        <canvas ref={canvasRef} aria-hidden="true" className={styles.canvas} />
        {dark && <canvas ref={tagCanvasRef} aria-hidden="true" className={styles.tags} />}
      </div>
    </div>
  );
}
