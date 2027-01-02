# API of logic.lang

The general rules of a run. Every definition is pure: it reads no file and starts no process. The entry `api` of `logic-test.lang` compares each signature, each type alias and each law name in this file with `logic.lang`. A name that is not here is an inner name: do not use it from outside.

## Types

Every type is an alias, because a program cannot declare a new type (rule R1). So `Micros` and `Tries` are both `Int` to the checker: take care with the order.

- Plain names: `JobName = Text`, `Prompt = Text`, `Model = Text`, `Flags = List Text`, `JobKey = Text`, `Schema = Json`, `Reply = Json`, `Final = Json`, `Problem = Text`, `Micros = Int`, `Tries = Int`, `Crash = Int`, `TimedOut = Int`, `OtherError = Text`, `ApiKind = Text`, `WhyRun = Text`, `Damage = List Text`, `CutStream = Damage`, `Misfit = List Problem`, `Unsupported = List Text`, `Held = List Job`.
- `Job = Prod JobName (Prod Ask Allowance)`: make it with `newJob`. `Ask` is all that the key covers.
- `Record = Prod (Prod JobKey Model) (Prod Ending (Prod Micros (Prod Span Seen)))`: read it with the `rec` functions.
- `Ending = Sum Fault Reply`: make it and read it with the functions below, not with `Sum`.
- `Call = Prod ToolUse (Option Returned)`: a tool call. No result if the stream has none. `ToolUse = Prod ToolName Json`: (tool, input).
- `Returned = Prod Bool Text`: (is it an error, text).
- `Schemas = Prod Schema Schema`: (sent to claude, checked by us).
- `Effort = Sum Unit (Sum Unit (Sum Unit (Sum Unit Unit)))`: low, medium, high, xhigh, max. Make it with the functions below.
- `Worker = Prod AgentType (Prod Model Effort)`: who does the work. `AgentType = Text`.
- `Launch = Prod Flags StartFolder`: how the agent starts. `StartFolder = FsPath`.
- `Allowance = Prod Micros Tries`: (cap in micro-dollars for one try, number of tries).
- `Span = Prod Int Int`: (start, end).
- `Halt = Sum Crash (Sum Unit OtherError)`: how the process stopped.
- `Seen = Prod (List Call) (List Model)`: what the stream had.
- `Stopped = Unit`: the stop sign of the run was there when the agent ended.
- `Outcome = Sum Stopped Record`: what one start leaves. A stop is not an ending, so it has no record.
- `ApiEnd = Prod ApiKind (Option TimedOut)`: an API error. The second part is there only if the time limit stopped the agent: the number of damaged lines.
- `Fit = Sum Unsupported (List Problem)`: left = the schema is not checkable, right = the problems (empty = fits).
- `Resume = Sum WhyRun Record`: left = why to run again, right = the record to keep.
- `Ledger = Prod Micros (Prod Micros Micros)`: (limit, (spent, reserved)).
- `Admitted = Prod Ledger (Prod (List Job) Held)`: (new ledger, (jobs to start, jobs held)).
- `Kept = Prod Job (Option Bytes)`: a job with the bytes of its stored record.
- `PassPlan = Prod Ledger (Prod (List Job) (Prod (List JobName) (List JobName)))`: (ledger, (jobs that may start, (names for the pool, names held))).

## Jobs

- `newJob : JobName -> Prompt -> Schemas -> Worker -> Launch -> Allowance -> Job`
- `jobName : Job -> JobName`
- `jobPrompt : Job -> Prompt`
- `jobSent : Job -> Schema`
- `jobChecked : Job -> Schema`
- `jobType : Job -> AgentType`
- `jobModel : Job -> Model`
- `jobEffort : Job -> Effort`
- `jobFlags : Job -> Flags`
- `jobFolder : Job -> StartFolder`
- `jobCap : Job -> Micros`
- `jobTries : Job -> Tries`
- `jobReserve : Job -> Micros`: cap x tries.
- `jobKey : Job -> JobKey`: SHA-256 in hex of prompt, both schemas, agent type, model, effort, folder and flags. Name, cap and tries are not in it, and also not the line of the limits. Laws: `lawKeyText`, `lawKeyCovers`, `lawKeyPlace`, `lawKeyScope`, `lawKeyLimit`.
- `keyPrompt : Prompt -> Prompt`: the prompt without each line `(N findings max, M agents max)` and then without empty lines at its start. A prompt without such a line stays as it is.
- `effortLow : Effort`, `effortMedium : Effort`, `effortHigh : Effort`, `effortXhigh : Effort`, `effortMax : Effort`
- `effortWord : Effort -> Text`: the word for the command line.
- `effortOf : Text -> Option Effort`: none for each other text. Law: `lawEffort`.

## From a process to a record

