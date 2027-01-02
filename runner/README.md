# The runner

It starts `claude -p` agents from an Errand program, keeps each record on disk and writes a report. PLAN-API.md has the plan, JOB-API.md the files, LOGIC-API.md the jobs.

## A complete caller

```errand
import "/Users/oobi/Documents/errand-workflow/runner/logic.lang" (Flags, Job, JobName, Prompt, Reply, Schema, effortXhigh, newJob)
import "/Users/oobi/Documents/errand-workflow/runner/plan.lang" (Plan, Replies, Stage, replyIn, runJobs, stopRun, usualLimits)
import "/Users/oobi/Documents/errand-workflow/runner/run.lang" (onCut, realClaude, runEntry)

def answer : Schema := option jsonNull (fun (j : Json) => j) (jsonDecode "\{\"type\":\"object\",\"properties\":\{\"text\":\{\"type\":\"string\"}},\"required\":[\"text\"],\"additionalProperties\":false}")

def noFlags : Flags := nil

-- At most 0.5 dollars for each try, and 2 tries.
def task : JobName -> Prompt -> Job := fun (n : JobName) (p : Prompt) => newJob n p (pair answer answer) (pair "wf-builder" (pair "opus" effortXhigh)) (pair noFlags (fsPathOf b"/tmp")) (pair 500000 2)

def look : Stage := pair "look" (fun (_ : Replies) => runJobs [task "look" "Name one mistake in this folder."])

def fix : Stage := pair "fix" (fun (rs : Replies) => option (stopRun ["the job look gave no reply"]) (fun (r : Reply) => runJobs [task "fix" "Repair this: {option "" jsonPrint (jsonField r "text")}"]) (replyIn "look" rs))

-- 5 dollars for the run, 4 agents at the same time, 900 seconds for each agent.
def plan : Plan := pair (usualLimits 5000000 4 900) [look, fix]

-- The two numbers are the memory in bytes and the commands of the handler. Take them as they are.
def main : Entry := entryOf 1073741824 256 (runEntry realClaude plan) onCut
```

The first argument of `runEntry` is the absolute path of the claude program: `realClaude`, or a fake agent in a test. Each job needs a folder that is there.

A job name has 1 to 80 characters: letters without accents, digits, `-`, `_` and `.`. It does not start with `-`, and it is not `.` or `..`. Each job of a run has its own name, and capital letters do not count: `Look` and `look` are the same. Two stages also need two names. One bad job name refuses its whole stage before a start, with exit 3.

Start it with `langc run CALLER.lang main RUN`. RUN is the absolute path of the run folder. A new RUN is made. An old RUN is used only if it is empty or if it has the file `made-by-runner.txt`.

## Files of a run

| File in RUN | What it has |
|---|---|
| `made-by-runner.txt` | the marker of this program |
| `run.json`, `jobs/NAME.json` | the setup and the jobs, for the inner entries |
| `results/NAME.json` | the record of a job with a good reply |
| `failed/NAME.json` | the record of a job that failed |
| `starts/NAME/CAP.log` | one line for each start, written before the start |
| `spent/NAME/CAP.log` | one line with the cost for each agent that ended |
| `stderr/NAME.log` | the start of the error output after a crash. It can have data of the account |
| `report.json` | how the run ended, each job, and the money. Not there after an interrupt |
| `owner/N` | the process of start N of this folder |
| `live/`, `guard/`, `stop` | for the stop of the run |

The prompt and the schemas of a job go into one command, and Errand permits 65536 bytes for it. A longer job is refused with exit 3 before a start: put the long text in a file that the agent reads. Only a reply that does not fit the schema gets another try.

A complete reply can be lost in four cases:

- One line of the stream that is not good JSON makes the whole job a failure, also when the reply was complete.
- The stream of one agent has a limit of 16 MiB. Above it the reply is lost, the full cap counts, and the report shows `other-error, the output is over its cap`: split the job.
- A saved record can use up to 32 MiB, including metadata. The runner applies this limit when writing and reading records. It reports a larger record as an error and leaves it unwritten.
- A stream with too many lines ends the reader, also far below 16 MiB: 4096 lines were good in a test, 8192 were not. The full cap counts, no more jobs start, and stderr shows `RUN_OOM` or `RUN_FUEL`: split the job.
- At the time limit a complete reply can be lost.

