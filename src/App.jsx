
import React, { useEffect, useMemo, useState } from 'react'
import { createClient } from '@supabase/supabase-js'

const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_ANON_KEY
)

const grades = ['१','२','३','४','५']

const subjects = [
  'नेपाली',
  'अङ्ग्रेजी',
  'गणित',
  'विज्ञान',
  'सामाजिक',
  'स्थानीय विषय',
  'स्वास्थ्य तथा शारीरिक शिक्षा'
]

const blank = {
  plan_date: new Date().toISOString().slice(0,10),
  grade: '१',
  subject: 'नेपाली',
  period: '',
  unit: '',
  lesson_title: '',
  duration: '',
  learning_outcomes: '',
  materials: '',
  teacher_activities: '',
  student_activities: '',
  assessment: '',
  homework: ''
}

// फाइलको नाम र MIME Type बाट वास्तविक प्रकार पहिचान
function getFileType(file) {
  const name = (file.name || '').toLowerCase()

  if (name.endsWith('.pdf')) return 'application/pdf'
  if (/\.(jpg|jpeg)$/.test(name)) return 'image/jpeg'
  if (name.endsWith('.png')) return 'image/png'
  if (name.endsWith('.webp')) return 'image/webp'

  if (file.type === 'application/pdf') return 'application/pdf'
  if (file.type && file.type.startsWith('image/')) return file.type

  return ''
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
      const max = 1500

      if (width > max || height > max) {
        const ratio = max / Math.max(width, height)
        width = Math.round(width * ratio)
        height = Math.round(height * ratio)
      }

      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height

      const ctx = canvas.getContext('2d')

      if (!ctx) {
        reject(new Error('फोटो तयार गर्न सकिएन।'))
        return
      }

      ctx.fillStyle = '#fff'
      ctx.fillRect(0, 0, width, height)
      ctx.drawImage(image, 0, 0, width, height)

      const qualities = [0.78, 0.68, 0.58, 0.48]
      let index = 0

      function makeBlob() {
        canvas.toBlob(blob => {
          if (!blob) {
            reject(new Error('फोटो तयार गर्न सकिएन।'))
            return
          }

          if (blob.size > 800 * 1024 && index < qualities.length - 1) {
            index++
            makeBlob()
            return
          }

          if (blob.size > 800 * 1024) {
            reject(new Error('फोटोको साइज घटाउन सकिएन।'))
            return
          }

          resolve(new File(
            [blob],
            file.name.replace(/\.[^/.]+$/, '') + '.jpg',
            {
              type: 'image/jpeg',
              lastModified: Date.now()
            }
          ))
        }, 'image/jpeg', qualities[index])
      }

      makeBlob()
    }

    image.onerror = () => {
      URL.revokeObjectURL(objectUrl)
      reject(new Error('फोटो खोल्न सकिएन।'))
    }

    image.src = objectUrl
  })
}

// फाइललाई Base64 मा पढ्ने
function readFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()

    reader.onload = () => resolve(reader.result)
    reader.onerror = () => reject(new Error('फाइल पढ्न सकिएन।'))

    reader.readAsDataURL(file)
  })
}

