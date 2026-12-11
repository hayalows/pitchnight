# Frontier 01 execution record

11 December 2026 UTC. This is a research branch in [hayalows/pitchnight](https://github.com/hayalows/pitchnight). Only files in research/frontier are part of the change. All guest rosters were generated locally. No production requests to schedule guests, participant database queries, deployments or merges.

## Source recovery

GitHub repository and commit searches led from Offscript to pitchnight. Reading main alone would have missed Pass. Relevant branch tips at inspection follow.

| Ref | Commit | Evidence used |
|---|---|---|
| main | ce49fd22490c4618b226a4b0d438e61fbf1d8390 | Site and photo captions |
| feature/connection-engine-pulse | 80b9a507539faec6606bdd4285012086e025a662 | Connection work |
| feature/pass-v241-command | 706ceac74d230d08e09f68696fee7cecc201bea8 | Prior Pass line |
| feature/pass-v242-foundation | d2e28b2de5457fcff4eed1cef406b14406b69593 | Base of this branch and local comparison |
| research/common-ground-v3 | 5f4eb2a9bdc6ee62f73cc02e13e63d05cac8765a | Earlier experiments with older embedded engine 3d01354d20c880b39525e946f36011de226e08a2 and a simulation cap change |

The GitHub deployment route did not resolve the live Worker. A Vercel lookup returned 404. Read-only Cloudflare deployment metadata showed offscript-pass at 100% on cd2576be-afcb-4be2-bfff-c55476d28251 (10 Dec 22:52:11 UTC). This agrees with [V242-FOUNDATION](../../pass/V242-FOUNDATION.md), source 4e204df4be63c6b971241cb0775ebe381601e549. The separate connection service showed f7cf8898-3652-4bcd-b6cb-125d43ab2355 at 100% (10 Dec 18:50:58 UTC). This establishes the release by metadata. It does not establish a byte-for-byte comparison with running code or identify every version of the public site. The local release archive SHA-256 checked by replay.py is ea314839ca228a922665f3e912680d310f7a53b1312b66a9ce1af2448e6894ee.

## Reproduction before candidate selection

See [replay.txt](replay.txt) and [replay.py](replay.py). The script extracts historical files to a temporary directory. Two test adapters replace the source Worker factory with the archived module entry point and run local SQLite fixtures. No production credentials are needed.

- Connection suite returned 11 scenarios. Thirty seating comparisons increased mixed anchors from 1,053 to 1,102, improving 11 cases with no measured regression. The older grouping evaluation covered 34 checks.
- **Two historical comparisons fail on the current tree.** Exact metric object equality breaks on the extra fairnessAccepted field introduced in the later fairness work. The first 20-person schedule comparison passed before the assertion. The remaining current cases are unverified by those tests. Historical prefilter at 795b9f0 and delta at 0503d75 each passed six cases on their own source. The replay asserts the known failure signature, so a clean replay exit does not mean those current tests pass.
- Linked totals from the old direct modules were 91 repeats before and 72 after. Current direct modules and the archived Worker gave 92 and 71. Version choice explains why the old figure should not be used as today's baseline. The bundled stress simulation assigned 20,984 guests across 1,000 cases with no reported no-plan cases or blocked violations.
- Common Ground phase one repeated 1,000 simulations with 335,377 guest instances and 2,340,902 pair opportunities. Phase two included 18 events with 4,500 instances and 45,000 pair opportunities. Its modeled mean improvement of about 0.978 percentage points concealed a worst change of about −3.892 points. The attention grid covered 1,440 cells. Four archived outputs matched within absolute tolerance 1e-12 after excluding timing and environment fields as implemented in replay.py. These were simulations, never measured attendance outcomes.

## Skill and execution audit

[Skills pin](https://github.com/hayalows/Skills/tree/279922ce3446fa5b952d7226fd152b28425529aa) 279922ce3446fa5b952d7226fd152b28425529aa applies to every path below. The latest main check matched the checkout previously read in this session. Reused that reading at the identical revision, reviewed routing and engineering guidance for this assignment and inspected the inventory (83 tracked SKILL.md paths, 80 active). Inventory inspection is separate from reading a specialist body.

| Repository path | Applied responsibility |
|---|---|
| master-craft/SKILL.md | Plan a substantial measured build with model validation, no hosted release |
| engineering-workshop/SKILL.md | Lead implementation, test harness, failures, isolated branch |
| model-assurance/SKILL.md | Reconstruct objectives, exact oracle and independent checks |
| product-evidence/SKILL.md | Freeze comparisons, denominators and acceptance criteria |
| deep-intelligence/SKILL.md | Trace original mathematical sources and compare claims |
| persistent-craft/SKILL.md | Recover service version and reconcile historical branches |
| personal-craft/SKILL.md | Challenge the first improvement, protect consent, check deliverables |

The Radical Improvement work was a method within the investigation, with no separate skill by that name loaded. We challenged the initial joint improvement with absences, developed a stronger guard, then tested unequal attendance and constructed a witness against an overly broad guarantee. We also tested an entirely different construction against the production solver.

[route.json](route.json) records paths, blob IDs, selected references, responsibilities, planner stages and evidence. I selected specialists using the routing guidance and supplied them to the pinned plan.mjs checker. An initial symlink invocation produced no usable output. Invoking the real path returned planned, then complete with no issues on the closing record. Completion validates the supplied record structure. It does not independently verify scientific claims or imply all historical tests passed. No agent delegation. Git and GitHub were used for history and branch writes, Cloudflare for deployment reads, web search and original papers for literature, Node and Python for experiments. Shell push lacked credentials, so the branch was saved via GitHub Git objects with local tree comparison and non-forced ref updates.

## Reproduction

Use a disposable full-history checkout because the commands below regenerate tracked data. Fetch the Common Ground branch too. Environment here was Node 24.24.0 with built-in SQLite, Python 3.12.16, NumPy 2.3.5 and SciPy 1.17.0 with HiGHS. No external optimization service is required. The site build and full site dependency suite were outside this test.

```sh
git clone --branch research/mathematical-frontier-01 https://github.com/hayalows/pitchnight.git frontier-replay
cd frontier-replay
git fetch origin research/common-ground-v3
cd research/frontier
python -m venv /tmp/offscript-frontier-env
. /tmp/offscript-frontier-env/bin/activate
python -m pip install numpy==2.3.5 scipy==1.17.0
set -e
node test.mjs
node certificate.mjs
python replay.py > /tmp/frontier-replay.txt
node bench.mjs suite > results.jsonl
python summarize.py
node challenge.mjs > challenge.jsonl
python confirm.py
node universal.mjs > universal.jsonl
node stress.mjs > stress.jsonl
node geometry.mjs > geometry.jsonl
node orbit.mjs > orbit.jsonl
OPENBLAS_NUM_THREADS=1 python exact.py > exact.jsonl
python analyze.py
```

For a quick audit without regeneration run the three Python aggregation scripts on the committed data and compare stdout with summary.txt, confirmation.txt and analysis.txt respectively. Those three comparisons matched exactly at close. Runtime, process memory and solver search traces may vary. The seven JSONL files contain 668 rows, including repeated comparisons and probes. They are not 668 independent event samples. The original suite precedes later guard and geometry options. The first holdout became diagnostic after its failure informed the guard. Separate fresh cases test that correction.

### CLI smoke test from research/frontier

```sh
node --input-type=module -e "import {fixture} from './bench.mjs'; console.log(JSON.stringify({...fixture(20,'mixed',37),mode:'guarded'}))" | node cli.mjs
```

The generator in bench.mjs defines the synthetic input. Inspect ok before reading rows and schedule. History is a frozen prefix, the generated schedule is the suffix. Treat a refusal as a request for host review. This CLI does not authenticate guests, ingest live preferences, authorize contact, reserve seats or publish anything. A future integration must validate current permissions and locks independently.
