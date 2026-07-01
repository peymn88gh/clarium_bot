import axios from 'axios'
import fs from 'fs'

export interface AIResult {
  text: string
  tokensUsed: number
}

export async function analyzeWithAI(
  frontPhotoPath: string,
  sidePhotoPath: string,
  prompt: string
): Promise<AIResult> {
  const apiKey  = process.env.AI_API_KEY
  const apiBase = process.env.AI_API_BASE ?? 'https://api.openai.com/v1'
  const model   = process.env.AI_MODEL   ?? 'gpt-4o'

  if (!apiKey) throw new Error('AI_API_KEY is not set in environment')

  const toDataUrl = (filePath: string): string => {
    const b64 = fs.readFileSync(filePath).toString('base64')
    return `data:image/jpeg;base64,${b64}`
  }

  const response = await axios.post(
    `${apiBase}/chat/completions`,
    {
      model,
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text', text: prompt },
            {
              type: 'image_url',
              image_url: { url: toDataUrl(frontPhotoPath), detail: 'high' },
            },
            {
              type: 'image_url',
              image_url: { url: toDataUrl(sidePhotoPath), detail: 'high' },
            },
          ],
        },
      ],
      max_tokens: 2000,
    },
    {
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      timeout: 120_000,
    }
  )

  const choice = response.data?.choices?.[0]
  if (!choice) throw new Error('AI returned an empty response')

  return {
    text:        choice.message?.content as string ?? '',
    tokensUsed:  response.data?.usage?.total_tokens as number ?? 0,
  }
}
