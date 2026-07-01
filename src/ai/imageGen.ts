import axios from 'axios'
import FormData from 'form-data'
import fs from 'fs'

export async function generateAfterPhoto(
  frontPhotoPath: string,
  simulationPrompt: string
): Promise<Buffer> {
  const apiKey  = process.env.AI_API_KEY
  const apiBase = process.env.AI_IMAGE_API_BASE ?? process.env.AI_API_BASE ?? 'https://api.openai.com/v1'
  const model   = process.env.AI_IMAGE_MODEL ?? 'gpt-image-1'

  if (!apiKey) throw new Error('AI_API_KEY is not set')

  const form = new FormData()
  form.append('image', fs.createReadStream(frontPhotoPath), {
    filename: 'front.jpg',
    contentType: 'image/jpeg',
  })
  form.append('prompt', simulationPrompt)
  form.append('model', model)
  form.append('n', '1')
  form.append('size', '1024x1024')
  form.append('response_format', 'b64_json')

  const response = await axios.post(
    `${apiBase}/images/edits`,
    form,
    {
      headers: {
        ...form.getHeaders(),
        Authorization: `Bearer ${apiKey}`,
      },
      timeout: 180_000,
      maxContentLength: Infinity,
      maxBodyLength: Infinity,
    }
  )

  const b64 = response.data?.data?.[0]?.b64_json as string | undefined
  if (!b64) throw new Error('AI image API returned no image data')

  return Buffer.from(b64, 'base64')
}
