import { useState, useEffect, useRef } from 'react'
import { supabase, hasSupabase } from './supabase.js'
import { auth, notes, doubts, posts, comments, storage, activity } from './db.js'
import { CLASSES, getSubjects, getChapters } from './chapters.js'

// ─────────────────────────────────────────────────────────────
//  GLOBAL STYLES
// ─────────────────────────────────────────────────────────────
function GlobalStyles() {
  useEffect(() => {
    if (document.getElementById('bs-fonts')) return
    const link = document.createElement('link')
    link.id = 'bs-fonts'
    link.rel = 'stylesheet'
    link.href = 'https://fonts.googleapis.com/css2?family=Nunito:wght@400;600;700;800;900&family=Sora:wght@600;700;800;900&family=Lora:wght@400;600;700&family=Source+Sans+3:wght@400;600;700&display=swap'
    document.head.appendChild(link)

    const s = document.createElement('style')
    s.id = 'bs-style'
    s.textContent = `
*{box-sizing:border-box;margin:0;padding:0}
body{background:#05050e;color:#e2e8f0;font-family:'Nunito',sans-serif;-webkit-font-smoothing:antialiased;overflow-x:hidden}
:root{
  --bg:#05050e;--bg2:#0a0a1e;--bg3:#0f0f25;
  --border:rgba(255,255,255,.07);--border2:rgba(255,255,255,.12);
  --accent:#6366F1;--accent2:#818CF8;
  --abg:rgba(99,102,241,.10);--aborder:rgba(99,102,241,.20);
  --text:#64748b;--text2:#94a3b8;--th:#e2e8f0;
  --green:#10B981;--orange:#F97316;--red:#EF4444;--yellow:#F59E0B;
}
@keyframes spin{to{transform:rotate(360deg)}}
@keyframes slideUp{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}
@keyframes fadeIn{from{opacity:0}to{opacity:1}}
@keyframes dotBounce{0%,100%{opacity:.25;transform:scale(.75)}50%{opacity:1;transform:scale(1)}}
@keyframes shimmer{0%{background-position:-200% 0}100%{background-position:200% 0}}
::-webkit-scrollbar{width:4px;height:4px}
::-webkit-scrollbar-thumb{background:rgba(99,102,241,.3);border-radius:99px}
::-webkit-scrollbar-track{background:transparent}
select option{background:#0d0d20;color:#e2e8f0}
textarea,input{caret-color:var(--accent)}
a{color:inherit;text-decoration:none}
    `
    document.head.appendChild(s)
  }, [])
  return null
}

// ─────────────────────────────────────────────────────────────
//  AI CALL  →  /api/chat  (Gemini via Vercel function)
// ─────────────────────────────────────────────────────────────
async function callAI(messages, system = '', maxTokens = 4000, model = 'gemini-1.5-flash') {
  const res = await fetch('/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ messages, system, maxTokens, model }),
  })
  const data = await res.json()
  if (!res.ok) throw new Error(data.error || 'AI error')
  return data.text
}

// ─────────────────────────────────────────────────────────────
//  DESIGN TOKENS
// ─────────────────────────────────────────────────────────────
const GRADS = [
  '135deg,#6366F1,#8B5CF6','135deg,#f59e0b,#ef4444',
  '135deg,#06b6d4,#6366F1','135deg,#34d399,#2563eb',
  '135deg,#a855f7,#ef4444','135deg,#ec4899,#6366F1',
]
const timeAgo = t => {
  const d = (Date.now() - new Date(t)) / 1000
  if (d < 60)    return 'just now'
  if (d < 3600)  return `${Math.floor(d/60)}m ago`
  if (d < 86400) return `${Math.floor(d/3600)}h ago`
  return new Date(t).toLocaleDateString('en-IN',{day:'numeric',month:'short'})
}

// ─────────────────────────────────────────────────────────────
//  SMALL UI COMPONENTS
// ─────────────────────────────────────────────────────────────
const Spinner = ({ size=16 }) => (
  <div style={{width:size,height:size,border:'2.5px solid rgba(255,255,255,.12)',borderTopColor:'var(--accent2)',borderRadius:'50%',animation:'spin .7s linear infinite',flexShrink:0}}/>
)

function Btn({ children, onClick, disabled, variant='primary', small, sx={}, color }) {
  const base = {display:'inline-flex',alignItems:'center',gap:6,fontFamily:"'Nunito',sans-serif",fontWeight:800,cursor:disabled?'not-allowed':'pointer',border:'none',transition:'opacity .15s,transform .12s',borderRadius:small?9:11,fontSize:small?12.5:14,padding:small?'7px 14px':'10px 22px',opacity:disabled?.5:1,...sx}
  const v = {
    primary: {background:color||'linear-gradient(135deg,#6366F1,#818CF8)',color:'#fff'},
    ghost:   {background:'rgba(255,255,255,.04)',border:'1px solid var(--border)',color:'#94a3b8'},
    outline: {background:'transparent',border:`1.5px solid ${color||'var(--accent)'}`,color:color||'var(--accent2)'},
    danger:  {background:'rgba(239,68,68,.1)',border:'1px solid rgba(239,68,68,.2)',color:'#fca5a5'},
  }
  return (
    <button onClick={disabled?undefined:onClick} style={{...base,...v[variant]}}
      onMouseEnter={e=>{ if(!disabled) e.currentTarget.style.opacity='.82' }}
      onMouseLeave={e=>{ e.currentTarget.style.opacity='1' }}>
      {children}
    </button>
  )
}

function Sel({ value, onChange, options, placeholder }) {
  return (
    <select value={value} onChange={e=>onChange(e.target.value)}
      style={{width:'100%',padding:'9px 13px',borderRadius:10,border:'1.5px solid var(--border)',background:'#0d0d20',color:value?'#e2e8f0':'#475569',fontSize:13.5,fontFamily:"'Nunito',sans-serif",outline:'none',cursor:'pointer'}}>
      {placeholder && <option value="" style={{color:'#475569'}}>{placeholder}</option>}
      {options.map(o=>(
        <option key={o.value??o} value={o.value??o} style={{background:'#0d0d20',color:'#e2e8f0'}}>{o.label??o}</option>
      ))}
    </select>
  )
}

const Lbl = ({children}) => (
  <div style={{fontSize:10.5,fontWeight:800,color:'#475569',textTransform:'uppercase',letterSpacing:'.6px',marginBottom:6,fontFamily:"'Nunito',sans-serif"}}>{children}</div>
)

const Card = ({children,sx={},onClick}) => (
  <div onClick={onClick} style={{background:'var(--bg2)',border:'1px solid var(--border)',borderRadius:14,padding:20,...sx}}>{children}</div>
)

const Err = ({msg}) => msg ? (
  <div style={{background:'rgba(239,68,68,.1)',border:'1px solid rgba(239,68,68,.2)',borderRadius:9,padding:'10px 14px',color:'#fca5a5',fontSize:13,fontWeight:600,marginTop:8}}>⚠️ {msg}</div>
) : null

function PageHead({ icon, title, sub, color='#6366F1' }) {
  return (
    <div style={{marginBottom:22}}>
      <div style={{display:'flex',alignItems:'center',gap:10}}>
        <span style={{fontSize:26}}>{icon}</span>
        <h2 style={{fontFamily:"'Sora',sans-serif",fontWeight:900,fontSize:'clamp(1.05rem,2.5vw,1.4rem)',color:'var(--th)',margin:0}}>{title}</h2>
      </div>
      {sub && <p style={{color:'#475569',fontSize:12.5,margin:'4px 0 0 36px'}}>{sub}</p>}
      <div style={{width:40,height:3,background:color,borderRadius:2,marginTop:8,marginLeft:36}}/>
    </div>
  )
}

