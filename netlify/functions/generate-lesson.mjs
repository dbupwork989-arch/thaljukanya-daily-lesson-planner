
const MODEL = "gemini-3.5-flash-lite";

export default async (request) => {
  const headers = { "Content-Type": "application/json" };

  if (request.method !== "POST") {
    return new Response(
      JSON.stringify({ error: "POST request मात्र स्वीकार हुन्छ।" }),
      { status: 405, headers }
    );
  }

  try {
    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey) {
      throw new Error("Gemini API Key भेटिएन। Netlify Environment Variables जाँच गर्नुहोस्।");
    }

    const {
      fileName,
      mimeType,
      fileBase64,
      grade,
      subject,
      planDate,
      period
    } = await request.json();

    if (!fileBase64 || !mimeType) {
      return new Response(
        JSON.stringify({ error: "PDF वा फोटो अपलोड गर्नुहोस्।" }),
        { status: 400, headers }
      );
    }

    const allowedTypes = [
      "application/pdf",
      "image/jpeg",
      "image/png",
      "image/webp"
    ];

    if (!allowedTypes.includes(mimeType)) {
      return new Response(
        JSON.stringify({ error: "PDF, JPG, PNG वा WEBP फाइल मात्र स्वीकार हुन्छ।" }),
        { status: 400, headers }
      );
    }

    const cleanBase64 = fileBase64.replace(
      /^data:[^;]+;base64,/,
      ""
    );

    const fileSize = Math.floor(cleanBase64.length * 3 / 4);

    if (fileSize > 4 * 1024 * 1024) {
      return new Response(
        JSON.stringify({ error: "अहिले ४ MB सम्मको फाइल मात्र अपलोड गर्नुहोस्।" }),
        { status: 413, headers }
      );
    }

    const prompt = `
तपाईं नेपालको प्राथमिक तहका अनुभवी शिक्षक तथा पाठयोजना विशेषज्ञ हुनुहुन्छ।

अपलोड गरिएको पाठ्यपुस्तकको PDF वा फोटो ध्यानपूर्वक पढ्नुहोस्।
त्यसमा भएको वास्तविक पाठ्यवस्तुका आधारमा दैनिक पाठयोजना तयार गर्नुहोस्।

कक्षा: ${grade || "१"}
विषय: ${subject || "नेपाली"}
मिति: ${planDate || ""}
पिरियड: ${period || ""}

विद्यालय: श्री थलजुकन्या आधारभूत विद्यालय, टक्सार, लमजुङ।

निर्देशन:
- पाठ्यपुस्तकमा भएको पाठको शीर्षक र विषयवस्तु पहिचान गर्नुहोस्।
- विद्यार्थीको कक्षा र उमेरअनुसार सरल भाषा प्रयोग गर्नुहोस्।
- सिकाइ उपलब्धि मापन गर्न सकिने गरी लेख्नुहोस्।
- शिक्षक र विद्यार्थीका क्रियाकलाप छुट्टाछुट्टै लेख्नुहोस्।
- स्थानीय सामग्री र व्यवहारिक सिकाइलाई प्राथमिकता दिनुहोस्।
- मूल्याङ्कन र गृहकार्य पाठसँग सम्बन्धित बनाउनुहोस्।
- पुस्तकमा नभएको तथ्य नबनाउनुहोस्।
- उत्तर नेपाली भाषामा दिनुहोस्।

तलका Key भएको JSON मात्र फर्काउनुहोस्:
{
  "unit": "एकाइ वा पाठ",
  "lesson_title": "पाठको शीर्षक",
  "duration": "समय अवधि",
  "learning_outcomes": "सिकाइ उपलब्धि",
  "materials": "शैक्षिक सामग्री",
  "teacher_activities": "शिक्षकका क्रियाकलाप",
  "student_activities": "विद्यार्थीका क्रियाकलाप",
  "assessment": "मूल्याङ्कन",
  "homework": "गृहकार्य"
}
`;

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey
        },
        body: JSON.stringify({
          contents: [{
            parts: [
              { text: prompt },
              {
                inline_data: {
                  mime_type: mimeType,
                  data: cleanBase64
                }
              }
            ]
          }],
          generationConfig: {
            responseMimeType: "application/json",
            temperature: 0.3
          }
        })
      }
    );

    const result = await response.json();

    if (!response.ok) {
      console.error("Gemini API error:", result);
      throw new Error(
        result.error?.message || "Gemini बाट उत्तर प्राप्त भएन।"
      );
    }

    const text = result.candidates?.[0]?.content?.parts
      ?.map(part => part.text || "")
      .join("");

    if (!text) {
      throw new Error("AI ले पाठयोजना तयार गर्न सकेन।");
    }

    const plan = JSON.parse(text);

    return new Response(
      JSON.stringify({ success: true, plan }),
      { status: 200, headers }
    );

  } catch (error) {
    console.error("Lesson generation error:", error);

    return new Response(
      JSON.stringify({
        error: error.message || "पाठयोजना बनाउन समस्या भयो।"
      }),
      { status: 500, headers }
    );
  }
};
