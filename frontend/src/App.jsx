import {useEffect,useState} from 'react'
import {Activity,Plus,Pencil,Trash2,RefreshCw} from 'lucide-react'
import {ResponsiveContainer,LineChart,Line,Tooltip,XAxis,YAxis,CartesianGrid} from 'recharts'

const date = value => new Date(value).toLocaleString()
const healthy = s => s.checks[0]?.ok
async function api(path='',method='GET',body){
  const response=await fetch('/api/services'+path,{method,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
  if(!response.ok) throw Error((await response.json().catch(()=>null))?.error || 'Request failed. Refresh and try again.')
  if(method==='GET') return response.json()
}

function Trend({service}){
  const points=service.checks.slice().reverse().map(c=>({
    time:new Date(c.at).toLocaleTimeString(),latency:c.ms,availability:c.ok?100:0
  }))
  return <section><h2>{service.name} · Last {points.length} checks</h2>
    <p><strong>Response time (ms)</strong>　<span className="up">Availability (%)</span></p>
    <ResponsiveContainer width="100%" height={185}>
      <LineChart data={points}>
        <CartesianGrid stroke="#23344a" vertical={false}/>
        <XAxis dataKey="time" minTickGap={55}/>
        <YAxis width={40}/><YAxis yAxisId="right" orientation="right" domain={[0,100]} width={38}/>
        <Tooltip contentStyle={{background:'#101b2b',border:'1px solid #334155'}}/>
        <Line dataKey="latency" stroke="#9daaff" strokeWidth={2} isAnimationActive={false}/>
        <Line dataKey="availability" yAxisId="right" type="stepAfter" stroke="#49dbba" isAnimationActive={false}/>
      </LineChart>
    </ResponsiveContainer></section>
}
export default function App(){
  const [items,setItems]=useState([])
  const [edit,setEdit]=useState(null)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const [offline,setOffline]=useState(false)
  const [query,setQuery]=useState('')
  const [filter,setFilter]=useState('All')
  const [selected,select]=useState('')
  const [tab,setTab]=useState('Services')
  useEffect(()=>{
    let active=true
    async function refresh(){
      try{const data=await api()
        if(active){setItems(data);setOffline(false)}
      }catch{if(active)setOffline(true)}
    }
    if(!busy)refresh()
    const timer=setInterval(()=>{if(!busy)refresh()},10000)
    return ()=>{active=false;clearInterval(timer)}
  },[busy])
  async function run(path,method='POST',body){
    setBusy(true);setError('')
    try{await api(path,method,body);setEdit(null)}
    catch(e){setError(e.message)}
    finally{setBusy(false)}
  }
  const down=items.filter(s=>!healthy(s)).length
  const visible=items.filter(s=>(s.name+' '+s.url).toLowerCase().includes(query.toLowerCase()) &&
    (filter==='All'||filter===(healthy(s)?'Up':'Down')))
  const current=visible.find(s=>s._id===selected)||visible[0]
  const history=visible.flatMap(s=>(tab==='Incidents'?s.incidents:s.events).map(e=>({...e,service:s})))
    .sort((a,b)=>new Date(b.at||b.opened)-new Date(a.at||a.opened))
  return <main>
    <header><b><Activity/> OpsPulse</b><small>{offline?'Disconnected':'Checks every minute'}</small></header>
    <div className="row"><h1>Service overview</h1><button className="primary" onClick={()=>setEdit({name:'',url:''})}><Plus/>Add service</button></div>
    <div className="metrics">{[['Monitored',items.length],['Operational',items.length-down],['Open incidents',down]].map(([label,n])=>
      <section key={label}>{label}<h1>{n}</h1></section>)}</div>
    {offline&&<p role="alert">Cannot refresh data. Check the server connection.</p>}
    {error&&<p role="alert">{error}</p>}
    {edit&&<form onSubmit={e=>{
      e.preventDefault()
      if(edit.original && edit.original!==edit.url && !confirm('Changing endpoints clears checks and incidents. Continue?'))return
      run(edit._id?'/'+edit._id:'',edit._id?'PUT':'POST',{name:edit.name,url:edit.url})
    }}>
      <label>Name<input required maxLength={60} value={edit.name} onChange={e=>setEdit({...edit,name:e.target.value})}/></label>
      <label>Public HTTPS URL<input required placeholder="https://example.com" value={edit.url} onChange={e=>setEdit({...edit,url:e.target.value})}/></label>
      <button disabled={busy} className="primary">Save</button><button type="button" onClick={()=>setEdit(null)}>Cancel</button>
    </form>}
    <nav>{['Services','Incidents','Activity'].map(t=><button key={t} aria-pressed={tab===t} onClick={()=>setTab(t)}>{t}</button>)}</nav>
    <div className="row">
      <input aria-label="Search services" placeholder="Search name or URL" value={query} onChange={e=>setQuery(e.target.value)}/>
      <select aria-label="Service health" value={filter} onChange={e=>setFilter(e.target.value)}>{['All','Up','Down'].map(f=><option key={f}>{f}</option>)}</select>
      {!items.some(s=>s.url==='demo')&&<button disabled={busy} onClick={()=>run('','POST',{name:'Demo API',url:'demo'})}>Add demo monitor</button>}
    </div>
    {tab==='Services'?<>
      {!visible.length&&<section>{items.length?'No matching services':'Add a public endpoint or try the demo monitor to simulate a failure and recovery.'}</section>}
      {visible.map(s=><section className="row" key={s._id}>
        <button className="name" onClick={()=>select(s._id)}><b>{s.name}</b><small>{s.url}</small></button>
        <div className={healthy(s)?'up':'down'}>{healthy(s)?'● Up':'● Down'}<small>{s.checks[0]?.detail}</small></div>
        <div>{s.uptime?.toFixed(2)}% uptime<small>{s.count} checks · {s.checks[0]?.ms??'—'} ms</small></div>
        <div className="actions">
          {s.url==='demo'&&<button disabled={busy} onClick={()=>run('/'+s._id+'/toggle')}>{s.failing?'Recover':'Simulate outage'}</button>}
          <button disabled={busy} title="Check now" onClick={()=>run('/'+s._id+'/check')}><RefreshCw/></button>
          <button title="Edit" onClick={()=>setEdit({...s,original:s.url})}><Pencil/></button>
          <button title="Delete" disabled={busy} onClick={()=>confirm('Delete this monitor and all its history?')&&run('/'+s._id,'DELETE')}><Trash2/></button>
        </div></section>)}
      {current&&<Trend service={current}/>}
    </>:<>
      {!history.length&&<section>No matching records.</section>}
      {history.map(e=><section className="row" key={e._id}><b>{e.service.name}</b><div>{e.message||e.reason}<small>{date(e.at||e.opened)}</small></div>
        {e.state} {e.closed&&<small>Recovered {date(e.closed)}</small>}
        {e.state==='Investigating'&&<button disabled={busy} onClick={()=>run('/'+e.service._id+'/identify')}>Mark identified</button>}
      </section>)}
    </>}
  </main>
}
