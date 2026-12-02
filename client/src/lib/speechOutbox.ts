export interface SpeechMessage { segmentId: string; text: string; isFinal: boolean }

/** Keep finals until the server echoes them. Replays are safe because the server deduplicates IDs. */
export class SpeechOutbox {
  private finals = new Map<string, SpeechMessage>();
  private acknowledged = new Set<string>();
  private sent = new Map<string, number>();
  private joined = false;
  private lastInterimAt = 0;

  constructor(private send: (message: SpeechMessage) => void) {}

  setJoined(joined: boolean) {
    this.joined = joined;
    this.sent.clear();
  }

  accept(message: SpeechMessage) {
    if (this.acknowledged.has(message.segmentId)) return;
    if (message.isFinal) this.finals.set(message.segmentId, message);
    else if (this.joined && this.finals.size === 0 && Date.now() - this.lastInterimAt >= 100) {
      this.lastInterimAt = Date.now();
      this.send(message);
    }
  }

  acknowledge(id: string) { this.acknowledged.add(id); this.finals.delete(id); this.sent.delete(id); }
  clear() { this.finals.clear(); this.sent.clear(); this.acknowledged.clear(); }
  get size() { return this.finals.size; }

  /** One final per tick avoids overflowing the server's socket rate limit after a long outage. */
  pump() {
    if (!this.joined) return;
    for (const [id, message] of this.finals) {
      const lastSent = this.sent.get(id);
      if (lastSent === undefined || Date.now() - lastSent >= 2000) {
        this.sent.set(id, Date.now());
        this.send(message);
        break;
      }
    }
  }
}
