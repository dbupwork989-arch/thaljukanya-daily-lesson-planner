
import React, { useEffect, useState } from 'react'
import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_ANON_KEY
const supabase = createClient(url, key)

const grades = ['१','२','३','४','५']
const subjects = ['नेपाली','अङ्ग्रेजी','गणित','विज्ञान','सामाजिक','स्थानीय विषय','स्वास्थ्य तथा शारीरिक शिक्षा']

const blank = {
  plan_date: new Date().toISOString().slice(0,10),
  grade:'१', subject:'नेपाली', period:'', unit:'',
  lesson_title:'', duration:'', learning_outcomes:'',
  materials:'', teacher_activities:'', student_activities:'',
  assessment:'', homework:''
}

export default function App() {
  const [session,setSession] = useState(null)
  const [email,setEmail] = useState('')
  const [password,setPassword] = useState('')
  const [profile,setProfile] = useState(null)
  const [form,setForm] = useState(blank)
  const [plans,setPlans] = useState([])
  const [message,setMessage] = useState('')
  const [editing,setEditing] = useState(null)

  useEffect(() => {
    supabase.auth.getSession().then(({data}) => setSession(data.session))
    const {data:{subscription}} = supabase.auth.onAuthStateChange(
      (_event,s) => setSession(s)
    )
    return () => subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if(session) loadData()
  }, [session])

  async function loadData() {
    const {data:{user}} = await supabase.auth.getUser()
    if(!user) return

    const {data:p} = await supabase.from('profiles')
      .select('*').eq('id',user.id).maybeSingle()
    setProfile(p)

    const {data,error} = await supabase.from('lesson_plans')
      .select('*').order('plan_date',{ascending:false})

    if(error) setMessage(error.message)
    else setPlans(data || [])
  }

  async function login(e) {
    e.preventDefault()
    const {error} = await supabase.auth.signInWithPassword({email,password})
    if(error) setMessage(error.message)
  }

  async function save(e) {
    e.preventDefault()
    const {data:{user}} = await supabase.auth.getUser()

    const payload = {
      ...form,
      teacher_id:user.id,
      teacher_name:profile?.full_name || user.email
    }

    const result = editing
      ? await supabase.from('lesson_plans').update(payload).eq('id',editing)
      : await supabase.from('lesson_plans').insert(payload)

    if(result.error) setMessage(result.error.message)
    else {
      setMessage('पाठयोजना सुरक्षित भयो।')
      setForm(blank)
      setEditing(null)
      loadData()
    }
  }

  async function remove(id) {
    if(!confirm('यो पाठयोजना हटाउने?')) return
    const {error} = await supabase.from('lesson_plans').delete().eq('id',id)
    setMessage(error?.message || 'हटाइयो।')
    loadData()
  }

  const fields = [
    ['period','पिरियड'],['unit','एकाइ / पाठ'],
    ['lesson_title','पाठको शीर्षक'],['duration','समय अवधि'],
    ['learning_outcomes','सिकाइ उपलब्धि'],['materials','शैक्षिक सामग्री'],
    ['teacher_activities','शिक्षकका क्रियाकलाप'],
    ['student_activities','विद्यार्थीका क्रियाकलाप'],
    ['assessment','मूल्याङ्कन'],['homework','गृहकार्य']
  ]

  if(!session) return (
    <main className="wrap login">
      <section className="panel">
        <h1>📘 थलजुकन्या दैनिक पाठयोजना</h1>
        <p>श्री थलजुकन्या आधारभूत विद्यालय</p>
        <form onSubmit={login}>
          <label>Email
            <input type="email" value={email}
              onChange={e=>setEmail(e.target.value)} required/>
          </label>
          <label>Password
            <input type="password" value={password}
              onChange={e=>setPassword(e.target.value)} required/>
          </label>
          <button>Login गर्नुहोस्</button>
        </form>
        <p>{message}</p>
      </section>
    </main>
  )

  return (
    <main className="wrap">
      <header>
        <div>
          <h1>📘 थलजुकन्या दैनिक पाठयोजना</h1>
          <p>श्री थलजुकन्या आधारभूत विद्यालय · टक्सार, लमजुङ</p>
          <p>शिक्षक: {profile?.full_name || session.user.email}</p>
        </div>
        <button onClick={()=>supabase.auth.signOut()}>Logout</button>
      </header>

      <section className="panel">
        <h2>{editing?'पाठयोजना सम्पादन':'नयाँ दैनिक पाठयोजना'}</h2>
        <form onSubmit={save}>
          <div className="grid">
            <label>मिति
              <input type="date" value={form.plan_date}
                onChange={e=>setForm({...form,plan_date:e.target.value})}/>
            </label>
            <label>कक्षा
              <select value={form.grade}
                onChange={e=>setForm({...form,grade:e.target.value})}>
                {grades.map(x=><option key={x}>{x}</option>)}
              </select>
            </label>
            <label>विषय
              <select value={form.subject}
                onChange={e=>setForm({...form,subject:e.target.value})}>
                {subjects.map(x=><option key={x}>{x}</option>)}
              </select>
            </label>
            {fields.map(([k,l])=>(
              <label className="wide" key={k}>{l}
                {['learning_outcomes','materials','teacher_activities',
                  'student_activities','assessment','homework'].includes(k)
                  ? <textarea rows="3" value={form[k]}
                      onChange={e=>setForm({...form,[k]:e.target.value})}/>
                  : <input value={form[k]}
                      onChange={e=>setForm({...form,[k]:e.target.value})}
                      required={k==='lesson_title'}/>}
              </label>
            ))}
          </div>
          <button>पाठयोजना सुरक्षित गर्नुहोस्</button>
        </form>
        <p>{message}</p>
      </section>

      <section className="panel">
        <h2>मेरा पाठयोजनाहरू ({plans.length})</h2>
        {plans.map(p=>(
          <article className="plan" key={p.id}>
            <div>
              <b>{p.lesson_title}</b>
              <p>कक्षा {p.grade} · {p.subject} · {p.plan_date}</p>
            </div>
            <button onClick={()=>{
              setForm(Object.fromEntries(Object.keys(blank).map(k=>[k,p[k]??''])))
              setEditing(p.id)
            }}>Edit</button>
            <button onClick={()=>remove(p.id)}>Delete</button>
          </article>
        ))}
      </section>
    </main>
  )
}