// ─────────────────────────────────────────────────────────────
//  PDF DOWNLOAD
// ─────────────────────────────────────────────────────────────
async function downloadPDF(content, title) {
  if (!window.jspdf) {
    await new Promise((res,rej)=>{
      const s=document.createElement('script')
      s.src='https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js'
      s.onload=res;s.onerror=rej;document.head.appendChild(s)
    })
  }
  const {jsPDF}=window.jspdf
  const doc=new jsPDF({unit:'mm',format:'a4'})
  const PW=210,M=18,MW=PW-M*2,PH=297,BOT=PH-18
  let y=M
  const np=()=>{ if(y+10>BOT){doc.addPage();y=M} }
  const wl=(text,{size=11,bold=false,color=[55,65,81],gap=4}={})=>{
    doc.setFontSize(size);doc.setFont('helvetica',bold?'bold':'normal');doc.setTextColor(...color)
    doc.splitTextToSize(String(text),MW).forEach(l=>{np();doc.text(l,M,y);y+=size*.38+1.5});y+=gap
  }
  doc.setFillColor(55,48,163);doc.rect(M,y,MW,.8,'F');y+=5
  wl(title,{size:18,bold:true,color:[26,26,46]})
  ;(content||'').split('\n').forEach(raw=>{
    const l=raw.trimEnd()
    if(!l){y+=2;return}
    if(l.startsWith('# '))  {wl(l.slice(2),{size:16,bold:true,color:[26,26,46]});return}
    if(l.startsWith('## ')) {wl(l.slice(3),{size:13,bold:true,color:[55,48,163]});return}
    if(l.startsWith('### ')){wl(l.slice(4),{size:11.5,bold:true,color:[30,41,59]});return}
    if(l.startsWith('- ')||l.startsWith('• ')){wl('• '+l.slice(2),{gap:2});return}
    if(l.startsWith('📝')){wl(l,{size:10,color:[29,78,216],bold:true});return}
    wl(l.replace(/\*\*(.*?)\*\*/g,'$1'),{gap:3})
  })
  const total=doc.internal.getNumberOfPages()
  for(let i=1;i<=total;i++){
    doc.setPage(i);doc.setFontSize(8.5);doc.setFont('helvetica','normal');doc.setTextColor(148,163,184)
    doc.text('BrainSpark AI · CBSE Notes',M,PH-8)
    doc.text(`Page ${i} of ${total}`,PW-M-18,PH-8)
  }
  doc.save(`${title.replace(/[^a-z0-9]/gi,'-').toLowerCase()}.pdf`)
}

// ─────────────────────────────────────────────────────────────
//  NOTES DOCUMENT  (paper / notebook look)
// ─────────────────────────────────────────────────────────────
function NotesDoc({ content, title }) {
  const lines = (content||'').split('\n')
  const rendered = lines.map((line,i)=>{
    if(line.startsWith('# '))   return <h2 key={i} style={{fontFamily:"'Lora',Georgia,serif",fontSize:'clamp(18px,3vw,25px)',fontWeight:700,color:'#1a1a2e',margin:'28px 0 10px',paddingBottom:8,borderBottom:'2.5px solid #e8e6ff'}}>{line.slice(2)}</h2>
    if(line.startsWith('## '))  return <h3 key={i} style={{fontFamily:"'Lora',Georgia,serif",fontSize:'clamp(14px,2vw,18px)',fontWeight:700,color:'#3730a3',margin:'20px 0 6px'}}>{line.slice(3)}</h3>
    if(line.startsWith('### ')) return <h4 key={i} style={{fontSize:14.5,fontWeight:700,color:'#1e293b',margin:'14px 0 5px',paddingLeft:12,borderLeft:'3px solid #818cf8'}}>{line.slice(4)}</h4>
    if(line.startsWith('- ')||line.startsWith('• ')) return <div key={i} style={{display:'flex',gap:9,marginBottom:5,paddingLeft:6}}><span style={{color:'#818cf8',flexShrink:0,fontWeight:800}}>•</span><span style={{color:'#374151',fontSize:14,lineHeight:1.8}}>{line.slice(2)}</span></div>
    if(/^\d+\./.test(line)) return <div key={i} style={{display:'flex',gap:9,marginBottom:5,paddingLeft:6}}><span style={{color:'#818cf8',flexShrink:0,fontWeight:700,minWidth:20,fontSize:13}}>{line.match(/^\d+/)[0]}.</span><span style={{color:'#374151',fontSize:14,lineHeight:1.8}}>{line.replace(/^\d+\.\s*/,'')}</span></div>
    if(line.startsWith('---')||line.startsWith('═══')) return <hr key={i} style={{border:'none',borderTop:'1px solid #e2e8f0',margin:'16px 0'}}/>
    if(line.startsWith('📝')) return <div key={i} style={{background:'#eff6ff',border:'1px solid #bfdbfe',borderRadius:8,padding:'8px 14px',margin:'10px 0',fontSize:13.5,color:'#1d4ed8',fontWeight:600}}>{line}</div>
    if(!line.trim()) return <div key={i} style={{height:7}}/>
    const bold=line.replace(/\*\*(.*?)\*\*/g,'<strong style="color:#1a1a2e;font-weight:700">$1</strong>')
    return <p key={i} style={{color:'#374151',fontSize:14,lineHeight:1.85,marginBottom:5}} dangerouslySetInnerHTML={{__html:bold}}/>
  })

  return (
    <>
      <link href="https://fonts.googleapis.com/css2?family=Lora:wght@400;600;700&family=Source+Sans+3:wght@400;600;700&display=swap" rel="stylesheet"/>
      <div style={{background:'#f0efe9',borderRadius:14,padding:'16px 14px',marginTop:18}}>
        {/* Mac-style toolbar */}
        <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:12,flexWrap:'wrap',gap:8}}>
          <div style={{display:'flex',alignItems:'center',gap:7}}>
            {['#ef4444','#f59e0b','#22c55e'].map(c=><div key={c} style={{width:10,height:10,borderRadius:'50%',background:c}}/>)}
            <span style={{fontSize:11.5,color:'#94a3b8',marginLeft:5,maxWidth:280,overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap',fontFamily:"'Source Sans 3',sans-serif"}}>{title}</span>
          </div>
          <div style={{display:'flex',gap:8}}>
            <button onClick={()=>downloadPDF(content,title)} style={{padding:'6px 13px',borderRadius:8,border:'1px solid #d1d5db',background:'#fff',color:'#374151',fontSize:12,fontWeight:600,cursor:'pointer',fontFamily:"'Nunito',sans-serif"}}>⬇ PDF</button>
            <button onClick={()=>{
              const w=window.open('','_blank')
              w.document.write(`<html><head><title>${title}</title><style>body{font-family:Georgia,serif;max-width:800px;margin:40px auto;padding:0 24px;color:#374151}h1,h2{color:#1a1a2e}h3{color:#3730a3}@media print{@page{margin:.65in}}</style></head><body><h1>${title}</h1>${content.replace(/\n/g,'<br>').replace(/\*\*(.*?)\*\*/g,'<strong>$1</strong>')}</body></html>`)
              w.document.close();setTimeout(()=>w.print(),300)
            }} style={{padding:'6px 13px',borderRadius:8,border:'none',background:'#3730a3',color:'#fff',fontSize:12,fontWeight:700,cursor:'pointer',fontFamily:"'Nunito',sans-serif"}}>🖨 Print</button>
          </div>
        </div>
        {/* White paper */}
        <div style={{background:'#fff',borderRadius:10,padding:'clamp(22px,4vw,56px) clamp(16px,5vw,64px)',boxShadow:'0 4px 24px rgba(0,0,0,.1)',maxHeight:'68vh',overflowY:'auto',fontFamily:"'Source Sans 3','Georgia',sans-serif"}}>
          <div style={{borderBottom:'3px solid #3730a3',paddingBottom:16,marginBottom:26}}>
            <h1 style={{fontFamily:"'Lora',Georgia,serif",fontSize:'clamp(17px,3vw,27px)',fontWeight:700,color:'#1a1a2e',marginBottom:7}}>{title}</h1>
            <div style={{fontSize:12,color:'#64748b',fontWeight:600,fontFamily:"'Source Sans 3',sans-serif"}}>CBSE 2024-25</div>
          </div>
          {rendered}
        </div>
      </div>
    </>
  )
}

