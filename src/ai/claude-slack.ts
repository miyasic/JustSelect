import { setTimeout as delay } from "node:timers/promises";
import { AppError } from "./failures";

const backoff = [1500, 3000, 5000];

export async function retryClaudeSlack(
  read: () => Promise<string>,
  signal: AbortSignal,
  deadline: number,
  wait = (ms: number) => delay(ms, undefined, { signal }),
): Promise<string> {
  for (let attempt = 0; ; attempt++) {
    signal.throwIfAborted();
    if (Date.now() >= deadline) throw new AppError("slackPending", "", "claude");
    try {
      return await read();
    } catch (error) {
      signal.throwIfAborted();
      if (!(error instanceof AppError) || error.kind !== "slackPending") throw error;
      const ms = backoff[attempt];
      if (!ms || Date.now() + ms >= deadline) throw error;
      await wait(ms);
    }
  }
}
