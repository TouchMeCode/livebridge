import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SpeechOutbox, type SpeechMessage } from '../client/src/lib/speechOutbox';

test('finals wait for join and echo; replay after a disconnect is safe and paced', () => {
  const sent: SpeechMessage[] = [];
  const queue = new SpeechOutbox((message) => sent.push(message));
  queue.accept({ segmentId: 'a', text: 'interim offline', isFinal: false });
  queue.accept({ segmentId: 'a', text: 'first final', isFinal: true });
  queue.accept({ segmentId: 'b', text: 'second final', isFinal: true });
  queue.pump(); assert.equal(sent.length, 0);
  queue.setJoined(true); queue.pump(); assert.deepEqual(sent.map((s) => s.segmentId), ['a']);
  queue.pump(); assert.equal(sent.length, 2);
  queue.acknowledge('a'); queue.setJoined(false); queue.pump(); assert.equal(sent.length, 2);
  queue.setJoined(true); queue.pump(); assert.equal(sent.at(-1)?.segmentId, 'b');
  queue.acknowledge('b'); assert.equal(queue.size, 0);
  queue.clear(); queue.pump(); assert.equal(sent.length, 3);
});

test('a dropped final is retried after two seconds without waiting for reconnect', (t) => {
  let now = 10000;
  t.mock.method(Date, 'now', () => now);
  const sent: SpeechMessage[] = [];
  const queue = new SpeechOutbox((message) => sent.push(message));
  queue.setJoined(true);
  queue.accept({ segmentId: 'lost', text: 'final', isFinal: true });
  queue.pump(); now += 1999; queue.pump(); assert.equal(sent.length, 1);
  now++; queue.pump(); assert.equal(sent.length, 2);
  queue.acknowledge('lost'); now += 2000; queue.pump(); assert.equal(sent.length, 2);
  queue.accept({ segmentId: 'lost', text: 'final', isFinal: true });
  queue.pump(); assert.equal(queue.size, 0, 'recognizer replay after acknowledgement must not requeue a completed final');
  assert.equal(sent.length, 2);
});