// ─────────────────────────────────────────────────────────────
//  AUTH SCREEN
// ─────────────────────────────────────────────────────────────
function AuthScreen() {
  const [loading,setLoading]=useState(false)
  return (
    <div style={{minHeight:'100vh',background:'radial-gradient(ellipse at 65% 15%,rgba(99,102,241,.18) 0%,transparent 55%),radial-gradient(ellipse at 15% 85%,rgba(129,140,248,.1) 0%,transparent 50%),#05050e',display:'flex',alignItems:'center',justifyContent:'center',padding:20}}>
      <div style={{background:'rgba(10,10,30,.92)',border:'1px solid rgba(255,255,255,.09)',borderRadius:22,padding:'40px 34px',width:'100%',maxWidth:430,backdropFilter:'blur(20px)',boxShadow:'0 32px 80px rgba(0,0,0,.6)',animation:'slideUp .35s ease-out'}}>
        <div style={{textAlign:'center',marginBottom:34}}>
          <div style={{width:64,height:64,borderRadius:18,background:'linear-gradient(135deg,#6366F1,#8B5CF6)',display:'flex',alignItems:'center',justifyContent:'center',fontSize:30,margin:'0 auto 16px',boxShadow:'0 8px 28px rgba(99,102,241,.35)'}}>🧠</div>
          <h1 style={{fontFamily:"'Sora',sans-serif",fontWeight:900,fontSize:27,color:'#f1f5f9',margin:'0 0 8px'}}>BrainSpark<span style={{color:'#818CF8'}}> AI</span></h1>
          <p style={{color:'#475569',fontSize:14}}>Your AI-powered CBSE study companion</p>
        </div>
        <div style={{display:'flex',flexDirection:'column',gap:11,marginBottom:30,padding:'18px 20px',background:'rgba(255,255,255,.03)',borderRadius:12,border:'1px solid var(--border)'}}>
          {[['📖','Notes — generated once, saved forever'],['🤔','Doubt Solver — step-by-step answers'],['📣','Study Feed — share & get AI answers'],['🕘','History — revisit all your work']].map(([e,t],i)=>(
            <div key={i} style={{display:'flex',alignItems:'center',gap:10,fontSize:13.5,color:'#94a3b8'}}>
              <span style={{fontSize:16}}>{e}</span>{t}
            </div>
          ))}
        </div>
        <button onClick={async()=>{setLoading(true);await auth.signInGoogle();setLoading(false)}} disabled={loading}
          style={{width:'100%',padding:'13px 20px',borderRadius:13,border:'1px solid rgba(255,255,255,.12)',background:loading?'rgba(255,255,255,.05)':'rgba(255,255,255,.08)',color:'#f1f5f9',fontSize:15,fontWeight:700,cursor:loading?'not-allowed':'pointer',display:'flex',alignItems:'center',justifyContent:'center',gap:12,fontFamily:"'Nunito',sans-serif",transition:'background .2s'}}>
          {loading?<Spinner size={18}/>:<svg width="20" height="20" viewBox="0 0 48 48"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.18 1.48-4.97 2.31-8.16 2.31-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>}
          {loading?'Connecting…':'Continue with Google'}
        </button>
        <p style={{textAlign:'center',fontSize:11.5,color:'#1e293b',marginTop:14}}>Free to use · No credit card needed</p>
      </div>
    </div>
  )
}

// ─────────────────────────────────────────────────────────────
//  NOTES MAKER
// ─────────────────────────────────────────────────────────────
function NotesMaker({ user }) {
  const [cls,setCls]       = useState('Class 10')
  const [subj,setSubj]     = useState('')
  const [chapter,setChap]  = useState('')
  const [style_,setStyle]  = useState('Detailed')
  const [result,setResult] = useState(null)
  const [loading,setLoad]  = useState(false)
  const [checking,setCheck]= useState(false)
  const [cached,setCached] = useState(false)
  const [err,setErr]       = useState('')

  const subjects = getSubjects(cls)
  const chapters = subj ? getChapters(cls,subj) : []

  useEffect(()=>{ setSubj('');setChap('');setResult(null);setCached(false) },[cls])
  useEffect(()=>{ setChap('');setResult(null);setCached(false) },[subj])

  const STYLE_INSTR = {
    'Detailed':      "Write thorough prose under every heading. Explain the 'why' behind every concept. Each sub-topic gets its own ### heading with 3-4 full paragraphs.",
    'Concise':       "Write tight, information-dense paragraphs. No filler. Every sentence carries a fact, definition, or insight useful for exams.",
    'Bullet Points': "Use nested bullet points throughout. Main bullets = concepts. Sub-bullets = explanation, example, formula.",
    'Q&A Format':    "Present every concept as **Q:** followed by **A:**. Minimum 20 Q&A pairs covering all sub-topics.",
    'Mind Map Style':"Hierarchy: Chapter → Topics → Sub-topics → Key facts/formulas. Bold headings. Full explanatory sentences under each node.",
  }

  async function generate() {
    if (!chapter) return setErr('Please select a chapter')
    setErr(''); setCheck(true); setResult(null); setCached(false)

    // ── Cache check ──
    if (hasSupabase) {
      const existing = await notes.get(user.id, subj, cls, chapter)
      if (existing) {
        setResult(existing.content)
        setCached(true)
        setCheck(false)
        return
      }
    }
    setCheck(false); setLoad(true)

    const prompt = `You are a world-class CBSE textbook author. Write EXHAUSTIVE, publication-quality study notes.
SUBJECT: ${subj} | CLASS: ${cls} | CHAPTER: "${chapter}" | BOARD: CBSE 2024-25
STYLE: ${style_}
STYLE INSTRUCTION: ${STYLE_INSTR[style_]}

STRICT REQUIREMENTS:
• MINIMUM 3000 words. Cover every sub-topic completely.
• Real-world example for every concept.
• After each major concept add: "📝 Exam tip: [specific tip for this concept]"
• Bold key terms on first use with **bold**.
• Use headings: # for chapter, ## for major sections, ### for sub-topics.

# ${chapter}
**Subject:** ${subj} | **Class:** ${cls} | **Board:** CBSE 2024-25
---
## 1. 📌 Chapter Overview & Importance
## 2. 🧠 Core Concepts — Full Explanation
[### for EVERY concept with full explanation + real examples]
## 3. 📐 All Formulas, Laws & Rules
[with derivations where possible]
## 4. 🔢 Solved Examples (Minimum 5)
## 5. 🎯 Exam-Pattern Questions with Model Answers
[1-mark, 2-mark, 3-mark, 5-mark questions]
## 6. ⚡ Quick Revision — Chapter at a Glance
## 7. ⚠️ Common Mistakes & How to Avoid Them`

    try {
      const text = await callAI([{role:'user',content:prompt}],'',8000,'gemini-1.5-flash')
      setResult(text)
      if (hasSupabase) {
        const saved = await notes.save(user.id, subj, cls, chapter, style_, text)
        await activity.log(user.id,'note',subj,cls,chapter,saved?.id)
      }
    } catch(e) { setErr('Generation failed: '+e.message) }
    setLoad(false)
  }

  return (
    <div style={{padding:24,animation:'slideUp .25s ease-out'}}>
      <PageHead icon="📖" title="Chapter Notes Maker" sub="Generated once → saved forever — never regenerated for the same chapter" color="#10B981"/>

      <Card>
        <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(175px,1fr))',gap:14,marginBottom:14}}>
          <div><Lbl>Class</Lbl><Sel value={cls} onChange={setCls} options={CLASSES}/></div>
          <div><Lbl>Subject</Lbl><Sel value={subj} onChange={setSubj} placeholder="── Select ──" options={subjects}/></div>
        </div>
        <div style={{marginBottom:14}}><Lbl>Chapter</Lbl><Sel value={chapter} onChange={setChap} placeholder="── Select Chapter ──" options={chapters}/></div>
        <div style={{marginBottom:18}}><Lbl>Notes Style</Lbl><Sel value={style_} onChange={setStyle} options={['Detailed','Concise','Bullet Points','Q&A Format','Mind Map Style']}/></div>
        <Btn onClick={generate} disabled={loading||checking||!chapter} color="linear-gradient(135deg,#10B981,#059669)">
          {checking?<><Spinner size={13}/>Checking saved notes…</>:loading?<><Spinner size={13}/>Generating notes…</>:'📖 Generate Notes'}
        </Btn>
      </Card>

      <Err msg={err}/>

      {cached && (
        <div style={{display:'flex',alignItems:'center',gap:8,background:'rgba(16,185,129,.1)',border:'1px solid rgba(16,185,129,.25)',borderRadius:9,padding:'9px 14px',marginTop:12,fontSize:13,color:'#6ee7b7',fontWeight:700}}>
          ✅ Loaded from your saved notes — no AI credits used!
        </div>
      )}

      {result && <NotesDoc content={result} title={`${chapter} — ${subj} ${cls}`}/>}
    </div>
  )
}

