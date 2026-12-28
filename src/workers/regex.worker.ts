import { type RegexJob, type RegexResult, runRegex } from "@/lib/dev/regex";
import { serve } from "./serve";

serve<RegexJob, RegexResult>(async (job) => runRegex(job));