- `haltOf : ProcResult -> Halt`: a signal is 128 + n.
- `outOf : ProcResult -> Bytes`: its stdout. Empty if it did not start or was over its output cap.
- `errOf : ProcResult -> Bytes`: its stderr, with the same two exceptions.
- `halted : Crash -> Halt`: the exit code, 0 included.
- `haltedByTime : Halt`: the time limit of the agent stopped it.
- `neverRan : OtherError -> Halt`: the program did not start.
- `outcomeOf : Option Stopped -> Job -> Span -> Halt -> Bytes -> Outcome`: use this one after each agent. With the stop sign the result is a stop, also after a good result line. Law: `lawStopped`.
- `outStopped : Outcome`
- `outEnded : Record -> Outcome`
- `recordBytes : Outcome -> Option Bytes`: the bytes for the record file. None for a stop: write no file.
- `costLines : Outcome -> List Text`: the lines for the cost file, in the form that `spentOf` reads. Empty for a stop, so the whole cap counts.
- `recordOfRun : Job -> Span -> Halt -> Bytes -> Record` reduces raw stdout to a record. For long tool results it keeps up to 4096 bytes of complete UTF-8 text and appends ` [clipped]`. Hook output and the environment are never in it.
- `crashNote : Record -> ProcResult -> Option Bytes`: the first 4096 bytes of stderr, only for a crash without a result line.
- `readStream : Bytes -> Events`: one JSON event for each line.
- `eventsDamage : Events -> Damage`: fixed texts, never the bad line itself.
- `eventsCalls : Events -> List Call`: the tool calls with their results.
- `eventsModels : Events -> List Model`
- `eventsFinal : Events -> Option Final` gives the result line. For a success to count, `is_error` must be absent or the boolean `false`. A non-boolean value makes the result unusable.
- `eventsApi : Events -> Option EndSign`: the sign of an API error at the end of the stream.
- `eventsWait : Events -> Option ApiKind`: the same for a time-out.

## Endings

Order: a time-out wins, then damage, then an API error, then the `subtype` of the result line, then the exit code. An API error does not win over over-budget or a misfit of the sent schema. `lawEnding`, `lawApiEnding`, `lawRetryEnding`, `lawApiOrder` and `lawResultLate` have each case.

- `endingOf : Schema -> Halt -> Events -> Ending`: the schema is the checked one.
- `onEnding : (A : Type 0) -> (Reply -> A) -> A -> (Misfit -> A) -> (Crash -> A) -> (TimedOut -> A) -> (CutStream -> A) -> (ApiEnd -> A) -> (OtherError -> A) -> Ending -> A`: one arm for each case, in this order: reply, over budget, misfit, crash, time-out, cut stream, API error, other error.
- `endingWord : Ending -> Text`: `replied`, `over-budget`, `misfit`, `crashed`, `timed-out`, `cut-stream`, `api-error` or `other-error`.
- `endingText : Ending -> Text`: the word, with the exit code, the error text or the kind of the API error.
- `replyOf : Ending -> Option Reply`
- `isApi : Ending -> Bool`
- `isUnknownShape : Ending -> Bool`: the result line had a `subtype` that is not in the docs. Say "unknown shape", not "failed".
- `shapeOf : Final -> Json`: keys, JSON types and the `subtype` text of a result line, no other value.
- `endReplied : Reply -> Ending`
- `endOverBudget : Ending`
- `endMisfit : Misfit -> Ending`
- `endCrashed : Crash -> Ending`
- `endTimedOut : TimedOut -> Ending`: the number of damaged lines.
- `endCut : CutStream -> Ending`
- `endApi : Text -> Ending`: a text that is not one of the 12 words of the docs becomes `unknown`.
- `endApiLate : Text -> TimedOut -> Ending`: an API error, and the time limit stopped the agent.
- `endOther : OtherError -> Ending`

## Reply check

- `checkReply : Schema -> Json -> Fit`: a schema with a word that we do not know is not checkable.
- `replyFits : Fit -> Bool`

## Money

- `usdToMicros : Text -> Option Micros`: rounds up.
- `usdText : Micros -> Text`: dollars with six digits after the point.
- `charge : Micros -> Option Final -> Micros`: the cap is first. An unknown cost counts as the cap.
- `total : List Micros -> Micros`
- `spentOf : Micros -> Int -> List Text -> Micros`: cap, starts, cost lines. A start without a readable cost counts as the full cap. So a stopped agent costs its cap in a resume. The cap must be the one of the start.
- `ledger : Micros -> Micros -> Ledger`: limit, spent.
- `admitAll : Ledger -> List Job -> Admitted`: it stops at the first job that does not fit. All later jobs are held.
- `settle : Job -> Micros -> Ledger -> Ledger`: when a job ends, with its real cost.

## Records, resume, retry

- `newRecord : Prod JobKey Model -> Ending -> Micros -> Span -> Seen -> Record`: it does not clip the results, `recordOfRun` does.
- `encodeRecord : Record -> Bytes`
- `decodeRecord : Bytes -> Option Record`: none for a cut or damaged file.
- `recKey : Record -> JobKey`
- `recModel : Record -> Model`: the model that the job asked for.
- `recEnding : Record -> Ending`
- `recCost : Record -> Micros`
- `recSpan : Record -> Span`
- `recCalls : Record -> List Call`
- `recModels : Record -> List Model`: the models of the assistant lines, `<synthetic>` too.
- `resumeOf : Job -> Option Bytes -> Resume`: give it the bytes of the stored file, or none. Only a good reply with the same key that still fits is kept.
- `storedIn : List Kept -> List JobName`: the jobs that a resume keeps.
- `planPass : Ledger -> List Kept -> PassPlan`: which jobs start now.
- `mayRetry : Job -> Tries -> Ending -> Bool`: the second argument is the number of the try that just ended (1 for the first). Only a misfit gets a second try. A stopped agent has no ending, so it has no retry.
- `overlap : List Span -> Int`: the largest number of spans open at one time.