export default function App() {
  const [session, setSession] = useState(null)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')

  const [profile, setProfile] = useState(null)
  const [teacherProfiles, setTeacherProfiles] = useState([])
  const [allProfiles, setAllProfiles] = useState([])

  const [form, setForm] = useState(blank)
  const [plans, setPlans] = useState([])
  const [message, setMessage] = useState('')
  const [editing, setEditing] = useState(null)

  const [bookFiles, setBookFiles] = useState([])
  const [generating, setGenerating] = useState(false)
  const [loading, setLoading] = useState(false)

  const [search, setSearch] = useState('')
  const [filterGrade, setFilterGrade] = useState('')
  const [filterSubject, setFilterSubject] = useState('')
  const [filterTeacher, setFilterTeacher] = useState('')
  const [filterDate, setFilterDate] = useState('')

  // Login Session जाँच
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
    })

    const {
      data: { subscription }
    } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s)
    })

    return () => subscription.unsubscribe()
  }, [])

  // Login भएपछि Data लोड
  useEffect(() => {
    if (session) {
      loadData()
    } else {
      setProfile(null)
      setPlans([])
      setTeacherProfiles([])
      setAllProfiles([])
    }
  }, [session])

  async function loadData() {
    setLoading(true)
    setMessage('')

    try {
      const {
        data: { user }
      } = await supabase.auth.getUser()

      if (!user) return

      const { data: p, error: profileError } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', user.id)
        .maybeSingle()

      if (profileError) throw profileError
      if (!p) throw new Error('प्रयोगकर्ताको Profile भेटिएन।')

      setProfile(p)

      if (p.role === 'principal') {
        const [planResult, profileResult] = await Promise.all([
          supabase.from('lesson_plans')
            .select('*')
            .order('plan_date', { ascending: false }),

          supabase.from('profiles')
            .select('*')
            .order('full_name')
        ])

        if (planResult.error) throw planResult.error
        if (profileResult.error) throw profileResult.error

        const people = profileResult.data || []

        setAllProfiles(people)
        setTeacherProfiles(people.filter(x => x.role === 'teacher'))
        setPlans(planResult.data || [])
      } else {
        const { data, error } = await supabase
          .from('lesson_plans')
          .select('*')
          .order('plan_date', { ascending: false })

        if (error) throw error

        setPlans(data || [])
        setAllProfiles([p])
        setTeacherProfiles([])
      }
    } catch (error) {
      setMessage(error.message || 'Data लोड गर्न समस्या भयो।')
    } finally {
      setLoading(false)
    }
  }

  // Login
  async function login(e) {
    e.preventDefault()
    setMessage('')

    const { error } = await supabase.auth.signInWithPassword({
      email,
      password
    })

    if (error) setMessage(error.message)
  }

  // पुस्तकका फोटो तथा PDF छान्ने
  function selectFiles(fileList) {
    const selected = Array.from(fileList || [])

    if (selected.length === 0) {
      setBookFiles([])
      setMessage('कुनै फाइल छानिएन।')
      return
    }

    // फाइलको प्रकार पहिचान गरी MIME Type मिलाउने
    const normalized = selected.map(file => {
      const type = getFileType(file)

      if (!type) return file

      if (file.type === type) return file

      return new File(
        [file],
        file.name,
        {
          type,
          lastModified: file.lastModified || Date.now()
        }
      )
    })

    if (normalized.some(file => !getFileType(file))) {
      setMessage('PDF, JPG, PNG वा WEBP फाइल मात्र छान्नुहोस्।')
      return
    }

    const hasPDF = normalized.some(
      file => getFileType(file) === 'application/pdf'
    )

    if (hasPDF && normalized.length > 1) {
      setMessage('PDF फाइल एक्लै छान्नुहोस्।')
      return
    }

    if (!hasPDF && normalized.length > 5) {
      setMessage('बढीमा ५ वटा फोटो मात्र छान्नुहोस्।')
      return
    }

    if (normalized.some(file => file.size === 0)) {
      setMessage('छानिएको फाइल पढ्न सकिएन। अर्को फाइल छान्नुहोस्।')
      return
    }

    if (hasPDF && normalized[0].size > 3.5 * 1024 * 1024) {
      setMessage('PDF ३.५ MB भन्दा सानो हुनुपर्छ।')
      return
    }

    setBookFiles(normalized)
    setMessage(`${normalized.length} वटा फाइल सफलतापूर्वक छानिए।`)
  }

  // AI बाट पाठयोजना बनाउने
  async function generateLesson() {
    if (!bookFiles.length) {
      setMessage('पहिले पुस्तकको फोटो वा PDF छान्नुहोस्।')
      return
    }

    setGenerating(true)

    try {
      const files = []
      let totalSize = 0

      for (let i = 0; i < bookFiles.length; i++) {
        let file = bookFiles[i]
        const originalType = getFileType(file)

        if (!originalType) {
          throw new Error('फाइलको प्रकार पहिचान गर्न सकिएन।')
        }

        if (originalType.startsWith('image/')) {
          setMessage(`फोटो ${i + 1}/${bookFiles.length} तयार हुँदैछ...`)
          file = await compressImage(file)
        }

        totalSize += file.size

        if (totalSize > 3.5 * 1024 * 1024) {
          throw new Error('सबै फाइलको जम्मा साइज ३.५ MB भन्दा कम हुनुपर्छ।')
        }

        files.push({
          fileName: file.name,
          mimeType: getFileType(file),
          fileBase64: await readFile(file)
        })
      }

      setMessage('AI ले पाठयोजना बनाउँदैछ...')

      const response = await fetch('/.netlify/functions/generate-lesson', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          files,
          grade: form.grade,
          subject: form.subject,
          planDate: form.plan_date,
          period: form.period
        })
      })

      const result = await response.json()

      if (!response.ok || !result.success) {
        throw new Error(result.error || 'AI बाट पाठयोजना बनाउन सकिएन।')
      }

      const p = result.plan || {}

      setForm(current => ({
        ...current,
        unit: p.unit || '',
        lesson_title: p.lesson_title || '',
        duration: p.duration || '',
        learning_outcomes: p.learning_outcomes || '',
        materials: p.materials || '',
        teacher_activities: p.teacher_activities || '',
        student_activities: p.student_activities || '',
        assessment: p.assessment || '',
        homework: p.homework || ''
      }))

      setMessage('AI ले पाठयोजना तयार गर्‍यो। जाँच गरेर सुरक्षित गर्नुहोस्।')
    } catch (error) {
      setMessage(error.message || 'समस्या भयो।')
    } finally {
      setGenerating(false)
    }
  }

  // पाठयोजना सुरक्षित गर्ने
  async function save(e) {
    e.preventDefault()

    const {
      data: { user }
    } = await supabase.auth.getUser()

    if (!user) {
      setMessage('कृपया फेरि Login गर्नुहोस्।')
      return
    }

    if (!['teacher', 'principal'].includes(profile?.role)) {
      setMessage('यो सुविधा शिक्षक र प्रधानाध्यापकका लागि मात्र हो।')
      return
    }

    const payload = {
      ...form,
      teacher_id: user.id,
      teacher_name: profile.full_name || user.email
    }

    const result = editing
      ? await supabase.from('lesson_plans')
          .update(payload)
          .eq('id', editing)
          .eq('teacher_id', user.id)
      : await supabase.from('lesson_plans').insert(payload)

    if (result.error) {
      setMessage(result.error.message)
    } else {
      setMessage('पाठयोजना सुरक्षित भयो।')

      setForm({
        ...blank,
        plan_date: new Date().toISOString().slice(0, 10)
      })

      setEditing(null)
      setBookFiles([])

      await loadData()
    }
  }

  // पाठयोजना हटाउने
  async function remove(id) {
    if (!['teacher', 'principal'].includes(profile?.role)) return

    if (!window.confirm('यो पाठयोजना हटाउने?')) return

    const {
      data: { user }
    } = await supabase.auth.getUser()

    if (!user) return

    const { error } = await supabase.from('lesson_plans')
      .delete()
      .eq('id', id)
      .eq('teacher_id', user.id)

    setMessage(error?.message || 'पाठयोजना हटाइयो।')

    if (!error) await loadData()
  }

  // पाठयोजना सम्पादन
  function editPlan(p) {
    const editableForm = Object.fromEntries(
      Object.keys(blank).map(k => [k, p[k] ?? ''])
    )

    setForm(editableForm)
    setEditing(p.id)
    setBookFiles([])
    setMessage('')

    window.scrollTo({
      top: 0,
      behavior: 'smooth'
    })
  }

  function cancelEdit() {
    setEditing(null)

    setForm({
      ...blank,
      plan_date: new Date().toISOString().slice(0, 10)
    })

    setBookFiles([])
    setMessage('')
  }

  // शिक्षकको नाम
  function displayTeacherName(p) {
    const person = allProfiles.find(x => x.id === p.teacher_id)

    return person?.full_name || p.teacher_name || 'नाम उपलब्ध छैन'
  }

  // Print / PDF
  function printPlan(p) {
    const w = window.open('', '_blank')

    if (!w) {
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

    const safe = v => String(v || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;')

    w.document.write(`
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
          h2, h3, p {
            text-align: center;
          }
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
          शिक्षक: ${safe(displayTeacherName(p))} |
          मिति: ${safe(p.plan_date)} |
          कक्षा: ${safe(p.grade)} |
          विषय: ${safe(p.subject)}
        </p>
        <table>
          ${rows.map(([a, b]) =>
            `<tr><td>${safe(a)}</td><td>${safe(b)}</td></tr>`
          ).join('')}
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

    w.document.close()
  }

  // पाठयोजना Form का Fields
  const fields = [
    ['period', 'पिरियड'],
    ['unit', 'एकाइ / पाठ'],
    ['lesson_title', 'पाठको शीर्षक'],
    ['duration', 'समय अवधि'],
    ['learning_outcomes', 'सिकाइ उपलब्धि'],
    ['materials', 'शैक्षिक सामग्री'],
    ['teacher_activities', 'शिक्षकका क्रियाकलाप'],
    ['student_activities', 'विद्यार्थीका क्रियाकलाप'],
    ['assessment', 'मूल्याङ्कन'],
    ['homework', 'गृहकार्य']
  ]

  // Filter
  const filteredPlans = useMemo(() => {
    return plans.filter(p => {
      const teacherName = p.teacher_name || ''

      const text = [
        p.lesson_title,
        teacherName,
        p.subject,
        p.grade
      ].join(' ').toLowerCase()

      return (
        (!search || text.includes(search.toLowerCase())) &&
        (!filterGrade || p.grade === filterGrade) &&
        (!filterSubject || p.subject === filterSubject) &&
        (!filterTeacher || p.teacher_id === filterTeacher) &&
        (!filterDate || p.plan_date === filterDate)
      )
    })
  }, [
    plans,
    search,
    filterGrade,
    filterSubject,
    filterTeacher,
    filterDate
  ])

  const teacherPlanCount = id =>
    plans.filter(p => p.teacher_id === id).length

  const myPlans = plans.filter(p =>
    p.teacher_id === session?.user?.id
  )

  // साझा पाठयोजना Form
  function renderPlanForm() {
    return (
      <section className="panel">
        <h2>
          {editing ? 'पाठयोजना सम्पादन' : 'नयाँ दैनिक पाठयोजना'}
        </h2>

        <form onSubmit={save}>
          <div className="grid">

            <label>
              मिति
              <input
                type="date"
                value={form.plan_date}
                onChange={e =>
                  setForm({ ...form, plan_date: e.target.value })
                }
              />
            </label>

            <label>
              कक्षा
              <select
                value={form.grade}
                onChange={e =>
                  setForm({ ...form, grade: e.target.value })
                }
              >
                {grades.map(x => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>

            <label>
              विषय
              <select
                value={form.subject}
                onChange={e =>
                  setForm({ ...form, subject: e.target.value })
                }
              >
                {subjects.map(x => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>

            {/* पुस्तकको फोटो र PDF */}
            <div className="wide">
              <h3>📚 पुस्तकका पृष्ठबाट AI पाठयोजना बनाउनुहोस्</h3>

              <p>
                एकैपटक बढीमा ५ वटा फोटो छान्नुहोस्।
                PDF भने एक्लै छान्नुहोस्।
              </p>

              <p>
                फोटोको साइज आफैँ घट्छ।
                सबै फाइलको अन्तिम साइज ३.५ MB सम्म हुनुपर्छ।
              </p>

              <input
                type="file"
                accept="image/*,.pdf,application/pdf"
                multiple
                onChange={e => selectFiles(e.target.files)}
                disabled={generating}
              />

              {bookFiles.length > 0 && (
                <div className="plan">
                  <b>छानिएका फाइलहरू ({bookFiles.length})</b>

                  {bookFiles.map((f, i) => (
                    <p key={i}>
                      {i + 1}. {f.name}
                    </p>
                  ))}
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  setBookFiles([])
                  setMessage('छानिएका फाइलहरू हटाइयो।')
                }}
                disabled={generating}
              >
                फाइल हटाउनुहोस्
              </button>

              <button
                type="button"
                onClick={generateLesson}
                disabled={generating || !bookFiles.length}
              >
                {generating
                  ? 'AI ले बनाउँदैछ...'
                  : '✨ पुस्तकबाट AI पाठयोजना बनाउनुहोस्'}
              </button>
            </div>

            {/* पाठयोजनाका अन्य विवरण */}
            {fields.map(([k, label]) => (
              <label className="wide" key={k}>
                {label}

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
                      onChange={e =>
                        setForm({ ...form, [k]: e.target.value })
                      }
                    />
                  )
                  : (
                    <input
                      value={form[k]}
                      onChange={e =>
                        setForm({ ...form, [k]: e.target.value })
                      }
                      required={k === 'lesson_title'}
                    />
                  )
                }
              </label>
            ))}
          </div>

          <button type="submit">
            पाठयोजना सुरक्षित गर्नुहोस्
          </button>

          {editing && (
            <button type="button" onClick={cancelEdit}>
              सम्पादन रद्द गर्नुहोस्
            </button>
          )}
        </form>

        <p>{message}</p>
      </section>
    )
  }

  // मेरा पाठयोजनाहरू
  function renderMyPlans() {
    return (
      <section className="panel">
        <h2>मेरा पाठयोजनाहरू ({myPlans.length})</h2>

        {myPlans.length === 0 && (
          <p>अहिलेसम्म पाठयोजना बनाइएको छैन।</p>
        )}

        {myPlans.map(p => (
          <article className="plan" key={p.id}>
            <div>
              <b>{p.lesson_title || 'शीर्षक छैन'}</b>
              <p>
                कक्षा {p.grade} · {p.subject} · {p.plan_date}
              </p>
            </div>

            <button onClick={() => editPlan(p)}>
              Edit
            </button>

            <button onClick={() => printPlan(p)}>
              🖨️ Print / PDF
            </button>

            <button onClick={() => remove(p.id)}>
              Delete
            </button>
          </article>
        ))}
      </section>
    )
  }

  // Login Page
  if (!session) {
    return (
      <main className="wrap login">
        <section className="panel">
          <h1>📘 थलजुकन्या दैनिक पाठयोजना</h1>
          <p>श्री थलजुकन्या आधारभूत विद्यालय</p>

          <form onSubmit={login}>
            <label>
              Email
              <input
                type="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                required
              />
            </label>

            <label>
              Password
              <input
                type="password"
                value={password}
                onChange={e => setPassword(e.target.value)}
                required
              />
            </label>

            <button type="submit">
              Login गर्नुहोस्
            </button>
          </form>

          <p>{message}</p>
        </section>
      </main>
    )
  }

  // Loading Page
  if (loading || !profile) {
    return (
      <main className="wrap">
        <section className="panel">
          <h2>कृपया पर्खनुहोस्...</h2>
          <p>{message}</p>
        </section>
      </main>
    )
  }

  // PRINCIPAL DASHBOARD
  if (profile.role === 'principal') {
    return (
      <main className="wrap">
        <header>
          <div>
            <h1>📘 प्रधानाध्यापक Dashboard</h1>
            <p>
              श्री थलजुकन्या आधारभूत विद्यालय · टक्सार, लमजुङ
            </p>
            <p>प्रधानाध्यापक: {profile.full_name}</p>
          </div>

          <button onClick={() => supabase.auth.signOut()}>
            Logout
          </button>
        </header>

        {renderPlanForm()}
        {renderMyPlans()}

        <section className="panel">
          <h2>📊 विद्यालयको समग्र विवरण</h2>

          <div className="grid">
            <article className="plan">
              <div>
                <h3>कुल शिक्षक</h3>
                <h2>{teacherProfiles.length}</h2>
              </div>
            </article>

            <article className="plan">
              <div>
                <h3>कुल पाठयोजना</h3>
                <h2>{plans.length}</h2>
              </div>
            </article>

            <article className="plan">
              <div>
                <h3>पाठयोजना बनाएका शिक्षक</h3>
                <h2>
                  {teacherProfiles.filter(
                    t => teacherPlanCount(t.id) > 0
                  ).length}
                </h2>
              </div>
            </article>

            <article className="plan">
              <div>
                <h3>पाठयोजना नबनाएका शिक्षक</h3>
                <h2>
                  {teacherProfiles.filter(
                    t => teacherPlanCount(t.id) === 0
                  ).length}
                </h2>
              </div>
            </article>
          </div>
        </section>

        <section className="panel">
          <h2>👩‍🏫 शिक्षकहरूको विवरण</h2>

          {teacherProfiles.map(t => (
            <article className="plan" key={t.id}>
              <div>
                <b>{t.full_name || 'नाम उपलब्ध छैन'}</b>

                <p>{teacherPlanCount(t.id)} वटा पाठयोजना</p>

                <p>
                  {teacherPlanCount(t.id) > 0
                    ? 'पाठयोजना बनाएको'
                    : 'अहिलेसम्म पाठयोजना बनाएको छैन'}
                </p>
              </div>
            </article>
          ))}
        </section>

        <section className="panel">
          <h2>
            📚 सबै शिक्षकका पाठयोजनाहरू ({filteredPlans.length})
          </h2>

          <div className="grid">
            <label className="wide">
              खोज्नुहोस्
              <input
                placeholder="शिक्षक, पाठको शीर्षक वा विषय लेख्नुहोस्"
                value={search}
                onChange={e => setSearch(e.target.value)}
              />
            </label>

            <label>
              शिक्षक
              <select
                value={filterTeacher}
                onChange={e => setFilterTeacher(e.target.value)}
              >
                <option value="">सबै शिक्षक</option>

                {teacherProfiles.map(t => (
                  <option key={t.id} value={t.id}>
                    {t.full_name}
                  </option>
                ))}
              </select>
            </label>

            <label>
              कक्षा
              <select
                value={filterGrade}
                onChange={e => setFilterGrade(e.target.value)}
              >
                <option value="">सबै कक्षा</option>

                {grades.map(g => (
                  <option key={g}>{g}</option>
                ))}
              </select>
            </label>

            <label>
              विषय
              <select
                value={filterSubject}
                onChange={e => setFilterSubject(e.target.value)}
              >
                <option value="">सबै विषय</option>

                {subjects.map(s => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>

            <label>
              मिति
              <input
                type="date"
                value={filterDate}
                onChange={e => setFilterDate(e.target.value)}
              />
            </label>
          </div>

          <button onClick={() => {
            setSearch('')
            setFilterTeacher('')
            setFilterGrade('')
            setFilterSubject('')
            setFilterDate('')
          }}>
            सबै Filter हटाउनुहोस्
          </button>

          {filteredPlans.length === 0 && (
            <p>खोजीअनुसार पाठयोजना भेटिएन।</p>
          )}

          {filteredPlans.map(p => (
            <article className="plan" key={p.id}>
              <div>
                <b>{p.lesson_title || 'शीर्षक छैन'}</b>

                <p>शिक्षक: {displayTeacherName(p)}</p>

                <p>
                  कक्षा {p.grade} · {p.subject} · {p.plan_date}
                </p>

                <p>पिरियड: {p.period || '-'}</p>
              </div>

              <button onClick={() => printPlan(p)}>
                🖨️ Print / PDF
              </button>
            </article>
          ))}
        </section>

        <p>{message}</p>
      </main>
    )
  }

  // TEACHER DASHBOARD
  return (
    <main className="wrap">
      <header>
        <div>
          <h1>📘 थलजुकन्या दैनिक पाठयोजना</h1>

          <p>
            श्री थलजुकन्या आधारभूत विद्यालय · टक्सार, लमजुङ
          </p>

          <p>
            शिक्षक: {profile.full_name || session.user.email}
          </p>
        </div>

        <button onClick={() => supabase.auth.signOut()}>
          Logout
        </button>
      </header>

      {renderPlanForm()}
      {renderMyPlans()}
    </main>
  )
}
