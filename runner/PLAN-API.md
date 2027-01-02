# plan.lang: stages, limits and the checks before a start

All definitions are pure. A name that is not in this file is an inner name of plan.lang. Types such as `Job`, `Ending`, `Ledger`, `Kept` and `PassPlan` come from logic.lang, see LOGIC-API.md.

## Read this first

- One agent can cost more than its cap, because claude stops only after the cap is passed. The runner limits what it reserves, not the last step of an agent. So the bill can be a little above the limit.
- Take the jobs from `nextStage`, not from your own list: it puts the line of the limits in each prompt. The job key has the prompt without this line, so a new limit does not start a finished job again.
- The word `maxItems` goes only in the sent schema. claude obeys it. The reply check of logic.lang does not know the word, so it does not count the findings of a reply. Each list `findings` of the checked schema must be at the same place in the sent one.
- tier.lang and sets.lang know the models opus and sonnet, and no effort max. A job has no place for a remark that permits another pair, so the check refuses each other worker, also Haiku.
- `stopRun` needs at least one reason. With an empty list the run stops without a reason.
- The past of a run is all jobs of the run on disk, not only those of this stage. If a cap changed before a resume, give one entry for each cap.
- The checks of plan.lang permit a job name that starts with `-`, but run.lang refuses it before the first start (exit 3), because the pool can not take it. Do not use such a name.

## The order in a run

1. `nextStage` with the plan and the replies. On stop or done, end the run.
2. Read from disk the stored record of each job of the step, and the past of the whole run.
3. `startStage`. On the left are all reasons why nothing starts: print them and end the run.
4. Print `worstText` before the first start, and `heldReasons` if a job is held.
5. Run the jobs, then put the results in the replies with `withResults`. A held or stopped job has no result. Go to 1.

## Types

- `AtOnce = Int`: how many agents run at the same time. `Seconds = Int`: the time limit of one agent.
- `Starts = Int`: a number of agent starts, each try is one. `MaxFindings = Int`: the most items in a list of findings.
- `Limits = Prod Micros (Prod AtOnce (Prod Starts (Prod MaxFindings Seconds)))`: the limits of the whole run.
- `Reason = Text`: one line for the user. `Reasons = List Reason`: all of them, empty if there is none.
- `StageName = Text`: two stages may not have the same name.
- `Finished = Prod JobName Ending`: a job that ended, with its reply or the way in which it failed.
- `StageReplies = Prod StageName (List Finished)`: a stage that had its step.
- `Replies = List StageReplies`: the stages that had their step. A stage in this list does not run again.
- `Chosen = Sum Reasons (List Job)`: what a stage wants, stop or run these jobs.
- `Stage = Prod StageName (Replies -> Chosen)`: it sees only the replies of the stages before it.
- `Plan = Prod Limits (List Stage)`
- `Step = Prod StageName (List Job)`: the jobs that a stage runs.
- `Next = Sum Step (Sum Reasons Unit)`: run this step, stop with reasons, or finished.
- `CostLines = List Text`: the lines of the cost file of a job.
- `Past = Prod JobName (Prod Micros (Prod Starts CostLines))`: what the starts of a job left on disk, with the cap of those starts.
- `Rounds = Nat`: the largest number of rounds. `Round = Int`: the number of a round, from 1.
- `HandOff = Text`: the absolute path of a hand-off file.
- `Wish = Sum Unit (Option HandOff)`: what a reply asks for, no more or more.
- `RoundsEnd = Sum Reply (Sum (Option HandOff) (Sum Ending Unit))`: finished, still asks for more, a round without a reply, no round.
- `RunWorst = Sum Micros Micros`: left the sum of all jobs, right the limit, because later stages are not known.
- `Worst = Prod Micros RunWorst`: the worst case of the stage, then of the run.

## Limits

- `newLimits : Micros -> AtOnce -> Starts -> MaxFindings -> Seconds -> Limits`
- `usualLimits : Micros -> AtOnce -> Seconds -> Limits`: 56 starts and 7 findings. Law: `lawLimits`.
- `limitMoney : Limits -> Micros`, `limitAtOnce : Limits -> AtOnce`, `limitStarts : Limits -> Starts`
- `limitFindings : Limits -> MaxFindings`, `limitSeconds : Limits -> Seconds`
- `limitLine : Limits -> Text`: the line with the largest numbers of findings and agents.
- `withLine : Limits -> Job -> Job`: the job with this line in its prompt exactly one time. Each other line of this form becomes a line break, so the text around it cannot join into a new line. Law: `lawLine`.

## Stages and replies

- `noReplies : Replies`: the start of a run.
- `noJobs : List Job`: a stage without jobs needs no step, the run goes on with the next stage.
- `runJobs : List Job -> Chosen`: the stage runs these jobs.
- `stopRun : Reasons -> Chosen`: the stage stops the run.
- `withResults : StageName -> List Finished -> Replies -> Replies`: the results of a stage take the place of its older ones.
- `replyIn : JobName -> Replies -> Option Reply`: none if the job did not end or failed.
- `repliesOf : StageName -> Replies -> List (Prod JobName Reply)`: the good replies of a stage.
- `failedOf : StageName -> Replies -> List Finished`: the failed jobs of a stage. Laws: `lawReplies`, `lawRead`.
- `nextStage : Plan -> Replies -> Next`: at most one step for each stage. A job of a stage without a result stops the run, with a line for each later stage. Laws: `lawNext`, `lawSteps`.
- `onNext : (A : Type 0) -> (StageName -> List Job -> A) -> (Reasons -> A) -> A -> Next -> A`: reads the answer (run, stop, finished).

