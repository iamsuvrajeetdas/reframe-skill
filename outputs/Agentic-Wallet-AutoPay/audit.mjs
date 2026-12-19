// Aggregate event counts only. Counts describe calls, not unique people or orders.
const events = Object.freeze(['login','rejected','paid','declined','pending','recovered','locked','funded','approved','verified','enrolled'])
const blank = () => Object.fromEntries(events.map(name => [name,0]))
const istDay = () => new Date(Date.now()+19800000).toISOString().slice(0,10)

export function makeAudit(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS audit_daily (
    day TEXT NOT NULL,
    event TEXT NOT NULL CHECK(event IN (${events.map(key=>"'"+key+"'").join(',')})),
    count INTEGER NOT NULL CHECK(count>0),
    PRIMARY KEY(day,event)
  ) STRICT, WITHOUT ROWID`)
  const increment = db.prepare(`INSERT INTO audit_daily(day,event,count) VALUES(?,?,1)
    ON CONFLICT(day,event) DO UPDATE SET count=count+1`)
  const aggregate = db.prepare(`SELECT event, SUM(CASE WHEN day=? THEN count ELSE 0 END) AS today,
    SUM(count) AS total FROM audit_daily GROUP BY event`)
  function record(event) {
    if (!events.includes(event)) return false
    increment.run(istDay(),event)
    return true
  }
  function summary() {
    const day=istDay(), today=blank(), totals=blank()
    for(const row of aggregate.all(day)){
      if(!events.includes(row.event))continue
      today[row.event]=row.today
      totals[row.event]=row.total
    }
    return {day,timezone:'Asia/Kolkata',today,totals}
  }
  return {record,summary}
}
