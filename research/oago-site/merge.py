import json,sys,glob
rows=sorted((json.loads(line) for f in glob.glob(sys.argv[1]+'[0-5]') for line in open(f)),key=lambda r:r['j'])
assert [r['j'] for r in rows]==list(range(500))
for row in rows:
    if 'preview' in row:assert row['preview']['checked']==row['checkedIn']
    print(json.dumps(row,separators=(',',':')))
