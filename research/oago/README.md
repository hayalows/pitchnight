# OAGO | Offscript Adaptive Graph Optimizer

See the [second research release](next/README.md) for the trained model, certified schedules, venue recovery, and new benchmark.

Offline research for staff review. No database, network, browser, contact, publication or deployment code in the runtime. See [the decision brief](SUMMARY.md), [the scientific report](REPORT.md) and [all release comparison tables](tables.txt).

## Run

Use Node 24.24.0. Copy index.mjs, core.mjs, layout.mjs and model.json together. No npm install. This is a private review API. Never send raw proposals or graphs to guests.

```js
import {propose, planEvent} from './index.mjs'
const people = ['a','b','c','d'].map((id,i)=>({
  id, active:true, permissions:{connection:true,seat:true,group:true},
  personalize:true, interests:[i%2?'highlife':'songwriting'],
  offers:i===0?['mixing']:[], needs:i===1?['mixing']:[]
}))
const draft = propose(people,'connection')
const room = planEvent(people,{seat:{size:2},group:{size:2,rounds:1}})
console.log(draft,room)
```

Use trusted current event snapshots only. Validate schema upstream, including exact IDs, explicit permissions and input limits. IDs are opaque ASCII letters, digits, underscore or hyphen, 1 to 64 characters. Up to 20,000 input rows is a validation ceiling. Tested scale ends at 5,000 on selected panels. Never reuse identifiers across events. Shuffle the input independently of registration order and retain the permutation for reproducibility.

- Set active and each permission explicitly true. Revoked overrides both. Remove cancellations and rerun. Suppress publication while inputs change. Set personalize true only with permission for listed topics, goals, offers and needs. Each accepts up to 24 strings of up to 100 characters. Use only moderated, non-sensitive terms. Likes are separate explicit per-purpose signals. Never copy Connection likes to Passport.
- Blocks and declined are lists of IDs. Either side vetoes. An optional allow list narrows valid partners. Met is soft history. For groups these rules cover everyone at a table. In seating they cover immediate horizontal neighbours only. Reject layouts requiring wider separation outside this module. Requires lists slot feature codes such as ramp. Supply features as an array of arrays by flattened slot index. Capacity may exceed attendance for seats. Size is row width or maximum table size. Singletons are possible. Check minimum group sizes externally.
- Call propose with connection for private proposed pairs. OpenRound requires option openRound and each person's openRound set true. No invitation is sent. Passport additionally requires reciprocal likes and positive score. Neither path grants contact access. Use separate snapshots for different purposes.
- Group, play and seat use layout. History is an array of previous rounds of ID arrays grouped by table. Pass only completed encounters. The optional rescue flag adds work for small groups. A failure result means no draft was found. Keep previously published rounds outside this optimizer. planEvent coordinates a new seating draft with new groups.
- Pulse accepts an approved normalized menu and returns internal topic counts of five or higher. It does not read votes. Suppression alone cannot prevent inference through repeated queries. Disable public access.
- Learn and dictionary are experimental exports. Pass canonical lowercase strings and unique approved moderation outcomes only. Supply the returned Map as aliases. Keep the prior Map for rollback. Missing consent, moderation or moderation provenance means leave this feature off.

## Reproduce

Run node --test engine.test.mjs or bash reproduce.sh from this directory in a Git checkout with access to the three source revisions. Full analysis uses Python with NumPy and SciPy 1.17.0. The script writes to a new temporary directory, prints its path and never calls a live event service. For interrupted stress runs, return to that directory and run node stress.mjs with each argument 0 through 3. Finished shards are skipped. Use a fresh directory after code changes.

The script copies initial.jsonl as historical evidence. To regenerate the original layout experiment, use Git revision 239b939 in a separate checkout and run node replay.mjs with the extracted v241 and adapt directories. For subsequent phases use the current script. Unset STRUCTURED, BOUNDED, RESCUE and GUARD before starting. Times and peak memory vary.

After a full run, use python verify.py followed by the printed directory path to compare regenerated quality metrics with the archive.
