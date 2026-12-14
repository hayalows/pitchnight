# OAGO second research release

**Decision for Offscript**. Run the group planner in private comparison mode before considering any guest-facing change. The 200-person release replay improved coverage from 269 to 512.6 of 600 possible guest-rounds and reduced median planning time from 36.46 to 6.54 ms. These are synthetic proxies. We have not observed a single real conversation through this experiment.

See [scientific report](SCIENCE.md) and [executive summary](BRIEF.md). The parent directory preserves the first experiment.

## Run offline

Node 24.24.0. No runtime packages. Keep the directory relationships and JSON model files intact. Import engine.mjs for the stricter public research API. Low-level experimental functions, including the older parent API, are for comparisons only.

```js
import {draft, review} from './engine.mjs'
const people=Array.from({length:20},(_,i)=>({
  id:'g'+i,active:true,personalize:true,
  permissions:{group:true,seat:true,connection:true},
  interests:['topic'+i%5]
}))
const plan=draft(people,'group',{size:5,rounds:3,seed:42})
console.log(plan.minimumRepeats) // 8
const preview=review({event:'demo',version:1,people},'connection')
console.log(preview.recheck({event:'demo',version:2,people}).reason) // stale
```

Use immutable validated staff snapshots. Follow the [parent input rules](../README.md). These are private proposals. Never return the raw objects to participants. No storage, contact release, invitations or network calls. Recheck is a read-only dry run, not a concurrency lock. The host must increment version on every change, compare and swap on eventual publication and validate all constraints again. Discard revoked drafts, including any cached explanations.

|Purpose|Additional inputs and behaviour|
|---|---|
|connection|Guarded matching. Only pass likes collected for this operation. A shared word alone cannot create a link. Open introductions require openRound true in the options and in each participant's record.|
|passport|Use current followUp ID lists. Ignores ordinary likes, requires reciprocal confirmation, active permission and positive utility. Does not verify that guests met.|
|group|Size, rounds, seed and completed history. Uses the certified construction on supported clean rooms of up to 40 guests and three rounds. Other rooms use bounded optimization. Unsupported mathematical designs fall back.|
|seat|Horizontal rows by default. For custom geometry supply venue with slots (array of id and features objects), near (pairs of slot IDs specifying every relevant conflict), previous (Map of guest to slot), locked (Set of guest IDs) and optional limit. This route minimizes displacement only. It returns placements as a Map, which requires explicit conversion before serialization.|
|play|Provide activity, minutes available, duration per round and rounds. Each participating guest must list that activity in activities. No activity selection from personal traits.|
|pulse|Internal counts for approved menu topics only, with suppression below five. Disable public queries and repeated differencing. This adapter never accesses poll votes.|

Aliases must come from a reviewed, normalized event dictionary. Use the parent learn and dictionary functions with deduplicated moderation evidence. New exact terms work immediately. Token overlap is disabled in draft. Natural language understanding, multilingual validation and identification of sensitive topics remain human review tasks. A word blacklist is insufficient. Never infer permission from profile text.

## Repeat the evidence

From this directory use bash reproduce.sh with Node 24, Python, NumPy, SciPy 1.17.0 and Git access to the pinned release. Use TRAIN=1 bash reproduce.sh to regenerate the neural weights too. Then run python verify.py followed by the printed output directory. The check compares deterministic results, excluding memory and timing. For interrupted stress runs use node stress.mjs with each of 0, 1, 2 and 3 in that output folder. Completed shards are reused. Change folders after any code change.

Panel reproduces the explicit restart setting for comparability. Seats runs the later single-pass large-seat default alongside the other alternatives. The historical developer trials fresh, final, large and lean are archived in the commit 6c78766 and are excluded from the confirmation script. The latest code changes small-seat restart budgets. Use that historical revision to replay the old trials. Empty JSONL files or failed assertions are not valid results.
