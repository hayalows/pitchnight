"""Independent aggregation of the saved replay rows, standard library only."""
import json
from pathlib import Path
for name in ('paired','holdout'):
    rows = [json.loads(s) for s in Path(name+'.jsonl').read_text().splitlines()]
    assert len(rows)==480==len({(r['seed'],r['mode'],r['n']) for r in rows})
    for mode in ('direct','stable','adaptive'):
        batch = [r for r in rows if r['mode']==mode]
        assert len(batch)==160 and sum(r['n'] for r in batch)==15000
        times = sorted(r['ms'] for r in batch)
        totals = [sum(r[k] for r in batch) for k in
                  ('changes','touched','seatMoves','repeat','anchors','overlap','minContacts')]
        if mode=='adaptive':
            assert totals[0]==totals[2]==totals[3]==0
            assert all(r['minContacts']==12 for r in batch)
        expected = next(line.split()[2:] for line in Path(name+'.txt').read_text().splitlines()
                        if line.startswith('0 '+mode+' '))
        assert [times[79],times[151],*totals]==list(map(float,expected))
        print(name,mode,times[79],times[151],totals)
