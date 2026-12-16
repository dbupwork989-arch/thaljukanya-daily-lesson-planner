
import React, { useEffect, useState } from 'react'
import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_ANON_KEY
const supabase = createClient(url, key)

const grades = ['१','२','३','४','५']
const subjects = ['नेपाली','अङ्ग्रेजी','गणित','विज्ञान','सामाजिक','स्थानीय विषय','स्वास्थ्य तथा शारीरिक शिक्षा']

const blank = {
  plan_date: new Date().toISOString().slice(0,10),
  grade:'१',
  subject:'नेपाली',
  period:'',
  unit:'',
  lesson_title:'',
  duration:'',
  learning_outcomes:'',
  materials:'',
  teacher_activities:'',
  student_activities:'',
  assessment:'',
  homework:''
}

// फोटोको साइज घटाउने
function compressImage(file) {
  return new Promise((resolve, reject) => {
    const image = new Image()
    const objectUrl = URL.createObjectURL(file)

    image.onload = () => {
      URL.revokeObjectURL(objectUrl)

      let width = image.width
      let height = image.height
      const maxDimension = 1500

      if (width > maxDimension || height > maxDimension) {
        const ratio = maxDimension / Math.max(width, height)
        width = Math.round(width * ratio)
        height = Math.round(height * ratio)
      }

      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height

      const context = canvas.getContext('2d')

      if (!context) {
        reject(new Error('फोटो तयार गर्न सकिएन।'))
        return
      }

      // पारदर्शी फोटो भए सेतो पृष्ठभूमि बनाउने
      context.fillStyle = '#ffffff'
      context.fillRect(0, 0, width, height)
      context.drawImage(image, 0, 0, width, height)

      const qualities = [0.78, 0.68, 0.58, 0.48]
      let index = 0

      function makeBlob() {
        canvas.toBlob(blob => {
          if (!blob) {
            reject(new Error('फोटो सानो बनाउन सकिएन।'))
            return
          }

          if (blob.size > 800 * 1024 && index < qualities.length - 1) {
            index++
            makeBlob()
            return
          }

          if (blob.size > 800 * 1024) {
            reject(new Error('एउटा फोटोको साइज घटाउन सकिएन। सानो फोटो छान्नुहोस्।'))
            return
          }

          const compressedFile = new File(
            [blob],
            file.name.replace(/\.[^/.]+$/, '') + '.jpg',
            { type: 'image/jpeg' }
          )

          resolve(compressedFile)
        }, 'image/jpeg', qualities[index])
      }

      makeBlob()
    }

    image.onerror = () => {
      URL.revokeObjectURL(objectUrl)
      reject(new Error('फोटो खोल्न सकिएन। अर्को फोटो छान्नुहोस्।'))
    }

    image.src = objectUrl
  })
}

