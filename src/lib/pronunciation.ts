// Plays the clips behind pronunciation buttons (see convertPronunciations). One clip at a time across the page.

/**
 * Only Wikimedia's own clips are played: Lemma fetches nothing from anywhere else. Checked here as well as when the
 * buttons are made (convertPronunciations), since a data-audio can also arrive already written into the article's HTML.
 */
export function isWikimediaAudio(url: string): boolean {
  return url.startsWith("https://upload.wikimedia.org/");
}

let audio: HTMLAudioElement | null = null;
let playingButton: HTMLElement | null = null;

export function stopPronunciation() {
  audio?.pause();
  playingButton?.classList.remove("playing");
  playingButton = null;
}

/** Toggles the clip in `button`'s data-audio. */
export function playPronunciation(button: HTMLElement) {
  const wasPlaying = button === playingButton;
  stopPronunciation();
  if (wasPlaying || !button.dataset.audio || !isWikimediaAudio(button.dataset.audio)) return;

  audio = new Audio(button.dataset.audio);
  playingButton = button;
  button.classList.add("playing");
  audio.addEventListener("ended", stopPronunciation, { once: true });
  audio.addEventListener("error", stopPronunciation, { once: true });
  audio.play().catch(stopPronunciation);
}

/** Click handler for containers of Wikipedia HTML. Returns true when the click was a pronunciation button. */
export function handlePronunciationClick(event: MouseEvent): boolean {
  const button = (event.target as Element).closest<HTMLElement>("button.pronounce");
  if (!button) return false;
  event.preventDefault();
  playPronunciation(button);
  return true;
}
