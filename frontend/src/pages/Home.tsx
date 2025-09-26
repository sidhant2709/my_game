import React from 'react'

interface ScoreResponse {
  score: number
  level: string
  explanation?: string
  llmText?: string // backwards compatibility
  nudge?: string
  deepDive?: string
  images?: { main?: string; nudge?: string; deepDive?: string }
  imagePrompts?: { main?: string; nudge?: string; deepDive?: string }
}

export default function Home() {
  const [age, setAge] = React.useState<number>(30)
  const [sleepHours, setSleepHours] = React.useState<number>(7)
  const [exerciseMins, setExerciseMins] = React.useState<number>(20)
  const [smoker, setSmoker] = React.useState<boolean>(false)
  const [risk, setRisk] = React.useState<ScoreResponse | null>(null)
  const [loading, setLoading] = React.useState(false)
  const [showAdvanced, setShowAdvanced] = React.useState(true)
  const [showPrompts, setShowPrompts] = React.useState(false)

  async function computeRisk() {
    setLoading(true)
    try {
      const resp = await fetch('/api/score', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ age, sleepHours, exerciseMins, smoker })
      })
      const json: ScoreResponse = await resp.json()
      setRisk(json)
    } catch (err) {
      console.error(err)
      alert('Error computing risk')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div style={{display:'flex', gap:16}}>
      <div style={{flex:1, padding:12, border:'1px solid #e5e7eb', borderRadius:8}}>
        <h3>Inputs</h3>
        <label>Age: {age}</label>
        <input type="range" min={18} max={80} value={age} onChange={(e)=>setAge(Number(e.target.value))} />
        <label>Sleep hours: {sleepHours}</label>
        <input type="range" min={3} max={10} value={sleepHours} onChange={(e)=>setSleepHours(Number(e.target.value))} />
        <label>Exercise mins/week: {exerciseMins}</label>
        <input type="range" min={0} max={420} value={exerciseMins} onChange={(e)=>setExerciseMins(Number(e.target.value))} />
        <label style={{display:'block', marginTop:8}}>
          <input type="checkbox" checked={smoker} onChange={(e)=>setSmoker(e.target.checked)} /> Smoker
        </label>
        <button onClick={computeRisk} disabled={loading} style={{marginTop:12, padding:'8px 12px'}}>
          {loading ? 'Computing...' : 'Compute risk'}
        </button>
      </div>

      <div style={{width:420, padding:12, border:'1px solid #e5e7eb', borderRadius:8, display:'flex', flexDirection:'column', gap:12}}>
        <h3 style={{margin:0}}>Risk Output</h3>
        {risk ? (
          <>
            <div>
              <div style={{display:'flex', alignItems:'baseline', gap:12}}>
                <div style={{fontSize:34, fontWeight:700}}>{risk.score}</div>
                <div style={{fontWeight:600, padding:'2px 8px', borderRadius:16, background:'#f3f4f6'}}>{risk.level}</div>
              </div>
              <div style={{marginTop:8, whiteSpace:'pre-wrap', fontSize:14, lineHeight:1.4}}>
                {(risk.explanation || risk.llmText) ?? 'No explanation.'}
              </div>
            </div>

            {risk.images?.main && (
              <ImageBlock title="Main Illustration" url={risk.images.main} />
            )}

            <div style={{display:'flex', gap:8, flexWrap:'wrap'}}>
              <ToggleButton active={showAdvanced} onClick={()=>setShowAdvanced(a=>!a)} label={showAdvanced ? 'Hide Details' : 'Show Details'} />
              <ToggleButton active={showPrompts} onClick={()=>setShowPrompts(p=>!p)} label={showPrompts ? 'Hide Image Prompts' : 'Show Image Prompts'} />
            </div>

            {showAdvanced && (
              <div style={{display:'flex', flexDirection:'column', gap:12}}>
                {risk.nudge && (
                  <Section title="Nudge" body={risk.nudge} imageUrl={risk.images?.nudge} imageLabel="Nudge Icon" />
                )}
                {risk.deepDive && (
                  <Section title="Deep Dive" body={risk.deepDive} imageUrl={risk.images?.deepDive} imageLabel="Deep Dive Visual" long />
                )}
              </div>
            )}

            {showPrompts && (
              <div style={{marginTop:4}}>
                <details open style={{background:'#f9fafb', padding:8, borderRadius:6}}>
                  <summary style={{cursor:'pointer', fontWeight:600}}>Image Prompts</summary>
                  <small style={{display:'block', marginTop:6, whiteSpace:'pre-wrap', fontFamily:'monospace'}}>
                    Main: {risk.imagePrompts?.main || '—'}
                    {'\n'}Nudge: {risk.imagePrompts?.nudge || '—'}
                    {'\n'}DeepDive: {risk.imagePrompts?.deepDive || '—'}
                  </small>
                </details>
              </div>
            )}
          </>
        ) : (
          <div style={{color:'#6b7280'}}>No risk computed yet.</div>
        )}
      </div>
    </div>
  )
}

// ---------- UI Helpers ----------
interface SectionProps { title: string; body: string; imageUrl?: string; imageLabel?: string; long?: boolean }
function Section({ title, body, imageUrl, imageLabel, long }: SectionProps) {
  return (
    <div style={{borderTop:'1px solid #e5e7eb', paddingTop:8}}>
      <div style={{fontWeight:600, fontSize:14}}>{title}</div>
      <div style={{marginTop:4, fontSize:13, lineHeight:1.5, whiteSpace:'pre-wrap', maxHeight: long ? 260 : 'auto', overflowY: long ? 'auto' : 'visible'}}>
        {body}
      </div>
      {imageUrl && (
        <div style={{marginTop:8}}>
          <img src={imageUrl} alt={imageLabel || title} style={{maxWidth:'100%', borderRadius:4}} />
        </div>
      )}
    </div>
  )
}

interface ToggleButtonProps { active: boolean; onClick: () => void; label: string }
function ToggleButton({ active, onClick, label }: ToggleButtonProps) {
  return (
    <button onClick={onClick} style={{
      padding:'4px 10px', fontSize:12, borderRadius:14, cursor:'pointer', border:'1px solid #d1d5db',
      background: active ? '#2563eb' : '#fff', color: active ? '#fff' : '#374151'
    }}>{label}</button>
  )
}

interface ImageBlockProps { title: string; url: string }
function ImageBlock({ title, url }: ImageBlockProps) {
  return (
    <div style={{border:'1px solid #e5e7eb', borderRadius:8, padding:8}}>
      <div style={{fontSize:12, fontWeight:600, marginBottom:4}}>{title}</div>
      <img src={url} alt={title} style={{maxWidth:'100%', display:'block', borderRadius:4}} />
    </div>
  )
}
