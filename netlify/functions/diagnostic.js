export const handler = async (event) => {
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, body: 'Method Not Allowed' }
  }

  try {
    const { task, reflection } = JSON.parse(event.body)

    const prompt = `You are a performance coach for the Dopamine Protocol system.
A user is stuck on this task: "${task}"
They wrote this about why they are avoiding it: "${reflection}"

Generate ONE sharp, direct override sentence (max 20 words) that cuts through the resistance.
Not motivational fluff. A precise reframe that makes the block dissolve.
Examples of the tone: "The anxiety IS the signal — your brain knows this matters.", "Perfectionism is procrastination wearing a mask.", "You don't need to feel ready. You need to start ugly."
Output only the override sentence. Nothing else.`

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${process.env.GEMINI_API_KEY}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { maxOutputTokens: 60, temperature: 0.8 },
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