// ─────────────────────────────────────────────────────────────
//  DOUBT SOLVER
// ─────────────────────────────────────────────────────────────
function DoubtSolver({ user }) {
  const [cls,setCls]       = useState('Class 10')
  const [subj,setSubj]     = useState('')
  const [chapter,setChap]  = useState('')
  const [messages,setMsgs] = useState([{role:'assistant',content:"👋 Hi! Ask me any doubt — I'll give you a **clear, step-by-step explanation** tailored to your CBSE syllabus. 🎯"}])
  const [sessId,setSessId] = useState(null)
  const [input,setInput]   = useState('')
  const [loading,setLoad]  = useState(false)
  const bottomRef = useRef(null)

  useEffect(()=>{ bottomRef.current?.scrollIntoView({behavior:'smooth'}) },[messages])

  const system = `You are an expert CBSE teacher specializing in ${subj||'all subjects'}${chapter?`, chapter "${chapter}"`:''}${cls?` for ${cls}`:''}.
Explain concepts clearly with step-by-step solutions. Use **bold** for key terms. Be encouraging and thorough.
Always give a complete answer — don't stop halfway. If it's a numerical, show all working steps.`

  async function send() {
    if (!input.trim()) return
    const userMsg = {role:'user',content:input.trim()}
    const newMsgs = [...messages,userMsg]
    setMsgs(newMsgs); setInput(''); setLoad(true)
    try {
      const text = await callAI(newMsgs, system, 1200, 'gemini-1.5-flash')
      const withAI = [...newMsgs,{role:'assistant',content:text}]
      setMsgs(withAI)
      if (hasSupabase) {
        if (!sessId) {
          const sess = await doubts.create(user.id,subj,cls,chapter)
          setSessId(sess.id)
          await doubts.update(sess.id,withAI)
          await activity.log(user.id,'doubt',subj,cls,chapter,sess.id)
        } else {
          await doubts.update(sessId,withAI)
        }
      }
    } catch(e) {
      setMsgs(m=>[...m,{role:'assistant',content:'Sorry, I had a hiccup. Please try again 🔄'}])
    }
    setLoad(false)
  }

  return (
    <div style={{padding:24,display:'flex',flexDirection:'column',height:'calc(100vh - 120px)',animation:'slideUp .25s ease-out'}}>
      <PageHead icon="🤔" title="AI Doubt Solver" sub="Ask anything — sessions are saved to your history" color="#818CF8"/>

      {/* Context selectors */}
      <div style={{display:'flex',gap:10,marginBottom:12,flexWrap:'wrap'}}>
        <div style={{flex:'1 1 130px'}}><Sel value={cls} onChange={v=>{setCls(v);setSubj('');setChap('')}} options={CLASSES}/></div>
        <div style={{flex:'1 1 150px'}}><Sel value={subj} onChange={v=>{setSubj(v);setChap('')}} placeholder="── Subject ──" options={getSubjects(cls)}/></div>
        <div style={{flex:'2 1 200px'}}><Sel value={chapter} onChange={setChap} placeholder="── Chapter (optional) ──" options={subj?getChapters(cls,subj):[]}/></div>
      </div>

      {(subj||chapter) && (
        <div style={{fontSize:12,color:'var(--accent2)',background:'var(--abg)',border:'1px solid var(--aborder)',borderRadius:8,padding:'6px 12px',marginBottom:10,fontWeight:700}}>
          📌 {[cls,subj,chapter].filter(Boolean).join(' › ')}
        </div>
      )}

      {/* Chat window */}
      <div style={{background:'var(--bg2)',border:'1px solid var(--border)',borderRadius:14,flex:1,overflowY:'auto',padding:16,marginBottom:12,display:'flex',flexDirection:'column',gap:14}}>
        {messages.map((m,i)=>(
          <div key={i} style={{display:'flex',justifyContent:m.role==='user'?'flex-end':'flex-start',alignItems:'flex-start',gap:10}}>
            {m.role==='assistant' && (
              <div style={{width:32,height:32,borderRadius:9,background:'linear-gradient(135deg,#6366F1,#8B5CF6)',display:'flex',alignItems:'center',justifyContent:'center',fontSize:16,flexShrink:0,marginTop:2}}>🧠</div>
            )}
            <div style={{maxWidth:'78%',padding:'11px 15px',borderRadius:m.role==='user'?'14px 4px 14px 14px':'4px 14px 14px 14px',fontSize:14,lineHeight:1.75,background:m.role==='user'?'linear-gradient(135deg,#6366F1,#8B5CF6)':'rgba(255,255,255,.04)',color:'var(--th)',border:m.role==='assistant'?'1px solid var(--border)':'none'}}
              dangerouslySetInnerHTML={{__html:m.content.replace(/\*\*(.*?)\*\*/g,'<strong>$1</strong>').replace(/\n/g,'<br>')}}/>
          </div>
        ))}
        {loading && (
          <div style={{display:'flex',alignItems:'center',gap:10}}>
            <div style={{width:32,height:32,borderRadius:9,background:'linear-gradient(135deg,#6366F1,#8B5CF6)',display:'flex',alignItems:'center',justifyContent:'center',fontSize:16}}>🧠</div>
            <div style={{background:'rgba(255,255,255,.04)',padding:'12px 16px',borderRadius:'4px 14px 14px 14px',border:'1px solid var(--border)',display:'flex',gap:5}}>
              {[0,1,2].map(j=><div key={j} style={{width:7,height:7,borderRadius:'50%',background:'var(--accent)',animation:`dotBounce 1s ${j*.2}s infinite ease-in-out`}}/>)}
            </div>
          </div>
        )}
        <div ref={bottomRef}/>
      </div>

      {/* Input */}
      <div style={{display:'flex',gap:10}}>
        <input value={input} onChange={e=>setInput(e.target.value)}
          onKeyDown={e=>e.key==='Enter'&&!e.shiftKey&&send()}
          placeholder="Type your doubt… (Enter to send)"
          disabled={loading}
          style={{flex:1,padding:'11px 16px',borderRadius:10,border:'1.5px solid var(--border)',background:'rgba(255,255,255,.04)',color:'var(--th)',fontSize:14,fontFamily:"'Nunito',sans-serif",outline:'none'}}/>
        <Btn onClick={send} disabled={loading||!input.trim()}>Send →</Btn>
      </div>
    </div>
  )
}

// ─────────────────────────────────────────────────────────────
//  STUDY FEED
// ─────────────────────────────────────────────────────────────
const SEED_POSTS = [
  {id:'sp1',display_name:'Priya Sharma',subject:'Mathematics',class_level:'Class 10',body:'Just cracked quadratic equations! 🎉 Key tip: always check the discriminant first. b²-4ac ≥ 0 means real roots exist.',likes:24,tags:['Maths','ExamTip'],created_at:new Date(Date.now()-3600000).toISOString(),grad:'135deg,#6366F1,#8B5CF6',anon:false,_comments:[],image_url:null},
  {id:'sp2',display_name:'Anonymous Student',subject:'Physics',class_level:'Class 11',body:'Struggling with thermodynamics 😫 Can someone explain isothermal vs adiabatic processes in simple terms?',likes:8,tags:['Physics','Help'],created_at:new Date(Date.now()-7200000).toISOString(),grad:'135deg,#374151,#1f2937',anon:true,_comments:[{id:'c1',author_name:'Helpful Senior',body:'Isothermal = constant temperature (heat can exchange with surroundings). Adiabatic = no heat exchange at all. Think: iso = same temperature, adiabatic = isolated from heat!',is_ai:false,created_at:new Date(Date.now()-3600000).toISOString()}],image_url:null},
  {id:'sp3',display_name:'Arjun Mehta',subject:'Chemistry',class_level:'Class 12',body:'🏆 WON 2nd place in District Chemistry Olympiad!! Months of hard work paid off. Organic chemistry is actually fun once you get the reaction mechanisms!',likes:67,tags:['Achievement','Chemistry'],created_at:new Date(Date.now()-18000000).toISOString(),grad:'135deg,#f59e0b,#ef4444',anon:false,_comments:[],image_url:null},
]

