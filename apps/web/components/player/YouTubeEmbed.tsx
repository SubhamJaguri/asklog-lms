"use client";

import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import { loadYouTube } from "@/lib/youtube";
import styles from "./YouTubeEmbed.module.css";

export interface YouTubeEmbedHandle {
  /** Plays from `seconds` into the video. */
  seekTo(seconds: number): void;
  /** Plays on from where it is, past the end it was held to. */
  release(): void;
}

interface Props {
  /** The YouTube video id. */
  youtubeId: string;
  title: string;
  /** Where playback starts, in seconds. */
  start: number;
  /** Where the embed stops. Undefined plays the whole video. */
  end?: number;
  /** Heard about twice a second while playing, with the time in the video. */
  onTime?: (seconds: number) => void;
  /** Heard when playback reaches `end`, or the end of the video. */
  onEnded?: () => void;
}

/**
 * The YouTube embed, held to a section's start and end. It plays from
 * youtube-nocookie.com and never autoplays: the learner presses play.
 */
export const YouTubeEmbed = forwardRef<YouTubeEmbedHandle, Props>(function YouTubeEmbed(
  { youtubeId, title, start, end, onTime, onEnded },
  ref,
) {
  const host = useRef<HTMLDivElement>(null);
  const player = useRef<YT.Player | undefined>(undefined);
  const listeners = useRef({ onTime, onEnded });
  listeners.current = { onTime, onEnded };

  useEffect(() => {
    let cancelled = false;
    let timer: number | undefined;
    const tick = () => listeners.current.onTime?.(player.current?.getCurrentTime() ?? start);

    loadYouTube().then((yt) => {
      if (cancelled || !host.current) return;
      const target = document.createElement("div");
      host.current.replaceChildren(target);
      player.current = new yt.Player(target, {
        host: "https://www.youtube-nocookie.com",
        videoId: youtubeId,
        playerVars: { start: Math.floor(start), end, playsinline: 1, rel: 0 },
        events: {
          onReady: (event) => event.target.getIframe().setAttribute("title", title),
          onStateChange: (event) => {
            window.clearInterval(timer);
            if (event.data === yt.PlayerState.PLAYING) timer = window.setInterval(tick, 500);
            if (event.data === yt.PlayerState.PAUSED) tick();
            if (event.data === yt.PlayerState.ENDED) listeners.current.onEnded?.();
          },
        },
      });
    });

    return () => {
      cancelled = true;
      window.clearInterval(timer);
      player.current?.destroy();
      player.current = undefined;
    };
    // A new player for each video or range; title changes alone do not reload it.
  }, [youtubeId, start, end]);

  useImperativeHandle(ref, () => ({
    seekTo(seconds) {
      const p = player.current;
      if (!p) return;
      if (end !== undefined && seconds >= end) return;
      p.seekTo(seconds, true);
      p.playVideo();
    },
    release() {
      const p = player.current;
      if (!p) return;
      const at = p.getCurrentTime();
      p.loadVideoById({ videoId: youtubeId, startSeconds: at });
    },
  }));

  return <div ref={host} className={styles.embed} />;
});
