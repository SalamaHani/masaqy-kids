'use client';

import { useEffect, useRef } from 'react';

/**
 * Lesson video that resumes where the child stopped. The position is saved on pause,
 * when the page is hidden, and every 15 seconds while playing; failures are ignored
 * (resuming is a convenience, never a reason to interrupt the child).
 */
export function LessonVideo({
  lessonId,
  src,
  startAt,
  fallback,
}: {
  lessonId: string;
  src: string;
  startAt: number;
  fallback: string;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  const lastSent = useRef(startAt);

  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    const save = () => {
      const positionSec = Math.floor(video.currentTime);
      if (Math.abs(positionSec - lastSent.current) < 3) return;
      lastSent.current = positionSec;
      void fetch(`/api/learn/position/${lessonId}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ positionSec }),
        keepalive: true,
      }).catch(() => undefined);
    };
    const resume = () => {
      // near the end there is nothing left to resume: start again
      if (startAt > 0 && startAt < video.duration - 5) video.currentTime = startAt;
    };
    const timer = window.setInterval(() => {
      if (!video.paused) save();
    }, 15_000);
    const onHide = () => {
      if (document.visibilityState === 'hidden') save();
    };
    video.addEventListener('loadedmetadata', resume);
    video.addEventListener('pause', save);
    document.addEventListener('visibilitychange', onHide);
    return () => {
      window.clearInterval(timer);
      video.removeEventListener('loadedmetadata', resume);
      video.removeEventListener('pause', save);
      document.removeEventListener('visibilitychange', onHide);
    };
  }, [lessonId, startAt]);

  return (
    <video
      ref={ref}
      controls
      preload="metadata"
      controlsList="nodownload"
      className="w-full rounded-2xl bg-ink"
      src={src}
    >
      {fallback}
    </video>
  );
}
