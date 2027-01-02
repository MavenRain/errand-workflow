# job.lang: the rules between the plan and the files of a run

All definitions are pure: they take and give data, `run.lang` does the file and process work. A name that is not in this file is an inner name of job.lang. The entry `api` of `job-test.lang` compares each signature, type and law name here with the source.

## Read this first

- Check a job with `checkStage` of plan.lang AND with `commandReasons` before its first start. plan.lang does not look at the flags.
- A path is only safe if the job name is safe (`safeName` of plan.lang, `checkStage` uses it).
- Write the line in the starts file BEFORE the start. If that write fails, do not start the agent.
- Write a log only with `logBytes`, so that each line has its line break. A cut line refuses the next start of the run.
- Give `pastOf` all files of both folders, also files with a strange name. Do not filter them.
- The times of a record must be in micro-seconds, because `jobRow` divides them.

## Types

- `RunDir = Text`: the real path of the folder of a run, as in stop.lang. `FilePath = Text`.
- `ClaudePath = Text`: the path of the claude program. `Command = List Text`: the program and its arguments.
- `Setup = Prod ClaudePath Seconds`: what each agent start needs from the run.
- `LogName = Text`: the name of a file in `starts/NAME` or `spent/NAME`. `LogBytes = Bytes`: all bytes of that file.
- `LogFile = Prod LogName LogBytes`
- `Logs = Prod (List LogFile) (List LogFile)`: all files of `starts/NAME`, then all files of `spent/NAME`.
- `PastRead = Sum Reasons (List Past)`: left = why the money is not known, right = the past for plan.lang.
- `Bill = Prod Micros (Option Micros)`: (the limit, the sum that was spent). None if a log cannot be read.
- `RunEnd = Sum Unit (Sum Reasons (Sum Reasons (Sum Reasons Reasons)))`: finished, stopped, held, refused, cut. Make it with the functions below.
- `Fate = Sum Ending (Sum Unit Unit)`: the ending of a job, or started without an ending, or never started.
- `JobRow = Prod (Prod StageName JobName) (Prod Fate (Prod Micros Seconds))`: make it with `jobRow`.
- `Report = Prod RunEnd (Prod (List JobRow) Bill)`

## Paths

Law: `lawPaths`.

- `setupPath : RunDir -> FilePath`: `run.json`.
- `jobPath : RunDir -> JobName -> FilePath`: `jobs/NAME.json`.
- `goodPath : RunDir -> JobName -> FilePath`: `results/NAME.json`, for a good record.
- `failedPath : RunDir -> JobName -> FilePath`: `failed/NAME.json`, for a failed record.
- `startsDir : RunDir -> JobName -> FilePath`, `spentDir : RunDir -> JobName -> FilePath`: the two folders for `pastOf`.
- `startsPath : RunDir -> JobName -> Micros -> FilePath`: `starts/NAME/CAP.log`.
- `spentPath : RunDir -> JobName -> Micros -> FilePath`: `spent/NAME/CAP.log`.
- `stderrPath : RunDir -> JobName -> FilePath`, `reportPath : RunDir -> FilePath`
- `runDirs : RunDir -> List FilePath`: the folders to make for each run, without those of stop.lang.
- `jobDirs : RunDir -> JobName -> List FilePath`: the folders to make for each job.

## Job file and setup

- `jobBytes : Job -> Bytes`: JSON with all that `newJob` gets. The start folder is in hex, because a path can have bytes that are not text.
- `jobOfBytes : Bytes -> Option Job`: the same job with the same key. None for a cut file, a missing field, a wrong type or an unknown effort. Laws: `lawJobFile`, `lawBadJobFile`.
- `newSetup : ClaudePath -> Seconds -> Setup`, `setupClaude : Setup -> ClaudePath`, `setupSeconds : Setup -> Seconds`
- `setupBytes : Setup -> Bytes`, `setupOfBytes : Bytes -> Option Setup`: the same for `run.json`. Law: `lawSetup`.

## Command

- `claudeArgv : ClaudePath -> RunDir -> Job -> Command`: the command of the trial, with `--effort` and `--agent` from the job. Without an agent type there is no `--agent`. Start it in `jobFolder`. Law: `lawClaudeArgv`.
- `forbidden : List Text`: the words that make claude ask less or load less. Law: `lawNoLooseFlag`.
- `commandReasons : Job -> Reasons`: forbidden words in the flags, words for an old session or a second model (`--resume`, `--fallback-model`), words that the runner sets itself, and a prompt that starts with `-`. Empty if all is good. It does not read a settings file, a JSON escape such as `\u0061`, or short options in one word such as `-rabc` or `-pc`. Law: `lawCommandReasons`.

## Money on disk

- `logName : Micros -> LogName`: the file name for a cap.
- `capOfLog : LogName -> Option Micros`: only the exact name that `logName` gives, with a cap of 1 or more.
- `logBytes : List Text -> LogBytes`: the bytes to append for these lines, for example for `costLines` of logic.lang.
- `linesOf : LogBytes -> Option (List Text)`: none if the last line is cut or the file is not text. Law: `lawLogs`.
- `pastOf : JobName -> Logs -> PastRead`: one entry for each cap. It gives reasons for a file name that is not a cap, a cut line, a cost that cannot be read, more costs than starts, and costs without a starts file. Law: `lawPast`.
- `goodPast : List Past -> PastRead`, `badPast : Reasons -> PastRead`
- `allPast : List PastRead -> PastRead`: all jobs of the run together. One reason is enough for no sum.
- `billOf : Limits -> PastRead -> Bill`: a start without a cost line costs its full cap. Law: `lawBill`.

## Time

- `poolTime : AtOnce -> Seconds -> List Job -> Seconds`: the time limit of a whole pool: jobs / places rounded up, x the most tries x the seconds of one agent, + 60 s + 15 s for each job. Law: `lawPoolTime`.

## Report

- `runFinished : RunEnd`, `runStopped : Reasons -> RunEnd`, `runHeld : Reasons -> RunEnd`
- `runRefused : Reasons -> RunEnd`: a check refused the start of a stage. `runCut : Reasons -> RunEnd`: a time limit or an interrupt.
- `onRunEnd : (A : Type 0) -> A -> (Reasons -> A) -> (Reasons -> A) -> (Reasons -> A) -> (Reasons -> A) -> RunEnd -> A`: one arm for each end, in the order finished, stopped, held, refused, cut.
- `runEndWord : RunEnd -> Text`, `runEndReasons : RunEnd -> Reasons`
- `jobRow : List Past -> StageName -> JobName -> Option Record -> JobRow`: the cost of all starts of the job, and the seconds of its last try. Give no record if this run stopped the job. The word is then `stopped`, or `not-started` if it has no start.
- `fateWord : Fate -> Text`: the ending word, `stopped` or `not-started`.
- `newReport : RunEnd -> List JobRow -> Bill -> Report`
- `reportBytes : Report -> Bytes`: the JSON for `report.json`. No prompt, no reply text, no error text of an agent. The reasons are copied (300 letters, one line each), so a stage must not put a reply or a secret in its reasons. Laws: `lawReport`, `lawNoReplyText`.
- `reportLines : Report -> List Text`: the same as short lines for the terminal.
- `exitOf : Report -> ExitCode`: 0 finished with only good replies, 3 refused, 1 each other end. Law: `lawExit`.
