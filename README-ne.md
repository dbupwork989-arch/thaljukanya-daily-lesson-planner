# Thaljukanya Daily Lesson Planner

विद्यालयका शिक्षकले आफ्नो छुट्टै Login बाट दैनिक पाठयोजना बनाउन र व्यवस्थापन गर्न मिल्ने React + Supabase परियोजना।

## १. Supabase SQL
Supabase → SQL Editor मा `supabase-setup.sql` को पूरा सामग्री एकपटक Run गर्नुहोस्। पहिले नै सफलतापूर्वक चलाइएको छ भने यो फाइल फेरि चलाउँदा पनि duplicate policy error नआउने गरी तयार गरिएको छ।

## २. शिक्षकको Account र Profile
Authentication → Users → Add user बाट प्रत्येक शिक्षकका लागि छुट्टै Email र Password सहित User बनाउनुहोस्। User को UID कपी गर्नुहोस्। त्यसपछि SQL Editor मा यो ढाँचा चलाउनुहोस् (UID र नाम आफ्नै राख्नुहोस्):

```sql
insert into public.profiles (id, full_name, role)
values ('USER-UID-HERE', 'दिनेश वि.क.', 'teacher')
on conflict (id) do update set full_name = excluded.full_name;
```

हरेक शिक्षकको छुट्टै Email आवश्यक हुन्छ। एउटै Email बाट फरक-अलग account बनाउन मिल्दैन।

## ३. Netlify Environment Variables
Netlify → Site configuration → Environment variables मा:
- `VITE_SUPABASE_URL` = Supabase Project URL
- `VITE_SUPABASE_ANON_KEY` = Supabase anon/public key (वा publishable key, project ले उपलब्ध गराएको अनुसार)

**service_role / secret key कहिल्यै frontend वा Netlify public build मा नराख्नुहोस्।**

## ४. GitHub र Netlify
ZIP Extract गर्नुहोस्। Extract भएको folder भित्रका `package.json`, `index.html`, `src` लगायतका सबै फाइल/फोल्डर GitHub repository को root मा upload गर्नुहोस् (ZIP आफैँ upload नगर्नुहोस्)।
Netlify मा GitHub repository import गर्नुहोस्। Build command `npm run build`, Publish directory `dist` राख्नुहोस्।
Environment variables राखेपछि Deploy गर्नुहोस्।

## नोट
यो प्रारम्भिक संस्करण हो। प्रत्येक शिक्षकले आफ्नै पाठयोजना मात्र पढ्न/सम्पादन/हटाउन पाउने RLS नियम लागू छन्। Admin dashboard समावेश गरिएको छैन।