## Exit codes

| Code | Meaning |
|---|---|
| 0 | finished, and each reply is good |
| 1 | a job failed or was held, a stage stopped the run, the plan has two equal stage names or a limit below 1, the entry `stop` ended it, a time limit, a record that could not be written (then no more jobs start), or a file error |
| 2 | a wrong argument, a folder that is not ours, a run that lives in this folder, or a run before that could not be ended. No agent started |
| 3 | a check refused the start of a stage, for example a job name, a flag, a schema, too many starts or a command that is too long. No agent of this stage started. Repair the plan first, because the same start gives the same result |
| 130, 143 | stopped by Ctrl-C or by SIGTERM |

## Money

- Before each stage with a start, the program prints the worst case in dollars.
- One agent can cost more than its cap, because claude stops only after the cap is passed. So the bill can be a little above the limit.
- An agent that was stopped, or whose cost is not known, counts with its full cap.
- A job starts only if cap x tries fits in the rest of the money. If not, it is held, and the run ends.

## Go on after a stop

Start the same caller with the same RUN. A job with a good record and the same prompt, schemas, model, effort, flags and folder does not start again. All other jobs start again, and the money of the older starts counts.

- The runner does not see a change in a file that a prompt names: after each change, give the file a new name or put its hash in the prompt.
- An old record of a changed job stays in `RUN/results` until the new one is written, and the runner does not use it.
- A new limit of starts or findings does not start a finished job again. The runner puts the line `(N findings max, M agents max)` into each prompt and replaces such a line of your own, so a change of only this line does not start the job again.

A second start first ends what is left of the run before. On a busy machine this can take some minutes, and nothing is on the screen in this time. The limit is 330 s. If this stop does not end well, the exit is 2 and no agent starts: start again later.

A second start is refused while the first one lives. In a sandbox the program does not see the processes outside: do not start one RUN from two sandboxes. Do not rename the folder of a run or of a job while it works.

## Stop a run

- Press Ctrl-C one time, or send SIGTERM to the caller. The stop has 4.5 s, then it goes on by itself.
- After `kill -9` or a closed terminal, the guard ends the agents.
- If the caller, the guard and the stop were all killed with `kill -9`, do it by hand: `langc run /Users/oobi/Documents/errand-workflow/runner/stop.lang stop RUN`. Exit 0 says that nothing is left.
- If `stop` cannot write `RUN/stop`, it still tries to end active jobs and returns 1. More jobs may start. Restore write access and run `stop` again.
- Nobody may work in `RUN/live`: each process that stands there gets the signals of the stop.
- After a time limit or a stream above its limit, a tool of this agent can still be alive, and no stop can see it. The file `RUN/guard/open-a-tool-can-be-alive-of-job-NAME` says this. Look for the tool and end it, then delete the file. Until then the entry `stop` names the file and ends with exit 1. A new start names it too, but it works.

Limits of the stop:

- A child that claude or one of its tools starts after the last look that shows its parent, while this parent ends, can stay alive.
- An ancestor of the stop that lsof never shows cuts the chain, so an ancestor above it can get a signal.
- The memory of one process is enough for 200 looks beside 1500 other processes. The 5 passes of a stop need fewer. A guard that waits longer for a process that does not end can stop with exit 125, and its mark stays.
- A process of the run ends and another process gets its number. If one look misses this process but shows a new child of it, the child can get a signal.
- A tool that becomes another program (`exec`) while its claude ends gets no more signal by its number, and its children get none. All of them are reported as left, never as gone.
- One look misses a process, the next look misses its child, and the child ends before the third look: then a child of that child is not known.
- The number of an ended agent or of the pool (xargs and its children, which start the agents) is used again, and the look cannot read the folder of the new process. If the name is also the same and the parent is the same or launchd, the new process can get a signal. If it was an agent, its children can get one too.
- The number of an ended agent that shows another folder gets no signal, and its children get none. All of them are reported as left, never as gone.
- If the look of this change misses a claude of the ended agent, the claude is judged as before when it comes back with launchd as parent. A tool below it gets no signal until this claude comes back, and is reported as left.
- The number of a process of the pool that shows another folder gets no signal and is not reported, because the process of the pool is gone.
- On a very busy machine the 4.5 s after Ctrl-C can end before the stop has its own process group. Then only the guard ends the agents.