// फाइललाई Base64 मा बदल्ने
function readFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result)
    reader.onerror = () => reject(new Error('फाइल पढ्न सकिएन।'))
    reader.readAsDataURL(file)
  })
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
  const [bookFiles,setBookFiles] = useState([])
  const [generating,setGenerating] = useState(false)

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
    setMessage('')

    const {error} = await supabase.auth.signInWithPassword({
      email,
      password
    })

    if(error) setMessage(error.message)
  }

  function selectFiles(fileList) {
    const selected = Array.from(fileList || [])

    if(selected.length === 0) {
      setBookFiles([])
      return
    }

    const allowedTypes = [
      'application/pdf',
      'image/jpeg',
      'image/png',
      'image/webp'
    ]

    if(selected.some(file => !allowedTypes.includes(file.type))) {
      setMessage('PDF, JPG, PNG वा WEBP फाइल मात्र छान्नुहोस्।')
      setBookFiles([])
      return
    }

    const hasPDF = selected.some(file => file.type === 'application/pdf')

    if(hasPDF && selected.length > 1) {
      setMessage('PDF फाइल एक्लै छान्नुहोस्। धेरै फोटो छान्दा PDF नराख्नुहोस्।')
      setBookFiles([])
      return
    }

    if(!hasPDF && selected.length > 5) {
      setMessage('एकपटकमा बढीमा ५ वटा फोटो मात्र छान्नुहोस्।')
      setBookFiles([])
      return
    }

    if(hasPDF && selected[0].size > 3.5 * 1024 * 1024) {
      setMessage('PDF फाइल ३.५ MB भन्दा सानो हुनुपर्छ।')
      setBookFiles([])
      return
    }

    setBookFiles(selected)
    setMessage(
      hasPDF
        ? 'PDF छानियो। अब AI पाठयोजना बनाउन सक्नुहुन्छ।'
        : `${selected.length} वटा फोटो छानिए। अब AI पाठयोजना बनाउन सक्नुहुन्छ।`
    )
  }

  async function generateLesson() {
    if(bookFiles.length === 0) {
      setMessage('पहिले पाठ्यपुस्तकको PDF वा फोटो छान्नुहोस्।')
      return
    }

    setGenerating(true)
    setMessage('फोटो तयार गर्दैछ... कृपया पर्खनुहोस्।')

    try {
      const files = []
      let totalSize = 0

      for(let i = 0; i < bookFiles.length; i++) {
        const originalFile = bookFiles[i]
        let processedFile = originalFile

        if(originalFile.type.startsWith('image/')) {
          setMessage(`फोटो ${i + 1}/${bookFiles.length} सानो बनाउँदैछ...`)
          processedFile = await compressImage(originalFile)
        }

        totalSize += processedFile.size

        if(totalSize > 3.5 * 1024 * 1024) {
          throw new Error('सबै फोटोको जम्मा साइज ३.५ MB भन्दा कम हुनुपर्छ। कम फोटो छान्नुहोस्।')
        }

        const dataUrl = await readFile(processedFile)

        files.push({
          fileName: processedFile.name,
          mimeType: processedFile.type,
          fileBase64: dataUrl
        })
      }

      setMessage('पुस्तकका सबै पृष्ठ पढेर AI ले पाठयोजना तयार गर्दैछ। कृपया पर्खनुहोस्...')

      const response = await fetch('/.netlify/functions/generate-lesson', {
        method:'POST',
        headers:{
          'Content-Type':'application/json'
        },
        body:JSON.stringify({
          files,
          grade:form.grade,
          subject:form.subject,
          planDate:form.plan_date,
          period:form.period
        })
      })

      const result = await response.json()

      if(!response.ok || !result.success) {
        throw new Error(result.error || 'AI बाट पाठयोजना बनाउन सकिएन।')
      }

      const plan = result.plan || {}

      setForm(current => ({
        ...current,
        unit:plan.unit || '',
        lesson_title:plan.lesson_title || '',
        duration:plan.duration || '',
        learning_outcomes:plan.learning_outcomes || '',
        materials:plan.materials || '',
        teacher_activities:plan.teacher_activities || '',
        student_activities:plan.student_activities || '',
        assessment:plan.assessment || '',
        homework:plan.homework || ''
      }))

      setMessage('AI ले सबै फोटो पढेर पाठयोजना तयार गर्‍यो। अब जाँच गरेर सुरक्षित गर्नुहोस्।')

    } catch(error) {
      setMessage(error.message || 'समस्या भयो। फेरि प्रयास गर्नुहोस्।')
    } finally {
      setGenerating(false)
    }
  }

  async function save(e) {
    e.preventDefault()

    const {data:{user}} = await supabase.auth.getUser()

    if(!user) {
      setMessage('कृपया फेरि Login गर्नुहोस्।')
      return
    }

    const payload = {
      ...form,
      teacher_id:user.id,
      teacher_name:profile?.full_name || user.email
    }

    const result = editing
      ? await supabase.from('lesson_plans').update(payload).eq('id',editing)
      : await supabase.from('lesson_plans').insert(payload)

    if(result.error) {
      setMessage(result.error.message)
    } else {
      setMessage('पाठयोजना सुरक्षित भयो।')
      setForm({
        ...blank,
        plan_date:new Date().toISOString().slice(0,10)
      })
      setEditing(null)
      setBookFiles([])
      loadData()
    }
  }

  async function remove(id) {
    if(!confirm('यो पाठयोजना हटाउने?')) return

    const {error} = await supabase.from('lesson_plans')
      .delete().eq('id',id)

    setMessage(error?.message || 'हटाइयो।')
    loadData()
  }

  function printPlan(p) {
    const printWindow = window.open('', '_blank')

    if(!printWindow) {
      alert('प्रिन्ट पेज खोल्न अनुमति दिनुहोस्।')
      return
    }

    const rows = [
      ['पिरियड', p.period],
      ['एकाइ / पाठ', p.unit],
      ['पाठको शीर्षक', p.lesson_title],
      ['समय अवधि', p.duration],
      ['सिकाइ उपलब्धि', p.learning_outcomes],
      ['शैक्षिक सामग्री', p.materials],
      ['शिक्षकका क्रियाकलाप', p.teacher_activities],
      ['विद्यार्थीका क्रियाकलाप', p.student_activities],
      ['मूल्याङ्कन', p.assessment],
      ['गृहकार्य', p.homework]
    ]

    const safe = value => String(value || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;')

    printWindow.document.write(`
      <!DOCTYPE html>
      <html lang="ne">
      <head>
        <meta charset="UTF-8">
        <title>दैनिक पाठयोजना</title>
        <style>
          body {
            font-family: Arial, sans-serif;
            padding: 25px;
            line-height: 1.6;
            color: #111;
          }
          h2, h3, p { text-align: center; }
          table {
            width: 100%;
            border-collapse: collapse;
            margin-top: 20px;
          }
          td {
            border: 1px solid #333;
            padding: 9px;
            vertical-align: top;
            white-space: pre-wrap;
          }
          td:first-child {
            width: 28%;
            font-weight: bold;
          }
          .sign {
            display: flex;
            justify-content: space-between;
            margin-top: 60px;
          }
          @media print {
            body { padding: 0; }
          }
        </style>
      </head>
      <body>
        <h2>श्री थलजुकन्या आधारभूत विद्यालय</h2>
        <p>क्व्होलासोथार गाउँपालिका–९, टक्सार, लमजुङ</p>
        <h3>दैनिक पाठयोजना</h3>
        <p>
          शिक्षक: ${safe(p.teacher_name)} |
          मिति: ${safe(p.plan_date)} |
          कक्षा: ${safe(p.grade)} |
          विषय: ${safe(p.subject)}
        </p>
        <table>
          ${rows.map(([label,value]) => `
            <tr>
              <td>${safe(label)}</td>
              <td>${safe(value)}</td>
            </tr>
          `).join('')}
        </table>
        <div class="sign">
          <span>शिक्षकको हस्ताक्षर</span>
          <span>प्रधानाध्यापकको हस्ताक्षर</span>
        </div>
        <script>
          window.onload = () => window.print()
        <\/script>
      </body>
      </html>
    `)

    printWindow.document.close()
  }

  const fields = [
    ['period','पिरियड'],
    ['unit','एकाइ / पाठ'],
    ['lesson_title','पाठको शीर्षक'],
    ['duration','समय अवधि'],
    ['learning_outcomes','सिकाइ उपलब्धि'],
    ['materials','शैक्षिक सामग्री'],
    ['teacher_activities','शिक्षकका क्रियाकलाप'],
    ['student_activities','विद्यार्थीका क्रियाकलाप'],
    ['assessment','मूल्याङ्कन'],
    ['homework','गृहकार्य']
  ]

  if(!session) return (
    <main className="wrap login">
      <section className="panel">
        <h1>📘 थलजुकन्या दैनिक पाठयोजना</h1>
        <p>श्री थलजुकन्या आधारभूत विद्यालय</p>

        <form onSubmit={login}>
          <label>Email
            <input
              type="email"
              value={email}
              onChange={e=>setEmail(e.target.value)}
              required
            />
          </label>

          <label>Password
            <input
              type="password"
              value={password}
              onChange={e=>setPassword(e.target.value)}
              required
            />
          </label>

          <button type="submit">Login गर्नुहोस्</button>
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

        <button onClick={()=>supabase.auth.signOut()}>
          Logout
        </button>
      </header>

      <section className="panel">
        <h2>{editing ? 'पाठयोजना सम्पादन' : 'नयाँ दैनिक पाठयोजना'}</h2>

        <form onSubmit={save}>
          <div className="grid">
            <label>मिति
              <input
                type="date"
                value={form.plan_date}
                onChange={e=>setForm({...form,plan_date:e.target.value})}
              />
            </label>

            <label>कक्षा
              <select
                value={form.grade}
                onChange={e=>setForm({...form,grade:e.target.value})}
              >
                {grades.map(x=><option key={x}>{x}</option>)}
              </select>
            </label>

            <label>विषय
              <select
                value={form.subject}
                onChange={e=>setForm({...form,subject:e.target.value})}
              >
                {subjects.map(x=><option key={x}>{x}</option>)}
              </select>
            </label>

            <div className="wide">
              <h3>📚 पुस्तकका पृष्ठबाट AI पाठयोजना बनाउनुहोस्</h3>
              <p>एकैपटक बढीमा ५ वटा फोटो छान्नुहोस्। PDF भने एक्लै छान्नुहोस्।</p>
              <p>फोटोको साइज आफैँ घट्छ। सबै फाइलको अन्तिम साइज ३.५ MB सम्म हुनुपर्छ।</p>

              <input
                type="file"
                accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp"
                multiple
                onChange={e=>selectFiles(e.target.files)}
                disabled={generating}
              />

              {bookFiles.length > 0 && (
                <div style={{marginTop:'10px'}}>
                  <b>छानिएका फाइलहरू ({bookFiles.length})</b>
                  {bookFiles.map((file,index)=>(
                    <p key={index}>
                      {index + 1}. {file.name} · {(file.size / 1024).toFixed(0)} KB
                    </p>
                  ))}
                  <button
                    type="button"
                    onClick={()=>setBookFiles([])}
                    disabled={generating}
                  >
                    फाइल हटाउनुहोस्
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={generateLesson}
                disabled={generating || bookFiles.length === 0}
              >
                {generating ? 'AI ले पाठयोजना बनाउँदैछ...' : '✨ पुस्तकबाट AI पाठयोजना बनाउनुहोस्'}
              </button>
            </div>

            {fields.map(([k,l])=>(
              <label className="wide" key={k}>
                {l}
                {[
                  'learning_outcomes',
                  'materials',
                  'teacher_activities',
                  'student_activities',
                  'assessment',
                  'homework'
                ].includes(k)
                  ? (
                    <textarea
                      rows="3"
                      value={form[k]}
                      onChange={e=>setForm({...form,[k]:e.target.value})}
                    />
                  )
                  : (
                    <input
                      value={form[k]}
                      onChange={e=>setForm({...form,[k]:e.target.value})}
                      required={k==='lesson_title'}
                    />
                  )
                }
              </label>
            ))}
          </div>

          <button type="submit">
            पाठयोजना सुरक्षित गर्नुहोस्
          </button>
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
              setForm(Object.fromEntries(
                Object.keys(blank).map(k=>[k,p[k] ?? ''])
              ))
              setEditing(p.id)
              setBookFiles([])
              setMessage('')
            }}>
              Edit
            </button>

            <button onClick={()=>printPlan(p)}>
              🖨️ Print / PDF
            </button>

            <button onClick={()=>remove(p.id)}>
              Delete
            </button>
          </article>
        ))}
      </section>
    </main>
  )
}
