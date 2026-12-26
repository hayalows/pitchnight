// Called only after the existing staff, event, isolated stage and rehearsal checks.
// No references, contacts, credentials or per-order data leave this projection.
export const moneySQL=`WITH mapped AS (
 SELECT n.pilot_slug,p.state FROM pilot_native_links n JOIN pilot_events e ON e.slug=n.pilot_slug
 LEFT JOIN pass_events p ON p.slug=n.pilot_slug WHERE n.native_slug=?1
)
SELECT m.pilot_slug,(m.state IS NULL OR (json_extract(m.state,'$.edition')='TEST ONLY'
 AND json_extract(m.state,'$.programme')=?2 AND COALESCE(json_type(m.state,'$.pilotBaseline'),'null')='null')) isolated,
 COALESCE(SUM(CASE WHEN o.transaction_id IS NOT NULL AND o.transaction_id<>'' THEN o.amount ELSE 0 END),0) grossVerified,
 COALESCE(SUM(CASE WHEN o.state='issued' THEN o.quantity ELSE 0 END),0) issuedPasses,
 COUNT(CASE WHEN o.state IN ('pending','initializing','init-retry','issuing') THEN 1 END) pending,
 COUNT(CASE WHEN o.state='failed' THEN 1 END) failed,
 COUNT(CASE WHEN o.state='review' THEN 1 END) review
 FROM mapped m LEFT JOIN pilot_orders o ON o.event_slug=m.pilot_slug GROUP BY m.pilot_slug`;
export async function rehearsalMoney(db,nativeSlug,programme,H,validSlug){
 const row=await db.prepare(moneySQL).bind(nativeSlug,programme).first();
 if(!row)return H.json({testOnly:true,nativeSlug,linked:false});
 H.requireThat(validSlug(row.pilot_slug)&&row.isolated===1,503,'Test sales unavailable');
 const out={testOnly:true,nativeSlug,linked:true};
 for(const k of ['grossVerified','issuedPasses','pending','failed','review']){
  H.requireThat(Number.isSafeInteger(row[k])&&row[k]>=0,503,'Test sales need reconciliation');out[k]=row[k];
 }
 return H.json(out);
}