## Rounds

- `rounds : Rounds -> StageName -> (Option HandOff -> Job) -> List Stage`: each round starts a fresh job with the hand-off file of the round before. Stages and jobs have the names NAME-1, NAME-2 and so on. Law: `lawRounds`.
- `wishOf : Reply -> Wish`: a reply asks for more if its `status` is CONTINUE. Its `handoff` must be an absolute path.
- `roundsEnd : Rounds -> StageName -> Replies -> RoundsEnd`: how the rounds ended.
- `onRoundsEnd : (A : Type 0) -> (Reply -> A) -> (Option HandOff -> A) -> (Ending -> A) -> A -> RoundsEnd -> A`: reads that answer.
- `roundsGate : Rounds -> StageName -> Stage`: put it after the rounds. It has no jobs. It stops the run if the last round still asks for more or has no reply. Law: `lawRoundsGate`.

## Before a start

- `safeName : JobName -> Bool`: letters, digits, `-`, `_` and `.`, at most 80 bytes. Law: `lawNames`.
- `schemaReasons : MaxFindings -> Schemas -> Reasons` reports unsupported keywords and lists of findings without a valid `maxItems`. A required `findings` field missing from `properties` counts as a list. For each `findings` list in the checked schema, the sent schema must limit that same path. A literal property named `a.b` is one step, and a property named `[]` is distinct from an array item. See `lawSchemas`, `lawFindingPlaces` and `lawMayBeList`.
- `workerReasons : Job -> Reasons`: agent type, model and effort against the rules of tier.lang. Law: `lawWorkers`.
- `checkStage : Limits -> Replies -> List Past -> List Kept -> Reasons`: all reasons for all jobs of the step, also two equal names in the run, too many starts, and a cap or tries below 1. Law: `lawCheck`.
- `startStage : Limits -> Replies -> List Past -> List Kept -> Sum Reasons PassPlan`: the reasons, or the jobs that start and the jobs that are held.
- `heldReasons : PassPlan -> Reasons`: one line for each held job. The first one does not fit in the money, and all later ones wait for it.
- `moneyNow : Limits -> List Past -> Ledger`: what the run spent. A start without a cost line costs its full cap. Law: `lawMoney`.
- `worstOf : Plan -> StageName -> PassPlan -> Worst`: the stage, then the run. Before the last stage, the limit is the worst case of the run.
- `worstText : Plan -> StageName -> PassPlan -> Text`: the same in dollars, for the message before the start. Law: `lawWorst`.

## A complete plan with two stages

```errand
import "logic.lang" (Flags, Job, JobName, Kept, Prompt, Reply, Schema, Schemas, effortXhigh, jobName, newJob)
import "plan.lang" (Plan, Reasons, Replies, Stage, StageName, checkStage, nextStage, noReplies, onNext, replyIn, runJobs, stopRun, usualLimits)

def listSchema : Text -> Schema := fun (more : Text) => option jsonNull (fun (j : Json) => j) (jsonDecode "\{\"type\":\"object\",\"properties\":\{\"findings\":\{\"type\":\"array\"{more}}}}")

def schemas : Schemas := pair (listSchema ",\"maxItems\":7") (listSchema "")

def noFlags : Flags := nil

-- At most 0.5 dollars for each try, and 2 tries.
def task : JobName -> Prompt -> Job := fun (n : JobName) (p : Prompt) => newJob n p schemas (pair "wf-builder" (pair "opus" effortXhigh)) (pair noFlags (fsPathOf b"/tmp")) (pair 500000 2)

def findingsText : Reply -> Text := fun (r : Reply) => option "none" jsonPrint (jsonField r "findings")

def look : Stage := pair "look" (fun (_ : Replies) => runJobs [task "look" "Look for mistakes."])

def fix : Stage := pair "fix" (fun (rs : Replies) => option (stopRun ["the job look gave no reply"]) (fun (r : Reply) => runJobs [task "fix" "Repair these: {findingsText r}"]) (replyIn "look" rs))

def small : Plan := pair (usualLimits 5000000 4 900) [look, fix]

def notStored : Job -> Kept := fun (j : Job) => pair j none

-- The names of the first jobs, and the reasons against their start.
def FirstStep : Type 0 := Prod (List JobName) Reasons

def firstStep : FirstStep := onNext FirstStep (fun (_ : StageName) (js : List Job) => pair (map jobName js) (checkStage (first small) noReplies nil (map notStored js))) (fun (why : Reasons) => pair nil why) (pair nil ["finished"]) (nextStage small noReplies)

def lawFirst : Path FirstStep firstStep (pair ["look"] nil) := refl
```