function StudyFeed({ user }) {
  const [allPosts,setAllPosts] = useState(SEED_POSTS)
  const [liked,setLiked]       = useState(new Set())
  const [composing,setComp]    = useState(false)
  const [draft,setDraft]       = useState({body:'',subj:'Mathematics',cls:'Class 10',tags:'',anon:false,imgPreview:null,imgFile:null})
  const [posting,setPosting]   = useState(false)
  const [openCmt,setOpenCmt]   = useState(null)
  const [cmtTexts,setCmtTexts] = useState({})
  const [aiLoading,setAiLoad]  = useState(null)
  const [loadedCmts,setLoadedCmts] = useState({})
  const fileRef = useRef(null)

  useEffect(()=>{
    if (!hasSupabase) return
    posts.list().then(data=>{
      if (data?.length) {
        const ids = new Set(SEED_POSTS.map(p=>p.id))
        setAllPosts([...SEED_POSTS,...data.filter(d=>!ids.has(d.id))].sort((a,b)=>new Date(b.created_at)-new Date(a.created_at)))
      }
    })
    posts.getLikedByUser(user.id).then(setLiked)
  },[])

  // Paste image anywhere when compose is open
  useEffect(()=>{
    const h=e=>{
      if (!composing) return
      const item=[...(e.clipboardData?.items||[])].find(i=>i.type.startsWith('image/'))
      if (!item) return
      const file=item.getAsFile()
      const reader=new FileReader()
      reader.onload=ev=>setDraft(d=>({...d,imgPreview:ev.target.result,imgFile:file}))
      reader.readAsDataURL(file)
    }
    document.addEventListener('paste',h)
    return ()=>document.removeEventListener('paste',h)
  },[composing])

  function handleImgFile(file) {
    if (!file||!file.type.startsWith('image/')) return
    const reader=new FileReader()
    reader.onload=ev=>setDraft(d=>({...d,imgPreview:ev.target.result,imgFile:file}))
    reader.readAsDataURL(file)
  }

  async function submitPost() {
    if (!draft.body.trim()&&!draft.imgPreview) return
    setPosting(true)
    let imageUrl=draft.imgPreview
    try {
      if (hasSupabase&&draft.imgFile) imageUrl=await storage.uploadImage(user.id,draft.imgFile)
      const payload={
        user_id:user.id,
        display_name:draft.anon?'Anonymous Student':user.name,
        avatar_url:draft.anon?null:user.avatar_url,
        subject:draft.subj,class_level:draft.cls,
        body:draft.body.trim(),image_url:imageUrl||null,
        tags:draft.tags.split(',').map(t=>t.trim()).filter(Boolean),
        anon:draft.anon,
        grad:draft.anon?'135deg,#374151,#1f2937':GRADS[Math.floor(Math.random()*GRADS.length)],
      }
      let newPost={...payload,id:Date.now().toString(),likes:0,_comments:[],created_at:new Date().toISOString()}
      if (hasSupabase) {
        const saved=await posts.create(payload)
        newPost={...saved,_comments:[]}
        await activity.log(user.id,'post',draft.subj,draft.cls,null,saved.id)
      }
      setAllPosts(p=>[newPost,...p])
      setDraft({body:'',subj:'Mathematics',cls:'Class 10',tags:'',anon:false,imgPreview:null,imgFile:null})
      setComp(false)
    } catch(e){ alert('Post failed: '+e.message) }
    setPosting(false)
  }

  async function toggleLike(postId) {
    const already=liked.has(postId)
    setLiked(s=>{ const n=new Set(s);already?n.delete(postId):n.add(postId);return n })
    setAllPosts(ps=>ps.map(p=>p.id===postId?{...p,likes:(p.likes||0)+(already?-1:1)}:p))
    if (hasSupabase) await posts.toggleLike(postId)
  }

  async function openComments(postId) {
    if (openCmt===postId) { setOpenCmt(null); return }
    setOpenCmt(postId)
    if (loadedCmts[postId]) return
    const post=allPosts.find(p=>p.id===postId)
    if (!hasSupabase) {
      setLoadedCmts(c=>({...c,[postId]:post?._comments||[]}))
      return
    }
    const data=await comments.list(postId)
    setLoadedCmts(c=>({...c,[postId]:data}))
  }

  async function sendComment(postId) {
    const text=(cmtTexts[postId]||'').trim()
    if (!text) return
    const cmt={id:Date.now().toString(),author_name:user.name,body:text,is_ai:false,created_at:new Date().toISOString()}
    setLoadedCmts(c=>({...c,[postId]:[...(c[postId]||[]),cmt]}))
    setCmtTexts(t=>({...t,[postId]:''}))
    if (hasSupabase) await comments.add(postId,user.id,user.name,text)
  }

  async function getAIAnswer(postId, question, subj) {
    setAiLoad(postId)
    if (openCmt!==postId) { setOpenCmt(postId); if (!loadedCmts[postId]) setLoadedCmts(c=>({...c,[postId]:[]})) }
    try {
      const answer=await callAI(
        [{role:'user',content:`A CBSE student asks: "${question}"\n\nSubject context: ${subj}\n\nAnswer clearly in 3-5 sentences. Use **bold** for key terms. Be encouraging.`}],
        'You are a helpful CBSE tutor. Be clear, concise and supportive.',
        600,'gemini-1.5-flash-8b'
      )
      const aiCmt={id:Date.now().toString(),author_name:'🤖 AI Tutor',body:answer,is_ai:true,created_at:new Date().toISOString()}
      setLoadedCmts(c=>({...c,[postId]:[...(c[postId]||[]),aiCmt]}))
      if (hasSupabase) await comments.add(postId,user.id,'AI Tutor',answer,true)
    } catch{}
    setAiLoad(null)
  }

  const isQuestion = post => post.body?.includes('?')||(post.tags||[]).some(t=>t.toLowerCase()==='help')

  return (
    <div style={{padding:24,maxWidth:680,margin:'0 auto',animation:'slideUp .25s ease-out'}}>
      <PageHead icon="📣" title="Study Feed" sub="Share achievements, ask questions, get AI answers" color="#6366F1"/>

      {/* Compose trigger */}
      {!composing ? (
        <div onClick={()=>setComp(true)} style={{background:'var(--bg2)',border:'1px solid var(--border)',borderRadius:14,padding:'12px 16px',display:'flex',gap:12,alignItems:'center',cursor:'text',marginBottom:14}}>
          <div style={{width:38,height:38,borderRadius:'50%',background:'linear-gradient(135deg,#6366F1,#8B5CF6)',display:'flex',alignItems:'center',justifyContent:'center',fontSize:16,fontWeight:900,color:'#fff',flexShrink:0}}>{user.name?.[0]?.toUpperCase()||'?'}</div>
          <div style={{flex:1,padding:'8px 14px',borderRadius:22,background:'rgba(255,255,255,.04)',border:'1px solid var(--border)',fontSize:13.5,color:'#334155'}}>
            What's on your study mind? Share or ask a question ✨
          </div>
        </div>
      ) : (
        <Card sx={{marginBottom:14,borderColor:'var(--aborder)'}}>
          <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:12}}>
            <div style={{display:'flex',alignItems:'center',gap:9}}>
              <div style={{width:32,height:32,borderRadius:'50%',background:`linear-gradient(${draft.anon?'135deg,#374151,#1f2937':GRADS[0]})`,display:'flex',alignItems:'center',justifyContent:'center',fontSize:14,fontWeight:900,color:'#fff'}}>{draft.anon?'?':user.name?.[0]?.toUpperCase()}</div>
              <span style={{fontSize:13,fontWeight:700,color:'var(--th)'}}>{draft.anon?'Anonymous Student':user.name}</span>
            </div>
            <button onClick={()=>setComp(false)} style={{background:'none',border:'none',color:'#475569',fontSize:22,cursor:'pointer',lineHeight:1}}>×</button>
          </div>

          <textarea value={draft.body} onChange={e=>setDraft(d=>({...d,body:e.target.value}))}
            placeholder="Share an achievement, tip, or question… (Ctrl+V to paste a screenshot!)"
            rows={3} style={{width:'100%',padding:'10px 14px',borderRadius:10,border:'1px solid var(--border)',background:'rgba(255,255,255,.04)',color:'var(--th)',fontSize:14,fontFamily:"'Nunito',sans-serif",resize:'vertical',outline:'none',lineHeight:1.6,marginBottom:10}}/>

          {/* Image preview */}
          {draft.imgPreview ? (
            <div style={{position:'relative',marginBottom:10,display:'inline-block',maxWidth:'100%'}}>
              <img src={draft.imgPreview} alt="" style={{maxWidth:'100%',maxHeight:200,borderRadius:10,border:'1px solid var(--border)',display:'block'}}/>
              <button onClick={()=>setDraft(d=>({...d,imgPreview:null,imgFile:null}))}
                style={{position:'absolute',top:6,right:6,width:24,height:24,borderRadius:'50%',background:'rgba(0,0,0,.75)',border:'none',color:'#fff',fontSize:15,cursor:'pointer',display:'flex',alignItems:'center',justifyContent:'center',fontWeight:700}}>×</button>
            </div>
          ) : (
            <div onDragOver={e=>{e.preventDefault();e.currentTarget.style.borderColor='var(--accent)';e.currentTarget.style.background='var(--abg)'}}
              onDragLeave={e=>{e.currentTarget.style.borderColor='rgba(99,102,241,.2)';e.currentTarget.style.background='transparent'}}
              onDrop={e=>{e.preventDefault();e.currentTarget.style.borderColor='rgba(99,102,241,.2)';e.currentTarget.style.background='transparent';handleImgFile(e.dataTransfer.files[0])}}
              onClick={()=>fileRef.current?.click()}
              style={{border:'1.5px dashed rgba(99,102,241,.2)',borderRadius:10,padding:'14px',textAlign:'center',cursor:'pointer',marginBottom:10,transition:'all .15s'}}>
              <div style={{fontSize:22,marginBottom:3}}>📷</div>
              <div style={{fontWeight:700,color:'#475569',fontSize:13}}>Drop image · Click to browse · Ctrl+V to paste</div>
              <div style={{fontSize:11.5,color:'#334155',marginTop:2}}>PNG · JPG · GIF · WEBP</div>
            </div>
          )}
          <input ref={fileRef} type="file" accept="image/*" style={{display:'none'}} onChange={e=>handleImgFile(e.target.files[0])}/>

          <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:10,marginBottom:12}}>
            <div><Lbl>Subject</Lbl><Sel value={draft.subj} onChange={v=>setDraft(d=>({...d,subj:v}))} options={getSubjects(draft.cls).length?getSubjects(draft.cls):['General']}/></div>
            <div><Lbl>Class</Lbl><Sel value={draft.cls} onChange={v=>setDraft(d=>({...d,cls:v}))} options={CLASSES}/></div>
          </div>
          <div style={{marginBottom:12}}><Lbl>Tags (comma separated)</Lbl>
            <input value={draft.tags} onChange={e=>setDraft(d=>({...d,tags:e.target.value}))} placeholder="e.g. ExamTip, Help, Achievement"
              style={{width:'100%',padding:'8px 12px',borderRadius:9,border:'1px solid var(--border)',background:'rgba(255,255,255,.04)',color:'var(--th)',fontSize:13.5,fontFamily:"'Nunito',sans-serif",outline:'none'}}/>
          </div>

          <div style={{display:'flex',justifyContent:'space-between',alignItems:'center'}}>
            <label style={{display:'flex',alignItems:'center',gap:8,cursor:'pointer',fontSize:13.5,color:draft.anon?'var(--accent2)':'#64748b',fontWeight:700}}>
              <input type="checkbox" checked={draft.anon} onChange={e=>setDraft(d=>({...d,anon:e.target.checked}))} style={{accentColor:'var(--accent)'}}/>
              👻 Post anonymously
            </label>
            <div style={{display:'flex',gap:8}}>
              <Btn variant="ghost" small onClick={()=>setComp(false)}>Cancel</Btn>
              <Btn small onClick={submitPost} disabled={posting||(!draft.body.trim()&&!draft.imgPreview)}>
                {posting?<><Spinner size={11}/>Posting…</>:'Post ✦'}
              </Btn>
            </div>
          </div>
        </Card>
      )}

      {/* Posts list */}
      {allPosts.map(post=>{
        const cmts=loadedCmts[post.id]!==undefined?loadedCmts[post.id]:(post._comments||[])
        const isOpen=openCmt===post.id
        return (
          <Card key={post.id} sx={{marginBottom:12}}>
            <div style={{display:'flex',gap:10,marginBottom:10}}>
              <div style={{width:38,height:38,borderRadius:'50%',background:`linear-gradient(${post.grad||GRADS[0]})`,display:'flex',alignItems:'center',justifyContent:'center',fontSize:16,fontWeight:900,color:'#fff',flexShrink:0}}>{post.display_name?.[0]?.toUpperCase()}</div>
              <div style={{flex:1}}>
                <div style={{display:'flex',alignItems:'center',gap:6,flexWrap:'wrap'}}>
                  <span style={{fontSize:13.5,fontWeight:700,color:'var(--th)'}}>{post.display_name}</span>
                  {post.anon&&<span style={{fontSize:10,background:'rgba(100,116,139,.12)',color:'#94a3b8',borderRadius:20,padding:'1px 7px',fontWeight:700}}>👻 anon</span>}
                  <span style={{fontSize:10.5,color:'#334155'}}>· {timeAgo(post.created_at)}</span>
                </div>
                <div style={{fontSize:11.5,color:'#334155'}}>{post.class_level} · {post.subject}</div>
              </div>
            </div>

            {post.body && <p style={{fontSize:14,color:'var(--th)',lineHeight:1.75,marginBottom:post.image_url?10:8}}>{post.body}</p>}
            {post.image_url && <img src={post.image_url} alt="" style={{width:'100%',maxHeight:320,objectFit:'cover',borderRadius:10,marginBottom:10,border:'1px solid var(--border)'}}/>}

            {(post.tags||[]).length>0 && (
              <div style={{display:'flex',gap:5,flexWrap:'wrap',marginBottom:10}}>
                {post.tags.map((t,i)=><span key={i} style={{fontSize:11.5,color:'var(--accent2)',background:'var(--abg)',padding:'2px 9px',borderRadius:20,border:'1px solid var(--aborder)'}}>#{t}</span>)}
              </div>
            )}

            <div style={{display:'flex',gap:8,paddingTop:10,borderTop:'1px solid var(--border)',flexWrap:'wrap'}}>
              <button onClick={()=>toggleLike(post.id)} style={{padding:'5px 12px',borderRadius:8,border:'1px solid var(--border)',background:liked.has(post.id)?'rgba(239,68,68,.1)':'transparent',color:liked.has(post.id)?'#ef4444':'#64748b',cursor:'pointer',fontWeight:700,fontSize:12.5,fontFamily:"'Nunito',sans-serif"}}>
                {liked.has(post.id)?'❤️':'🤍'} {post.likes||0}
              </button>
              <button onClick={()=>openComments(post.id)} style={{padding:'5px 12px',borderRadius:8,border:'1px solid var(--border)',background:'transparent',color:'#64748b',cursor:'pointer',fontWeight:700,fontSize:12.5,fontFamily:"'Nunito',sans-serif"}}>
                💬 {cmts.length}
              </button>
              {isQuestion(post) && (
                <button onClick={()=>getAIAnswer(post.id,post.body,post.subject)} disabled={aiLoading===post.id}
                  style={{padding:'5px 12px',borderRadius:8,border:'1px solid var(--aborder)',background:'var(--abg)',color:'var(--accent2)',cursor:aiLoading===post.id?'not-allowed':'pointer',fontWeight:700,fontSize:12.5,fontFamily:"'Nunito',sans-serif",display:'flex',alignItems:'center',gap:5}}>
                  {aiLoading===post.id?<><Spinner size={11}/>Thinking…</>:'🤖 AI Answer'}
                </button>
              )}
            </div>

            {isOpen && (
              <div style={{marginTop:12,paddingTop:12,borderTop:'1px solid var(--border)'}}>
                {cmts.map((c,i)=>(
                  <div key={i} style={{display:'flex',gap:8,marginBottom:9}}>
                    <div style={{width:26,height:26,borderRadius:'50%',background:c.is_ai?'linear-gradient(135deg,#6366F1,#8B5CF6)':'rgba(99,102,241,.12)',display:'flex',alignItems:'center',justifyContent:'center',fontSize:11,fontWeight:800,color:'var(--accent2)',flexShrink:0}}>
                      {c.is_ai?'🤖':c.author_name?.[0]||'?'}
                    </div>
                    <div style={{flex:1,background:c.is_ai?'rgba(99,102,241,.07)':'rgba(255,255,255,.03)',borderRadius:'4px 12px 12px 12px',padding:'8px 12px',border:`1px solid ${c.is_ai?'var(--aborder)':'var(--border)'}`}}>
                      <div style={{fontSize:11.5,fontWeight:700,color:c.is_ai?'var(--accent2)':'#64748b',marginBottom:3}}>
                        {c.author_name} <span style={{fontWeight:400,color:'#334155'}}>· {timeAgo(c.created_at)}</span>
                      </div>
                      <div style={{fontSize:13.5,color:'var(--th)',lineHeight:1.65}} dangerouslySetInnerHTML={{__html:(c.body||'').replace(/\*\*(.*?)\*\*/g,'<strong>$1</strong>').replace(/\n/g,'<br>')}}/>
                    </div>
                  </div>
                ))}
                <div style={{display:'flex',gap:8,marginTop:6}}>
                  <input value={cmtTexts[post.id]||''} onChange={e=>setCmtTexts(t=>({...t,[post.id]:e.target.value}))}
                    onKeyDown={e=>e.key==='Enter'&&sendComment(post.id)}
                    placeholder="Add a comment… (Enter to send)"
                    style={{flex:1,padding:'8px 12px',borderRadius:9,border:'1px solid var(--border)',background:'rgba(255,255,255,.04)',color:'var(--th)',fontSize:13,fontFamily:"'Nunito',sans-serif",outline:'none'}}/>
                  <Btn small onClick={()=>sendComment(post.id)} disabled={!(cmtTexts[post.id]||'').trim()}>↑</Btn>
                </div>
              </div>
            )}
          </Card>
        )
      })}
    </div>
  )
}

