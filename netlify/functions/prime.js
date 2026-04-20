export const handler = async (event) => {
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, body: 'Method Not Allowed' }
  }

  try {
    const { task, energy } = JSON.parse(event.body)

    const prompt = `You are a performance coach for the Dopamine Protocol productivity system.
Generate a 2-3 sentence vivid visualization for this task: "${task}" (${energy} energy required).
Make it visceral and specific — describe the feeling of executing it successfully, the moment of clarity, the satisfaction of completion.
Keep it under 60 words. No fluff. No "you can do it" motivation. Pure sensory execution imagery.`

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${process.env.GEMINI_API_KEY}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { maxOutputTokens: 120, temperature: 0.7 },
        }),
      },
    )

    const data = await response.json()
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || ''

    return {
      statusCode: 200,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
    }
  } catch (err) {
    return {
      statusCode: 500,
      body: JSON.stringify({ text: '' }),
    }
  }
}
