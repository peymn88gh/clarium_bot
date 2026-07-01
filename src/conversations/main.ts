import axios from 'axios'
import { v4 as uuidv4 } from 'uuid'
import type { Conversation } from '@grammyjs/conversations'
import { InputFile } from 'grammy'
import type { MyContext, UserRecord } from '../types'
import { buildCategoryKeyboard } from '../keyboards/categories'
import { getUser, upsertUser, savePhoto } from '../storage'
import { buildPrompt, buildSimulationPrompt } from '../ai/prompt'
import { analyzeWithAI } from '../ai/client'
import { generateAfterPhoto } from '../ai/imageGen'

const MAX_REQUESTS = 2

async function downloadTelegramPhoto(fileId: string, botToken: string, api: MyContext['api']): Promise<Buffer> {
  const file = await api.getFile(fileId)
  const url  = `https://api.telegram.org/file/bot${botToken}/${file.file_path!}`
  const res  = await axios.get<ArrayBuffer>(url, { responseType: 'arraybuffer' })
  return Buffer.from(res.data)
}

export async function mainConversation(
  conversation: Conversation<MyContext>,
  ctx: MyContext
): Promise<void> {
  const telegramId = ctx.from?.id
  if (!telegramId) return

  // ── 1. Auth / Identify user ──────────────────────────────────────────────
  let user = await conversation.external(() => getUser(telegramId))

  if (!user) {
    await ctx.reply(
      '👋 *Welcome to CLARIUM Aesthetic Advisor!*\n\n' +
      'To begin, please share your phone number by tapping the button below.',
      {
        parse_mode: 'Markdown',
        reply_markup: {
          keyboard: [[{ text: '📱 Share my phone number', request_contact: true }]],
          resize_keyboard: true,
          one_time_keyboard: true,
        },
      }
    )

    const contactCtx = await conversation.waitFor('message:contact', {
      otherwise: async (c) => {
        await c.reply('Please tap the "Share my phone number" button to continue.')
      },
    })

    const contact  = contactCtx.message.contact
    const fullName = [contact.first_name, contact.last_name].filter(Boolean).join(' ')

    const newUser: UserRecord = {
      telegramId,
      name:        fullName,
      username:    ctx.from?.username ?? null,
      phone:       contact.phone_number,
      firstSeenAt: new Date().toISOString(),
      requestCount: 0,
      requests:    [],
    }

    await conversation.external(() => upsertUser(newUser))
    user = newUser

    await ctx.reply(
      `✅ Thank you, *${fullName}*! Your profile has been saved.`,
      { parse_mode: 'Markdown', reply_markup: { remove_keyboard: true } }
    )
  } else {
    await ctx.reply(
      `Welcome back, *${user.name}*!`,
      { parse_mode: 'Markdown', reply_markup: { remove_keyboard: true } }
    )
  }

  // ── 2. Rate-limit check ──────────────────────────────────────────────────
  if (user.requestCount >= MAX_REQUESTS) {
    await ctx.reply(
      '⛔ You have reached your maximum of *2 complimentary analyses*.\n\n' +
      'Please contact us to request additional consultations.',
      { parse_mode: 'Markdown' }
    )
    return
  }

  const requestId = uuidv4()
  const botToken  = process.env.TELEGRAM_BOT_TOKEN!

  // ── 3. Front photo ───────────────────────────────────────────────────────
  await ctx.reply(
    '📸 *Step 1 of 3 — Frontal photo*\n\n' +
    'Please send a front-facing portrait photo.\n\n' +
    '_Requirements: neutral expression · even lighting · full face visible_',
    { parse_mode: 'Markdown' }
  )

  const frontCtx = await conversation.waitFor('message:photo', {
    otherwise: async (c) => {
      await c.reply('Please send a *photo* (not a file or text) to continue.', { parse_mode: 'Markdown' })
    },
  })

  const frontFileId = frontCtx.message.photo.at(-1)!.file_id
  await ctx.reply('✅ Front photo received.')

  // ── 4. Side photo ────────────────────────────────────────────────────────
  await ctx.reply(
    '📸 *Step 2 of 3 — Lateral photo*\n\n' +
    'Please send a side-angle portrait photo (90° profile).\n\n' +
    '_Requirements: neutral expression · full lateral face visible_',
    { parse_mode: 'Markdown' }
  )

  const sideCtx = await conversation.waitFor('message:photo', {
    otherwise: async (c) => {
      await c.reply('Please send a *photo* to continue.', { parse_mode: 'Markdown' })
    },
  })

  const sideFileId = sideCtx.message.photo.at(-1)!.file_id
  await ctx.reply('✅ Side photo received.')

  // ── 5. Category selection ────────────────────────────────────────────────
  await ctx.reply(
    '🎯 *Step 3 of 3 — Treatment zones*\n\n' +
    'Select the facial areas for this analysis.\n' +
    '_You can select one or more. Tap a button to toggle it._',
    {
      parse_mode: 'Markdown',
      reply_markup: buildCategoryKeyboard([]),
    }
  )

  const selected: string[] = []
  let confirmed = false

  while (!confirmed) {
    const cb = await conversation.waitFor('callback_query:data', {
      otherwise: async (c) => {
        await c.reply('Please use the buttons above to select treatment zones.')
      },
    })

    const data = cb.callbackQuery.data!

    if (data === 'noop') {
      await cb.answerCallbackQuery('Please select at least one area first.')
      continue
    }

    if (data === 'confirm_categories') {
      if (selected.length === 0) {
        await cb.answerCallbackQuery('Please select at least one area first.')
        continue
      }
      await cb.answerCallbackQuery('✅ Confirmed!')
      confirmed = true
      break
    }

    if (data.startsWith('toggle_')) {
      const name = data.slice(7)
      const idx  = selected.indexOf(name)
      if (idx === -1) selected.push(name)
      else selected.splice(idx, 1)

      await cb.answerCallbackQuery()
      await cb.editMessageReplyMarkup({ reply_markup: buildCategoryKeyboard(selected) })
    }
  }

  // ── 6. Download patient photos ───────────────────────────────────────────
  await ctx.reply('⏳ Downloading photos and preparing analysis...')

  const frontPhotoPath = await conversation.external(() =>
    downloadTelegramPhoto(frontFileId, botToken, ctx.api).then((buf) =>
      savePhoto(telegramId, requestId, 'front', buf)
    )
  )

  const sidePhotoPath = await conversation.external(() =>
    downloadTelegramPhoto(sideFileId, botToken, ctx.api).then((buf) =>
      savePhoto(telegramId, requestId, 'side', buf)
    )
  )

  // ── 7. Clinical text analysis ────────────────────────────────────────────
  await ctx.reply('🔬 Running clinical analysis...')

  const analysisPrompt = buildPrompt(selected)
  let aiText   = ''
  let aiTokens = 0

  try {
    const result = await conversation.external(() =>
      analyzeWithAI(frontPhotoPath, sidePhotoPath, analysisPrompt)
    )
    aiText   = result.text
    aiTokens = result.tokensUsed
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    await ctx.reply(
      `❌ Clinical analysis failed:\n\`${msg}\`\n\nYour photos were saved. Please try again.`,
      { parse_mode: 'Markdown' }
    )
    return
  }

  // Send text report immediately so the user has it while the image generates
  const remaining = MAX_REQUESTS - (user.requestCount + 1)
  const header = `📋 *Clinical Analysis Report*\n_Treatment zones: ${selected.join(', ')}_\n\n`
  const footer = `\n\n---\n_Analyses remaining: ${remaining} / ${MAX_REQUESTS}_`
  const full   = header + aiText + footer

  if (full.length <= 4096) {
    await ctx.reply(full, { parse_mode: 'Markdown' })
  } else {
    await ctx.reply(header + aiText.slice(0, 4000) + '...', { parse_mode: 'Markdown' })
    await ctx.reply('_...continued_\n\n' + aiText.slice(4000) + footer, { parse_mode: 'Markdown' })
  }

  // ── 8. After-photo simulation ─────────────────────────────────────────────
  const imageEnabled = process.env.AI_IMAGE_ENABLED !== 'false'
  let afterPhotoPath: string | null = null

  if (imageEnabled) {
    await ctx.reply('🖼️ Generating post-treatment simulation...')

    const simPrompt = buildSimulationPrompt(selected)

    try {
      const afterBuffer = await conversation.external(() =>
        generateAfterPhoto(frontPhotoPath, simPrompt)
      )
      afterPhotoPath = await conversation.external(() =>
        Promise.resolve(savePhoto(telegramId, requestId, 'after', afterBuffer))
      )

      await ctx.replyWithPhoto(new InputFile(afterPhotoPath), {
        caption:
          '🔮 *Simulated post-treatment result*\n' +
          `_Zones treated: ${selected.join(', ')}_\n\n` +
          '⚕️ _This is a structural simulation only. Skin texture and tone are unchanged._',
        parse_mode: 'Markdown',
      })
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      await ctx.reply(
        `⚠️ Simulation image could not be generated:\n\`${msg}\`\n\n` +
        '_Your clinical text report above is unaffected._',
        { parse_mode: 'Markdown' }
      )
    }
  }

  // ── 9. Persist full record ────────────────────────────────────────────────
  await conversation.external(() => {
    const fresh = getUser(telegramId)!
    fresh.requestCount += 1
    fresh.requests.push({
      requestId,
      timestamp:     new Date().toISOString(),
      categories:    selected,
      frontPhotoPath,
      sidePhotoPath,
      afterPhotoPath,
      tokensUsed:    aiTokens,
      promptSent:    analysisPrompt,
      result:        aiText,
    })
    upsertUser(fresh)
  })

  if (remaining === 0) {
    await ctx.reply('⚠️ This was your last complimentary analysis. Contact us to continue.')
  }
}