// ─────────────────────────────────────────────────────────────
//  HISTORY
// ─────────────────────────────────────────────────────────────
const HMETA = {
  note:  {icon:'📖',label:'Note',         color:'#10B981',bg:'rgba(16,185,129,.12)'},
  doubt: {icon:'🤔',label:'Doubt Session',color:'#818CF8',bg:'rgba(129,140,248,.12)'},
  post:  {icon:'📣',label:'Feed Post',    color:'#6366F1',bg:'rgba(99,102,241,.12)'},
}

function HistoryNoteDetail({ item, onBack }) {
  const [note,setNote]=useState(null)
  const [loading,setLoad]=useState(true)
  useEffect(()=>{
    if (!item.ref_id||!hasSupabase){setLoad(false);return}
    notes.getById(item.ref_id).then(d=>{setNote(d);setLoad(false)})
  },[])
  return (
    <div style={{padding:24,animation:'slideUp .2s ease-out'}}>
      <Btn variant="ghost" small onClick={onBack} sx={{marginBottom:18}}>← Back to History</Btn>
      {loading && <div style={{display:'flex',justifyContent:'center',padding:48}}><Spinner size={28}/></div>}
      {!loading&&note && <NotesDoc content={note.content} title={`${note.chapter} — ${note.subject} ${note.class_level}`}/>}
      {!loading&&!note && <div style={{textAlign:'center',color:'#475569',padding:40}}>Note not found.</div>}
    </div>
  )
}

