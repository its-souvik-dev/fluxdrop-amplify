import cronstrue from "cronstrue";
import { CronExpressionParser } from "cron-parser";

export function readCron(text: string, tz: string, count = 5, from = new Date()): { says: string; next: number[] } {
  const s = text.trim().replace(/\s+/g, " ");
  const n = s.split(" ").length;
  if (!s.startsWith("@") && n !== 5 && n !== 6) throw new Error(`A schedule has five parts: minute, hour, day, month and weekday. This has ${n}.`);
  let says: string, next: number[];
  try {
    const it = CronExpressionParser.parse(s, { tz, currentDate: from });
    next = Array.from({ length: count }, () => it.next().getTime());
    says = cronstrue.toString(s, { use24HourTimeFormat: true, verbose: true });
  } catch (e) { throw new Error(`${String(e instanceof Error ? e.message : e).replace(/^Error: /, "").replace(/\.?$/, "")}.`); }
  return { says, next };
}