function HistoryDoubtDetail({ item, onBack }) {
  const [sess,setSess]=useState(null)
  const [loading,setLoad]=useState(true)
  useEffect(()=>{
    if (!item.ref_id||!hasSupabase){setLoad(false);return}
    doubts.getById(item.ref_id).then(d=>{setSess(d);setLoad(false)})
  },[])
  const msgs=(sess?.messages||[]).filter(m=>m.role!=='system')
  return (
    <div style={{padding:24,animation:'slideUp .2s ease-out'}}>
      <Btn variant="ghost" small onClick={onBack} sx={{marginBottom:18}}>← Back to History</Btn>
      <PageHead icon="🤔" title={`Doubt Session`} sub={[item.subject,item.class_level,item.chapter].filter(Boolean).join(' › ')} color="#818CF8"/>
      {loading && <div style={{display:'flex',justifyContent:'center',padding:48}}><Spinner size={28}/></div>}
      {!loading&&msgs.length===0 && <div style={{textAlign:'center',color:'#475569',padding:40}}>Session not found.</div>}
      <div style={{display:'flex',flexDirection:'column',gap:14}}>
        {msgs.map((m,i)=>(
          <div key={i} style={{display:'flex',justifyContent:m.role==='user'?'flex-end':'flex-start',alignItems:'flex-start',gap:10}}>
            {m.role==='assistant'&&<div style={{width:32,height:32,borderRadius:9,background:'linear-gradient(135deg,#6366F1,#8B5CF6)',display:'flex',alignItems:'center',justifyContent:'center',fontSize:16,flexShrink:0}}>🧠</div>}
            <div style={{maxWidth:'78%',padding:'11px 15px',borderRadius:m.role==='user'?'14px 4px 14px 14px':'4px 14px 14px 14px',fontSize:14,lineHeight:1.75,background:m.role==='user'?'linear-gradient(135deg,#6366F1,#8B5CF6)':'rgba(255,255,255,.04)',color:'var(--th)',border:m.role==='assistant'?'1px solid var(--border)':'none'}}
              dangerouslySetInnerHTML={{__html:m.content.replace(/\*\*(.*?)\*\*/g,'<strong>$1</strong>').replace(/\n/g,'<br>')}}/>
          </div>
        ))}
      </div>
    </div>
  )
}

function HistoryPage({ user, onOpenNote, onOpenDoubt }) {
  const [hist,setHist]   = useState([])
  const [loading,setLoad]= useState(true)
  const [filter,setFilt] = useState('all')

  useEffect(()=>{
    if (!hasSupabase){setLoad(false);return}
    activity.getHistory(user.id).then(d=>{setHist(d);setLoad(false)})
  },[])

  const shown  = filter==='all'?hist:hist.filter(h=>h.type===filter)
  const grouped = shown.reduce((acc,item)=>{
    const key=new Date(item.created_at).toLocaleDateString('en-IN',{weekday:'long',day:'numeric',month:'long',year:'numeric'})
    ;(acc[key]||(acc[key]=[])).push(item)
    return acc
  },{})

  return (
    <div style={{padding:24,animation:'slideUp .25s ease-out'}}>
      <PageHead icon="🕘" title="Activity History" sub="Tap any card to re-open your notes or replay doubt sessions" color="#F59E0B"/>

      {/* Filter pills */}
      <div style={{display:'flex',gap:8,marginBottom:22,flexWrap:'wrap'}}>
        {[['all','⚡ All'],['note','📖 Notes'],['doubt','🤔 Doubts'],['post','📣 Posts']].map(([v,l])=>(
          <button key={v} onClick={()=>setFilt(v)}
            style={{padding:'6px 16px',borderRadius:20,border:'none',fontWeight:700,fontSize:12.5,cursor:'pointer',fontFamily:"'Nunito',sans-serif",background:filter===v?'var(--accent)':'rgba(255,255,255,.05)',color:filter===v?'#fff':'#64748b',transition:'all .15s'}}>
            {l}
          </button>
        ))}
      </div>

      {loading && <div style={{display:'flex',justifyContent:'center',padding:48}}><Spinner size={28}/></div>}

      {!loading&&!hasSupabase && (
        <div style={{textAlign:'center',padding:'48px 24px'}}>
          <div style={{fontSize:48,marginBottom:12}}>🔌</div>
          <div style={{fontFamily:"'Sora',sans-serif",fontWeight:700,fontSize:16,color:'#64748b',marginBottom:6}}>Supabase not connected</div>
          <p style={{fontSize:13,color:'#334155'}}>Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to your .env file.</p>
        </div>
      )}

      {!loading&&hasSupabase&&shown.length===0 && (
        <div style={{textAlign:'center',padding:'60px 24px'}}>
          <div style={{fontSize:52,marginBottom:12}}>🕘</div>
          <div style={{fontFamily:"'Sora',sans-serif",fontWeight:700,fontSize:16,color:'var(--th)',marginBottom:6}}>No history yet</div>
          <p style={{fontSize:13,color:'#475569'}}>Generate notes or ask doubts — everything appears here automatically.</p>
        </div>
      )}

      {Object.entries(grouped).map(([date,items])=>(
        <div key={date} style={{marginBottom:28}}>
          <div style={{display:'flex',alignItems:'center',gap:10,marginBottom:14}}>
            <div style={{height:1,width:14,background:'var(--border)'}}/>
            <span style={{fontSize:11,fontWeight:800,color:'#334155',textTransform:'uppercase',letterSpacing:'.6px',whiteSpace:'nowrap'}}>{date}</span>
            <div style={{height:1,flex:1,background:'var(--border)'}}/>
            <span style={{fontSize:11,color:'#1e293b',fontWeight:700}}>{items.length}</span>
          </div>
          <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fill,minmax(200px,1fr))',gap:12}}>
            {items.map(item=>{
              const meta=HMETA[item.type]||HMETA.note
              const clickable=item.type==='note'||item.type==='doubt'
              return (
                <div key={item.id}
                  onClick={()=>{ if(item.type==='note') onOpenNote(item); else if(item.type==='doubt') onOpenDoubt(item) }}
                  style={{background:'var(--bg2)',border:'1px solid var(--border)',borderRadius:14,padding:16,cursor:clickable?'pointer':'default',transition:'all .18s',position:'relative',overflow:'hidden'}}
                  onMouseEnter={e=>{ if(clickable){e.currentTarget.style.borderColor=meta.color+'55';e.currentTarget.style.transform='translateY(-2px)'}}}
                  onMouseLeave={e=>{e.currentTarget.style.borderColor='var(--border)';e.currentTarget.style.transform='none'}}>
                  <div style={{position:'absolute',top:0,left:0,right:0,height:3,background:`linear-gradient(90deg,${meta.color},transparent)`,opacity:.7}}/>
                  <div style={{width:38,height:38,borderRadius:10,background:meta.bg,border:`1px solid ${meta.color}33`,display:'flex',alignItems:'center',justifyContent:'center',fontSize:20,marginBottom:10}}>{meta.icon}</div>
                  <div style={{fontSize:10.5,fontWeight:800,color:meta.color,textTransform:'uppercase',letterSpacing:'.5px',marginBottom:4}}>{meta.label}</div>
                  {item.subject && <div style={{fontSize:13,fontWeight:700,color:'var(--th)',marginBottom:2,overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>{item.subject}</div>}
                  {item.chapter && <div style={{fontSize:11.5,color:'#475569',marginBottom:3,overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>{item.chapter}</div>}
                  {item.class_level && <div style={{fontSize:11,color:'#334155'}}>{item.class_level}</div>}
                  <div style={{marginTop:10,paddingTop:10,borderTop:'1px solid rgba(255,255,255,.05)',display:'flex',justifyContent:'space-between',alignItems:'center'}}>
                    <span style={{fontSize:10.5,color:'#334155'}}>{timeAgo(item.created_at)}</span>
                    {clickable&&<span style={{fontSize:11,color:meta.color}}>Open →</span>}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      ))}
    </div>
  )
}

// ─────────────────────────────────────────────────────────────
//  APP SHELL
// ─────────────────────────────────────────────────────────────
const TABS = [
  {id:'notes',   icon:'📖', label:'Notes',        color:'#10B981'},
  {id:'doubt',   icon:'🤔', label:'Doubt Solver', color:'#818CF8'},
  {id:'feed',    icon:'📣', label:'Study Feed',   color:'#6366F1'},
  {id:'history', icon:'🕘', label:'History',      color:'#F59E0B'},
]

export default function App() {
  const [session,setSess]   = useState(null)
  const [authLoad,setAL]    = useState(true)
  const [tab,setTab]        = useState('notes')
  const [detail,setDetail]  = useState(null) // {type:'note'|'doubt', item}

  useEffect(()=>{
    if (!hasSupabase){setAL(false);return}
    auth.getSession().then(({data})=>{ setSess(data?.session??null); setAL(false) })
    const {data:{subscription}} = auth.onAuthChange((_,s)=>setSess(s))
    return ()=>subscription?.unsubscribe()
  },[])

  const user = session
    ? { id:session.user.id, name:session.user.user_metadata?.full_name||session.user.email?.split('@')[0]||'Student', avatar_url:session.user.user_metadata?.avatar_url||null }
    : (!hasSupabase ? {id:'demo',name:'Demo Student',avatar_url:null} : null)

  function navigate(newTab) { setTab(newTab); setDetail(null) }

  if (authLoad) return (
    <div style={{minHeight:'100vh',background:'#05050e',display:'flex',alignItems:'center',justifyContent:'center',flexDirection:'column',gap:16}}>
      <div style={{width:52,height:52,borderRadius:15,background:'linear-gradient(135deg,#6366F1,#8B5CF6)',display:'flex',alignItems:'center',justifyContent:'center',fontSize:26}}>🧠</div>
      <Spinner size={24}/>
    </div>
  )

  if (!user) return <><GlobalStyles/><AuthScreen/></>

  // Detail views from history
  if (detail?.type==='note')  return <><GlobalStyles/><HistoryNoteDetail  item={detail.item} onBack={()=>setDetail(null)}/></>
  if (detail?.type==='doubt') return <><GlobalStyles/><HistoryDoubtDetail item={detail.item} onBack={()=>setDetail(null)}/></>

  return (
    <>
      <GlobalStyles/>
      <div style={{minHeight:'100vh',background:'var(--bg)'}}>

        {/* ── Header ── */}
        <header style={{borderBottom:'1px solid var(--border)',padding:'0 20px',display:'flex',alignItems:'center',justifyContent:'space-between',height:58,position:'sticky',top:0,zIndex:100,background:'rgba(5,5,14,.97)',backdropFilter:'blur(20px)'}}>
          <div style={{display:'flex',alignItems:'center',gap:9,cursor:'pointer'}} onClick={()=>navigate('notes')}>
            <div style={{width:34,height:34,borderRadius:10,background:'linear-gradient(135deg,#6366F1,#8B5CF6)',display:'flex',alignItems:'center',justifyContent:'center',fontSize:18}}>🧠</div>
            <span style={{fontFamily:"'Sora',sans-serif",fontWeight:900,fontSize:16,color:'#f1f5f9'}}>BrainSpark<span style={{color:'#818CF8'}}> AI</span></span>
          </div>

          {/* Desktop tabs — centred */}
          <nav style={{display:'flex',gap:2,position:'absolute',left:'50%',transform:'translateX(-50%)'}}>
            {TABS.map(t=>(
              <button key={t.id} onClick={()=>navigate(t.id)}
                style={{padding:'8px 16px',borderRadius:9,border:'none',cursor:'pointer',fontFamily:"'Nunito',sans-serif",fontWeight:700,fontSize:13.5,display:'flex',alignItems:'center',gap:6,transition:'all .15s',background:tab===t.id?`${t.color}1a`:'transparent',color:tab===t.id?t.color:'#475569',borderBottom:tab===t.id?`2px solid ${t.color}`:'2px solid transparent'}}>
                <span>{t.icon}</span>
                <span className="nav-label">{t.label}</span>
              </button>
            ))}
          </nav>

          {/* User chip + sign out */}
          <div style={{display:'flex',alignItems:'center',gap:10}}>
            <div style={{display:'flex',alignItems:'center',gap:8,padding:'5px 10px',borderRadius:10,background:'rgba(255,255,255,.04)',border:'1px solid var(--border)'}}>
              {user.avatar_url
                ? <img src={user.avatar_url} style={{width:24,height:24,borderRadius:'50%',objectFit:'cover'}} alt=""/>
                : <div style={{width:24,height:24,borderRadius:'50%',background:'linear-gradient(135deg,#6366F1,#8B5CF6)',display:'flex',alignItems:'center',justifyContent:'center',fontSize:11,fontWeight:900,color:'#fff'}}>{user.name?.[0]}</div>
              }
              <span style={{fontSize:13,fontWeight:700,color:'#94a3b8',maxWidth:90,overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>{user.name?.split(' ')[0]}</span>
            </div>
            {hasSupabase && <Btn variant="ghost" small onClick={auth.signOut}>Sign out</Btn>}
          </div>
        </header>

        {/* Hide label text on small screens */}
        <style>{`@media(max-width:520px){.nav-label{display:none}}`}</style>

        {/* ── Mobile bottom nav ── */}
        <div style={{position:'fixed',bottom:0,left:0,right:0,zIndex:100,background:'rgba(5,5,14,.97)',backdropFilter:'blur(20px)',borderTop:'1px solid var(--border)',padding:'6px 0 10px',display:'flex',justifyContent:'space-around'}} className="mobile-nav">
          {TABS.map(t=>(
            <button key={t.id} onClick={()=>navigate(t.id)}
              style={{display:'flex',flexDirection:'column',alignItems:'center',gap:2,padding:'5px 16px',borderRadius:10,border:'none',cursor:'pointer',background:tab===t.id?`${t.color}1a`:'transparent',color:tab===t.id?t.color:'#334155',fontFamily:"'Nunito',sans-serif",fontWeight:800,fontSize:9}}>
              <span style={{fontSize:20}}>{t.icon}</span>{t.label}
            </button>
          ))}
        </div>
        <style>{`@media(min-width:640px){.mobile-nav{display:none!important}}`}</style>

        {/* ── Main content ── */}
        <main style={{maxWidth:tab==='feed'?900:1100,margin:'0 auto',paddingBottom:90}}>
          {tab==='notes'   && <NotesMaker   user={user}/>}
          {tab==='doubt'   && <DoubtSolver  user={user}/>}
          {tab==='feed'    && <StudyFeed    user={user}/>}
          {tab==='history' && (
            <HistoryPage
              user={user}
              onOpenNote={item=>setDetail({type:'note',  item})}
              onOpenDoubt={item=>setDetail({type:'doubt', item})}
            />
          )}
        </main>
      </div>
    </>
  )
}
